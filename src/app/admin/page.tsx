import Link from "next/link";
import { db } from "@/db";
import { orders, products, productVariants, customers, wilayas } from "@/db/schema";
import {
  ShoppingBag,
  Clock,
  CheckCircle2,
  Truck,
  Check,
  XCircle,
  Coins,
  Boxes,
  Plus,
  ArrowLeft,
  AlertTriangle,
  Building,
} from "lucide-react";
import { count, desc, eq, ne, sql } from "drizzle-orm";
import { getAdminSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export const revalidate = 0;

export default async function AdminOverviewPage() {
  if (!(await getAdminSession())) redirect("/admin/login");

  // Statistics
  const [totalOrdersRes] = await db.select({ val: count() }).from(orders);
  const [pendingRes] = await db.select({ val: count() }).from(orders).where(eq(orders.status, "pending"));
  const [confirmedRes] = await db.select({ val: count() }).from(orders).where(eq(orders.status, "confirmed"));
  const [preparingRes] = await db.select({ val: count() }).from(orders).where(eq(orders.status, "preparing"));
  const [shippedRes] = await db.select({ val: count() }).from(orders).where(eq(orders.status, "shipped"));
  const [deliveredRes] = await db.select({ val: count() }).from(orders).where(eq(orders.status, "delivered"));
  const [cancelledRes] = await db.select({ val: count() }).from(orders).where(eq(orders.status, "cancelled"));

  // Total Sales (excluding cancelled)
  const [salesRes] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${orders.totalPrice}), 0)::int`,
    })
    .from(orders)
    .where(ne(orders.status, "cancelled"));

  // Low stock count (<= 5)
  const [lowStockRes] = await db
    .select({ val: count() })
    .from(productVariants)
    .where(sql`${productVariants.stock} <= 5`);

  // Recent 6 orders
  const recentOrders = await db
    .select()
    .from(orders)
    .orderBy(desc(orders.createdAt))
    .limit(6);

  // Top wilayas by order volume
  const topWilayas = await db
    .select({
      wilayaName: orders.wilayaName,
      ordersCount: count(),
      totalSpent: sql<number>`COALESCE(SUM(${orders.totalPrice}), 0)::int`,
    })
    .from(orders)
    .where(ne(orders.status, "cancelled"))
    .groupBy(orders.wilayaName)
    .orderBy(desc(count()))
    .limit(5);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">قيد الانتظار</span>;
      case "confirmed":
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">تم التأكيد</span>;
      case "preparing":
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800">قيد التجهيز</span>;
      case "shipped":
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">تم الشحن</span>;
      case "delivered":
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">تم التوصيل</span>;
      case "cancelled":
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800">ملغي</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-zinc-100 text-zinc-800">{status}</span>;
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Title & Quick Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#111111]">نظرة عامة على المتجر</h1>
          <p className="text-xs sm:text-sm text-[#858585]">
            متابعة حية للطلبيات، المبيعات، ومخزون ملابس 5HIFT في الجزائر.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/products/new"
            className="px-4 py-2 bg-[#111111] hover:bg-black text-white text-xs font-bold rounded-lg transition flex items-center gap-1.5 shadow"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة قطعة جديدة</span>
          </Link>
          <Link
            href="/admin/orders"
            className="px-4 py-2 bg-white border border-[#e5e5e5] hover:border-black text-[#111111] text-xs font-bold rounded-lg transition"
          >
            إدارة الطلبات
          </Link>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-4 gap-4">
        {/* Total Sales */}
        <div className="bg-white p-5 rounded-2xl border border-[#e5e5e5] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#858585]">إجمالي المبيعات المؤكدة</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl sm:text-3xl font-black text-[#111111]">
              {(salesRes.total || 0).toLocaleString()}
            </span>
            <span className="text-xs text-[#858585] font-bold mr-1.5">د.ج</span>
          </div>
          <span className="text-[10px] text-emerald-600 font-semibold mt-1">
            لا تشمل الطلبات الملغاة
          </span>
        </div>

        {/* Total Orders */}
        <div className="bg-white p-5 rounded-2xl border border-[#e5e5e5] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#858585]">إجمالي الطلبات</span>
            <div className="w-8 h-8 rounded-lg bg-zinc-100 text-[#111111] flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl sm:text-3xl font-black text-[#111111]">
              {totalOrdersRes.val}
            </span>
            <span className="text-xs text-[#858585] font-bold mr-1.5">طلب</span>
          </div>
          <span className="text-[10px] text-[#858585] mt-1">
            من كافة ولايات الجزائر
          </span>
        </div>

        {/* Pending Orders */}
        <div className="bg-white p-5 rounded-2xl border border-amber-200 bg-amber-50/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-800">بانتظار التأكيد الهاتفي</span>
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl sm:text-3xl font-black text-amber-900">
              {pendingRes.val}
            </span>
            <span className="text-xs text-amber-700 font-bold mr-1.5">جديد</span>
          </div>
          <Link href="/admin/orders?status=pending" className="text-[10px] text-amber-800 font-bold hover:underline mt-1">
            اتصل بالزبائن الآن ←
          </Link>
        </div>

        {/* Low Stock Warning */}
        <div className="bg-white p-5 rounded-2xl border border-[#e5e5e5] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#858585]">تنبيه المخزون المنخفض</span>
            <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl sm:text-3xl font-black text-red-600">
              {lowStockRes.val}
            </span>
            <span className="text-xs text-red-600 font-bold mr-1.5">مقاس</span>
          </div>
          <Link href="/admin/inventory?lowStock=true" className="text-[10px] text-red-700 font-bold hover:underline mt-1">
            إعادة تزويد المخزون ←
          </Link>
        </div>
      </div>

      {/* Order Status Breakdown Bar */}
      <div className="bg-white p-5 rounded-2xl border border-[#e5e5e5] shadow-xs">
        <h2 className="text-sm font-bold text-[#111111] mb-4">
          توزيع الطلبات حسب مراحل الشحن والتوصيل:
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-center">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <span className="text-xs text-amber-700 block">قيد الانتظار</span>
            <span className="text-xl font-black text-amber-900 font-mono mt-1 block">
              {pendingRes.val}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
            <span className="text-xs text-blue-700 block">تم التأكيد</span>
            <span className="text-xl font-black text-blue-900 font-mono mt-1 block">
              {confirmedRes.val}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
            <span className="text-xs text-purple-700 block">قيد التجهيز</span>
            <span className="text-xl font-black text-purple-900 font-mono mt-1 block">
              {preparingRes.val}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
            <span className="text-xs text-indigo-700 block">تم الشحن</span>
            <span className="text-xl font-black text-indigo-900 font-mono mt-1 block">
              {shippedRes.val}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <span className="text-xs text-emerald-700 block">تم التوصيل</span>
            <span className="text-xl font-black text-emerald-900 font-mono mt-1 block">
              {deliveredRes.val}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-red-50 border border-red-200">
            <span className="text-xs text-red-700 block">ملغي</span>
            <span className="text-xl font-black text-red-900 font-mono mt-1 block">
              {cancelledRes.val}
            </span>
          </div>
        </div>
      </div>

      {/* Grid: Recent Orders + Top Wilayas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Recent Orders Table (8 cols) */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#e5e5e5] shadow-xs overflow-hidden">
          <div className="p-5 border-b border-[#e5e5e5] flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#111111]">أحدث الطلبات</h2>
              <p className="text-xs text-[#858585]">قائمة بآخر الطلبات الواردة مباشرة من المتجر</p>
            </div>
            <Link
              href="/admin/orders"
              className="text-xs font-bold text-[#111111] hover:text-[#858585] flex items-center gap-1"
            >
              <span>عرض كل الطلبات</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#fafafa] border-b border-[#e5e5e5] text-[#858585] font-semibold">
                <tr>
                  <th className="p-3.5">رقم الطلب</th>
                  <th className="p-3.5">الزبون والهاتف</th>
                  <th className="p-3.5">الولاية</th>
                  <th className="p-3.5">طريقة الشحن</th>
                  <th className="p-3.5">المبلغ</th>
                  <th className="p-3.5">الحالة</th>
                  <th className="p-3.5 text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f2f2]">
                {recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#fafafa] transition">
                    <td className="p-3.5 font-mono font-bold text-[#111111]">
                      {o.orderNumber}
                    </td>
                    <td className="p-3.5">
                      <span className="font-bold text-[#111111] block">
                        {o.firstName} {o.lastName}
                      </span>
                      <span className="font-mono text-[#858585] text-[11px]">{o.phone}</span>
                    </td>
                    <td className="p-3.5 font-medium">{o.wilayaName}</td>
                    <td className="p-3.5 text-[11px] text-[#555]">
                      {o.deliveryMethod === "office" ? "مكتب التوصيل" : "باب المنزل"}
                    </td>
                    <td className="p-3.5 font-black text-[#111111]">
                      {o.totalPrice.toLocaleString()} د.ج
                    </td>
                    <td className="p-3.5">{getStatusBadge(o.status)}</td>
                    <td className="p-3.5 text-center">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="px-2.5 py-1 rounded bg-[#f2f2f2] hover:bg-[#111111] hover:text-white transition font-semibold"
                      >
                        معاينة
                      </Link>
                    </td>
                  </tr>
                ))}
                {recentOrders.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-[#858585]">
                      لا توجد طلبات مسجلة حتى الآن.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top Wilayas (4 cols) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#e5e5e5] shadow-xs p-5 space-y-4">
          <div className="border-b border-[#e5e5e5] pb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#111111]">أعلى الولايات طلباً</h2>
            <Link href="/admin/delivery" className="text-xs text-[#858585] hover:text-black">
              ضبط الأسعار
            </Link>
          </div>

          <div className="space-y-3">
            {topWilayas.map((tw, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-[#fafafa] border border-[#f0f0f0] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-[#111111] block">
                    {idx + 1}. {tw.wilayaName}
                  </span>
                  <span className="text-[11px] text-[#858585]">
                    {tw.ordersCount} طلبات مؤكدة
                  </span>
                </div>
                <div className="text-left">
                  <span className="text-xs font-black text-[#111111]">
                    {tw.totalSpent.toLocaleString()} د.ج
                  </span>
                </div>
              </div>
            ))}
            {topWilayas.length === 0 && (
              <p className="text-xs text-[#858585] text-center py-6">
                سيظهر ترتيب الولايات فور استقبال الطلبات.
              </p>
            )}
          </div>

          <div className="p-3 bg-zinc-900 text-white rounded-xl text-xs space-y-2">
            <span className="font-bold block">توصيل متوفر لـ 58 ولاية</span>
            <p className="text-[11px] text-zinc-400">
              يمكنك في أي وقت تفعيل أو تعطيل التوصيل وتغيير أسعار التوصيل لباب الدار أو للمكتب لكل ولاية على حدة.
            </p>
            <Link
              href="/admin/delivery"
              className="inline-block mt-1 font-bold text-white underline text-[11px]"
            >
              تعديل أسعار الولايات الـ 58 ←
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
