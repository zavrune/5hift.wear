"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import AnnouncementBar from "@/components/AnnouncementBar";
import Footer from "@/components/Footer";
import StoreWhatsAppLink from "@/components/StoreWhatsAppLink";
import {
  AlertCircle,
  Building,
  Calendar,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Package,
  Search,
  ShieldCheck,
  Truck,
} from "lucide-react";

const ORDER_CONFIRMATION_STORAGE_KEY = "5hift.order-confirmation";

interface ConfirmationItem {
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

interface ConfirmationOrder {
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
  createdAt: string;
  updatedAt: string;
  items: ConfirmationItem[];
}

export default function OrderConfirmationClient({ orderNumber }: { orderNumber: string }) {
  const [order, setOrder] = useState<ConfirmationOrder | null>(null);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const automaticLookupStarted = useRef(false);

  const verifyOrder = useCallback(async (phoneValue: string) => {
    const cleanPhone = phoneValue.trim();
    if (!cleanPhone) {
      setError("يرجى إدخال رقم الهاتف المسجل مع الطلب");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ orderNumber, phone: cleanPhone }),
      });
      const data = await response.json();
      if (!response.ok || !data.order) {
        throw new Error(data.error || "تعذر التحقق من الطلب. راجع الرقم وحاول مجدداً.");
      }
      if (String(data.order.orderNumber).toUpperCase() !== orderNumber.toUpperCase()) {
        throw new Error("تعذر التحقق من الطلب. راجع الرقم وحاول مجدداً.");
      }

