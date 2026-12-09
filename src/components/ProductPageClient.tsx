"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Sparkles,
  Flame,
  Truck,
  ShieldCheck,
  RefreshCw,
  Ruler,
  ChevronDown,
  ArrowDown,
  Share2,
} from "lucide-react";
import DirectCheckoutForm from "./DirectCheckoutForm";
import ProductCard from "./ProductCard";

interface ProductPageClientProps {
  product: any;
  relatedProducts: any[];
}

export default function ProductPageClient({ product, relatedProducts }: ProductPageClientProps) {
  const images = product.images && product.images.length > 0
    ? product.images
    : [{ imageUrl: "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg", altText: product.nameAr }];

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<"desc" | "care" | "shipping">("desc");
  const [showSizeGuide, setShowSizeGuide] = useState(false);

  const discountPercent = product.discountPrice
    ? Math.round(((product.price - product.discountPrice) / product.price) * 100)
    : null;

  const scrollToCheckout = () => {
    const el = document.getElementById("checkout-form-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="py-8 sm:py-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Breadcrumbs */}
      <nav className="flex items-center gap-2 text-xs text-[#858585] mb-6 font-medium">
        <Link href="/" className="hover:text-[#111111] transition">
          الرئيسية
        </Link>
        <span>/</span>
        {product.categorySlug ? (
          <Link href={`/categories/${product.categorySlug}`} className="hover:text-[#111111] transition">
            {product.categoryNameAr || "التصنيف"}
          </Link>
        ) : (
          <span>منتجات</span>
        )}
        <span>/</span>
        <span className="text-[#111111] font-bold truncate max-w-xs">{product.nameAr}</span>
      </nav>

      {/* Main Product Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        {/* Left Column: Image Gallery */}
        <div className="lg:col-span-6 space-y-4">
          {/* Main Large Image */}
          <div className="relative aspect-3/4 w-full bg-[#f2f2f2] rounded-2xl overflow-hidden shadow-sm border border-[#e5e5e5]">
            <Image
              src={images[activeImageIndex]?.imageUrl || images[0]?.imageUrl}
              alt={images[activeImageIndex]?.altText || product.nameAr}
              fill
              priority
              className="object-cover object-center transition-all duration-300"
            />

            {/* Badges */}
            <div className="absolute top-4 right-4 flex flex-col gap-2 z-10">
              {product.isNewArrival && (
                <span className="flex items-center gap-1 bg-[#111111] text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider shadow">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>جديد الموسم</span>
                </span>
              )}
              {product.isBestSeller && (
                <span className="flex items-center gap-1 bg-amber-500 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider shadow">
                  <Flame className="w-3.5 h-3.5" />
                  <span>الأكثر مبيعاً</span>
                </span>
              )}
            </div>

            {discountPercent && (
              <div className="absolute top-4 left-4 z-10">
                <span className="bg-red-600 text-white text-xs font-black px-2.5 py-1 rounded-md shadow">
                  تخفيض {discountPercent}%-
                </span>
              </div>
            )}
          </div>

          {/* Thumbnails Row */}
          {images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
              {images.map((img: any, idx: number) => (
                <button
                  key={idx}
                  onClick={() => setActiveImageIndex(idx)}
                  className={`relative w-20 h-24 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                    activeImageIndex === idx
                      ? "border-[#111111] scale-102 shadow-sm"
                      : "border-transparent opacity-60 hover:opacity-100"
                  }`}
                >
                  <Image
                    src={img.imageUrl}
                    alt={img.altText || `صورة ${idx + 1}`}
                    fill
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Guarantees Box under gallery */}
          <div className="p-4 rounded-xl bg-[#f9f9f9] border border-[#e5e5e5] grid grid-cols-3 gap-2 text-center text-xs">
            <div className="flex flex-col items-center gap-1">
              <Truck className="w-4 h-4 text-[#111111]" />
              <span className="font-bold text-[#111111]">توصيل 58 ولاية</span>
              <span className="text-[10px] text-[#858585]">شحن سريع 24/48h</span>
            </div>
            <div className="flex flex-col items-center gap-1 border-x border-[#e5e5e5] px-1">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span className="font-bold text-[#111111]">الدفع عند الاستلام</span>
              <span className="text-[10px] text-[#858585]">عاين قبل ما تخلص</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <RefreshCw className="w-4 h-4 text-[#111111]" />
              <span className="font-bold text-[#111111]">استبدال المقاس</span>
              <span className="text-[10px] text-[#858585]">ضمان المقاس المناسب</span>
            </div>
          </div>
        </div>

        {/* Right Column: Details & Direct Checkout Form */}
        <div className="lg:col-span-6 space-y-6">
          {/* Header info */}
          <div>
            {product.categoryNameAr && (
              <span className="text-xs font-bold text-[#858585] uppercase tracking-wider block mb-1">
                {product.categoryNameAr} • {product.gender === "men" ? "رجالي" : product.gender === "women" ? "نسائي" : "للجنسين"}
              </span>
            )}
            <h1 className="text-2xl sm:text-3xl font-black text-[#111111] tracking-tight">
              {product.nameAr}
            </h1>
            <p className="text-xs sm:text-sm text-[#858585] font-mono mt-1">
              {product.nameEn}
            </p>
          </div>

          {/* Pricing bar */}
          <div className="p-4 rounded-xl bg-[#f2f2f2] flex items-center justify-between border border-[#e5e5e5]">
            <div>
              <span className="text-xs text-[#858585] block mb-0.5">السعر في الجزائر:</span>
              <div className="flex items-baseline gap-3">
                <span className="text-2xl sm:text-3xl font-black text-[#111111]">
                  {(product.discountPrice || product.price).toLocaleString()} د.ج
                </span>
                {product.discountPrice && (
                  <span className="text-sm text-[#858585] line-through font-semibold">
                    {product.price.toLocaleString()} د.ج
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={scrollToCheckout}
              className="px-4 py-2 bg-[#111111] text-white text-xs sm:text-sm font-bold rounded-lg hover:bg-black transition flex items-center gap-1.5 shadow"
            >
              <span>طلب مباشر</span>
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>

          {/* Size Guide Trigger */}
          <div className="flex items-center justify-between text-xs pt-1">
            <button
              onClick={() => setShowSizeGuide(!showSizeGuide)}
              className="text-[#111111] hover:underline font-bold flex items-center gap-1.5"
            >
              <Ruler className="w-4 h-4" />
              <span>دليل المقاسات (Size Guide)</span>
            </button>
            <span className="text-[#858585]">
              قصّة أوفرسايز قياسية (True to Streetwear fit)
            </span>
          </div>

          {/* Size Guide Modal/Card */}
          {showSizeGuide && (
            <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl text-xs space-y-2 animate-fade-in">
              <div className="flex justify-between items-center font-bold text-[#111111]">
                <span>جدول المقاسات التقريبي (سم):</span>
                <button
                  onClick={() => setShowSizeGuide(false)}
                  className="text-[#858585] hover:text-black"
                >
                  إغلاق ✕
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-center border-collapse">
                  <thead>
                    <tr className="bg-zinc-200 text-[#111111]">
                      <th className="p-1.5 border border-zinc-300">المقاس</th>
                      <th className="p-1.5 border border-zinc-300">عرض الصدر</th>
                      <th className="p-1.5 border border-zinc-300">الطول</th>
                      <th className="p-1.5 border border-zinc-300">الوزن الموصى به</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="p-1.5 border border-zinc-200 font-bold">S</td>
                      <td className="p-1.5 border border-zinc-200">54 cm</td>
                      <td className="p-1.5 border border-zinc-200">68 cm</td>
                      <td className="p-1.5 border border-zinc-200">55 - 65 كغ</td>
                    </tr>
                    <tr>
                      <td className="p-1.5 border border-zinc-200 font-bold">M</td>
                      <td className="p-1.5 border border-zinc-200">58 cm</td>
                      <td className="p-1.5 border border-zinc-200">71 cm</td>
                      <td className="p-1.5 border border-zinc-200">65 - 75 كغ</td>
                    </tr>
                    <tr>
                      <td className="p-1.5 border border-zinc-200 font-bold">L</td>
                      <td className="p-1.5 border border-zinc-200">62 cm</td>
                      <td className="p-1.5 border border-zinc-200">74 cm</td>
                      <td className="p-1.5 border border-zinc-200">75 - 85 كغ</td>
                    </tr>
                    <tr>
                      <td className="p-1.5 border border-zinc-200 font-bold">XL</td>
                      <td className="p-1.5 border border-zinc-200">66 cm</td>
                      <td className="p-1.5 border border-zinc-200">77 cm</td>
                      <td className="p-1.5 border border-zinc-200">85 - 98 كغ</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DIRECT CHECKOUT FORM (CRITICAL REQUIREMENT: NO SHOPPING CART!) */}
          <DirectCheckoutForm
            productId={product.id}
            productNameAr={product.nameAr}
            productNameEn={product.nameEn}
            price={product.price}
            discountPrice={product.discountPrice}
            variants={product.variants || []}
          />

          {/* Description & Care Tabs */}
          <div className="pt-6 border-t border-[#e5e5e5] space-y-4">
            <div className="flex border-b border-[#e5e5e5]">
              <button
                onClick={() => setActiveTab("desc")}
                className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition ${
                  activeTab === "desc"
                    ? "border-[#111111] text-[#111111]"
                    : "border-transparent text-[#858585] hover:text-[#111111]"
                }`}
              >
                الوصف والمميزات
              </button>
              <button
                onClick={() => setActiveTab("care")}
                className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition ${
                  activeTab === "care"
                    ? "border-[#111111] text-[#111111]"
                    : "border-transparent text-[#858585] hover:text-[#111111]"
                }`}
              >
                إرشادات الغسيل
              </button>
              <button
                onClick={() => setActiveTab("shipping")}
                className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition ${
                  activeTab === "shipping"
                    ? "border-[#111111] text-[#111111]"
                    : "border-transparent text-[#858585] hover:text-[#111111]"
                }`}
              >
                سياسة التوصيل الجزائري
              </button>
            </div>

            <div className="text-xs sm:text-sm text-[#555] leading-relaxed">
              {activeTab === "desc" && (
                <div className="space-y-3">
                  <p>{product.descriptionAr}</p>
                  {product.descriptionEn && (
                    <p className="font-mono text-xs text-[#858585] pt-1">
                      {product.descriptionEn}
                    </p>
                  )}
                  <ul className="list-disc list-inside space-y-1 text-xs text-[#111111] pt-2 font-medium">
                    <li>قصّة أوفرسايز عصرية مريحة لكافة الأوقات.</li>
                    <li>خامات قطنية عالية الكثافة تمنع التشوه أو الانكماش بعد الغسيل.</li>
                    <li>تطريز شعار 5HIFT الرسمي بدقة متناهية.</li>
                  </ul>
                </div>
              )}

              {activeTab === "care" && (
                <ul className="list-disc list-inside space-y-1.5 text-xs text-[#555]">
                  <li>يغسل بدرجة حرارة لا تتجاوز 30 درجة مئوية.</li>
                  <li>يقلب المنتج على الظهر قبل وضعه في الغسالة.</li>
                  <li>لا تستخدم المبيضات الكيميائية أو الكلور.</li>
                  <li>الكي بدرجة حرارة معتدلة من الجهة الداخلية فقط.</li>
                </ul>
              )}

              {activeTab === "shipping" && (
                <div className="space-y-2 text-xs text-[#555]">
                  <p>
                    <strong>الشحن:</strong> متوفر لجميع الـ 58 ولاية جزائرية خلال 24 إلى 48 ساعة للشمال، و3 إلى 4 أيام للجنوب الكبير.
                  </p>
                  <p>
                    <strong>خيارات الاستلام:</strong> إما إلى باب دارك مباشرة أو إلى مكتب التوصيل الأقرب إليك.
                  </p>
                  <p>
                    <strong>المعاينة:</strong> يحق لك فتح الطرد وفحص المقاس والخامة قبل دفع المبلغ لعامل التوصيل.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* RELATED PRODUCTS */}
      {relatedProducts.length > 0 && (
        <section className="mt-20 pt-12 border-t border-[#e5e5e5]">
          <div className="flex items-center justify-between mb-8">
            <div>
              <span className="text-xs font-mono font-bold text-[#858585] uppercase">
                COMPLETE THE LOOK
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#111111] mt-0.5">
                قطع مقترحة تناسب إطلالتك
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
