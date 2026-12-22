import { NextResponse } from "next/server";
import { db } from "@/db";
import { productImageColumns, productVariants, products, productImages } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { and, eq, sql } from "drizzle-orm";

export async function GET(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const lowStockOnly = searchParams.get("lowStock") === "true";

    const allVariants = await db
      .select({
        id: productVariants.id,
        productId: productVariants.productId,
        productNameAr: products.nameAr,
        productNameEn: products.nameEn,
        productSlug: products.slug,
        colorNameAr: productVariants.colorNameAr,
        colorNameEn: productVariants.colorNameEn,
        colorHex: productVariants.colorHex,
        size: productVariants.size,
        stock: productVariants.stock,
        stockVersion: productVariants.stockVersion,
        sku: productVariants.sku,
      })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .orderBy(products.nameAr, productVariants.size);

    const filtered = lowStockOnly
      ? allVariants.filter((v) => v.stock <= 5)
      : allVariants;

    // Get images
    const productIds = Array.from(new Set(allVariants.map((v) => v.productId)));
    let images: any[] = [];
    if (productIds.length > 0) {
      images = await db
        .select(productImageColumns)
        .from(productImages)
        .where(sql`${productImages.productId} IN ${productIds}`);
    }

    const result = filtered.map((v) => {
      const img = images.find((im) => im.productId === v.productId && im.isPrimary) ||
        images.find((im) => im.productId === v.productId);
      return {
        ...v,
        imageUrl: img ? img.imageUrl : null,
      };
    });

    return NextResponse.json({ variants: result });
  } catch (err) {
    console.error("Fetch inventory error:", err);
    return NextResponse.json({ error: "فشل تحميل المخزون" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const id = Number(body?.variantId);
    const newStock = Number(body?.stock);
    const expectedStock = Number(body?.expectedStock);
    const expectedStockVersion = Number(body?.expectedStockVersion);

    if (
      !Number.isSafeInteger(id) || id <= 0
      || !Number.isSafeInteger(newStock) || newStock < 0
      || !Number.isSafeInteger(expectedStock) || expectedStock < 0
      || !Number.isSafeInteger(expectedStockVersion) || expectedStockVersion < 0
    ) {
      return NextResponse.json({ error: "بيانات المخزون أو نسخته الأصلية غير صالحة" }, { status: 400 });
    }

    const [updated] = await db
      .update(productVariants)
      .set({
        stock: newStock,
        stockVersion: sql`${productVariants.stockVersion} + 1`,
      })
      .where(and(
        eq(productVariants.id, id),
        eq(productVariants.stock, expectedStock),
        eq(productVariants.stockVersion, expectedStockVersion),
      ))
      .returning();

    if (!updated) {
      return NextResponse.json({
        error: "تغير المخزون منذ تحميل البيانات. أعد تحميل المخزون ثم أعد تطبيق تعديلك.",
      }, { status: 409 });
    }

    return NextResponse.json({ success: true, variant: updated });
  } catch (err) {
    console.error("Update inventory error:", err);
    return NextResponse.json({ error: "فشل تحديث المخزون" }, { status: 500 });
  }
}
