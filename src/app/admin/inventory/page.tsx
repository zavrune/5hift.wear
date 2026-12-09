import AdminInventoryManager from "@/components/AdminInventoryManager";

export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ lowStock?: string }>;
}) {
  const params = await searchParams;
  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-black text-[#111111]">إدارة المخزون</h1>
        <p className="text-sm text-[#858585]">عرض مخزون كل لون ومقاس وتحديث الكميات المحفوظة في قاعدة البيانات.</p>
      </header>
      <AdminInventoryManager initialLowStock={params.lowStock === "true"} />
    </section>
  );
}
