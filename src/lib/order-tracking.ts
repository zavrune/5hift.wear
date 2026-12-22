import type { TrackingRateLimitResult } from "./order-tracking-rate-limit";

const MAX_TRACKING_BODY_BYTES = 4 * 1024;
const PHONE_PATTERN = /^0[2567][0-9]{8}$/;

export interface TrackedOrderItem {
  id: number;
  productNameAr: string;
  productNameEn: string | null;
  colorName: string | null;
  colorHex: string | null;
  size: string | null;
  price: number;
  quantity: number;
  totalPrice: number;
}

export interface TrackedOrder {
  orderNumber: string;
  firstName: string;
  lastName: string;
  phone: string;
  wilayaName: string;
  commune: string;
  deliveryMethod: string;
  address: string | null;
  notes: string | null;
  subtotal: number;
  deliveryPrice: number;
  totalPrice: number;
  status: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  items: TrackedOrderItem[];
}

export interface OrderTrackingRateLimitInput {
  clientIp: string;
  phone?: string;
  orderNumber?: string;
}

export interface OrderTrackingHandlerDependencies {
  getClientIp(request: Request): string | null;
  checkRateLimit(input: OrderTrackingRateLimitInput): Promise<TrackingRateLimitResult>;
  findOrder(orderNumber: string, phone: string): Promise<TrackedOrder | null>;
}

class BodyTooLargeError extends Error {}

function json(body: unknown, status: number, headers?: HeadersInit): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  return Response.json(body, { status, headers: responseHeaders });
}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number.isFinite(Number(contentLength)) && Number(contentLength) > MAX_TRACKING_BODY_BYTES) {
    throw new BodyTooLargeError();
  }

  if (!request.body) throw new SyntaxError("Missing request body");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_TRACKING_BODY_BYTES) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder().decode(bytes));
}

function normalizePhone(value: string): string {
  return value.trim().replace(/\s+/g, "").replace(/^(?:\+213|00213)/, "0");
}

function genericNotFound() {
  return json(
    { error: "لم يتم العثور على طلب مطابق للمعلومات المدخلة. يرجى التحقق وإعادة المحاولة." },
    404,
  );
}

export function createOrderTrackingHandler(dependencies: OrderTrackingHandlerDependencies) {
  return async function POST(request: Request): Promise<Response> {
    const clientIp = dependencies.getClientIp(request);
    if (!clientIp) {
      // Fail closed: do not allow tracking if the trusted ingress address is missing.
      return json({ error: "تعذر التحقق من الطلب حالياً. يرجى المحاولة لاحقاً." }, 503);
    }

    let body: unknown;
    try {
      body = await readJsonBody(request);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return json({ error: "حجم الطلب أكبر من المسموح" }, 413);
      }
      return json({ error: "يرجى إدخال بيانات طلب صحيحة" }, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "يرجى إدخال بيانات طلب صحيحة" }, 400);
    }

    const record = body as Record<string, unknown>;
    const orderNumber = typeof record.orderNumber === "string"
      ? record.orderNumber.trim().toUpperCase()
      : "";
    const phone = typeof record.phone === "string" ? normalizePhone(record.phone) : "";

    let rateLimit: TrackingRateLimitResult;
    try {
      rateLimit = await dependencies.checkRateLimit({
        clientIp,
        ...(phone ? { phone } : {}),
        ...(orderNumber ? { orderNumber } : {}),
      });
    } catch {
      // The database-backed limiter is fail-closed; never continue to the order lookup.
      return json({ error: "تعذر التحقق من الطلب حالياً. يرجى المحاولة لاحقاً." }, 503);
    }

    if (!rateLimit.allowed) {
      return json(
        { error: "تم تجاوز عدد المحاولات المسموح به. يرجى الانتظار قبل المحاولة مجدداً." },
        429,
        { "Retry-After": String(rateLimit.retryAfterSeconds) },
      );
    }

    if (!orderNumber || !phone) {
      return json({ error: "يرجى إدخال رقم الطلب ورقم الهاتف المسجل معاً" }, 400);
    }
    if (orderNumber.length > 50 || phone.length > 30) {
      return genericNotFound();
    }
    if (!PHONE_PATTERN.test(phone)) {
      return genericNotFound();
    }

    try {
      const order = await dependencies.findOrder(orderNumber, phone);
      if (!order) return genericNotFound();
      return json({ success: true, order }, 200);
    } catch {
      return json({ error: "فشل البحث عن الطلب" }, 500);
    }
  };
}
