"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Plus,
  Trash2,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
} from "lucide-react";
import { prepareProductImage } from "@/lib/product-image-upload";

interface ProductImageFormValue {
  id?: number;
  imageUrl: string;
  altText: string;
  isPrimary: boolean;
  uploadFile?: File;
  previewUrl?: string;
}

interface AdminProductFormProps {
  initialProduct?: any;
}

type ProductFormVariant = {
  id?: number;
  colorNameAr: string;
  colorNameEn: string;
  colorHex: string;
  size: string;
  stock: number;
  expectedStock?: number;
  expectedStockVersion?: number;
  sku?: string;
};

export default function AdminProductForm({ initialProduct }: AdminProductFormProps) {
  const router = useRouter();
  const isEditing = Boolean(initialProduct?.id);

  // Categories
  const [categories, setCategories] = useState<any[]>([]);

  // Form Fields
  const [nameAr, setNameAr] = useState(initialProduct?.nameAr || "");
  const [nameEn, setNameEn] = useState(initialProduct?.nameEn || "");
  const [slug, setSlug] = useState(initialProduct?.slug || "");
  const [descriptionAr, setDescriptionAr] = useState(initialProduct?.descriptionAr || "");
  const [descriptionEn, setDescriptionEn] = useState(initialProduct?.descriptionEn || "");
  const [price, setPrice] = useState(initialProduct?.price ? String(initialProduct.price) : "");
  const [discountPrice, setDiscountPrice] = useState(
    initialProduct?.discountPrice ? String(initialProduct.discountPrice) : ""
  );
  const [categoryId, setCategoryId] = useState(
    initialProduct?.categoryId ? String(initialProduct.categoryId) : ""
  );
  const [gender, setGender] = useState(initialProduct?.gender || "unisex");
  const [status, setStatus] = useState(initialProduct?.status || "active");
  const [isFeatured, setIsFeatured] = useState(Boolean(initialProduct?.isFeatured));
  const [isNewArrival, setIsNewArrival] = useState(
    initialProduct?.isNewArrival !== undefined ? Boolean(initialProduct.isNewArrival) : true
  );
  const [isBestSeller, setIsBestSeller] = useState(Boolean(initialProduct?.isBestSeller));

  // Images state
  const [images, setImages] = useState<ProductImageFormValue[]>(
    initialProduct?.images?.length > 0
      ? initialProduct.images.map((im: any, idx: number) => ({
          id: im.id,
          imageUrl: im.imageUrl,
          altText: im.altText || "",
          isPrimary: idx === 0 || Boolean(im.isPrimary),
        }))
      : [{ imageUrl: "", altText: "", isPrimary: true }]
  );

  // Variants state (Color, Hex, Size, Stock)
  const [variants, setVariants] = useState<ProductFormVariant[]>(
    initialProduct?.variants?.length > 0
      ? initialProduct.variants.map((v: any) => ({
          id: v.id,
          colorNameAr: v.colorNameAr,
          colorNameEn: v.colorNameEn,
          colorHex: v.colorHex || "#111111",
          size: v.size,
          stock: v.stock,
          expectedStock: v.stock,
          expectedStockVersion: v.stockVersion,
          sku: v.sku || "",
        }))
      : [
          { colorNameAr: "أسود", colorNameEn: "Black", colorHex: "#111111", size: "M", stock: 15 },
          { colorNameAr: "أسود", colorNameEn: "Black", colorHex: "#111111", size: "L", stock: 15 },
          { colorNameAr: "أسود", colorNameEn: "Black", colorHex: "#111111", size: "XL", stock: 10 },
          { colorNameAr: "رمادي خرساني", colorNameEn: "Concrete Grey", colorHex: "#858585", size: "M", stock: 10 },
          { colorNameAr: "رمادي خرساني", colorNameEn: "Concrete Grey", colorHex: "#858585", size: "L", stock: 10 },
        ]
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingImageIndex, setUploadingImageIndex] = useState<number | null>(null);
  const previewUrls = useRef(new Set<string>());

  useEffect(() => () => {
    previewUrls.current.forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
    previewUrls.current.clear();
  }, []);

  useEffect(() => {
    fetch("/api/categories")
      .then((res) => res.json())
      .then((data) => {
        if (data.categories) {
          setCategories(data.categories);
          if (!categoryId && data.categories.length > 0) {
            setCategoryId(String(data.categories[0].id));
          }
        }
      })
      .catch(() => {});
  }, [categoryId]);

  // Auto-generate slug from English name if empty
  const handleNameEnChange = (val: string) => {
    setNameEn(val);
    if (!isEditing && !slug) {
      setSlug(
        val
          .toLowerCase()
          .trim()
          .replace(/\s+/g, "-")
          .replace(/[^a-z0-9-]/g, "")
      );
    }
  };

  // Image helpers
  const revokePreviewUrl = (previewUrl?: string) => {
    if (!previewUrl) return;
    URL.revokeObjectURL(previewUrl);
    previewUrls.current.delete(previewUrl);
  };

  const handleAddImage = () => {
    if (uploadingImageIndex !== null) return;
    setImages((current) => [...current, { imageUrl: "", altText: "", isPrimary: current.length === 0 }]);
  };

  const handleRemoveImage = (index: number) => {
    if (uploadingImageIndex !== null) return;
    const removedImage = images[index];
    revokePreviewUrl(removedImage?.previewUrl);
    setImages((current) => {
      const updated = current.filter((_, i) => i !== index);
      if (updated.length > 0 && !updated.some((im) => im.isPrimary)) {
        updated[0] = { ...updated[0], isPrimary: true };
      }
      return updated;
    });
  };

  const handleImageChange = (index: number, field: "imageUrl" | "altText" | "isPrimary", value: string | boolean) => {
    if (field === "isPrimary") {
      setImages((current) => current.map((image, i) => ({ ...image, isPrimary: i === index })));
      return;
    }
    setImages((current) => current.map((image, i) => i === index ? { ...image, [field]: value as string } : image));
  };

  const handleImageFileChange = async (index: number, file?: File) => {
    if (!file || uploadingImageIndex !== null) return;
    setError(null);
    setUploadingImageIndex(index);

    try {
      const preparedImage = await prepareProductImage(file);
      previewUrls.current.add(preparedImage.previewUrl);
      revokePreviewUrl(images[index]?.previewUrl);
      setImages((current) => current.map((image, i) => i === index
        ? {
            ...image,
            imageUrl: "",
            uploadFile: preparedImage.file,
            previewUrl: preparedImage.previewUrl,
          }
        : image));
    } catch (uploadError: unknown) {
      setError(uploadError instanceof Error ? uploadError.message : "تعذر تجهيز الصورة.");
    } finally {
      setUploadingImageIndex(null);
    }
  };

  const handleUseImageUrl = (index: number) => {
    const image = images[index];
    revokePreviewUrl(image?.previewUrl);
    setImages((current) => current.map((value, i) => i === index
      ? { ...value, imageUrl: "", uploadFile: undefined, previewUrl: undefined }
      : value));
  };

  // Variant helpers
  const handleAddVariant = () => {
    setVariants([
      ...variants,
      {
        colorNameAr: "أسود",
        colorNameEn: "Black",
        colorHex: "#111111",
        size: "L",
        stock: 10,
        sku: "",
      },
    ]);
  };

  const handleRemoveVariant = (index: number) => {
    setVariants(variants.filter((_, i) => i !== index));
  };

  const handleVariantChange = (index: number, field: string, value: any) => {
    const updated = [...variants];
    (updated[index] as any)[field] = value;
    setVariants(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!nameAr.trim() || !nameEn.trim() || !slug.trim() || !price) {
      setError("يرجى ملء جميع الحقول الأساسية (الاسم بالعربية والإنجليزية، والاسم المستعار، والسعر)");
      return;
    }

    if (uploadingImageIndex !== null) {
      setError("يرجى الانتظار حتى ينتهي تجهيز الصورة.");
      return;
    }

    const validImages = images.flatMap((image, index) => {
      if (!image.uploadFile && !image.imageUrl.trim()) return [];
      return [{
        ...(image.id ? { id: image.id } : {}),
        imageUrl: image.imageUrl,
        altText: image.altText,
        isPrimary: image.isPrimary,
        ...(image.uploadFile ? { uploadKey: index } : {}),
      }];
    });
    if (validImages.length === 0) {
      setError("يرجى إضافة صورة واحدة على الأقل من جهازك أو عبر رابط خارجي");
      return;
    }

    if (variants.length === 0) {
      setError("يرجى إضافة مقاس ولون واحد على الأقل للمنتج");
      return;
    }

    setSaving(true);

    try {
      const url = isEditing ? `/api/products/${initialProduct.id}` : "/api/products";
      const method = isEditing ? "PUT" : "POST";
      const formData = new FormData();
      formData.append("product", JSON.stringify({
        nameAr,
        nameEn,
        slug,
        descriptionAr,
        descriptionEn,
        price: parseInt(price, 10),
        discountPrice: discountPrice ? parseInt(discountPrice, 10) : null,
        categoryId: categoryId ? parseInt(categoryId, 10) : null,
        gender,
        status,
        isFeatured,
        isNewArrival,
        isBestSeller,
        images: validImages,
        variants,
      }));
      images.forEach((image, index) => {
        if (image.uploadFile) {
          formData.append(`product-image-${index}`, image.uploadFile, image.uploadFile.name);
        }
      });

      const res = await fetch(url, {
        method,
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حفظ المنتج");

      router.push("/admin/products");
      router.refresh();
    } catch (err: any) {
      setError(err.message || "حدث خطأ أثناء حفظ المنتج");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-2 bg-white rounded-lg border border-[#e5e5e5] hover:border-black transition"
          >
            <ArrowRight className="w-4 h-4 text-[#111111]" />
          </Link>
          <div>
            <h1 className="text-xl font-black text-[#111111]">
              {isEditing ? `تعديل القطعة: ${initialProduct.nameAr}` : "إضافة قطعة ملابس جديدة"}
            </h1>
            <p className="text-xs text-[#858585]">
              أدخل تفاصيل المقاسات، الألوان، الأسعار بالدينار الجزائري، والصور.
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || uploadingImageIndex !== null}
          className="px-5 py-2.5 bg-[#111111] hover:bg-black text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري الحفظ...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>حفظ القطعة</span>
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Side: Main Details (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Basic Info */}
          <div className="bg-white rounded-2xl border border-[#e5e5e5] p-5 sm:p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-[#111111] border-b border-[#e5e5e5] pb-2.5">
              1. البيانات الأساسية
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#555] mb-1">
                  اسم المنتج بالعربية <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  placeholder="مثال: هودي أوفرسايز هيفي ويت أسود"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] text-xs sm:text-sm focus:border-[#111111] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#555] mb-1">
                  اسم المنتج بالإنجليزية <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nameEn}
                  onChange={(e) => handleNameEnChange(e.target.value)}
                  placeholder="e.g. 5HIFT Heavyweight Oversized Hoodie Black"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] text-xs sm:text-sm focus:border-[#111111] outline-none font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#555] mb-1">
                  الاسم المستعار في الرابط (Slug) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="5hift-heavyweight-oversized-hoodie-black"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] text-xs font-mono focus:border-[#111111] outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#555] mb-1">
                  الوصف بالعربية
                </label>
                <textarea
                  rows={3}
                  value={descriptionAr}
                  onChange={(e) => setDescriptionAr(e.target.value)}
                  placeholder="تفاصيل القماش، الوزن بالغرام، نوع القصّة، ومميزات القطعة..."
                  className="w-full p-3 rounded-lg border border-[#e5e5e5] text-xs sm:text-sm focus:border-[#111111] outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#555] mb-1">
                  الوصف بالإنجليزية (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={descriptionEn}
                  onChange={(e) => setDescriptionEn(e.target.value)}
                  placeholder="English fabric details and styling description..."
                  dir="ltr"
                  className="w-full p-3 rounded-lg border border-[#e5e5e5] text-xs font-mono focus:border-[#111111] outline-none"
                />
              </div>
            </div>
          </div>

          {/* 2. Product image gallery */}
          <div className="bg-white rounded-2xl border border-[#e5e5e5] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#e5e5e5] pb-2.5">
              <h2 className="text-sm font-bold text-[#111111]">2. صور المنتج</h2>
              <button
                type="button"
                onClick={handleAddImage}
                disabled={uploadingImageIndex !== null}
                className="text-xs font-bold text-[#111111] hover:underline flex items-center gap-1 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة صورة</span>
              </button>
            </div>
            <p className="text-xs text-[#858585]">
              اختر صورة من هاتفك أو حاسوبك، أو أضف رابطاً خارجياً اختيارياً. تُضغط الملفات (حتى 600 كيلوبايت للصورة) وتُحفظ في قاعدة بيانات المتجر عند حفظ المنتج.
            </p>

            <div className="space-y-3">
              {images.map((img, idx) => {
                const hasStoredUpload = !img.uploadFile && img.imageUrl.startsWith("/api/product-images/");
                const previewSource = img.previewUrl || img.imageUrl;
                const isUploading = uploadingImageIndex === idx;

                return (
                  <div
                    key={idx}
                    className="p-3 bg-[#fafafa] rounded-xl border border-[#e5e5e5] flex flex-col sm:flex-row items-center gap-3"
                  >
                    <div className="w-14 h-16 relative bg-zinc-200 rounded-lg overflow-hidden shrink-0 border border-zinc-300">
                      {previewSource ? (
                        <Image
                          src={previewSource}
                          alt="معاينة"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-zinc-400">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 w-full space-y-2">
                      {img.uploadFile ? (
                        <p className="text-xs text-emerald-700" dir="auto">
                          {img.uploadFile.name} — جاهزة للحفظ مع المنتج
                        </p>
                      ) : hasStoredUpload ? (
                        <p className="text-xs text-emerald-700">صورة محفوظة في قاعدة بيانات المتجر</p>
                      ) : (
                        <input
                          type="url"
                          value={img.imageUrl}
                          onChange={(e) => handleImageChange(idx, "imageUrl", e.target.value)}
                          placeholder="رابط صورة خارجي (اختياري)"
                          dir="ltr"
                          className="w-full px-3 py-1.5 text-xs font-mono rounded border border-[#e5e5e5] bg-white outline-none focus:border-[#111111]"
                        />
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#111111] rounded-lg cursor-pointer hover:bg-[#333] transition">
                          {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                          <span>{isUploading ? "جاري تجهيز الصورة..." : img.uploadFile || hasStoredUpload ? "اختيار صورة أخرى" : "اختيار صورة من الجهاز"}</span>
                          <input
                            type="file"
                            accept="image/*"
                            aria-label={`اختيار صورة المنتج ${idx + 1}`}
                            disabled={uploadingImageIndex !== null || saving}
                            onChange={(event) => {
                              const file = event.currentTarget.files?.[0];
                              event.currentTarget.value = "";
                              void handleImageFileChange(idx, file);
                            }}
                            className="sr-only"
                          />
                        </label>
                        {(img.uploadFile || hasStoredUpload) && (
                          <button
                            type="button"
                            onClick={() => handleUseImageUrl(idx)}
                            disabled={uploadingImageIndex !== null || saving}
                            className="px-2 py-1 text-xs text-[#555] underline disabled:opacity-50"
                          >
                            استخدام رابط خارجي بدلاً منها
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        value={img.altText}
                        onChange={(e) => handleImageChange(idx, "altText", e.target.value)}
                        placeholder="نص وصفي للصورة (مثال: صورة الهودي من الأمام)"
                        className="w-full px-3 py-1 text-xs rounded border border-[#e5e5e5] bg-white outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label className="flex items-center gap-1 text-xs text-[#555] cursor-pointer">
                        <input
                          type="radio"
                          name="primaryImage"
                          checked={img.isPrimary}
                          onChange={() => handleImageChange(idx, "isPrimary", true)}
                        />
                        <span>الرئيسية</span>
                      </label>

                      {images.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          disabled={uploadingImageIndex !== null || saving}
                          className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded disabled:opacity-50"
                          title="حذف"
                          aria-label={`حذف الصورة ${idx + 1}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Variants & Stock Matrix */}
          <div className="bg-white rounded-2xl border border-[#e5e5e5] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#e5e5e5] pb-2.5">
              <div>
                <h2 className="text-sm font-bold text-[#111111]">
                  3. مصفوفة الألوان والمقاسات والمخزون
                </h2>
                <p className="text-[11px] text-[#858585]">
                  حدد كل مقاس مع لونه وكمية المخزون المتوفرة له بدقة.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddVariant}
                className="text-xs font-bold text-[#111111] hover:underline flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة مقاس/لون</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-[#e5e5e5] text-[#858585]">
                    <th className="pb-2">اسم اللون (عربي)</th>
                    <th className="pb-2">اسم اللون (إنجليزي)</th>
                    <th className="pb-2">كود اللون (HEX)</th>
                    <th className="pb-2">المقاس</th>
                    <th className="pb-2">المخزون</th>
                    <th className="pb-2 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2f2f2]">
                  {variants.map((v, idx) => (
                    <tr key={idx}>
                      <td className="py-2 pl-2">
                        <input
                          type="text"
                          required
                          value={v.colorNameAr}
                          onChange={(e) => handleVariantChange(idx, "colorNameAr", e.target.value)}
                          placeholder="أسود"
                          className="w-24 px-2 py-1 border border-[#e5e5e5] rounded text-xs bg-white"
                        />
                      </td>
                      <td className="py-2 pl-2">
                        <input
                          type="text"
                          value={v.colorNameEn}
                          onChange={(e) => handleVariantChange(idx, "colorNameEn", e.target.value)}
                          placeholder="Black"
                          dir="ltr"
                          className="w-24 px-2 py-1 border border-[#e5e5e5] rounded text-xs font-mono bg-white"
                        />
                      </td>
                      <td className="py-2 pl-2">
                        <div className="flex items-center gap-1">
                          <input
                            type="color"
                            value={v.colorHex || "#111111"}
                            onChange={(e) => handleVariantChange(idx, "colorHex", e.target.value)}
                            className="w-7 h-7 rounded border border-[#e5e5e5] cursor-pointer"
                          />
                          <input
                            type="text"
                            value={v.colorHex}
                            onChange={(e) => handleVariantChange(idx, "colorHex", e.target.value)}
                            dir="ltr"
                            className="w-16 px-1.5 py-1 border border-[#e5e5e5] rounded text-[11px] font-mono bg-white"
                          />
                        </div>
                      </td>
                      <td className="py-2 pl-2">
                        <select
                          value={v.size}
                          onChange={(e) => handleVariantChange(idx, "size", e.target.value)}
                          className="px-2 py-1 border border-[#e5e5e5] rounded text-xs font-bold bg-white"
                        >
                          {["S", "M", "L", "XL", "XXL", "38", "40", "42", "44", "مقاس موحد"].map(
                            (s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                      <td className="py-2 pl-2">
                        <input
                          type="number"
                          min="0"
                          required
                          value={v.stock}
                          onChange={(e) =>
                            handleVariantChange(idx, "stock", parseInt(e.target.value, 10) || 0)
                          }
                          className="w-20 px-2 py-1 border border-[#e5e5e5] rounded text-xs font-mono font-bold bg-white"
                        />
                      </td>
                      <td className="py-2 text-center">
                        {variants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveVariant(idx)}
                            className="text-red-500 hover:text-red-700 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Side: Pricing, Category, Status Toggles (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Pricing Box */}
          <div className="bg-white rounded-2xl border border-[#e5e5e5] p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-[#111111] border-b border-[#e5e5e5] pb-2">
              الأسعار بالدينار الجزائري (DZD)
            </h2>

            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1">
                سعر البيع الأصلي (د.ج) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="مثال: 4800"
                className="w-full px-3 py-2 border border-[#e5e5e5] rounded-lg text-sm font-bold font-mono focus:border-[#111111] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1">
                سعر التخفيض (اختياري)
              </label>
              <input
                type="number"
                value={discountPrice}
                onChange={(e) => setDiscountPrice(e.target.value)}
                placeholder="مثال: 4200 (اتركه فارغاً إن لم يوجد)"
                className="w-full px-3 py-2 border border-[#e5e5e5] rounded-lg text-sm font-mono text-emerald-800 font-bold focus:border-[#111111] outline-none"
              />
              <span className="text-[10px] text-[#858585] mt-1 block">
                إذا تم إدخاله، سيظهر مشطوباً مع نسبة الخصم
              </span>
            </div>
          </div>

          {/* Classification Box */}
          <div className="bg-white rounded-2xl border border-[#e5e5e5] p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-[#111111] border-b border-[#e5e5e5] pb-2">
              التصنيف والجمهور
            </h2>

            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1">
                التصنيف
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 border border-[#e5e5e5] rounded-lg text-xs font-bold bg-white focus:border-[#111111] outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameAr} ({c.nameEn})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1">
                الفئة المستهدفة
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3 py-2 border border-[#e5e5e5] rounded-lg text-xs font-bold bg-white focus:border-[#111111] outline-none"
              >
                <option value="unisex">للجنسين (Unisex)</option>
                <option value="men">رجالي (Men)</option>
                <option value="women">نسائي (Women)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1">
                حالة المنتج
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 border border-[#e5e5e5] rounded-lg text-xs font-bold bg-white focus:border-[#111111] outline-none"
              >
                <option value="active">نشط ومعروض للبيع</option>
                <option value="draft">مسودة (مخفي)</option>
                <option value="out_of_stock">نفد من المخزون</option>
              </select>
            </div>
          </div>

          {/* Badges Toggles */}
          <div className="bg-white rounded-2xl border border-[#e5e5e5] p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-[#111111] border-b border-[#e5e5e5] pb-2">
              شارات العرض والترويج
            </h2>

            <label className="flex items-center justify-between p-2 rounded-lg hover:bg-[#fafafa] cursor-pointer">
              <span className="text-xs font-bold text-[#111111]">عرض في &quot;وصل حديثاً&quot;</span>
              <input
                type="checkbox"
                checked={isNewArrival}
                onChange={(e) => setIsNewArrival(e.target.checked)}
                className="w-4 h-4 accent-[#111111]"
              />
            </label>

            <label className="flex items-center justify-between p-2 rounded-lg hover:bg-[#fafafa] cursor-pointer">
              <span className="text-xs font-bold text-[#111111]">عرض في &quot;الأكثر مبيعاً&quot;</span>
              <input
                type="checkbox"
                checked={isBestSeller}
                onChange={(e) => setIsBestSeller(e.target.checked)}
                className="w-4 h-4 accent-[#111111]"
              />
            </label>

            <label className="flex items-center justify-between p-2 rounded-lg hover:bg-[#fafafa] cursor-pointer">
              <span className="text-xs font-bold text-[#111111]">قطعة مميزة (Featured)</span>
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="w-4 h-4 accent-[#111111]"
              />
            </label>
          </div>
        </div>
      </div>
    </form>
  );
}
