import AdminStoreSettings from "@/components/AdminStoreSettings";

export default function AdminSettingsPage() {
  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-black text-[#111111]">إعدادات المتجر</h1>
        <p className="text-sm text-[#858585]">تعديل معلومات المتجر والإعلان والشريط الترويجي المحفوظة في قاعدة البيانات.</p>
      </header>
      <AdminStoreSettings />
    </section>
  );
}
