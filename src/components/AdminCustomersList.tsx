"use client";

import { FormEvent, useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";

type Customer = {
  id: number;
  firstName: string;
  lastName: string;
  phone: string;
  wilayaName: string | null;
  commune: string | null;
  address: string | null;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string;
  createdAt: string;
};

export default function AdminCustomersList() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadCustomers(query = search) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("search", query.trim());
      const response = await fetch(`/api/customers?${params}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تحميل الزبائن");
      setCustomers(data.customers || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحميل الزبائن");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/customers", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "تعذر تحميل الزبائن");
        if (active) setCustomers(data.customers || []);
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "تعذر تحميل الزبائن"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadCustomers(search);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:flex-row">
        <label className="relative flex-1"><Search className="absolute right-3 top-3 h-4 w-4 text-[#858585]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="بحث بالاسم أو الهاتف أو الولاية أو البلدية" className="w-full rounded-xl border border-[#e5e5e5] py-2.5 pl-3 pr-10 text-sm outline-none focus:border-black" /></label>
        <button type="submit" className="rounded-xl bg-[#111111] px-5 py-2.5 text-sm font-bold text-white">بحث</button>
      </form>
      <p className="text-xs text-[#858585]">سجل الزبائن للعرض؛ يتم إنشاء وتحديث بيانات الزبون تلقائياً عند استقبال الطلبات.</p>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white">
        {loading ? <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#858585]"><Loader2 className="h-5 w-5 animate-spin" /> جاري تحميل سجل الزبائن...</div> : customers.length === 0 ? <p className="p-12 text-center text-sm text-[#858585]">لا يوجد زبائن مسجلون بهذه المعايير.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-right text-sm">
          <thead className="bg-[#fafafa] text-xs text-[#858585]"><tr><th className="p-4">الزبون</th><th className="p-4">الهاتف</th><th className="p-4">الموقع</th><th className="p-4">عدد الطلبات</th><th className="p-4">إجمالي الإنفاق</th><th className="p-4">آخر طلب</th></tr></thead>
          <tbody className="divide-y divide-[#f0f0f0]">{customers.map((customer) => <tr key={customer.id} className="hover:bg-[#fafafa]"><td className="p-4 font-bold">{customer.firstName} {customer.lastName}<span className="mt-0.5 block text-[11px] font-normal text-[#858585]">مسجل منذ {new Date(customer.createdAt).toLocaleDateString("ar-DZ")}</span></td><td className="p-4 font-mono"><a href={`tel:${customer.phone}`} className="hover:underline">{customer.phone}</a></td><td className="p-4">{[customer.commune, customer.wilayaName].filter(Boolean).join("، ") || "—"}</td><td className="p-4 font-mono">{customer.ordersCount}</td><td className="p-4 font-bold">{Number(customer.totalSpent).toLocaleString("ar-DZ")} د.ج</td><td className="p-4 text-xs">{new Date(customer.lastOrderAt).toLocaleDateString("ar-DZ")}</td></tr>)}</tbody>
        </table></div>}
      </div>
    </div>
  );
}
