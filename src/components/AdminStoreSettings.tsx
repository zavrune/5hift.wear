"use client";

import { FormEvent, useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";

type StoreSettings = {
  storeName: string;
  tagline: string;
  phone: string;
  whatsappNumber: string;
  instagramUrl: string;
  announcementBar: string;
  announcementActive: boolean;
  heroHeadline: string;
  heroSubheadline: string;
  currency: string;
};

const initialSettings: StoreSettings = {
  storeName: "", tagline: "", phone: "", whatsappNumber: "", instagramUrl: "",
  announcementBar: "", announcementActive: true, heroHeadline: "", heroSubheadline: "", currency: "",
};
const inputClass = "mt-1 w-full rounded-xl border border-[#e5e5e5] px-3 py-2.5 text-sm outline-none focus:border-black";

export default function AdminStoreSettings() {
  const [settings, setSettings] = useState<StoreSettings>(initialSettings);
  const [persisted, setPersisted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/settings", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "تعذر تحميل الإعدادات");
        if (active) {
          setSettings({ ...initialSettings, ...data.settings });
          setPersisted(Boolean(data.persisted));
        }
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "تعذر تحميل الإعدادات"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function update<K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر حفظ الإعدادات");
      setSettings({ ...initialSettings, ...data.settings });
      setPersisted(true);
      setNotice("تم حفظ إعدادات المتجر في قاعدة البيانات.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر حفظ الإعدادات");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#e5e5e5] bg-white p-12 text-sm text-[#858585]"><Loader2 className="h-5 w-5 animate-spin" /> جاري تحميل إعدادات قاعدة البيانات...</div>;

  return (
    <form onSubmit={save} className="space-y-5">
      {!persisted && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">لا يوجد سجل إعدادات محفوظ حالياً. القيم الظاهرة هنا قيم تهيئة أولية؛ عند الحفظ سيتم إنشاء سجل المتجر في قاعدة البيانات.</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-[#e5e5e5] bg-white p-5">
          <h2 className="font-black">بيانات المتجر</h2>
          <label className="block text-sm font-semibold">اسم المتجر<input required maxLength={100} value={settings.storeName} onChange={(event) => update("storeName", event.target.value)} className={inputClass} /></label>
          <label className="block text-sm font-semibold">الشعار النصي<input maxLength={200} value={settings.tagline} onChange={(event) => update("tagline", event.target.value)} className={inputClass} /></label>
          <label className="block text-sm font-semibold">رقم الهاتف<input maxLength={50} dir="ltr" value={settings.phone} onChange={(event) => update("phone", event.target.value)} className={inputClass} /></label>
          <label className="block text-sm font-semibold">رقم واتساب<input maxLength={50} dir="ltr" value={settings.whatsappNumber} onChange={(event) => update("whatsappNumber", event.target.value)} className={inputClass} /></label>
          <label className="block text-sm font-semibold">رابط إنستغرام<input type="url" maxLength={200} dir="ltr" value={settings.instagramUrl} onChange={(event) => update("instagramUrl", event.target.value)} className={inputClass} /></label>
          <label className="block text-sm font-semibold">رمز العملة<input maxLength={20} value={settings.currency} onChange={(event) => update("currency", event.target.value)} className={inputClass} /></label>
        </section>
        <section className="space-y-4 rounded-2xl border border-[#e5e5e5] bg-white p-5">
          <h2 className="font-black">واجهة المتجر</h2>
          <label className="block text-sm font-semibold">عنوان الواجهة<textarea required rows={2} value={settings.heroHeadline} onChange={(event) => update("heroHeadline", event.target.value)} className={inputClass} /></label>
          <label className="block text-sm font-semibold">الوصف التعريفي<textarea rows={4} value={settings.heroSubheadline} onChange={(event) => update("heroSubheadline", event.target.value)} className={inputClass} /></label>
          <label className="block text-sm font-semibold">نص شريط الإعلان<textarea rows={3} value={settings.announcementBar} onChange={(event) => update("announcementBar", event.target.value)} className={inputClass} /></label>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={settings.announcementActive} onChange={(event) => update("announcementActive", event.target.checked)} className="h-4 w-4 accent-black" />عرض شريط الإعلان</label>
        </section>
      </div>
      <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}حفظ الإعدادات</button>
    </form>
  );
}
