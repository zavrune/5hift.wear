"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Save, Search } from "lucide-react";

type Wilaya = {
  code: number;
  nameAr: string;
  nameEn: string;
  homePrice: number | null;
  officePrice: number | null;
  isDeliveryActive: boolean;
  communes: string[];
};

export default function AdminDeliveryManager() {
  const [wilayas, setWilayas] = useState<Wilaya[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingCode, setSavingCode] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/delivery", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "تعذر تحميل الولايات وأسعارها");
        if (active) setWilayas(data.wilayas || []);
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "تعذر تحميل الولايات وأسعارها"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return query ? wilayas.filter((wilaya) => `${wilaya.code} ${wilaya.nameAr} ${wilaya.nameEn}`.toLocaleLowerCase().includes(query)) : wilayas;
  }, [search, wilayas]);
  const presentCodes = new Set(wilayas.map((item) => item.code));
  const missingCodes = Array.from({ length: 58 }, (_, index) => index + 1).filter((code) => !presentCodes.has(code));

  function updateWilaya(code: number, patch: Partial<Wilaya>) {
    setWilayas((current) => current.map((item) => item.code === code ? { ...item, ...patch } : item));
  }

  async function saveWilaya(wilaya: Wilaya) {
    if ((wilaya.homePrice !== null && (!Number.isInteger(wilaya.homePrice) || wilaya.homePrice < 0)) || (wilaya.officePrice !== null && (!Number.isInteger(wilaya.officePrice) || wilaya.officePrice < 0))) {
      setError("يجب أن تكون الأسعار أعداداً صحيحة غير سالبة، أو فارغة عند عدم توفر سعر مؤكد.");
      return;
    }
    setSavingCode(wilaya.code);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/delivery", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: wilaya.code, homePrice: wilaya.homePrice, officePrice: wilaya.officePrice, isDeliveryActive: wilaya.isDeliveryActive }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر حفظ أسعار الولاية");
      updateWilaya(wilaya.code, data.wilaya);
      setNotice(`تم حفظ أسعار ولاية ${wilaya.nameAr}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر حفظ أسعار الولاية");
    } finally {
      setSavingCode(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block w-full sm:max-w-md"><Search className="absolute right-3 top-3 h-4 w-4 text-[#858585]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث برقم أو اسم الولاية" className="w-full rounded-xl border border-[#e5e5e5] py-2.5 pl-3 pr-10 text-sm outline-none focus:border-black" /></label>
        <div className="text-sm font-bold">الولايات المسجلة في قاعدة البيانات: <span dir="ltr">{wilayas.length} / 58</span></div>
      </div>
      <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">الخانة الفارغة تعني أن السعر غير متاح أو غير مؤكد؛ تُحفظ كقيمة NULL ولا تسمح بإنشاء طلب بطريقة التوصيل هذه حتى يحدد المسؤول سعراً.</p>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
      {missingCodes.length > 0 && !loading && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">قاعدة البيانات لا تحتوي سجلات للولايات: {missingCodes.join("، ")} — لم تُعرض أسعار افتراضية. أضف السجلات إلى جدول wilayas لاستكمال الولايات الـ58.</p>}
      <div className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white">
        {loading ? <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#858585]"><Loader2 className="h-5 w-5 animate-spin" /> جاري تحميل أسعار التوصيل...</div> : filtered.length === 0 ? <p className="p-12 text-center text-sm text-[#858585]">لا توجد نتائج.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-right text-sm">
          <thead className="bg-[#fafafa] text-xs text-[#858585]"><tr><th className="p-4">الرمز</th><th className="p-4">الولاية</th><th className="p-4">توصيل للمنزل (د.ج)</th><th className="p-4">توصيل للمكتب (د.ج)</th><th className="p-4">الحالة</th><th className="p-4">الإجراء</th></tr></thead>
          <tbody className="divide-y divide-[#f0f0f0]">{filtered.map((wilaya) => <tr key={wilaya.code} className="hover:bg-[#fafafa]"><td className="p-4 font-mono font-bold">{String(wilaya.code).padStart(2, "0")}</td><td className="p-4 font-bold">{wilaya.nameAr}<span className="mt-0.5 block text-xs font-normal text-[#858585]">{wilaya.nameEn}</span></td><td className="p-4"><input type="number" min="0" step="1" value={wilaya.homePrice ?? ""} onChange={(event) => updateWilaya(wilaya.code, { homePrice: event.target.value === "" ? null : Number(event.target.value) })} aria-label={`سعر المنزل ${wilaya.nameAr}`} placeholder="غير متاح / غير مؤكد" className="w-40 rounded-lg border border-[#e5e5e5] px-3 py-2 outline-none focus:border-black" /></td><td className="p-4"><input type="number" min="0" step="1" value={wilaya.officePrice ?? ""} onChange={(event) => updateWilaya(wilaya.code, { officePrice: event.target.value === "" ? null : Number(event.target.value) })} aria-label={`سعر المكتب ${wilaya.nameAr}`} placeholder="غير متاح / غير مؤكد" className="w-40 rounded-lg border border-[#e5e5e5] px-3 py-2 outline-none focus:border-black" /></td><td className="p-4"><label className="flex items-center gap-2"><input type="checkbox" checked={wilaya.isDeliveryActive} onChange={(event) => updateWilaya(wilaya.code, { isDeliveryActive: event.target.checked })} className="h-4 w-4 accent-black" /><span>{wilaya.isDeliveryActive ? "نشط" : "متوقف"}</span></label></td><td className="p-4"><button onClick={() => void saveWilaya(wilaya)} disabled={savingCode === wilaya.code} className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{savingCode === wilaya.code ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}حفظ</button></td></tr>)}</tbody>
        </table></div>}
      </div>
    </div>
  );
}
