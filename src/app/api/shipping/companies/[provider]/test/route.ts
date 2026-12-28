import { getAdminSession } from "@/lib/auth";
import { isSameOriginShippingMutation, shippingJson } from "@/lib/shipping/admin-request";
import { DhdProviderError } from "@/lib/shipping/dhd-ecotrack";
import { DHD_API_CONTRACT_VERIFIED, DHD_API_NOT_READY_MESSAGE } from "@/lib/shipping/dhd-contract-status";
import { DHD_PROVIDER_ID, loadDhdProvider, recordDhdConnectionTest } from "@/lib/shipping/shipment-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  if (!(await getAdminSession())) return shippingJson({ error: "غير مصرح" }, 401);
  if (!isSameOriginShippingMutation(request)) return shippingJson({ error: "طلب غير صالح" }, 403);

  const { provider } = await params;
  if (provider !== DHD_PROVIDER_ID) return shippingJson({ error: "شركة الشحن غير مدعومة" }, 404);
  if (!DHD_API_CONTRACT_VERIFIED) {
    return shippingJson({ success: false, error: DHD_API_NOT_READY_MESSAGE }, 503);
  }

  try {
    const dhd = await loadDhdProvider();
    const result = await dhd.testConnection();
    await recordDhdConnectionTest(true);
    return shippingJson({ success: true, wilayaCount: result.wilayaCount });
  } catch (error) {
    try {
      await recordDhdConnectionTest(false);
    } catch {
      // The connection result is still safe to report if status persistence failed.
    }
    const message = error instanceof DhdProviderError
      ? error.message
      : error instanceof Error && error.message.startsWith("Save the DHD")
        ? error.message
        : "DHD connection test failed. Check the saved token and Preview network configuration.";
    return shippingJson({ success: false, error: message }, 502);
  }
}
