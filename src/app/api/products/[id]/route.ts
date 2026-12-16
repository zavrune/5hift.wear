import { NextResponse } from "next/server";
import { db } from "@/db";
import { products, productImages, productVariants, categories } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { eq, or } from "drizzle-orm";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const isNumeric = /^\d+$/.test(id);

    const condition = isNumeric
      ? or(eq(products.id, parseInt(id, 10)), eq(products.slug, id))
      : eq(products.slug, id);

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
        updatedAt: products.updatedAt,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(condition)
      .limit(1);

    if (!product) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    if (product.status !== "active" && !(await getAdminSession())) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    const images = await db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, product.id))
      .orderBy(productImages.displayOrder);

    const variants = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, product.id));

    return NextResponse.json({
      product: {
        ...product,
        images,
        variants,
        totalStock: variants.reduce((acc, v) => acc + (v.stock || 0), 0),
      },
    });
  } catch (err) {
    console.error("Get product error:", err);
    return NextResponse.json({ error: "فشل تحميل بيانات المنتج" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بالقيام بهذه العملية" }, { status: 401 });
  }

  const { id } = await params;
  const productId = parseInt(id, 10);
  if (isNaN(productId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const {
      nameAr,
      nameEn,
      slug,
      descriptionAr,
      descriptionEn,
      price,
      discountPrice,
      categoryId,
      gender,
      status,
      isFeatured,
      isNewArrival,
      isBestSeller,
      images,
      variants,
    } = body;

    const [updatedProduct] = await db
      .update(products)
      .set({
        nameAr: nameAr.trim(),
        nameEn: nameEn.trim(),
        slug: slug.toLowerCase().trim(),
        descriptionAr: descriptionAr?.trim() || null,
        descriptionEn: descriptionEn?.trim() || null,
        price: parseInt(price, 10),
        discountPrice: discountPrice ? parseInt(discountPrice, 10) : null,
        categoryId: categoryId ? parseInt(categoryId, 10) : null,
        gender: gender || "unisex",
        status: status || "active",
        isFeatured: Boolean(isFeatured),
        isNewArrival: Boolean(isNewArrival),
        isBestSeller: Boolean(isBestSeller),
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId))
      .returning();

    // Update images if provided
    if (images && Array.isArray(images)) {
      await db.delete(productImages).where(eq(productImages.productId, productId));
      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        if (img.imageUrl?.trim()) {
          await db.insert(productImages).values({
            productId: productId,
            imageUrl: img.imageUrl.trim(),
            altText: img.altText?.trim() || updatedProduct.nameAr,
            displayOrder: i,
            isPrimary: i === 0 || Boolean(img.isPrimary),
          });
        }
      }
    }

    // Update variants if provided
    if (variants && Array.isArray(variants)) {
      await db.delete(productVariants).where(eq(productVariants.productId, productId));
      for (const v of variants) {
        if (v.size && v.colorNameAr) {
          await db.insert(productVariants).values({
            productId: productId,
            colorNameAr: v.colorNameAr.trim(),
            colorNameEn: v.colorNameEn?.trim() || v.colorNameAr.trim(),
            colorHex: v.colorHex || "#111111",
            size: v.size.trim(),
            stock: parseInt(v.stock, 10) || 0,
            sku: v.sku?.trim() || `5H-${productId}-${v.size}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
          });
        }
      }
    }

    return NextResponse.json({ success: true, product: updatedProduct });
  } catch (err: any) {
    console.error("Update product error:", err);
    if (err?.code === "23505") {
      return NextResponse.json({ error: "الاسم المستعار (slug) مستخدم بالفعل" }, { status: 400 });
    }
    return NextResponse.json({ error: "فشل تحديث المنتج" }, { status: 500 });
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
  const productId = parseInt(id, 10);
  if (isNaN(productId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  try {
    await db.delete(products).where(eq(products.id, productId));
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Delete product error:", err);
    return NextResponse.json({ error: "فشل حذف المنتج" }, { status: 500 });
  }
}
