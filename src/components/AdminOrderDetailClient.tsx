"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStoreContactSettings } from "@/hooks/useStoreContactSettings";
import {
  Printer,
  ArrowRight,
  Phone,
  MessageSquare,
  ShieldCheck,
  Building,
  Truck,
  CheckCircle2,
  AlertCircle,
  Save,
  Loader2,
} from "lucide-react";

type ShipmentSummary = {
  id: number;
  orderId: number;
  provider: string;
  trackingNumber: string | null;
  status: string;
  providerStatus: string | null;
  failurePhase: string | null;
  retryable: boolean;
  attemptCount: number;
  lastError: string | null;
  lastSyncedAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

interface AdminOrderDetailClientProps {
  order: any;
  shipment: ShipmentSummary | null;
}

const SHIPMENT_STATUS_LABELS: Record<string, string> = {
  creating: "جارٍ إنشاء الشحنة",
  validation_pending: "بانتظار تحقق DHD",
  validating: "جارٍ تحقق DHD",
  submitted: "تم إرسال الشحنة إلى DHD",
  failed: "تعذر إنشاء الشحنة — يمكن إعادة المحاولة بأمان",
  review_required: "تتطلب مراجعة لوحة DHD قبل أي إعادة إرسال",
  in_transit: "الشحنة قيد النقل",
  delivered: "تم التسليم",
  returned: "مرتجع لدى الناقل",
  cancelled: "ألغى الناقل الشحنة",
};

type ShippingNotice = { text: string; type: "success" | "error" | "info" };

export default function AdminOrderDetailClient({ order: initialOrder, shipment: initialShipment }: AdminOrderDetailClientProps) {
  const router = useRouter();
  const [order, setOrder] = useState(initialOrder);
  const [status, setStatus] = useState(initialOrder.status);
  const [shipment, setShipment] = useState<ShipmentSummary | null>(initialShipment);
  const storeContact = useStoreContactSettings();
  const [internalNotes, setInternalNotes] = useState(initialOrder.internalNotes || "");
  const [isSaving, setIsSaving] = useState(false);
  const [isShippingAction, setIsShippingAction] = useState(false);
  const [manualTrackingNumber, setManualTrackingNumber] = useState("");
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [shippingNotice, setShippingNotice] = useState<ShippingNotice | null>(null);

  const handleUpdate = async () => {
    setIsSaving(true);
    setMessage(null);

    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          internalNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل التحديث");

      setOrder(data.order);
      if (data.shipment) setShipment(data.shipment);
      setShippingNotice(data.shippingMessage ? { text: data.shippingMessage, type: "info" } : null);
      setMessage({ text: "تم تحديث بيانات الطلب بنجاح", type: "success" });
      router.refresh();
    } catch (err: any) {
      setMessage({ text: err.message || "حدث خطأ أثناء التحديث", type: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleShipmentAction = async (
    action: "send" | "retry" | "retry-validation" | "sync" | "resolve-no-shipment" | "attach-tracking",
    trackingNumber?: string,
  ) => {
    setIsShippingAction(true);
    setShippingNotice(null);
    try {
      const response = await fetch(`/api/orders/${order.id}/shipping`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "resolve-no-shipment" ? { confirmedNoShipment: true } : {}),
          ...(trackingNumber ? { trackingNumber } : {}),
        }),
      });
      const data = await response.json();
      if (data.shipment) setShipment(data.shipment);
      if (data.orderStatus) {
        setOrder((current: any) => ({ ...current, status: data.orderStatus }));
        setStatus(data.orderStatus);
      }
      const actionSucceeded = response.ok && data.success !== false;
      setShippingNotice({
        text: data.message || data.error || "تم تحديث حالة الشحنة",
        type: actionSucceeded ? "success" : "error",
      });
      if (response.ok && (action === "sync" || data.shipment)) router.refresh();
    } catch (error) {
      setShippingNotice({
        text: error instanceof Error ? error.message : "تعذر تنفيذ إجراء الشحنة",
        type: "error",
      });
    } finally {
      setIsShippingAction(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const orderCanSubmit = ["confirmed", "preparing"].includes(order.status);
  const orderCanValidate = orderCanSubmit || order.status === "shipped";
  const canSendShipment = !shipment && orderCanSubmit;
  const canRetryCreate = orderCanSubmit && shipment?.status === "failed" && shipment.retryable;
  const validationCanRetry = orderCanValidate && (shipment?.status === "validation_pending" || shipment?.status === "validating");
  const canSyncShipment = Boolean(shipment?.trackingNumber);

  return (
    <div className="space-y-6">
      {/* Top action bar (hidden during print) */}
      <div className="print:hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/orders"
            className="p-2 bg-white rounded-lg border border-[#e5e5e5] hover:border-black transition"
          >
            <ArrowRight className="w-4 h-4 text-[#111111]" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-[#111111] font-mono">
                {order.orderNumber}
              </h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#f2f2f2]">
                {order.status}
              </span>
            </div>
            <p className="text-xs text-[#858585]">
              بتاريخ: {new Date(order.createdAt).toLocaleString("ar-DZ")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-white border border-[#e5e5e5] hover:border-black text-[#111111] text-xs font-bold rounded-lg transition flex items-center gap-1.5 shadow-xs"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة وصل الطرد (Bordereau)</span>
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`print:hidden p-3 rounded-lg text-xs font-semibold flex items-center gap-2 ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <AlertCircle className="w-4 h-4" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {shippingNotice && (
        <div className={`print:hidden flex items-start gap-2 rounded-lg border p-3 text-xs font-semibold ${
          shippingNotice.type === "success"
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : shippingNotice.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-blue-200 bg-blue-50 text-blue-800"
        }`}>
          {shippingNotice.type === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{shippingNotice.text}</span>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Printable Order Slip / Details (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          <div
            id="printable-slip"
            className="bg-white rounded-2xl border border-[#e5e5e5] p-6 sm:p-8 shadow-xs print:border-none print:shadow-none print:p-0"
          >
            {/* Header Slip Branding */}
            <div className="border-b-2 border-black pb-4 mb-6 flex items-center justify-between">
              <div>
                <span className="shift-logo text-3xl font-black text-black">5HIFT</span>
                <p className="text-[10px] tracking-widest font-mono text-zinc-500 uppercase">
                  SHIFT YOUR STYLE • ALGERIA
                </p>
              </div>
              <div className="text-left font-mono">
                <span className="text-xs text-zinc-500 block">وصل تسليم الشحنة</span>
                <span className="text-base font-black text-black">{order.orderNumber}</span>
              </div>
            </div>

            {/* Customer & Delivery Coordinates */}
            <div className="grid grid-cols-2 gap-4 text-xs pb-6 border-b border-[#e5e5e5]">
              <div className="space-y-1">
                <span className="font-bold text-zinc-500 block">معلومات المرسل إليه:</span>
                <p className="text-sm font-bold text-black">
                  {order.firstName} {order.lastName}
                </p>
                <p className="font-mono text-sm font-bold">{order.phone}</p>
                <div className="pt-1 flex items-center gap-2 print:hidden">
                  <a
                    href={`tel:${order.phone}`}
                    className="inline-flex items-center gap-1 text-[11px] bg-zinc-100 hover:bg-zinc-200 px-2 py-1 rounded"
                  >
                    <Phone className="w-3 h-3" />
                    <span>اتصال</span>
                  </a>
                  <a
                    href={`https://wa.me/213${order.phone.replace(/^0/, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] bg-emerald-50 text-emerald-700 hover:bg-emerald-100 px-2 py-1 rounded font-bold"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>واتساب</span>
                  </a>
                </div>
              </div>

              <div className="space-y-1 text-left sm:text-right">
                <span className="font-bold text-zinc-500 block">وجهة التوصيل:</span>
                <p className="text-sm font-bold text-black">
                  ولاية {order.wilayaName} ({order.wilayaCode})
                </p>
                <p className="text-xs text-zinc-700">بلدية: {order.commune}</p>
                {order.address && (
                  <p className="text-xs text-zinc-600">العنوان: {order.address}</p>
                )}
                <div className="pt-1">
                  <span className="inline-block px-2 py-0.5 rounded bg-zinc-100 font-bold text-[11px]">
                    {order.deliveryMethod === "office" ? "استلام من المكتب (Stop Desk)" : "توصيل للمنزل"}
                  </span>
                </div>
              </div>
            </div>

            {/* Order Items Table */}
            <div className="py-6 border-b border-[#e5e5e5]">
              <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">
                تفاصيل السلع المطلوبة:
              </h3>
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500 pb-2">
                    <th className="pb-2">المنتج</th>
                    <th className="pb-2">اللون</th>
                    <th className="pb-2">المقاس</th>
                    <th className="pb-2 text-center">الكمية</th>
                    <th className="pb-2 text-left">المجموع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {order.items?.map((it: any) => (
                    <tr key={it.id}>
                      <td className="py-2.5 font-bold text-black">{it.productNameAr}</td>
                      <td className="py-2.5">{it.colorName || "افتراضي"}</td>
                      <td className="py-2.5 font-mono font-bold">{it.size}</td>
                      <td className="py-2.5 text-center font-mono font-bold">{it.quantity}</td>
                      <td className="py-2.5 text-left font-bold font-mono">
                        {it.totalPrice.toLocaleString()} د.ج
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Total Pricing Box */}
            <div className="pt-4 space-y-2 text-xs">
              <div className="flex justify-between text-zinc-600">
                <span>المجموع الجزئي للقطع:</span>
                <span className="font-bold font-mono">{order.subtotal.toLocaleString()} د.ج</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>تكلفة التوصيل:</span>
                <span className="font-bold font-mono">{order.deliveryPrice.toLocaleString()} د.ج</span>
              </div>
              <div className="pt-3 border-t-2 border-black flex justify-between items-baseline text-sm">
                <span className="font-black text-black">
                  المبلغ الصافي المطلوب تحصيله (COD):
                </span>
                <span className="text-xl font-black font-mono text-black">
                  {order.totalPrice.toLocaleString()} د.ج
                </span>
              </div>
            </div>

            {/* Customer Notes */}
            {order.notes && (
              <div className="mt-4 p-3 bg-zinc-50 rounded-lg border border-zinc-200 text-xs">
                <span className="font-bold block text-zinc-700">ملاحظة الزبون:</span>
                <p className="text-zinc-600 mt-0.5">{order.notes}</p>
              </div>
            )}

            {/* Courier instructions footer for print */}
            <div className="mt-6 pt-4 border-t border-zinc-200 text-[10px] text-zinc-400 flex justify-between">
              <span>طرد ملابس جاهز • يسمح بالمعاينة قبل التحصيل</span>
              <span>متجر 5HIFT{storeContact?.phone ? ` • ${storeContact.phone}` : ""}</span>
            </div>
          </div>
        </div>

        {/* Status Updater & Internal Notes (4 cols, hidden during print) */}
        <div className="lg:col-span-4 space-y-6 print:hidden">
          {/* Status Management */}
          <div className="bg-white rounded-2xl border border-[#e5e5e5] p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-[#111111]">تحديث حالة الطلب والمخزون</h2>

            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1.5">
                حالة الطلب الحالية:
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#e5e5e5] text-xs font-bold bg-white focus:border-[#111111] outline-none"
              >
                <option value="pending">قيد الانتظار (Pending)</option>
                <option value="confirmed">تم التأكيد (Confirmed)</option>
                <option value="preparing">قيد التجهيز والتغليف (Preparing)</option>
                <option value="shipped">تم الشحن مع الناقل (Shipped)</option>
                <option value="delivered">تم التوصيل للزبون (Delivered)</option>
                <option value="cancelled">ملغي (Cancelled)</option>
              </select>
            </div>

            <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200 text-[11px] text-[#555] space-y-1">
              <span className="font-bold text-[#111111] block">نظام المخزون التلقائي:</span>
              <p>
                • عند اختيار <strong>تم التأكيد</strong> يتم خصم القطع من المخزون تلقائياً.
              </p>
              <p>
                • عند اختيار <strong>ملغي</strong> يتم استرجاع القطع للمخزون دون تكرار.
              </p>
              <p className="font-mono text-[10px] pt-1">
                حالة الخصم: {order.stockDeducted ? "✓ تم خصم المخزون" : "لم يتم الخصم بعد"}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1.5">
                ملاحظات داخلية للإدارة (Internal Notes):
              </label>
              <textarea
                rows={3}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="أضف ملاحظة حول الزبون، كود تتبع ياليدين، أو اتفاق خاص..."
                className="w-full p-2.5 rounded-lg border border-[#e5e5e5] text-xs outline-none focus:border-[#111111]"
              />
            </div>

            <button
              onClick={handleUpdate}
              disabled={isSaving}
              className="w-full py-2.5 bg-[#111111] hover:bg-black text-white text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 shadow"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري الحفظ...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>حفظ التعديلات</span>
                </>
              )}
            </button>
          </div>

          <div className="rounded-2xl border border-[#e5e5e5] bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#111111]">الشحن مع DHD EcoTrack</h2>
              <Truck className="h-4 w-4 text-[#777]" />
            </div>

            {shipment ? (
              <div className="space-y-3 rounded-xl border border-[#e8e8e8] bg-[#fafafa] p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-[#555]">الحالة</span>
                  <span className="text-left font-bold text-[#111]">{SHIPMENT_STATUS_LABELS[shipment.status] || shipment.status}</span>
                </div>
                {shipment.trackingNumber && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[#555]">رقم التتبع</span>
                    <span className="select-all text-left font-mono font-black text-[#111]" dir="ltr">{shipment.trackingNumber}</span>
                  </div>
                )}
                {shipment.providerStatus && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[#555]">آخر رمز من الناقل</span>
                    <span className="text-left font-mono text-[#555]" dir="ltr">{shipment.providerStatus}</span>
                  </div>
                )}
                {shipment.lastSyncedAt && (
                  <div className="text-[10px] text-[#777]">آخر مزامنة: {new Date(shipment.lastSyncedAt).toLocaleString("ar-DZ")}</div>
                )}
                {shipment.lastError && <p className="border-t border-[#e5e5e5] pt-2 text-[11px] leading-5 text-amber-800">{shipment.lastError}</p>}
                {shipment.status === "creating" && (
                  <p className="border-t border-[#e5e5e5] pt-2 text-[11px] leading-5 text-amber-800">لا تعاود الإرسال الآن. إذا بقيت هذه الحالة، راجع لوحة DHD أولاً لتجنب إنشاء طرد مكرر.</p>
                )}
                {shipment.status === "review_required" && (
                  <p className="border-t border-[#e5e5e5] pt-2 text-[11px] leading-5 font-bold text-red-800">تحقق من لوحة DHD قبل أي إعادة إرسال. لن يعيد النظام المحاولة تلقائياً لهذه الحالة.</p>
                )}
              </div>
            ) : (
              <p className="rounded-xl bg-zinc-50 p-3 text-xs leading-5 text-[#666]">
                {canSendShipment
                  ? "سيُرسل الطلب تلقائياً بعد التأكيد إذا كانت DHD مفعّلة. يمكنك الإرسال يدوياً عند الحاجة."
                  : "لا توجد شحنة محفوظة. أكّد الطلب أولاً ثم أرسله إلى شركة الشحن."}
              </p>
            )}

            {shipment?.status === "creating" && (
              <button
                type="button"
                onClick={() => void handleShipmentAction("send")}
                disabled={isShippingAction}
                className="w-full rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-900 transition hover:border-amber-500 disabled:opacity-50"
              >
                {isShippingAction ? "جاري التحقق..." : "تحديث حالة محاولة DHD (دون إعادة الإنشاء)"}
              </button>
            )}

            {shipment?.status === "review_required" && (
              <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3">
                <label htmlFor="dhd-manual-tracking" className="block text-xs font-bold text-red-900">إن وُجد الطرد في لوحة DHD، أرفق رقم التتبع الموجود</label>
                <input
                  id="dhd-manual-tracking"
                  value={manualTrackingNumber}
                  onChange={(event) => setManualTrackingNumber(event.target.value)}
                  maxLength={120}
                  dir="ltr"
                  placeholder="DHD tracking number"
                  className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-left font-mono text-xs outline-none focus:border-red-500"
                />
                <button
                  type="button"
                  onClick={() => void handleShipmentAction("attach-tracking", manualTrackingNumber)}
                  disabled={isShippingAction || !manualTrackingNumber.trim()}
                  className="w-full rounded-lg bg-[#111111] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  إرفاق الشحنة الموجودة وإعادة التحقق فقط
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const confirmed = window.confirm("هل راجعت حساب DHD وتأكدت من عدم وجود طرد لهذا الطلب؟ سيصبح إنشاء شحنة جديدة متاحاً بعد هذا التأكيد.");
                    if (confirmed) void handleShipmentAction("resolve-no-shipment");
                  }}
                  disabled={isShippingAction}
                  className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-bold text-red-900 disabled:opacity-50"
                >
                  تأكيد عدم وجود طرد في لوحة DHD
                </button>
              </div>
            )}

            {canSendShipment && (
              <button
                type="button"
                onClick={() => void handleShipmentAction("send")}
                disabled={isShippingAction}
                className="w-full rounded-xl bg-[#111111] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50"
              >
                {isShippingAction ? "جاري الإرسال..." : "إرسال الطلب إلى DHD"}
              </button>
            )}
            {canRetryCreate && (
              <button
                type="button"
                onClick={() => void handleShipmentAction("retry")}
                disabled={isShippingAction}
                className="w-full rounded-xl bg-[#111111] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50"
              >
                {isShippingAction ? "جاري إعادة المحاولة..." : "إعادة محاولة آمنة لإنشاء الشحنة"}
              </button>
            )}
            {validationCanRetry && (
              <button
                type="button"
                onClick={() => void handleShipmentAction("retry-validation")}
                disabled={isShippingAction}
                className="w-full rounded-xl bg-[#111111] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50"
              >
                {isShippingAction ? "جاري التحقق..." : "إعادة محاولة التحقق فقط"}
              </button>
            )}
            {canSyncShipment && (
              <button
                type="button"
                onClick={() => void handleShipmentAction("sync")}
                disabled={isShippingAction}
                className="w-full rounded-xl border border-[#d8d8d8] bg-white px-3 py-2.5 text-xs font-bold text-[#222] transition hover:border-black disabled:opacity-50"
              >
                {isShippingAction ? "جاري المزامنة..." : "مزامنة حالة التتبع من DHD"}
              </button>
            )}
            <p className="text-[10px] leading-4 text-[#888]">إن كانت نتيجة إنشاء الشحنة غير مؤكدة، لا تستخدم إعادة الإرسال قبل التحقق من لوحة الناقل. التحقق من التتبع لا ينشئ شحنة جديدة.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
