import Link from "next/link";
import Header from "@/components/Header";
import AnnouncementBar from "@/components/AnnouncementBar";
import Footer from "@/components/Footer";
import {
  Phone,
  MessageSquare,
  MapPin,
  Clock,
  Truck,
  ShieldCheck,
  Mail,
} from "lucide-react";

export default function ContactPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f9f9f9]">
      <AnnouncementBar />
      <Header />

      <main className="flex-1 py-12 sm:py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <div className="text-center max-w-xl mx-auto mb-12 space-y-2">
            <span className="text-xs font-mono font-bold tracking-widest text-[#858585] uppercase">
              CUSTOMER SUPPORT
            </span>
            <h1 className="text-3xl sm:text-4xl font-black text-[#111111]">
              اتصل بفريق 5HIFT
            </h1>
            <p className="text-xs sm:text-sm text-[#858585]">
              نحن هنا للإجابة على استفساراتكم حول المقاسات، مواعيد الشحن للولايات، وتفاصيل الطلبيات.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            {/* Phone Support */}
            <div className="bg-white p-6 rounded-2xl border border-[#e5e5e5] shadow-xs text-center space-y-3">
              <div className="w-12 h-12 bg-[#f2f2f2] text-[#111111] rounded-full flex items-center justify-center mx-auto">
                <Phone className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-[#111111]">الاتصال الهاتفي</h2>
              <p className="text-xs text-[#858585]">متاح لتأكيد الطلبيات واستفسارات الزبائن</p>
              <div className="pt-2">
                <a
                  href="tel:0550881234"
                  className="text-base font-black font-mono text-[#111111] hover:underline block"
                >
                  0550 88 12 34
                </a>
                <a
                  href="tel:0770123456"
                  className="text-sm font-bold font-mono text-[#858585] hover:underline block mt-1"
                >
                  0770 12 34 56
                </a>
              </div>
            </div>

            {/* WhatsApp Support */}
            <div className="bg-white p-6 rounded-2xl border border-[#e5e5e5] shadow-xs text-center space-y-3">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-[#111111]">تواصل عبر واتساب</h2>
              <p className="text-xs text-[#858585]">رد فوري لأسئلة المقاسات وتغيير العناوين</p>
              <div className="pt-2">
                <a
                  href="https://wa.me/213550881234"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>مراسلة عبر واتساب</span>
                </a>
              </div>
            </div>

            {/* Operating Hours & HQ */}
            <div className="bg-white p-6 rounded-2xl border border-[#e5e5e5] shadow-xs text-center space-y-3">
              <div className="w-12 h-12 bg-[#f2f2f2] text-[#111111] rounded-full flex items-center justify-center mx-auto">
                <Clock className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-[#111111]">أوقات العمل والتوصيل</h2>
              <p className="text-xs text-[#858585]">خدمة الزبائن وشحن الطرود</p>
              <div className="text-xs font-medium text-[#111111] pt-1 space-y-1">
                <p>السبت - الخميس: 09:00 ص إلى 19:00 م</p>
                <p className="text-[#858585]">الجمعة: استراحة التوصيل</p>
              </div>
            </div>
          </div>

          {/* Algerian Shipping & Return Guarantee */}
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#e5e5e5] shadow-sm space-y-6">
            <h2 className="text-lg font-bold text-[#111111] border-b border-[#e5e5e5] pb-3">
              الأسئلة الشائعة حول التوصيل في الجزائر
            </h2>

            <div className="space-y-4 text-xs sm:text-sm text-[#555]">
              <div>
                <h3 className="font-bold text-[#111111] mb-1">
                  1. كم يستغرق وصول طلبيتي إلى ولايتي؟
                </h3>
                <p className="text-xs text-[#858585] leading-relaxed">
                  يستغرق التوصيل لولايات الشمال والوسط والشرق والغرب (مثل الجزائر، البليدة، وهران، قسنطينة، سطيف) من 24 إلى 48 ساعة فقط. ولايات الهضاب العليا والجنوب من 3 إلى 5 أيام كحد أقصى.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-[#111111] mb-1">
                  2. هل يمكنني معاينة الملابس وقياسها قبل الدفع؟
                </h3>
                <p className="text-xs text-[#858585] leading-relaxed">
                  نعم، بكل تأكيد! نحن نعتمد سياسة المعاينة قبل الدفع. يمكنك تفقد خامة القماش وجودة الخياطة قبل دفع المبلغ لعامل التوصيل.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-[#111111] mb-1">
                  3. ماذا أفعل إذا كان المقاس غير مناسب بعد الاستلام؟
                </h3>
                <p className="text-xs text-[#858585] leading-relaxed">
                  تواصل معنا عبر الهاتف أو الواتساب خلال 48 ساعة من استلام الطرد، وسنقوم فوراً بإرسال المقاس البديل المناسب لك.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
