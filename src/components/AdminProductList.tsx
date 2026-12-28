"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Sparkles,
  Flame,
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
} from "lucide-react";

async function fetchAdminProductData() {
  const [prodRes, catRes] = await Promise.all([
    fetch("/api/products?includeAll=true"),
    fetch("/api/categories"),
  ]);
  const [prodData, catData] = await Promise.all([prodRes.json(), catRes.json()]);
  return {
    products: prodData.products || [],
    categories: catData.categories || [],
  };
}

export default function AdminProductList() {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [categories, setCategories] = useState<any[]>([]);

  useEffect(() => {
    let isCurrent = true;

    fetchAdminProductData()
      .then(({ products: nextProducts, categories: nextCategories }) => {
        if (!isCurrent) return;
        setProducts(nextProducts);
        setCategories(nextCategories);
      })
      .catch((err) => {
        console.error("Load products error", err);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  const handleDelete = async (id: number, name: string) => {
    if (!confirm(`هل أنت متأكد من حذف المنتج: "${name}"؟`)) return;

    try {
      const res = await fetch(`/api/products/${id}`, { method: "DELETE" });
      if (res.ok) {
        setProducts((prev) => prev.filter((p) => p.id !== id));
      } else {
        alert("فشل حذف المنتج");
      }
    } catch (err) {
      console.error("Delete product error", err);
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.nameAr.toLowerCase().includes(search.toLowerCase()) ||
      p.nameEn.toLowerCase().includes(search.toLowerCase());

    const matchesCategory =
      categoryFilter === "all" || p.categoryId === parseInt(categoryFilter, 10);

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* Search and Action Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#e5e5e5] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-1 items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم العربي أو الإنجليزي..."
              className="w-full pr-9 pl-4 py-2 rounded-xl border border-[#e5e5e5] text-xs sm:text-sm outline-none focus:border-[#111111]"
            />
            <Search className="w-4 h-4 text-[#858585] absolute right-3 top-2.5" />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#e5e5e5] text-xs bg-white outline-none focus:border-[#111111]"
          >
            <option value="all">كل التصنيفات</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameAr}
              </option>
            ))}
          </select>
        </div>

        <Link
          href="/admin/products/new"
          className="w-full sm:w-auto px-4 py-2.5 bg-[#111111] hover:bg-black text-white text-xs sm:text-sm font-bold rounded-xl transition flex items-center justify-center gap-2 shadow"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة منتج جديد</span>
        </Link>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-[#e5e5e5] shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-[#858585] space-y-2">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#111111]" />
            <p className="text-xs">جاري تحميل المنتجات...</p>
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#fafafa] border-b border-[#e5e5e5] text-[#858585] font-semibold">
                <tr>
                  <th className="p-3.5">المنتج</th>
                  <th className="p-3.5">التصنيف والنوع</th>
                  <th className="p-3.5">السعر</th>
                  <th className="p-3.5">المخزون الإجمالي</th>
                  <th className="p-3.5">شارات الظهور</th>
                  <th className="p-3.5">الحالة</th>
                  <th className="p-3.5 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f2f2]">
                {filteredProducts.map((p) => {
                  const img =
                    p.images?.find((im: any) => im.isPrimary)?.imageUrl ||
                    p.images?.[0]?.imageUrl ||
                    "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg";

                  return (
                    <tr key={p.id} className="hover:bg-[#fafafa] transition">
                      <td className="p-3.5 flex items-center gap-3">
                        <div className="w-12 h-14 relative bg-[#f2f2f2] rounded-lg overflow-hidden shrink-0 border border-[#e5e5e5]">
                          <Image src={img} alt={p.nameAr} fill className="object-cover" />
                        </div>
                        <div>
                          <span className="font-bold text-[#111111] block text-sm">
                            {p.nameAr}
                          </span>
                          <span className="font-mono text-[11px] text-[#858585]">
                            {p.nameEn}
                          </span>
                        </div>
                      </td>
                      <td className="p-3.5">
                        <span className="font-medium text-[#111111] block">
                          {p.categoryNameAr || "بدون تصنيف"}
                        </span>
                        <span className="text-[10px] text-[#858585]">
                          {p.gender === "men" ? "رجالي" : p.gender === "women" ? "نسائي" : "للجنسين"}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <span className="font-black text-[#111111] text-sm block">
                          {(p.discountPrice || p.price).toLocaleString()} د.ج
                        </span>
                        {p.discountPrice && (
                          <span className="text-[10px] text-[#858585] line-through">
                            {p.price.toLocaleString()} د.ج
                          </span>
                        )}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`font-mono font-bold text-xs ${
                            p.totalStock <= 5 ? "text-red-600 font-black" : "text-[#111111]"
                          }`}
                        >
                          {p.totalStock} قطع
                        </span>
                        <span className="block text-[10px] text-[#858585]">
                          {p.variants?.length || 0} مقاسات
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="flex flex-wrap gap-1">
                          {p.isFeatured && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-[10px] font-bold">
                              مميز
                            </span>
                          )}
                          {p.isNewArrival && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                              جديد
                            </span>
                          )}
                          {p.isBestSeller && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              الأكثر مبيعاً
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            p.status === "active"
                              ? "bg-emerald-100 text-emerald-800"
                              : p.status === "draft"
                              ? "bg-zinc-100 text-zinc-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {p.status === "active" ? "نشط" : p.status === "draft" ? "مسودة" : "نفد"}
                        </span>
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <Link
                            href={`/products/${p.slug}`}
                            target="_blank"
                            className="p-1.5 rounded-md hover:bg-[#f2f2f2] text-[#858585] hover:text-[#111111]"
                            title="معاينة في المتجر"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            href={`/admin/products/${p.id}/edit`}
                            className="p-1.5 rounded-md hover:bg-[#f2f2f2] text-[#858585] hover:text-[#111111]"
                            title="تعديل المنتج"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            onClick={() => handleDelete(p.id, p.nameAr)}
                            className="p-1.5 rounded-md hover:bg-red-50 text-red-500 hover:text-red-700"
                            title="حذف المنتج"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-16 text-center text-[#858585] space-y-3">
            <p className="text-sm font-semibold">لم يتم العثور على أي منتجات</p>
            <Link
              href="/admin/products/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111111] text-white text-xs font-bold rounded-lg"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة أول منتج</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
