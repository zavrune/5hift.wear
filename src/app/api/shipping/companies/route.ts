import { getAdminSession } from "@/lib/auth";
import { isSameOriginShippingMutation, shippingJson } from "@/lib/shipping/admin-request";
import { DHD_API_NOT_READY_MESSAGE } from "@/lib/shipping/dhd-contract-status";
import { DHD_PROVIDER_ID, getShippingCompanyAdminState, saveDhdShippingCompany } from "@/lib/shipping/shipment-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getAdminSession())) return shippingJson({ error: "غير مصرح" }, 401);
  try {
    return shippingJson({ company: await getShippingCompanyAdminState() });
  } catch {
    return shippingJson({ error: "تعذر تحميل إعدادات شركات الشحن" }, 500);
  }
}

export async function PUT(request: Request) {
  if (!(await getAdminSession())) return shippingJson({ error: "غير مصرح" }, 401);
  if (!isSameOriginShippingMutation(request)) return shippingJson({ error: "طلب غير صالح" }, 403);

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > 8_192) {
    return shippingJson({ error: "حجم الطلب أكبر من المسموح" }, 413);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return shippingJson({ error: "بيانات الإعدادات غير صالحة" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return shippingJson({ error: "بيانات الإعدادات غير صالحة" }, 400);
  }

  const value = body as Record<string, unknown>;
  if (value.provider !== DHD_PROVIDER_ID || typeof value.enabled !== "boolean") {
    return shippingJson({ error: "شركة الشحن أو حالة التفعيل غير صالحة" }, 400);
  }
  let token: string | undefined;
  if (Object.hasOwn(value, "token")) {
    if (typeof value.token !== "string" || value.token.length > 4_096) {
      return shippingJson({ error: "رمز API غير صالح" }, 400);
    }
    const trimmed = value.token.trim();
    if (trimmed) token = trimmed;
  }

  try {
    if ((value.enabled || token !== undefined) && !(await getShippingCompanyAdminState()).encryptionConfigured) {
      return shippingJson({
        error: "أضف SHIPPING_CREDENTIALS_ENCRYPTION_KEY إلى بيئة Preview قبل حفظ رمز شركة الشحن.",
      }, 503);
    }
    const company = await saveDhdShippingCompany({
      enabled: value.enabled,
      ...(token === undefined ? {} : { token }),
    });
    return shippingJson({ success: true, company });
  } catch (error) {
    if (error instanceof Error && error.message === DHD_API_NOT_READY_MESSAGE) {
      return shippingJson({ error: DHD_API_NOT_READY_MESSAGE }, 503);
    }
    return shippingJson({ error: "تعذر حفظ إعدادات شركة الشحن. تحقق من مفتاح التشفير وقاعدة بيانات Preview." }, 500);
  }
}
