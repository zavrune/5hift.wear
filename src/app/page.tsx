import Link from "next/link";
import Image from "next/image";
import { db } from "@/db";
import { products, categories, productImages, productVariants, storeSettings } from "@/db/schema";
import Header from "@/components/Header";
import AnnouncementBar from "@/components/AnnouncementBar";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import {
  ArrowLeft,
  Sparkles,
  Flame,
  Truck,
  ShieldCheck,
  RefreshCw,
  ShoppingBag,
  ExternalLink,
} from "lucide-react";
import { desc, eq, or, sql } from "drizzle-orm";

export const revalidate = 0; // Dynamic server component

export default async function HomePage() {
  // 1. Fetch Store Settings
  const [settings] = await db.select().from(storeSettings).limit(1);

  // 2. Fetch Categories
  const categoryList = await db
    .select()
    .from(categories)
    .orderBy(categories.displayOrder);

  // 3. Fetch Products with images and variants
  const allProducts = await db
    .select({
      id: products.id,
      nameAr: products.nameAr,
      nameEn: products.nameEn,
      slug: products.slug,
      descriptionAr: products.descriptionAr,
      price: products.price,
      discountPrice: products.discountPrice,
      categoryId: products.categoryId,
      categoryNameAr: categories.nameAr,
      gender: products.gender,
      isFeatured: products.isFeatured,
      isNewArrival: products.isNewArrival,
      isBestSeller: products.isBestSeller,
      createdAt: products.createdAt,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.status, "active"))
    .orderBy(desc(products.createdAt));

  const productIds = allProducts.map((p) => p.id);

  let images: any[] = [];
  let variants: any[] = [];
  if (productIds.length > 0) {
    images = await db
      .select()
      .from(productImages)
      .where(sql`${productImages.productId} IN ${productIds}`)
      .orderBy(productImages.displayOrder);

    variants = await db
      .select()
      .from(productVariants)
      .where(sql`${productVariants.productId} IN ${productIds}`);
  }

  const productsWithDetails = allProducts.map((p) => ({
    ...p,
    images: images.filter((img) => img.productId === p.id),
    variants: variants.filter((v) => v.productId === p.id),
  }));

  // Filter sections
  const newArrivals = productsWithDetails.filter((p) => p.isNewArrival).slice(0, 4);
  const bestSellers = productsWithDetails.filter((p) => p.isBestSeller).slice(0, 4);
  const menCollection = productsWithDetails
    .filter((p) => p.gender === "men" || p.gender === "unisex")
    .slice(0, 4);
  const womenCollection = productsWithDetails
    .filter((p) => p.gender === "women" || p.gender === "unisex")
    .slice(0, 4);

  // Instagram Style Gallery photos
  const igGallery = [
    {
      img: "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=600&w=600",
      tag: "#5HIFT_HOODIE",
    },
    {
      img: "https://images.pexels.com/photos/35150074/pexels-photo-35150074.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=600&w=600",
      tag: "#5HIFT_WOMEN",
    },
    {
      img: "https://images.pexels.com/photos/29811574/pexels-photo-29811574.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=600&w=600",
      tag: "#5HIFT_OVERSIZED",
    },
    {
      img: "https://images.pexels.com/photos/31643773/pexels-photo-31643773.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=600&w=600",
      tag: "#5HIFT_JACKET",
    },
    {
      img: "https://images.pexels.com/photos/19583558/pexels-photo-19583558.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=600&w=600",
      tag: "#5HIFT_DENIM",
    },
    {
      img: "https://images.pexels.com/photos/18584221/pexels-photo-18584221.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=600&w=600",
      tag: "#5HIFT_CARGO",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <AnnouncementBar />
      <Header />

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="relative bg-[#111111] text-white overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-32">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              {/* Text Left / Right in RTL */}
              <div className="lg:col-span-7 space-y-6 text-right z-10">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-mono tracking-widest text-[#f2f2f2] uppercase">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
                  <span>الجزائر • تشكيلة 2025/2026 الحصرية</span>
                </div>

                <div className="space-y-2">
                  <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight leading-tight uppercase font-editorial">
                    {settings?.heroHeadline || "SHIFT YOUR STYLE."}
                  </h1>
                  <p className="text-sm sm:text-base lg:text-lg text-[#858585] max-w-xl font-normal leading-relaxed">
                    {settings?.heroSubheadline ||
                      "أحدث صيحات الستريتوير والأزياء العصرية في الجزائر. أقمشة ثقيلة فاخرة، قصات أوفرسايز مدروسة، وتوصيل سريع ومباشر لكافة الولايات الـ 58."}
                  </p>
                </div>

                {/* Hero CTAs */}
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    href="/collection/new-arrivals"
                    className="px-8 py-3.5 bg-white text-[#111111] hover:bg-[#f2f2f2] text-sm font-black rounded-lg transition-all shadow-lg flex items-center gap-2 group"
                  >
                    <span>تسوق القطع الجديدة</span>
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition" />
                  </Link>

                  <Link
                    href="/collection/men"
                    className="px-6 py-3.5 border border-white/30 text-white hover:border-white hover:bg-white/5 text-sm font-semibold rounded-lg transition"
                  >
                    تشكيلة الرجال
                  </Link>

                  <Link
                    href="/collection/women"
                    className="px-6 py-3.5 border border-white/30 text-white hover:border-white hover:bg-white/5 text-sm font-semibold rounded-lg transition"
                  >
                    تشكيلة النساء
                  </Link>
                </div>

                {/* Hero Highlights */}
                <div className="pt-8 border-t border-white/10 grid grid-cols-3 gap-4 text-xs font-mono text-[#858585]">
                  <div>
                    <span className="text-white text-base font-bold block font-sans">58 ولاية</span>
                    <span>توصيل كامل</span>
                  </div>
                  <div>
                    <span className="text-white text-base font-bold block font-sans">100% قطن</span>
                    <span>خامات معتمدة</span>
                  </div>
                  <div>
                    <span className="text-white text-base font-bold block font-sans">الدفع COD</span>
                    <span>عند الاستلام</span>
                  </div>
                </div>
              </div>

              {/* Hero Photography Visuals */}
              <div className="lg:col-span-5 relative">
                <div className="relative mx-auto w-full max-w-md aspect-3/4 rounded-2xl overflow-hidden shadow-2xl border border-white/10 group">
                  <Image
                    src="https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800"
                    alt="5HIFT Editorial Look"
                    fill
                    priority
                    className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-6">
                    <span className="shift-logo text-xl font-black text-white">5HIFT EDITIONS</span>
                    <p className="text-xs text-zinc-300">هودي هيفي ويت • قطن نقي 460G</p>
                  </div>
                </div>

                {/* Small floating card */}
                <div className="absolute -bottom-6 -right-6 hidden sm:block bg-white text-[#111111] p-4 rounded-xl shadow-2xl border border-[#e5e5e5] max-w-[200px]">
                  <span className="text-[10px] font-bold text-[#858585] uppercase tracking-wider block">
                    عرض الموسم
                  </span>
                  <p className="text-xs font-black mt-1">توصيل منزلي يبدأ من 400 د.ج</p>
                  <span className="text-[10px] text-emerald-600 font-bold block mt-1">✓ فحص قبل الدفع</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FEATURED CATEGORIES SECTION */}
        <section className="py-16 sm:py-20 bg-[#f9f9f9] border-b border-[#e5e5e5]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-10 gap-4">
              <div>
                <span className="text-xs font-bold text-[#858585] uppercase tracking-widest font-mono">
                  DISCOVER THE CATEGORIES
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-[#111111] mt-1">
                  التصنيفات الرئيسية
                </h2>
              </div>
              <Link
                href="/categories"
                className="text-xs sm:text-sm font-bold text-[#111111] hover:text-[#858585] flex items-center gap-1 group"
              >
                <span>عرض جميع التصنيفات</span>
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6">
              {categoryList.slice(0, 8).map((cat) => (
                <Link
                  key={cat.id}
                  href={`/categories/${cat.slug}`}
                  className="group relative aspect-4/5 rounded-xl overflow-hidden bg-white border border-[#e5e5e5] shadow-xs hover:shadow-xl transition-all duration-300"
                >
                  <Image
                    src={cat.image || "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg"}
                    alt={cat.nameAr}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/20 to-transparent flex flex-col justify-end p-4 text-white">
                    <span className="text-xs font-mono uppercase text-[#f2f2f2]/80 tracking-wider">
                      {cat.nameEn}
                    </span>
                    <h3 className="text-base sm:text-lg font-black tracking-tight">
                      {cat.nameAr}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* NEW ARRIVALS SECTION */}
        <section className="py-16 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-10 gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#111111] mb-1 font-mono">
                <Sparkles className="w-3.5 h-3.5" />
                <span>JUST DROPPED</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-[#111111]">
                وصل حديثاً إلى 5HIFT
              </h2>
            </div>
            <Link
              href="/collection/new-arrivals"
              className="text-xs sm:text-sm font-bold text-[#111111] hover:text-[#858585] flex items-center gap-1 group"
            >
              <span>مشاهدة كل الجديد</span>
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>

        {/* PROMOTIONAL EDITORIAL BANNER */}
        <section className="bg-[#111111] text-white py-16 sm:py-20 relative overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="max-w-2xl space-y-4">
              <span className="text-xs font-mono tracking-[0.25em] text-[#858585] uppercase block">
                5HIFT SIGNATURE COLLECTION
              </span>
              <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-tight">
                أزياء تحاكي هويتك. اطلب بضغطة زر.
              </h2>
              <p className="text-sm sm:text-base text-[#858585] leading-relaxed">
                لا داعي للتسجيل أو تعقيدات السلة! اختر المقاس، حدد ولايتك وبلديتك في الجزائر، وسنتولى الباقي. الدفع دائماً عند الاستلام بعد معاينة قطعتك.
              </p>
              <div className="pt-2">
                <Link
                  href="/collection/best-sellers"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-white text-[#111111] font-bold text-sm rounded-lg hover:bg-[#f2f2f2] transition shadow-lg"
                >
                  <Flame className="w-4 h-4 text-amber-500" />
                  <span>استكشف الأكثر مبيعاً</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* MEN'S COLLECTION SHOWCASE */}
        <section className="py-16 sm:py-24 bg-[#f9f9f9] border-y border-[#e5e5e5]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-10 gap-4">
              <div>
                <span className="text-xs font-bold text-[#858585] uppercase tracking-widest font-mono">
                  MEN'S WARDROBE
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-[#111111] mt-1">
                  تشكيلة الرجال
                </h2>
              </div>
              <Link
                href="/collection/men"
                className="text-xs sm:text-sm font-bold text-[#111111] hover:text-[#858585] flex items-center gap-1 group"
              >
                <span>عرض تشكيلة الرجال كاملة</span>
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition" />
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
              {menCollection.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>

        {/* WOMEN'S COLLECTION SHOWCASE */}
        <section className="py-16 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-10 gap-4">
            <div>
              <span className="text-xs font-bold text-[#858585] uppercase tracking-widest font-mono">
                WOMEN'S STREETWEAR
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-[#111111] mt-1">
                تشكيلة النساء
              </h2>
            </div>
            <Link
              href="/collection/women"
              className="text-xs sm:text-sm font-bold text-[#111111] hover:text-[#858585] flex items-center gap-1 group"
            >
              <span>عرض تشكيلة النساء كاملة</span>
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            {womenCollection.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>

        {/* BEST SELLERS SECTION */}
        <section className="py-16 sm:py-20 bg-[#111111] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-10 gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400 mb-1 font-mono">
                  <Flame className="w-4 h-4" />
                  <span>MOST POPULAR PICKS</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  القطع الأكثر طلباً ومبيعاً
                </h2>
              </div>
              <Link
                href="/collection/best-sellers"
                className="text-xs sm:text-sm font-bold text-[#f2f2f2] hover:text-white flex items-center gap-1 group"
              >
                <span>تصفح الأكثر مبيعاً</span>
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition" />
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
              {bestSellers.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>

        {/* ALGERIAN SHIPPING BANNER */}
        <section className="py-12 bg-[#f2f2f2] border-b border-[#e5e5e5]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white rounded-2xl p-6 sm:p-10 border border-[#e5e5e5] shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-2 text-center md:text-right">
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  تغطية شاملة 100%
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-[#111111]">
                  نشحن إلى كافة الولايات الـ 58 في الجزائر 🇩🇿
                </h3>
                <p className="text-xs sm:text-sm text-[#858585] max-w-xl">
                  توصيل سريع وموثوق إلى باب منزلك أو إلى أقرب مكتب توصيل (Stop Desk) حسب اختيارك، مع إمكانية تتبع طلبيتك لحظة بلحظة.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Link
                  href="/track-order"
                  className="px-5 py-2.5 bg-[#111111] text-white text-xs sm:text-sm font-bold rounded-lg hover:bg-black transition shadow-sm"
                >
                  تتبع طلبيتك الآن
                </Link>
                <Link
                  href="/contact"
                  className="px-5 py-2.5 border border-[#111111] text-[#111111] text-xs sm:text-sm font-semibold rounded-lg hover:bg-zinc-100 transition"
                >
                  استفسر عن ولايتك
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* INSTAGRAM-STYLE GALLERY */}
        <section className="py-16 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-xl mx-auto mb-10 space-y-2">
            <span className="text-xs font-mono font-bold tracking-[0.2em] text-[#858585] uppercase">
              #5HIFT_STYLE • COMMUNITY
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#111111]">
              إطلالات من مجتمع 5HIFT في الجزائر
            </h2>
            <p className="text-xs sm:text-sm text-[#858585]">
              شاركنا إطلالتك عبر إنستغرام مع تاغ <strong>@5hift.dz</strong> لتظهر في صفحتنا الرسمية!
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {igGallery.map((item, idx) => (
              <a
                key={idx}
                href="https://instagram.com/5hift.dz"
                target="_blank"
                rel="noreferrer"
                className="group relative aspect-square rounded-xl overflow-hidden bg-[#f2f2f2] block shadow-xs hover:shadow-lg transition"
              >
                <Image
                  src={item.img}
                  alt={item.tag}
                  fill
                  className="object-cover group-hover:scale-110 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-2 text-white text-center">
                  <ExternalLink className="w-5 h-5 mb-1" />
                  <span className="text-[10px] font-mono font-bold">{item.tag}</span>
                </div>
              </a>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
