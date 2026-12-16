import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/db";
import { productImageColumns, categories, products, productImages, productVariants } from "@/db/schema";
import Header from "@/components/Header";
import AnnouncementBar from "@/components/AnnouncementBar";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import { ArrowRight, SlidersHorizontal } from "lucide-react";
import { and, desc, eq, sql } from "drizzle-orm";

export const revalidate = 0;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function CategoryDetailPage({ params }: PageProps) {
  const { slug } = await params;

  const [category] = await db
    .select()
    .from(categories)
    .where(eq(categories.slug, slug))
    .limit(1);

  if (!category) {
    notFound();
  }

  // Fetch products in this category
  const categoryProducts = await db
    .select({
      id: products.id,
      nameAr: products.nameAr,
      nameEn: products.nameEn,
      slug: products.slug,
      descriptionAr: products.descriptionAr,
      price: products.price,
      discountPrice: products.discountPrice,
      categoryId: products.categoryId,
      categoryNameAr: sql<string>`${category.nameAr}`,
      gender: products.gender,
      isFeatured: products.isFeatured,
      isNewArrival: products.isNewArrival,
      isBestSeller: products.isBestSeller,
      createdAt: products.createdAt,
    })
    .from(products)
    .where(and(eq(products.categoryId, category.id), eq(products.status, "active")))
    .orderBy(desc(products.createdAt));

  const pIds = categoryProducts.map((p) => p.id);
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

  const fullProducts = categoryProducts.map((p) => ({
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
          <Link href="/categories" className="hover:text-[#111111] transition">
            التصنيفات
          </Link>
          <span>/</span>
          <span className="text-[#111111] font-bold">{category.nameAr}</span>
        </nav>

        {/* Category Header */}
        <div className="bg-[#111111] text-white rounded-2xl p-6 sm:p-10 mb-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="text-xs font-mono tracking-widest text-[#858585] uppercase">
              {category.nameEn} COLLECTION
            </span>
            <h1 className="text-3xl sm:text-4xl font-black">{category.nameAr}</h1>
            <p className="text-xs sm:text-sm text-[#858585] max-w-xl">
              {category.description || "أحدث القطع والتصاميم الحصرية بجودة عالية في الجزائر."}
            </p>
          </div>
          <div className="text-left bg-white/10 px-4 py-2 rounded-xl text-xs font-mono">
            <span>{fullProducts.length} قطع متوفرة</span>
          </div>
        </div>

        {/* Products Grid */}
        {fullProducts.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            {fullProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="py-20 text-center bg-[#f9f9f9] rounded-2xl border border-[#e5e5e5] p-8 space-y-4">
            <p className="text-base font-bold text-[#111111]">
              لا توجد منتجات مضافة في هذا التصنيف حالياً.
            </p>
            <p className="text-xs text-[#858585]">
              ترقبوا وصول الدفعة الجديدة قريباً، أو تفضلوا بتصفح باقي التصنيفات المتوفرة.
            </p>
            <div>
              <Link
                href="/categories"
                className="inline-block px-5 py-2.5 bg-[#111111] text-white text-xs font-bold rounded-lg hover:bg-black transition"
              >
                تصفح باقي التصنيفات
              </Link>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
