"use client";

import { useState, useEffect, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import AnnouncementBar from "@/components/AnnouncementBar";
import Footer from "@/components/Footer";
import { useStoreContactSettings } from "@/hooks/useStoreContactSettings";
import { getWhatsAppHref } from "@/lib/store-contact";
import {
  PackageCheck,
  Search,
  Loader2,
  CheckCircle2,
  Clock,
  Truck,
  Building,
  Package,
  AlertCircle,
  Phone,
  MessageSquare,
} from "lucide-react";

import { Suspense } from "react";

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const initialOrder = searchParams.get("order") || "";
  const initialPhone = searchParams.get("phone") || "";
  const storeContact = useStoreContactSettings();

  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [phone, setPhone] = useState(initialPhone);
  const [isLoading, setIsLoading] = useState(false);
  const [orderData, setOrderData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchTracking = async (ord: string, ph: string) => {
    if (!ord.trim() || !ph.trim()) {
      setError("يرجى إدخال رقم الطلب ورقم الهاتف المسجل معاً");
      return;
    }

    setIsLoading(true);
    setError(null);
    setOrderData(null);

    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: ord.trim(),
          phone: ph.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "تعذر العثور على الطلب");
      }
      setOrderData(data.order);
    } catch (err: any) {
      setError(err.message || "حدث خطأ أثناء البحث عن الطلب");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrder && initialPhone) {
      queueMicrotask(() => { void fetchTracking(initialOrder, initialPhone); });
    }
  }, [initialOrder, initialPhone]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTracking(orderNumber, phone);
  };

  const getStatusStep = (status: string) => {
    switch (status) {
      case "pending":
        return 1;
      case "confirmed":
        return 2;
      case "preparing":
        return 3;
      case "shipped":
        return 4;
      case "delivered":
        return 5;
      case "cancelled":
        return -1;
      default:
        return 1;
    }
  };

  const currentStep = orderData ? getStatusStep(orderData.status) : 0;
  const supportWhatsAppHref = orderData
    ? getWhatsAppHref(
        storeContact?.whatsappNumber,
        `مرحباً 5HIFT، أود الاستفسار عن طلبيتي رقم ${orderData.orderNumber}`,
      )
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f9f9f9]">
      <AnnouncementBar />
      <Header />

      <main className="flex-1 py-12 sm:py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          {/* Page Heading */}
          <div className="text-center space-y-2 mb-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111111] text-white text-xs font-bold">
              <PackageCheck className="w-3.5 h-3.5" />
              <span>تتبع شحنتك لحظة بلحظة</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-[#111111]">
              تتبع مسار طلبك في 5HIFT
            </h1>
            <p className="text-xs sm:text-sm text-[#858585] max-w-md mx-auto">
              أدخل رقم الطلب ورقم الهاتف المسجل معاً للتحقق من ملكية الطلب والاطلاع على حالته الحالية.
            </p>
          </div>

          {/* Search Form Card */}
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#e5e5e5] shadow-sm mb-8">
            <form onSubmit={handleSearch} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    رقم الطلب (إلزامي):
                  </label>
                  <input
                    type="text"
                    required
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="مثال: 5HIFT-... (من رسالة التأكيد)"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] text-sm font-mono uppercase focus:border-[#111111] focus:ring-1 focus:ring-[#111111] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    رقم الهاتف المسجل (إلزامي):
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05 / 06 / 07 XX XX XX XX"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] text-sm font-mono focus:border-[#111111] focus:ring-1 focus:ring-[#111111] outline-none text-right"
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-[#111111] hover:bg-black text-white text-sm font-bold rounded-xl transition flex items-center justify-center gap-2 shadow"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري البحث عن الشحنة...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>البحث عن الطلب</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Tracking Result */}
          {orderData && (
            <div className="bg-white rounded-2xl border border-[#e5e5e5] shadow-lg overflow-hidden animate-fade-in">
              <div className="p-6 border-b border-[#e5e5e5] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-[#fafafa]">
                <div>
                  <span className="text-xs text-[#858585] block font-mono">
                    طلب الزبون: {orderData.firstName} {orderData.lastName}
                  </span>
                  <h2 className="text-lg font-black text-[#111111] font-mono">
                    {orderData.orderNumber}
                  </h2>
                </div>
                <div className="text-left">
                  <span className="text-xs text-[#858585] block">ولاية التوصيل:</span>
                  <span className="text-sm font-bold text-[#111111]">
                    {orderData.wilayaName} ({orderData.commune})
                  </span>
                </div>
              </div>

              {/* Status Stepper */}
              <div className="p-6 sm:p-8 border-b border-[#e5e5e5]">
                {currentStep === -1 ? (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-center">
                    <span className="text-red-700 font-bold block text-base">تم إلغاء هذا الطلب</span>
                    <p className="text-xs text-red-600 mt-1">
                      تم إلغاء الطلب. يرجى التواصل مع خدمة العملاء إذا كان لديك أي استفسار.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="relative">
                      {/* Stepper Line */}
                      <div className="hidden sm:block absolute top-5 right-6 left-6 h-1 bg-[#e5e5e5] z-0">
                        <div
                          className="h-full bg-[#111111] transition-all duration-500"
                          style={{
                            width: `${((currentStep - 1) / 4) * 100}%`,
                          }}
                        />
                      </div>

                      {/* Stepper Points */}
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 relative z-10">
                        {[
                          { num: 1, label: "تم استلام الطلب", desc: "بانتظار الاتصال" },
                          { num: 2, label: "تم التأكيد", desc: "تم تأكيد المقاس" },
                          { num: 3, label: "قيد التجهيز", desc: "تغليف الطرد" },
                          { num: 4, label: "تم الشحن", desc: "مع شركة التوصيل" },
                          { num: 5, label: "تم التوصيل", desc: "استلمت بنجاح" },
                        ].map((step) => {
                          const isDone = currentStep >= step.num;
                          const isCurrent = currentStep === step.num;
                          return (
                            <div
                              key={step.num}
                              className="flex sm:flex-col items-center gap-3 sm:gap-2 text-right sm:text-center"
                            >
                              <div
                                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                                  isDone
                                    ? "bg-[#111111] text-white ring-4 ring-zinc-200"
                                    : "bg-white border-2 border-[#e5e5e5] text-[#858585]"
                                }`}
                              >
                                {isDone ? <CheckCircle2 className="w-5 h-5" /> : step.num}
                              </div>
                              <div>
                                <span
                                  className={`text-xs block font-bold ${
                                    isCurrent ? "text-[#111111] underline" : isDone ? "text-[#111111]" : "text-[#858585]"
                                  }`}
                                >
                                  {step.label}
                                </span>
                                <span className="text-[10px] text-[#858585] block">
                                  {step.desc}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Order Items Info */}
              <div className="p-6 bg-[#fafafa] space-y-3">
                <h3 className="text-xs font-bold text-[#858585] uppercase tracking-wider">
                  محتويات الطلب:
                </h3>
                {orderData.items?.map((it: any) => (
                  <div key={it.id} className="flex justify-between items-center text-xs">
                    <span className="font-bold text-[#111111]">
                      {it.productNameAr} ({it.size || "M"} - {it.colorName || "لون افتراضي"}) × {it.quantity}
                    </span>
                    <span className="font-black text-[#111111]">{it.totalPrice.toLocaleString()} د.ج</span>
                  </div>
                ))}

                <div className="pt-3 border-t border-[#e5e5e5] flex justify-between items-baseline text-sm">
                  <span className="font-bold text-[#111111]">المبلغ الإجمالي عند الاستلام:</span>
                  <span className="text-lg font-black text-[#111111]">
                    {orderData.totalPrice.toLocaleString()} د.ج
                  </span>
                </div>
              </div>

              {/* Help & WhatsApp */}
              <div className="p-4 bg-zinc-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-[#555]">هل ترغب في تعديل موعد الاستلام أو المقاس؟</span>
                {supportWhatsAppHref && (
                  <a
                    href={supportWhatsAppHref}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg font-bold flex items-center gap-1.5 hover:bg-emerald-700 transition"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>تواصل عبر واتساب</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f9f9f9] flex items-center justify-center p-8 text-center text-sm">جاري تحميل صفحة التتبع...</div>}>
      <TrackOrderContent />
    </Suspense>
  );
}
