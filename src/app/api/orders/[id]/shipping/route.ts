import { getAdminSession } from "@/lib/auth";
import { isSameOriginShippingMutation, shippingJson } from "@/lib/shipping/admin-request";
import { resolveDhdShipmentReview, submitOrderToDhd, syncDhdShipment } from "@/lib/shipping/shipment-service";
import type { ShipmentAction } from "@/lib/shipping/shipment-workflow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CREATE_ACTIONS = new Set<ShipmentAction>(["send", "retry", "retry-validation"]);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await getAdminSession())) return shippingJson({ error: "غير مصرح" }, 401);
  if (!isSameOriginShippingMutation(request)) return shippingJson({ error: "طلب غير صالح" }, 403);

  const { id } = await params;
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
    return shippingJson({ error: "معرف الطلب غير صالح" }, 400);
  }
  const orderId = Number(id);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return shippingJson({ error: "بيانات الطلب غير صالحة" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return shippingJson({ error: "بيانات الطلب غير صالحة" }, 400);
  }
  const requestBody = body as Record<string, unknown>;
  const action = requestBody.action;

  try {
    if (action === "resolve-no-shipment") {
      if (requestBody.confirmedNoShipment !== true) {
        return shippingJson({ error: "يرجى تأكيد مراجعة لوحة DHD أولاً" }, 400);
      }
      const result = await resolveDhdShipmentReview(orderId, "not-created");
      return shippingJson({ success: result.ok, shipment: result.shipment, message: result.message }, result.ok ? 200 : 409);
    }
    if (action === "attach-tracking") {
      const trackingNumber = typeof requestBody.trackingNumber === "string" ? requestBody.trackingNumber : "";
      const result = await resolveDhdShipmentReview(orderId, "attach-tracking", trackingNumber);
      return shippingJson({ success: result.ok, shipment: result.shipment, message: result.message }, result.ok ? 200 : 409);
    }
    if (action === "sync") {
      const result = await syncDhdShipment(orderId);
      if (result.notFound) return shippingJson({ error: result.message }, 404);
      return shippingJson(
        { success: result.ok, shipment: result.shipment, message: result.message, orderStatus: "orderStatus" in result ? result.orderStatus : undefined },
        result.ok ? 200 : 409,
      );
    }

    if (typeof action !== "string" || !CREATE_ACTIONS.has(action as ShipmentAction)) {
      return shippingJson({ error: "إجراء الشحنة غير صالح" }, 400);
    }
    const result = await submitOrderToDhd(orderId, action as ShipmentAction);
    if (result.outcome === "not-found") return shippingJson({ error: result.message }, 404);
    const status = result.outcome === "submitted" || result.outcome === "existing"
      ? 200
      : result.outcome === "validation-pending" || result.outcome === "review-required"
        ? 202
        : 409;
    return shippingJson({
      success: result.outcome === "submitted" || result.outcome === "existing",
      outcome: result.outcome,
      shipment: result.shipment,
      message: result.message,
    }, status);
  } catch {
    // Do not log or return provider exceptions; they may contain request details.
    return shippingJson({ error: "تعذر تنفيذ إجراء الشحنة. تحقق من سجل الشحنة قبل إعادة المحاولة." }, 500);
  }
}
