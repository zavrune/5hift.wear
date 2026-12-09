import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/db";
import { orders, orderItems, productImages } from "@/db/schema";
import Header from "@/components/Header";
import AnnouncementBar from "@/components/AnnouncementBar";
import Footer from "@/components/Footer";
import {
  CheckCircle2,
  Package,
  Truck,
  Building,
  Phone,
  Printer,
  ArrowRight,
  MessageSquare,
  ShieldCheck,
  Calendar,
} from "lucide-react";
import { eq, sql } from "drizzle-orm";

export const revalidate = 0;

interface PageProps {
  params: Promise<{ orderNumber: string }>;
}

export default async function OrderConfirmationPage({ params }: PageProps) {
  const { orderNumber } = await params;

  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.orderNumber, orderNumber.toUpperCase()))
    .limit(1);

  if (!order) {
    notFound();
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id));

  return (
    <div className="min-h-screen flex flex-col bg-[#f9f9f9]">
      <AnnouncementBar />
      <Header />

      <main className="flex-1 py-12 sm:py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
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

            {/* Order Number Badge */}
            <div className="bg-[#111111] text-white p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3 text-right">
              <div>
                <span className="text-xs text-[#858585] block">رقم الطلب الخاص بك:</span>
                <span className="text-lg sm:text-xl font-black font-mono tracking-wider text-white">
                  {order.orderNumber}
                </span>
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
              {items.map((item) => (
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

            {/* Delivery & Customer Info Grid */}
            <div className="p-5 sm:p-6 bg-[#fafafa] border-t border-[#e5e5e5] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[#858585] block mb-1 font-semibold">معلومات التوصيل:</span>
                <p className="font-bold text-[#111111] text-sm">
                  {order.firstName} {order.lastName}
                </p>
                <p className="text-[#555] font-mono mt-0.5">{order.phone}</p>
                <p className="text-[#555] mt-1">
                  ولاية {order.wilayaName} • بلدية {order.commune}
                </p>
                {order.address && (
                  <p className="text-[#555] mt-0.5">العنوان: {order.address}</p>
                )}
              </div>

              <div>
                <span className="text-[#858585] block mb-1 font-semibold">نوع الشحن والدفع:</span>
                <p className="font-bold text-[#111111] flex items-center gap-1">
                  {order.deliveryMethod === "office" ? (
                    <>
                      <Building className="w-4 h-4 text-[#858585]" />
                      <span>توصيل للمكتب (Stop Desk)</span>
                    </>
                  ) : (
                    <>
                      <Truck className="w-4 h-4 text-[#858585]" />
                      <span>توصيل لباب المنزل</span>
                    </>
                  )}
                </p>
                <p className="text-emerald-700 font-bold mt-1 flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" />
                  <span>الدفع نقداً عند الاستلام (COD)</span>
                </p>
                {order.notes && (
                  <p className="text-[#858585] mt-1 italic">ملاحظة: "{order.notes}"</p>
                )}
              </div>
            </div>

            {/* Total Calculation */}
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
                <span className="text-base font-black text-[#111111]">
                  المبلغ الإجمالي المستحق عند الاستلام:
                </span>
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
              href={`/track-order?order=${order.orderNumber}&phone=${order.phone}`}
              className="w-full sm:w-auto px-6 py-3 bg-white border border-[#e5e5e5] text-[#111111] text-sm font-bold rounded-xl hover:border-black transition text-center"
            >
              تتبع مسار طلبيتك
            </Link>

            <a
              href={`https://wa.me/213550881234?text=${encodeURIComponent(
                `مرحباً 5HIFT، قمت بتسجيل الطلب رقم ${order.orderNumber} باسم ${order.firstName} ${order.lastName} وأود الاستفسار عنه.`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="w-full sm:w-auto px-6 py-3 bg-emerald-600 text-white text-sm font-bold rounded-xl hover:bg-emerald-700 transition text-center flex items-center justify-center gap-1.5"
            >
              <MessageSquare className="w-4 h-4" />
              <span>مراسلتنا عبر واتساب</span>
            </a>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
