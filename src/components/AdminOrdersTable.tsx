"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Search,
  Filter,
  Calendar,
  ExternalLink,
  Loader2,
  RefreshCw,
  Phone,
  Printer,
  ChevronDown,
} from "lucide-react";

interface OrderRequestOptions {
  statusFilter: string;
  search: string;
  startDate: string;
  endDate: string;
  signal?: AbortSignal;
}

async function requestOrders({ statusFilter, search, startDate, endDate, signal }: OrderRequestOptions) {
  const params = new URLSearchParams();
  if (statusFilter && statusFilter !== "all") params.append("status", statusFilter);
  if (search.trim()) params.append("search", search.trim());
  if (startDate) params.append("startDate", startDate);
  if (endDate) params.append("endDate", endDate);

  const res = await fetch(`/api/orders?${params.toString()}`, signal ? { signal } : {});
  const data = await res.json();
  return data.orders || [];
}

export default function AdminOrdersTable() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const searchRef = useRef("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const loadOrders = async () => {
    setLoading(true);
    try {
      setOrders(await requestOrders({
        statusFilter,
        search,
        startDate,
        endDate,
      }));
    } catch (err) {
      console.error("Load orders error", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    requestOrders({
      statusFilter,
      search: searchRef.current,
      startDate,
      endDate,
      signal: controller.signal,
    })
      .then((nextOrders) => {
        if (!controller.signal.aborted) setOrders(nextOrders);
      })
      .catch((err) => {
        if (!controller.signal.aborted) console.error("Load orders error", err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [statusFilter, startDate, endDate]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadOrders();
  };

  const refreshOrders = () => {
    loadOrders();
  };

  const updateOrderStatus = async (orderId: number, newStatus: string) => {
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
        );
      }
    } catch (err) {
      console.error("Failed to update status", err);
    }
  };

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
    <div className="space-y-6">
      {/* Search and Filter Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#e5e5e5] shadow-xs space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <input
              type="text"
              value={search}
              onChange={(e) => {
                searchRef.current = e.target.value;
                setSearch(e.target.value);
              }}
              placeholder="ابحث برقم الطلب، اسم الزبون، أو رقم الهاتف..."
              className="w-full pl-4 pr-10 py-2.5 text-xs sm:text-sm rounded-xl border border-[#e5e5e5] focus:border-[#111111] focus:ring-1 focus:ring-[#111111] outline-none"
            />
            <Search className="w-4 h-4 text-[#858585] absolute right-3.5 top-3.5" />
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto px-5 py-2.5 bg-[#111111] hover:bg-black text-white text-xs sm:text-sm font-bold rounded-xl transition shadow-xs"
          >
            بحث
          </button>
        </form>

        {/* Filters Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#f2f2f2] text-xs">
          {/* Status Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all", label: "الكل" },
              { id: "pending", label: "قيد الانتظار" },
              { id: "confirmed", label: "تم التأكيد" },
              { id: "preparing", label: "قيد التجهيز" },
              { id: "shipped", label: "تم الشحن" },
              { id: "delivered", label: "تم التوصيل" },
              { id: "cancelled", label: "ملغي" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  if (statusFilter === tab.id) return;
                  setLoading(true);
                  setStatusFilter(tab.id);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  statusFilter === tab.id
                    ? "bg-[#111111] text-white"
                    : "bg-[#f2f2f2] text-[#555] hover:bg-[#e5e5e5]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Date Range Inputs */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#858585]">من:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setLoading(true);
                setStartDate(e.target.value);
              }}
              className="px-2.5 py-1 rounded border border-[#e5e5e5] text-xs outline-none bg-white"
            />
            <span className="text-[#858585]">إلى:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setLoading(true);
                setEndDate(e.target.value);
              }}
              className="px-2.5 py-1 rounded border border-[#e5e5e5] text-xs outline-none bg-white"
            />
            {(startDate || endDate) && (
              <button
                onClick={() => {
                  setLoading(true);
                  setStartDate("");
                  setEndDate("");
                }}
                className="text-[10px] text-red-600 hover:underline"
              >
                مسح التاريخ
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-[#e5e5e5] shadow-xs overflow-hidden">
        <div className="p-4 border-b border-[#e5e5e5] flex items-center justify-between bg-[#fafafa]">
          <span className="text-xs font-bold text-[#111111]">
            عدد الطلبات: ({orders.length})
          </span>
          <button
            onClick={refreshOrders}
            className="flex items-center gap-1 text-xs text-[#858585] hover:text-[#111111]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث القائمة</span>
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center text-[#858585] space-y-2">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#111111]" />
            <p className="text-xs">جاري تحميل الطلبات...</p>
          </div>
        ) : orders.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#f9f9f9] border-b border-[#e5e5e5] text-[#858585] font-semibold">
                <tr>
                  <th className="p-3.5">رقم الطلب</th>
                  <th className="p-3.5">الزبون</th>
                  <th className="p-3.5">الهاتف</th>
                  <th className="p-3.5">الولاية والبلدية</th>
                  <th className="p-3.5">التوصيل</th>
                  <th className="p-3.5">المبلغ الإجمالي</th>
                  <th className="p-3.5">حالة الطلب</th>
                  <th className="p-3.5">تغيير سريع</th>
                  <th className="p-3.5 text-center">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f2f2]">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#fafafa] transition">
                    <td className="p-3.5 font-mono font-bold text-[#111111]">
                      {o.orderNumber}
                      <span className="block text-[10px] text-[#858585] font-normal font-sans">
                        {new Date(o.createdAt).toLocaleDateString("ar-DZ")}
                      </span>
                    </td>
                    <td className="p-3.5 font-bold text-[#111111]">
                      {o.firstName} {o.lastName}
                    </td>
                    <td className="p-3.5 font-mono">
                      <a
                        href={`tel:${o.phone}`}
                        className="text-[#111111] hover:underline flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3 text-[#858585]" />
                        <span>{o.phone}</span>
                      </a>
                    </td>
                    <td className="p-3.5 font-medium">
                      {o.wilayaName} • {o.commune}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          o.deliveryMethod === "office" ? "text-purple-700" : "text-blue-700"
                        }`}
                      >
                        {o.deliveryMethod === "office" ? "مكتب Stop Desk" : "لباب المنزل"}
                      </span>
                      <span className="block text-[10px] text-[#858585]">
                        {o.deliveryPrice} د.ج
                      </span>
                    </td>
                    <td className="p-3.5 font-black text-[#111111]">
                      {o.totalPrice.toLocaleString()} د.ج
                    </td>
                    <td className="p-3.5">{getStatusBadge(o.status)}</td>
                    <td className="p-3.5">
                      <select
                        value={o.status}
                        onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                        className="p-1 rounded border border-[#e5e5e5] text-[11px] bg-white outline-none focus:border-[#111111]"
                      >
                        <option value="pending">قيد الانتظار</option>
                        <option value="confirmed">تم التأكيد</option>
                        <option value="preparing">قيد التجهيز</option>
                        <option value="shipped">تم الشحن</option>
                        <option value="delivered">تم التوصيل</option>
                        <option value="cancelled">ملغي</option>
                      </select>
                    </td>
                    <td className="p-3.5 text-center">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="px-2.5 py-1.5 rounded-lg bg-[#f2f2f2] hover:bg-[#111111] hover:text-white transition font-bold text-xs inline-flex items-center gap-1"
                      >
                        <span>معاينة</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-16 text-center text-[#858585] space-y-2">
            <p className="text-sm font-semibold">لم يتم العثور على أي طلبات مطابقة للبحث</p>
            <p className="text-xs">جرب تغيير حالة الطلب أو مسح حقول البحث</p>
          </div>
        )}
      </div>
    </div>
  );
}
