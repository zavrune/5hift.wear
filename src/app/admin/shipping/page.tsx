import AdminShippingCompaniesManager from "@/components/AdminShippingCompaniesManager";
import { getShippingCompanyAdminState } from "@/lib/shipping/shipment-service";

export default async function AdminShippingPage() {
  const company = await getShippingCompanyAdminState();
  const initialCompany = {
    ...company,
    lastConnectionTestAt: company.lastConnectionTestAt?.toISOString() ?? null,
  };

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-black text-[#111111]">شركات الشحن</h1>
        <p className="mt-1 text-sm text-[#858585]">إدارة اتصال الناقل وإرسال الطلبات المؤكدة ومزامنة أرقام التتبع.</p>
      </header>
      <AdminShippingCompaniesManager initialCompany={initialCompany} />
    </section>
  );
}
