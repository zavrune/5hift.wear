import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/db";
import { productImageColumns, products, productImages, productVariants, categories } from "@/db/schema";
import Header from "@/components/Header";
import AnnouncementBar from "@/components/AnnouncementBar";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import { Sparkles, Flame, Users, Shirt } from "lucide-react";
import { and, desc, eq, or, sql } from "drizzle-orm";

export const revalidate = 0;

interface PageProps {
  params: Promise<{ type: string }>;
}

export default async function CollectionPage({ params }: PageProps) {
  const { type } = await params;

  let title = "";
  let subtitle = "";
  let englishTag = "";
  let condition: any = eq(products.status, "active");

  if (type === "men") {
    title = "تشكيلة الرجال";
    subtitle = "أزياء وستريتوير رجالي عصري بخامات قطنية نقية وتصاميم مريحة للخرجات اليومية.";
    englishTag = "MEN'S COLLECTION";
    condition = and(
      eq(products.status, "active"),
      or(eq(products.gender, "men"), eq(products.gender, "unisex"))
    );
  } else if (type === "women") {
    title = "تشكيلة النساء";
    subtitle = "تشكيلة نسائية تجمع بين راحة الستريتوير والأناقة العصرية بمقاسات مريحة وتفاصيل جريئة.";
    englishTag = "WOMEN'S COLLECTION";
    condition = and(
      eq(products.status, "active"),
      or(eq(products.gender, "women"), eq(products.gender, "unisex"))
    );
  } else if (type === "new-arrivals") {
    title = "وصل حديثاً";
    subtitle = "أحدث الإصدارات التي تم تنزيلها في متجر 5HIFT لشهر 2025/2026.";
    englishTag = "NEW ARRIVALS • DROP";
    condition = and(eq(products.status, "active"), eq(products.isNewArrival, true));
  } else if (type === "best-sellers") {
    title = "الأكثر مبيعاً";
    subtitle = "القطع التي نالت إعجاب زبائننا في مختلف ولايات الجزائر والأكثر تكراراً في الطلبات.";
    englishTag = "BEST SELLERS";
    condition = and(eq(products.status, "active"), eq(products.isBestSeller, true));
  } else {
    notFound();
  }

  const productList = await db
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
    .where(condition)
    .orderBy(desc(products.createdAt));

  const pIds = productList.map((p) => p.id);
  let images: any[] = [];
  let variants: any[] = [];

  if (pIds.length > 0) {
    images = await db
      .select(productImageColumns)
      .from(productImages)
      .where(sql`${productImages.productId} IN ${pIds}`)
      .orderBy(productImages.displayOrder);

    variants = await db
      .select()
      .from(productVariants)
      .where(sql`${productVariants.productId} IN ${pIds}`);
  }

  const fullProducts = productList.map((p) => ({
    ...p,
    images: images.filter((img) => img.productId === p.id),
    variants: variants.filter((v) => v.productId === p.id),
  }));

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <AnnouncementBar />
      <Header />

      <main className="flex-1 py-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-[#858585] mb-6">
          <Link href="/" className="hover:text-[#111111] transition">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="text-[#111111] font-bold">{title}</span>
        </nav>

        {/* Collection Hero Header */}
        <div className="bg-[#111111] text-white rounded-2xl p-6 sm:p-10 mb-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="text-xs font-mono tracking-widest text-[#858585] uppercase">
              {englishTag}
            </span>
            <h1 className="text-3xl sm:text-4xl font-black">{title}</h1>
            <p className="text-xs sm:text-sm text-[#858585] max-w-xl">{subtitle}</p>
          </div>
          <div className="text-left bg-white/10 px-4 py-2 rounded-xl text-xs font-mono">
            <span>{fullProducts.length} قطعة متوفرة</span>
          </div>
        </div>

        {/* Product Grid */}
        {fullProducts.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            {fullProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <div className="py-20 text-center bg-[#f9f9f9] rounded-2xl border border-[#e5e5e5] p-8 space-y-4">
            <p className="text-base font-bold text-[#111111]">
              لا توجد منتجات متوفرة حالياً في هذه التشكيلة.
            </p>
            <Link
              href="/"
              className="inline-block px-5 py-2.5 bg-[#111111] text-white text-xs font-bold rounded-lg hover:bg-black transition"
            >
              العودة إلى الصفحة الرئيسية
            </Link>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
