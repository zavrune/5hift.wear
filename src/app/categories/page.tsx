import Link from "next/image";
import Image from "next/image";
import LinkComponent from "next/link";
import { db } from "@/db";
import { categories, products } from "@/db/schema";
import Header from "@/components/Header";
import AnnouncementBar from "@/components/AnnouncementBar";
import Footer from "@/components/Footer";
import { ArrowLeft, Layers } from "lucide-react";
import { and, asc, eq, sql } from "drizzle-orm";

export const revalidate = 0;

export default async function CategoriesPage() {
  const categoryList = await db
    .select({
      id: categories.id,
      nameAr: categories.nameAr,
      nameEn: categories.nameEn,
      slug: categories.slug,
      description: categories.description,
      image: categories.image,
      productCount: sql<number>`count(${products.id})::int`,
    })
    .from(categories)
    .leftJoin(products, and(eq(categories.id, products.categoryId), eq(products.status, "active")))
    .groupBy(categories.id)
    .orderBy(asc(categories.displayOrder));

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <AnnouncementBar />
      <Header />

      <main className="flex-1 py-12 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        {/* Header */}
        <div className="mb-12 text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f2f2f2] text-[#111111] text-xs font-bold font-mono">
            <Layers className="w-3.5 h-3.5" />
            <span>5HIFT CATEGORIES</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-[#111111]">
            تصنيفات ملابس 5HIFT
          </h1>
          <p className="text-xs sm:text-sm text-[#858585]">
            تصفح تشكيلاتنا العصرية من هوديز، تيشرتات أوفرسايز، سراويل كارجو، جاكيتات وإكسسوارات صممت خصيصاً لتناسب أسلوبك.
          </p>
        </div>

        {/* Categories Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {categoryList.map((cat) => (
            <LinkComponent
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className="group flex flex-col bg-white rounded-2xl border border-[#e5e5e5] overflow-hidden hover:shadow-xl transition-all duration-300"
            >
              <div className="relative aspect-4/5 bg-[#f2f2f2] overflow-hidden">
                <Image
                  src={cat.image || "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg"}
                  alt={cat.nameAr}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-5 text-white">
                  <span className="text-xs font-mono uppercase text-[#f2f2f2]/80 tracking-wider">
                    {cat.nameEn}
                  </span>
                  <h2 className="text-xl font-black">{cat.nameAr}</h2>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#858585] line-clamp-1">
                    {cat.description || "تشكيلة عصرية حصرية"}
                  </p>
                  <span className="text-[11px] font-bold text-[#111111] mt-1 block">
                    {cat.productCount} قطعة متوفرة
                  </span>
                </div>
                <div className="w-8 h-8 rounded-full bg-[#f2f2f2] group-hover:bg-[#111111] group-hover:text-white flex items-center justify-center transition">
                  <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition" />
                </div>
              </div>
            </LinkComponent>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}
