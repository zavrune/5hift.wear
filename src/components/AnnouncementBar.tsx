"use client";

import { useEffect, useState } from "react";
import { Truck, ShieldCheck, RefreshCw } from "lucide-react";

export default function AnnouncementBar() {
  const [text, setText] = useState("توصيل متوفر لجميع 58 ولاية جزائرية 🇩🇿 | الدفع عند الاستلام بعد معاينة طلبك");
  const [active, setActive] = useState(true);

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        if (data.settings) {
          if (data.settings.announcementBar) setText(data.settings.announcementBar);
          if (data.settings.announcementActive !== undefined) setActive(data.settings.announcementActive);
        }
      })
      .catch(() => {});
  }, []);

  if (!active) return null;

  return (
    <div className="bg-[#111111] text-white text-xs sm:text-sm py-2 px-4 transition-all border-b border-[#222]">
      <div className="max-w-7xl mx-auto flex items-center justify-between text-center gap-2">
        <div className="hidden md:flex items-center gap-1 text-[#858585] text-xs">
          <Truck className="w-3.5 h-3.5" />
          <span>شحن لكافة الولايات 58</span>
        </div>
        <p className="font-medium tracking-wide flex-1 text-center">
          {text}
        </p>
        <div className="hidden md:flex items-center gap-1 text-[#858585] text-xs">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>معاينة الطلب قبل الدفع</span>
        </div>
      </div>
    </div>
  );
}
