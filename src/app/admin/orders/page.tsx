import AdminOrdersTable from "@/components/AdminOrdersTable";

export default function AdminOrdersPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-[#111111]">إدارة الطلبات</h1>
          <p className="text-xs sm:text-sm text-[#858585]">
            تتبع ومعالجة كافة طلبات زبائن 5HIFT، تأكيد وتحديث حالات الشحن، وتعديل الملاحظات.
          </p>
        </div>
      </div>

      <AdminOrdersTable />
    </div>
  );
}
