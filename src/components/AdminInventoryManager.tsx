"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Save, Search, TriangleAlert } from "lucide-react";

type Variant = {
  id: number;
  productId: number;
  productNameAr: string;
  productNameEn: string;
  productSlug: string;
  colorNameAr: string;
  colorNameEn: string;
  colorHex: string;
  size: string;
  stock: number;
  stockVersion: number;
  sku: string | null;
  imageUrl: string | null;
};

const inputClass = "w-24 rounded-lg border border-[#e5e5e5] px-2.5 py-2 text-sm outline-none focus:border-black";

export default function AdminInventoryManager({ initialLowStock = false }: { initialLowStock?: boolean }) {
  const [variants, setVariants] = useState<Variant[]>([]);
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStock);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/inventory${lowStockOnly ? "?lowStock=true" : ""}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "تعذر تحميل المخزون");
        if (active) {
          setVariants(data.variants || []);
          setStockDrafts(Object.fromEntries((data.variants || []).map((item: Variant) => [item.id, String(item.stock)])));
        }
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "تعذر تحميل المخزون"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [lowStockOnly]);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return variants;
    return variants.filter((item) =>
      [item.productNameAr, item.productNameEn, item.colorNameAr, item.colorNameEn, item.size, item.sku || ""]
        .some((value) => value.toLocaleLowerCase().includes(query)),
    );
  }, [variants, search]);

  async function saveStock(variant: Variant) {
    const stock = Number(stockDrafts[variant.id]);
    if (!Number.isInteger(stock) || stock < 0) {
      setError("أدخل كمية صحيحة تساوي صفراً أو أكثر.");
      return;
    }
    setSavingId(variant.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId: variant.id,
          stock,
          expectedStock: variant.stock,
          expectedStockVersion: variant.stockVersion,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تحديث الكمية");
      setVariants((current) => current.map((item) => item.id === variant.id
        ? { ...item, stock: data.variant.stock, stockVersion: data.variant.stockVersion }
        : item));
      setStockDrafts((current) => ({ ...current, [variant.id]: String(data.variant.stock) }));
      setNotice("تم حفظ كمية المخزون.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحديث الكمية");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#e5e5e5] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block w-full sm:max-w-md">
          <Search className="absolute right-3 top-3 h-4 w-4 text-[#858585]" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="بحث باسم المنتج أو اللون أو المقاس أو SKU" className="w-full rounded-xl border border-[#e5e5e5] py-2.5 pl-3 pr-10 text-sm outline-none focus:border-black" />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={lowStockOnly} onChange={(event) => { setLoading(true); setError(""); setLowStockOnly(event.target.checked); }} className="h-4 w-4 accent-black" />
          المخزون المنخفض (٥ أو أقل)
        </label>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      <div className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white">
        {loading ? <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#858585]"><Loader2 className="h-5 w-5 animate-spin" /> جاري تحميل بيانات قاعدة البيانات...</div> : filtered.length === 0 ? <p className="p-12 text-center text-sm text-[#858585]">لا توجد متغيرات منتجات مطابقة.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-right text-sm">
              <thead className="bg-[#fafafa] text-xs text-[#858585]"><tr><th className="p-4">المنتج</th><th className="p-4">اللون</th><th className="p-4">المقاس</th><th className="p-4">رمز SKU</th><th className="p-4">المتوفر</th><th className="p-4">حفظ</th></tr></thead>
              <tbody className="divide-y divide-[#f0f0f0]">
                {filtered.map((item) => <tr key={item.id} className="hover:bg-[#fafafa]">
                  <td className="p-4"><Link className="font-bold hover:underline" href={`/admin/products/${item.productId}/edit`}>{item.productNameAr}</Link><span className="mt-0.5 block text-xs text-[#858585]">{item.productNameEn}</span></td>
                  <td className="p-4"><span className="ml-2 inline-block h-3 w-3 rounded-full border" style={{ backgroundColor: item.colorHex }} />{item.colorNameAr}</td>
                  <td className="p-4 font-mono font-bold">{item.size}</td>
                  <td className="p-4 font-mono text-xs text-[#858585]">{item.sku || "—"}</td>
                  <td className="p-4"><input aria-label={`كمية ${item.productNameAr} ${item.size}`} type="number" min="0" step="1" value={stockDrafts[item.id] ?? item.stock} onChange={(event) => setStockDrafts((current) => ({ ...current, [item.id]: event.target.value }))} className={`${inputClass} ${item.stock <= 5 ? "border-amber-300 text-amber-800" : ""}`} />{item.stock <= 5 && <TriangleAlert className="mr-2 inline h-4 w-4 text-amber-600" />}</td>
                  <td className="p-4"><button onClick={() => void saveStock(item)} disabled={savingId === item.id} className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{savingId === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}حفظ</button></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
