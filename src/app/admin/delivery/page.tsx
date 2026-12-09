import AdminDeliveryManager from "@/components/AdminDeliveryManager";

export default function AdminDeliveryPage() {
  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-black text-[#111111]">أسعار التوصيل</h1>
        <p className="text-sm text-[#858585]">إدارة أسعار المنزل والمكتب وحالة التوصيل من سجلات الولايات المخزنة في Neon.</p>
      </header>
      <AdminDeliveryManager />
    </section>
  );
}
