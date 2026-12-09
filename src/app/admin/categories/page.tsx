import AdminCategoriesManager from "@/components/AdminCategoriesManager";

export default function AdminCategoriesPage() {
  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-black text-[#111111]">إدارة التصنيفات</h1>
        <p className="text-sm text-[#858585]">إنشاء التصنيفات وتعديلها وترتيبها في المتجر.</p>
      </header>
      <AdminCategoriesManager />
    </section>
  );
}
