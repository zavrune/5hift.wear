import AdminCustomersList from "@/components/AdminCustomersList";

export default function AdminCustomersPage() {
  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-black text-[#111111]">الزبائن</h1>
        <p className="text-sm text-[#858585]">سجل الزبائن وملخص تعاملاتهم من قاعدة البيانات.</p>
      </header>
      <AdminCustomersList />
    </section>
  );
}
