"use client";

import { MessageSquare, Phone } from "lucide-react";
import { useStoreContactSettings } from "@/hooks/useStoreContactSettings";
import { getTelephoneHref, getWhatsAppHref } from "@/lib/store-contact";

export default function PublicContactMethods() {
  const settings = useStoreContactSettings();
  const phoneHref = getTelephoneHref(settings?.phone);
  const whatsappHref = getWhatsAppHref(settings?.whatsappNumber);

  return (
    <>
      <div className="bg-white p-6 rounded-2xl border border-[#e5e5e5] shadow-xs text-center space-y-3">
        <div className="w-12 h-12 bg-[#f2f2f2] text-[#111111] rounded-full flex items-center justify-center mx-auto">
          <Phone className="w-5 h-5" />
        </div>
        <h2 className="text-base font-bold text-[#111111]">الاتصال الهاتفي</h2>
        <p className="text-xs text-[#858585]">متاح لتأكيد الطلبيات واستفسارات الزبائن</p>
        <div className="pt-2">
          {phoneHref && (
            <a
              href={phoneHref}
              className="text-base font-black font-mono text-[#111111] hover:underline block"
              dir="ltr"
            >
              {settings?.phone}
            </a>
          )}
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-[#e5e5e5] shadow-xs text-center space-y-3">
        <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
          <MessageSquare className="w-5 h-5" />
        </div>
        <h2 className="text-base font-bold text-[#111111]">تواصل عبر واتساب</h2>
        <p className="text-xs text-[#858585]">رد فوري لأسئلة المقاسات وتغيير العناوين</p>
        <div className="pt-2">
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>مراسلة عبر واتساب</span>
            </a>
          )}
        </div>
      </div>
    </>
  );
}
