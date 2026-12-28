"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { Plus, Edit2, Trash2, Loader2, Save, X, Layers, AlertCircle } from "lucide-react";

async function fetchCategories() {
  const res = await fetch("/api/categories");
  const data = await res.json();
  return data.categories || [];
}

export default function AdminCategoriesManager() {
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCategory, setEditingCategory] = useState<any | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form Fields
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [displayOrder, setDisplayOrder] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = async () => {
    setLoading(true);
    try {
      setCategories(await fetchCategories());
    } catch (err) {
      console.error("Load categories error", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isCurrent = true;

    fetchCategories()
      .then((nextCategories) => {
        if (isCurrent) setCategories(nextCategories);
      })
      .catch((err) => {
        console.error("Load categories error", err);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  const openCreateModal = () => {
    setEditingCategory(null);
    setNameAr("");
    setNameEn("");
    setSlug("");
    setDescription("");
    setImage("");
    setDisplayOrder(categories.length + 1);
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (cat: any) => {
    setEditingCategory(cat);
    setNameAr(cat.nameAr);
    setNameEn(cat.nameEn);
    setSlug(cat.slug);
    setDescription(cat.description || "");
    setImage(cat.image || "");
    setDisplayOrder(cat.displayOrder || 0);
    setError(null);
    setIsModalOpen(true);
  };

  const handleNameEnChange = (val: string) => {
    setNameEn(val);
    if (!editingCategory && !slug) {
      setSlug(
        val
          .toLowerCase()
          .trim()
          .replace(/\s+/g, "-")
          .replace(/[^a-z0-9-]/g, "")
      );
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!nameAr.trim() || !nameEn.trim() || !slug.trim()) {
      setError("يرجى ملء الاسم العربي والإنجليزي والاسم المستعار");
      return;
    }

    setSaving(true);

    try {
      const url = editingCategory
        ? `/api/categories/${editingCategory.id}`
        : "/api/categories";
      const method = editingCategory ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameAr: nameAr.trim(),
          nameEn: nameEn.trim(),
          slug: slug.trim(),
          description: description.trim(),
          image: image.trim(),
          displayOrder,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل الحفظ");

      setIsModalOpen(false);
      loadCategories();
    } catch (err: any) {
      setError(err.message || "حدث خطأ أثناء حفظ التصنيف");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat: any) => {
    if (
      !confirm(
        `هل أنت متأكد من حذف التصنيف "${cat.nameAr}"؟ سيتم فك ارتباط أي منتجات تابعة له.`
      )
    )
      return;

    try {
      const res = await fetch(`/api/categories/${cat.id}`, { method: "DELETE" });
      if (res.ok) {
        setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      } else {
        alert("فشل حذف التصنيف");
      }
    } catch (err) {
      console.error("Delete category error", err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#e5e5e5] shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#111111]">
            التصنيفات المتاحة ({categories.length})
          </h2>
          <p className="text-xs text-[#858585]">
            تخصيص وترتيب فئات الملابس الرجالية والنسائية في المتجر.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-[#111111] hover:bg-black text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow"
        >
          <Plus className="w-4 h-4" />
          <span>تصنيف جديد</span>
        </button>
      </div>

      {/* Categories Grid */}
      {loading ? (
        <div className="py-16 text-center text-[#858585] space-y-2">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#111111]" />
          <p className="text-xs">جاري تحميل التصنيفات...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="bg-white rounded-2xl border border-[#e5e5e5] overflow-hidden shadow-xs hover:shadow-md transition flex flex-col justify-between"
            >
              <div className="relative aspect-video bg-[#f2f2f2]">
                {cat.image ? (
                  <Image
                    src={cat.image}
                    alt={cat.nameAr}
                    fill
                    className="object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-zinc-400">
                    <Layers className="w-8 h-8" />
                  </div>
                )}
                <span className="absolute top-2 left-2 bg-black/70 text-white text-[10px] font-mono px-2 py-0.5 rounded">
                  الترتيب: {cat.displayOrder}
                </span>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-base font-black text-[#111111]">{cat.nameAr}</h3>
                    <span className="text-xs font-mono text-[#858585]">{cat.nameEn}</span>
                  </div>
                  <p className="text-xs text-[#858585] mt-1 line-clamp-2">
                    {cat.description || "بدون وصف"}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-[#f2f2f2] flex items-center justify-between text-xs">
                  <span className="font-bold text-[#111111]">
                    {cat.productCount} منتجات
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditModal(cat)}
                      className="p-1.5 hover:bg-[#f2f2f2] rounded text-[#555] hover:text-black"
                      title="تعديل"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(cat)}
                      className="p-1.5 hover:bg-red-50 rounded text-red-500 hover:text-red-700"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal for Create/Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-[#e5e5e5] overflow-hidden">
            <div className="p-4 border-b border-[#e5e5e5] flex items-center justify-between bg-[#fafafa]">
              <h3 className="text-sm font-bold text-[#111111]">
                {editingCategory ? "تعديل بيانات التصنيف" : "إضافة تصنيف جديد"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-full hover:bg-[#e5e5e5] text-[#858585]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {error && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#555] mb-1">
                    الاسم بالعربية <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    placeholder="مثال: هوديز"
                    className="w-full px-3 py-2 rounded-lg border border-[#e5e5e5] text-xs outline-none focus:border-[#111111]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#555] mb-1">
                    الاسم بالإنجليزية <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={nameEn}
                    onChange={(e) => handleNameEnChange(e.target.value)}
                    placeholder="e.g. Hoodies"
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-lg border border-[#e5e5e5] text-xs font-mono outline-none focus:border-[#111111]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#555] mb-1">
                  الاسم المستعار (Slug) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="hoodies"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-lg border border-[#e5e5e5] text-xs font-mono outline-none focus:border-[#111111]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#555] mb-1">
                  رابط صورة التصنيف
                </label>
                <input
                  type="url"
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="https://images.pexels.com/..."
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-lg border border-[#e5e5e5] text-xs font-mono outline-none focus:border-[#111111]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#555] mb-1">
                    ترتيب العرض
                  </label>
                  <input
                    type="number"
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 rounded-lg border border-[#e5e5e5] text-xs outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#555] mb-1">
                  الوصف
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="وصف مختصر للتصنيف يظهر في الصفحة..."
                  className="w-full p-2.5 rounded-lg border border-[#e5e5e5] text-xs outline-none focus:border-[#111111]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#858585] hover:bg-[#f2f2f2] rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#111111] hover:bg-black text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>جاري الحفظ...</span>
                    </>
                  ) : (
                    <span>حفظ التصنيف</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
