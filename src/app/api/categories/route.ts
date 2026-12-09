import { NextResponse } from "next/server";
import { db } from "@/db";
import { categories, products } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { asc, eq, sql } from "drizzle-orm";

export async function GET() {
  try {
    const list = await db
      .select({
        id: categories.id,
        nameAr: categories.nameAr,
        nameEn: categories.nameEn,
        slug: categories.slug,
        description: categories.description,
        image: categories.image,
        displayOrder: categories.displayOrder,
        createdAt: categories.createdAt,
        productCount: sql<number>`count(${products.id})::int`,
      })
      .from(categories)
      .leftJoin(products, eq(categories.id, products.categoryId))
      .groupBy(categories.id)
      .orderBy(asc(categories.displayOrder), asc(categories.id));

    return NextResponse.json({ categories: list });
  } catch (err) {
    console.error("Categories fetch error:", err);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بالقيام بهذه العملية" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { nameAr, nameEn, slug, description, image, displayOrder } = body;

    if (!nameAr || !nameEn || !slug) {
      return NextResponse.json({ error: "يرجى ملء جميع الحقول الإلزامية" }, { status: 400 });
    }

    const cleanSlug = slug
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");

    const [created] = await db
      .insert(categories)
      .values({
        nameAr: nameAr.trim(),
        nameEn: nameEn.trim(),
        slug: cleanSlug,
        description: description?.trim() || null,
        image: image?.trim() || null,
        displayOrder: Number(displayOrder) || 0,
      })
      .returning();

    return NextResponse.json({ success: true, category: created });
  } catch (err: any) {
    console.error("Category creation error:", err);
    if (err?.code === "23505") {
      return NextResponse.json({ error: "الاسم المستعار (slug) مستخدم بالفعل" }, { status: 400 });
    }
    return NextResponse.json({ error: "فشل إنشاء التصنيف" }, { status: 500 });
  }
}
