import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/db";
import { productImageColumns, products, productImages, productVariants, categories } from "@/db/schema";
import Header from "@/components/Header";
import AnnouncementBar from "@/components/AnnouncementBar";
import Footer from "@/components/Footer";
import ProductPageClient from "@/components/ProductPageClient";
import { and, eq, ne, or, sql } from "drizzle-orm";

export const revalidate = 0;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const isNumeric = /^\d+$/.test(slug);

  const condition = and(
    eq(products.status, "active"),
    isNumeric
      ? or(eq(products.id, parseInt(slug, 10)), eq(products.slug, slug))
      : eq(products.slug, slug),
  );

  const [product] = await db.select().from(products).where(condition).limit(1);

  if (!product) {
    return {
      title: "المنتج غير موجود | 5HIFT",
    };
  }

  return {
    title: `${product.nameAr} | 5HIFT Algeria`,
    description: product.descriptionAr || `${product.nameAr} من تشكيلة 5HIFT ستريتوير في الجزائر. الدفع عند الاستلام.`,
    openGraph: {
      title: `${product.nameAr} | 5HIFT`,
      description: product.descriptionAr || undefined,
    },
  };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const isNumeric = /^\d+$/.test(slug);

  const condition = and(
    eq(products.status, "active"),
    isNumeric
      ? or(eq(products.id, parseInt(slug, 10)), eq(products.slug, slug))
      : eq(products.slug, slug),
  );

  const [product] = await db
    .select({
      id: products.id,
      nameAr: products.nameAr,
      nameEn: products.nameEn,
      slug: products.slug,
      descriptionAr: products.descriptionAr,
      descriptionEn: products.descriptionEn,
      price: products.price,
      discountPrice: products.discountPrice,
      categoryId: products.categoryId,
      categoryNameAr: categories.nameAr,
      categoryNameEn: categories.nameEn,
      categorySlug: categories.slug,
      gender: products.gender,
      status: products.status,
      isFeatured: products.isFeatured,
      isNewArrival: products.isNewArrival,
      isBestSeller: products.isBestSeller,
      createdAt: products.createdAt,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(condition)
    .limit(1);

  if (!product) {
    notFound();
  }

  // Images & Variants
  const images = await db
    .select(productImageColumns)
    .from(productImages)
    .where(eq(productImages.productId, product.id))
    .orderBy(productImages.displayOrder);

  const variants = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, product.id));

  // Related products (same category or general)
  const related = await db
    .select({
      id: products.id,
      nameAr: products.nameAr,
      nameEn: products.nameEn,
      slug: products.slug,
      price: products.price,
      discountPrice: products.discountPrice,
      categoryId: products.categoryId,
      categoryNameAr: categories.nameAr,
      isNewArrival: products.isNewArrival,
      isBestSeller: products.isBestSeller,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(and(eq(products.status, "active"), ne(products.id, product.id)))
    .limit(4);

  const relatedIds = related.map((r) => r.id);
  let relatedImages: any[] = [];
  if (relatedIds.length > 0) {
    relatedImages = await db
      .select(productImageColumns)
      .from(productImages)
      .where(sql`${productImages.productId} IN ${relatedIds}`);
  }

  const relatedWithImages = related.map((r) => ({
    ...r,
    images: relatedImages.filter((im) => im.productId === r.id),
  }));

  const fullProduct = {
    ...product,
    images,
    variants,
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <ProductPageClient product={fullProduct} relatedProducts={relatedWithImages} />
      </main>
      <Footer />
    </div>
  );
}
