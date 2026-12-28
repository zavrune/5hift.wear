"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Save, ShieldCheck, Truck, Wifi } from "lucide-react";

type ShippingCompany = {
  provider: string;
  name: string;
  enabled: boolean;
  tokenConfigured: boolean;
  encryptionConfigured: boolean;
  apiContractVerified: boolean;
  lastConnectionTestAt: string | null;
  lastConnectionTestOk: boolean | null;
};

type Notice = { text: string; type: "success" | "error" | "info" };

export default function AdminShippingCompaniesManager({ initialCompany }: { initialCompany: ShippingCompany }) {
  const [company, setCompany] = useState(initialCompany);
  const [enabled, setEnabled] = useState(initialCompany.enabled && initialCompany.apiContractVerified);
  const [token, setToken] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const refreshCompany = async () => {
    try {
      const response = await fetch("/api/shipping/companies", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تحديث إعدادات الشحن");
      setCompany(data.company);
      setEnabled(data.company.enabled && data.company.apiContractVerified);
    } catch {
      setNotice({ text: "تعذر تحديث نتيجة اختبار الاتصال.", type: "error" });
    }
  };

  const save = async () => {
    if (!company) return;
    setIsSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/shipping/companies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: company.provider,
          enabled,
          ...(token.trim() ? { token: token.trim() } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر حفظ إعدادات الشحن");
      setCompany(data.company);
      setEnabled(data.company.enabled && data.company.apiContractVerified);
      setToken("");
      setNotice({ text: "تم حفظ إعدادات DHD EcoTrack بأمان.", type: "success" });
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : "تعذر حفظ إعدادات الشحن",
        type: "error",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const testConnection = async () => {
    if (!company) return;
    setIsTesting(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/shipping/companies/${company.provider}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "فشل اختبار الاتصال");
      setNotice({
        text: `نجح الاتصال بـ DHD. الولايات المتاحة في حساب الناقل: ${data.wilayaCount}.`,
        type: "success",
      });
      await refreshCompany();
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : "فشل اختبار الاتصال",
        type: "error",
      });
      await refreshCompany();
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="space-y-5">
      {!company.apiContractVerified && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950" role="alert">
          <strong className="mb-1 block">التكامل غير جاهز للتفعيل</strong>
          لم تتم مراجعة المصادقة والمسارات والحقول والحالات على وثائق DHD الرسمية أو حساب اختبار غير إنتاجي. لذلك قُفل تفعيل DHD واختبار الاتصال والطلبات الصادرة. لن يُرسل هذا التطبيق أي طلب إلى DHD حتى يُراجع العقد الرسمي وتُحدّث اختبارات المهايئ.
        </div>
      )}
      {notice && (
        <div className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${
          notice.type === "success"
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-blue-200 bg-blue-50 text-blue-800"
        }`} role="status">
          {notice.type === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {company && (
        <section className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white shadow-xs">
          <div className="flex flex-col gap-4 border-b border-[#ededed] bg-[#fafafa] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#111111] text-white">
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-[#111111]">DHD EcoTrack</h2>
                <p className="text-xs text-[#777]">اتصال خادمي آمن بمنصة Ecotrack الخاصة بـ DHD الجزائر</p>
              </div>
            </div>
            <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${enabled ? "bg-emerald-100 text-emerald-800" : "bg-zinc-200 text-zinc-700"}`}>
              {enabled ? "مفعّل للشحنات الجديدة" : "متوقف"}
            </span>
          </div>

          <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(270px,0.8fr)]">
            <div className="space-y-5">
              <div>
                <label htmlFor="dhd-api-token" className="mb-2 block text-sm font-bold text-[#222]">رمز API</label>
                <input
                  id="dhd-api-token"
                  type="password"
                  autoComplete="new-password"
                  disabled={!company.apiContractVerified}
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder={company.tokenConfigured ? "اتركه فارغاً للاحتفاظ بالرمز المحفوظ" : "أدخل رمز API الصادر من DHD"}
                  maxLength={4096}
                  dir="ltr"
                  className="w-full rounded-xl border border-[#dedede] bg-white px-3 py-3 text-left font-mono text-sm outline-none focus:border-black disabled:cursor-not-allowed disabled:bg-zinc-100"
                />
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#777]">
                  <span>الحالة:</span>
                  {company.tokenConfigured ? (
                    <span className="font-mono font-bold tracking-widest text-[#222]" aria-label="رمز محفوظ ومخفي">••••••••••••••••</span>
                  ) : <span className="font-semibold text-amber-700">لم يُحفظ رمز بعد</span>}
                  <span>لا يُعاد الرمز إلى المتصفح بعد الحفظ.</span>
                </div>
              </div>

              <label className={`flex items-start gap-3 rounded-xl border border-[#e5e5e5] p-4 ${
                company.apiContractVerified ? "cursor-pointer" : "cursor-not-allowed opacity-70"
              }`}>
                <input
                  type="checkbox"
                  checked={enabled}
                  disabled={!company.apiContractVerified}
                  onChange={(event) => setEnabled(event.target.checked)}
                  className="mt-1 h-4 w-4 accent-black disabled:cursor-not-allowed"
                />
                <span>
                  <span className="block text-sm font-bold text-[#222]">تفعيل DHD للشحنات الجديدة</span>
                  <span className="mt-1 block text-xs leading-5 text-[#777]">عند تأكيد الطلب في لوحة الإدارة، تُنشأ شحنة واحدة ثم تُرسل لعملية التحقق لدى DHD. لا يؤثر الإيقاف على الشحنات المحفوظة أو مزامنتها.</span>
                </span>
              </label>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void save()}
                  disabled={isSaving || isTesting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 py-3 text-sm font-bold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  حفظ الإعدادات
                </button>
                <button
                  type="button"
                  onClick={() => void testConnection()}
                  disabled={!company.apiContractVerified || !company.tokenConfigured || !company.encryptionConfigured || isSaving || isTesting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#d8d8d8] bg-white px-4 py-3 text-sm font-bold text-[#222] transition hover:border-black disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isTesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wifi className="h-4 w-4" />}
                  اختبار الاتصال
                </button>
              </div>
            </div>

            <aside className="space-y-3">
              {!company.encryptionConfigured && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">
                  <strong className="mb-1 flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4" /> التشفير غير مهيأ</strong>
                  أضف <code className="font-mono">SHIPPING_CREDENTIALS_ENCRYPTION_KEY</code> إلى بيئة Preview كمفتاح Base64 عشوائي بطول 32 بايت، ثم أعد تحميل الصفحة. لا تستخدم مفتاح Production في Preview.
                </div>
              )}
              <div className="rounded-xl border border-[#e5e5e5] bg-[#fafafa] p-4 text-xs leading-5 text-[#555]">
                <strong className="mb-1 block text-sm text-[#222]">الحماية والتشغيل</strong>
                <ul className="list-disc space-y-1 pr-4">
                  <li>الرمز مشفر على الخادم بـ AES-256-GCM ولا يصل إلى كود المتصفح.</li>
                  <li>اختبار الاتصال يقرأ الولايات فقط؛ لا ينشئ أي طرد.</li>
                  <li>إن تعذر تحديد نتيجة طلب إنشاء الشحنة، يتوقف الإرسال التلقائي حتى تتم مراجعة لوحة DHD لتجنب التكرار.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-[#e5e5e5] p-4 text-xs text-[#666]">
                <div className="font-bold text-[#222]">آخر اختبار اتصال</div>
                {company.lastConnectionTestAt ? (
                  <div className="mt-1">
                    <span className={company.lastConnectionTestOk ? "font-bold text-emerald-700" : "font-bold text-red-700"}>
                      {company.lastConnectionTestOk ? "ناجح" : "فاشل"}
                    </span>
                    <span className="mr-2">{new Date(company.lastConnectionTestAt).toLocaleString("ar-DZ")}</span>
                  </div>
                ) : <div className="mt-1">لم يُختبر بعد</div>}
              </div>
            </aside>
          </div>
        </section>
      )}
    </div>
  );
}