      setOrder(data.order as ConfirmationOrder);
      setPhone("");
      setError(null);
      try {
        window.sessionStorage.removeItem(ORDER_CONFIRMATION_STORAGE_KEY);
      } catch {
        // Storage is optional; the order remains verified for this page view.
      }
    } catch (verificationError) {
      setError(verificationError instanceof Error
        ? verificationError.message
        : "حدث خطأ أثناء التحقق من الطلب");
    } finally {
      setLoading(false);
    }
  }, [orderNumber]);

  useEffect(() => {
    if (automaticLookupStarted.current) return;
    automaticLookupStarted.current = true;

    try {
      const storedValue = window.sessionStorage.getItem(ORDER_CONFIRMATION_STORAGE_KEY);
      if (storedValue) {
        const saved = JSON.parse(storedValue) as {
          orderNumber?: unknown;
          phone?: unknown;
          expiresAt?: unknown;
        };
        if (
          typeof saved.orderNumber === "string"
          && saved.orderNumber.toUpperCase() === orderNumber.toUpperCase()
          && typeof saved.phone === "string"
          && saved.phone.length > 0
          && typeof saved.expiresAt === "number"
          && saved.expiresAt > Date.now()
        ) {
          queueMicrotask(() => { void verifyOrder(saved.phone as string); });
          return;
        }
        window.sessionStorage.removeItem(ORDER_CONFIRMATION_STORAGE_KEY);
      }
    } catch {
      // If session storage is unavailable, the customer can enter the phone below.
    }

  }, [orderNumber, verifyOrder]);

  const handleVerify = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void verifyOrder(phone);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f9f9f9]">
      <AnnouncementBar />
      <Header />

      <main className="flex-1 py-12 sm:py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          {!order ? (
            <div className="bg-white rounded-2xl p-6 sm:p-10 border border-[#e5e5e5] shadow-lg">
              <div className="text-center space-y-3 mb-7">
                <div className="w-16 h-16 bg-[#f2f2f2] text-[#111111] rounded-full flex items-center justify-center mx-auto">
                  {loading ? <Loader2 className="w-8 h-8 animate-spin" /> : <ShieldCheck className="w-8 h-8" />}
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">
                  {loading ? "جاري التحقق من طلبك..." : "تحقق من طلبك"}
                </h1>
                <p className="text-sm text-[#858585] max-w-lg mx-auto">
                  أدخل رقم الهاتف الذي سجلت به الطلب مع رقم الطلب للتحقق من التفاصيل بأمان.
                </p>
              </div>

              <div className="bg-[#111111] text-white p-4 rounded-xl text-center mb-6">
                <span className="text-xs text-[#858585] block">رقم الطلب:</span>
                <span className="text-lg sm:text-xl font-black font-mono tracking-wider">{orderNumber}</span>
              </div>

              <form onSubmit={handleVerify} className="space-y-4">
                <div>
                  <label htmlFor="confirmation-phone" className="block text-xs font-bold text-[#111111] mb-1">
                    رقم الهاتف المسجل (إلزامي)
                  </label>
                  <input
                    id="confirmation-phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="05 / 06 / 07 XX XX XX XX"
                    className="w-full px-3.5 py-3 rounded-lg border border-[#e5e5e5] text-sm font-mono focus:border-[#111111] focus:ring-1 focus:ring-[#111111] outline-none text-right"
                  />
                </div>

                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs flex items-center gap-2" role="alert">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-[#111111] hover:bg-black text-white text-sm font-bold rounded-xl transition flex items-center justify-center gap-2 shadow disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <span>عرض تفاصيل الطلب</span>
                </button>
              </form>

              <div className="text-center mt-5">
                <Link href={`/track-order?order=${encodeURIComponent(orderNumber)}`} className="text-xs text-[#555] hover:text-black underline">
                  الانتقال إلى صفحة تتبع الطلب
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Success Banner */}
              <div className="bg-white rounded-2xl p-6 sm:p-10 border border-[#e5e5e5] shadow-lg text-center space-y-4 mb-8">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-10 h-10" />
                </div>

                <div className="space-y-1">
                  <span className="text-xs font-mono font-bold tracking-widest text-emerald-700 uppercase bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                    طلبك مؤكد وبانتظار الاتصال
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-black text-[#111111] pt-2">
                    شكراً لك يا {order.firstName}! تم تسجيل طلبك بنجاح.
                  </h1>
                  <p className="text-sm text-[#858585] max-w-md mx-auto">
                    لقد استلمنا تفاصيل طلبيتك بنجاح. سيتصل بك موظف خدمة زبائن <strong>5HIFT</strong> على الرقم ({order.phone}) لتأكيد المقاس وموعد الشحن.
                  </p>
                </div>

                <div className="bg-[#111111] text-white p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3 text-right">
                  <div>
                    <span className="text-xs text-[#858585] block">رقم الطلب الخاص بك:</span>
                    <span className="text-lg sm:text-xl font-black font-mono tracking-wider text-white">{order.orderNumber}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#858585]">
                    <Calendar className="w-4 h-4" />
                    <span>
                      {new Date(order.createdAt).toLocaleDateString("ar-DZ", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Receipt Breakdown Card */}
              <div className="bg-white rounded-2xl border border-[#e5e5e5] shadow-sm overflow-hidden mb-8">
                <div className="p-5 sm:p-6 border-b border-[#e5e5e5] bg-[#fafafa]">
                  <h2 className="text-base font-bold text-[#111111] flex items-center gap-2">
                    <Package className="w-5 h-5 text-[#858585]" />
                    <span>تفاصيل القطع المطلوبة:</span>
                  </h2>
                </div>

                <div className="divide-y divide-[#f2f2f2] p-5 sm:p-6">
                  {order.items.map((item) => (
                    <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-[#111111]">{item.productNameAr}</h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#858585] mt-1">
                          {item.colorName && (
                            <span className="flex items-center gap-1">
                              <span
                                className="w-2.5 h-2.5 rounded-full inline-block border border-black/20"
                                style={{ backgroundColor: item.colorHex || "#111" }}
                              />
                              <span>{item.colorName}</span>
                            </span>
                          )}
                          {item.size && <span>• المقاس: {item.size}</span>}
                          <span>• الكمية: {item.quantity}</span>
                        </div>
                      </div>
                      <div className="text-left font-black text-sm text-[#111111]">
                        {item.totalPrice.toLocaleString()} د.ج
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-5 sm:p-6 bg-[#fafafa] border-t border-[#e5e5e5] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[#858585] block mb-1 font-semibold">معلومات التوصيل:</span>
                    <p className="font-bold text-[#111111] text-sm">{order.firstName} {order.lastName}</p>
                    <p className="text-[#555] font-mono mt-0.5">{order.phone}</p>
                    <p className="text-[#555] mt-1">ولاية {order.wilayaName} • بلدية {order.commune}</p>
                    {order.address && <p className="text-[#555] mt-0.5">العنوان: {order.address}</p>}
                  </div>

                  <div>
                    <span className="text-[#858585] block mb-1 font-semibold">نوع الشحن والدفع:</span>
                    <p className="font-bold text-[#111111] flex items-center gap-1">
                      {order.deliveryMethod === "office" ? (
                        <><Building className="w-4 h-4 text-[#858585]" /><span>توصيل للمكتب (Stop Desk)</span></>
                      ) : (
                        <><Truck className="w-4 h-4 text-[#858585]" /><span>توصيل لباب المنزل</span></>
                      )}
                    </p>
                    <p className="text-emerald-700 font-bold mt-1 flex items-center gap-1">
                      <ShieldCheck className="w-4 h-4" />
                      <span>الدفع نقداً عند الاستلام (COD)</span>
                    </p>
                    {order.notes && <p className="text-[#858585] mt-1 italic">ملاحظة: «{order.notes}»</p>}
                  </div>
                </div>

                <div className="p-5 sm:p-6 border-t border-[#e5e5e5] space-y-2 text-sm">
                  <div className="flex justify-between text-[#858585]">
                    <span>المجموع الجزئي:</span>
                    <span className="font-bold text-[#111111]">{order.subtotal.toLocaleString()} د.ج</span>
                  </div>
                  <div className="flex justify-between text-[#858585]">
                    <span>سعر التوصيل:</span>
                    <span className="font-bold text-[#111111]">{order.deliveryPrice.toLocaleString()} د.ج</span>
                  </div>
                  <div className="pt-3 border-t border-[#e5e5e5] flex justify-between items-baseline">
                    <span className="text-base font-black text-[#111111]">المبلغ الإجمالي المستحق عند الاستلام:</span>
                    <span className="text-2xl font-black text-[#111111]">
                      {order.totalPrice.toLocaleString()} <span className="text-sm font-bold">د.ج</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Action CTAs */}
              <div className="flex flex-col sm:flex-row items-center gap-3 justify-center">
                <Link
                  href="/"
                  className="w-full sm:w-auto px-6 py-3 bg-[#111111] text-white text-sm font-bold rounded-xl hover:bg-black transition text-center shadow"
                >
                  متابعة التسوق في 5HIFT
                </Link>

                <Link
                  href={`/track-order?order=${encodeURIComponent(order.orderNumber)}`}
                  className="w-full sm:w-auto px-6 py-3 bg-white border border-[#e5e5e5] text-[#111111] text-sm font-bold rounded-xl hover:border-black transition text-center"
                >
                  تتبع مسار طلبيتك
                </Link>

                <StoreWhatsAppLink
                  message={`مرحباً 5HIFT، قمت بتسجيل الطلب رقم ${order.orderNumber} باسم ${order.firstName} ${order.lastName} وأود الاستفسار عنه.`}
                  className="w-full sm:w-auto px-6 py-3 bg-emerald-600 text-white text-sm font-bold rounded-xl hover:bg-emerald-700 transition text-center flex items-center justify-center gap-1.5"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>مراسلتنا عبر واتساب</span>
                </StoreWhatsAppLink>
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
