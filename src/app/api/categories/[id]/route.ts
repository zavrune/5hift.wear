import { NextResponse } from "next/server";
import { db } from "@/db";
import { categories, products } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { eq } from "drizzle-orm";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بالقيام بهذه العملية" }, { status: 401 });
  }

  const { id } = await params;
  const categoryId = parseInt(id, 10);
  if (isNaN(categoryId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const { nameAr, nameEn, slug, description, image, displayOrder } = body;

    const [updated] = await db
      .update(categories)
      .set({
        nameAr: nameAr.trim(),
        nameEn: nameEn.trim(),
        slug: slug.toLowerCase().trim(),
        description: description?.trim() || null,
        image: image?.trim() || null,
        displayOrder: Number(displayOrder) || 0,
      })
      .where(eq(categories.id, categoryId))
      .returning();

    return NextResponse.json({ success: true, category: updated });
  } catch (err) {
    console.error("Update category error:", err);
    return NextResponse.json({ error: "فشل تحديث التصنيف" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بالقيام بهذه العملية" }, { status: 401 });
  }

  const { id } = await params;
  const categoryId = parseInt(id, 10);
  if (isNaN(categoryId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  try {
    // Unlink products before deletion
    await db
      .update(products)
      .set({ categoryId: null })
      .where(eq(products.categoryId, categoryId));

    await db.delete(categories).where(eq(categories.id, categoryId));

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Delete category error:", err);
    return NextResponse.json({ error: "فشل حذف التصنيف" }, { status: 500 });
  }
}
