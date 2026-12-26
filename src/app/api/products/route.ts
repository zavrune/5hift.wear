import { NextResponse } from "next/server";
import { db } from "@/db";
import { productImageColumns, products, productImages, productVariants, categories } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { ProductImageInputError, prepareProductImageRows } from "@/lib/product-image-storage";
import { ProductRequestError, readProductRequest } from "@/lib/product-request";
import { getProductStatusCondition } from "@/lib/product-visibility";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const categorySlug = searchParams.get("category");
    const gender = searchParams.get("gender");
    const status = searchParams.get("status");
    const featured = searchParams.get("featured");
    const newArrival = searchParams.get("newArrival");
    const bestSeller = searchParams.get("bestSeller");
    const search = searchParams.get("search");
    const sort = searchParams.get("sort");
    const limit = searchParams.get("limit") ? parseInt(searchParams.get("limit")!, 10) : undefined;
    const includeAll = searchParams.get("includeAll") === "true";

    if (includeAll && !(await getAdminSession())) {
      return NextResponse.json({ error: "غير مصرح لك بالقيام بهذه العملية" }, { status: 401 });
    }

    const conditions = [];
    const statusCondition = getProductStatusCondition(includeAll, status);
    if (statusCondition) conditions.push(statusCondition);

    if (gender && gender !== "all") {
      conditions.push(or(eq(products.gender, gender), eq(products.gender, "unisex")));
    }

    if (featured === "true") {
      conditions.push(eq(products.isFeatured, true));
    }

    if (newArrival === "true") {
      conditions.push(eq(products.isNewArrival, true));
    }

    if (bestSeller === "true") {
      conditions.push(eq(products.isBestSeller, true));
    }

    if (categorySlug) {
      const [matchedCat] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, categorySlug))
        .limit(1);

      if (matchedCat) {
        conditions.push(eq(products.categoryId, matchedCat.id));
      }
    }

    if (search) {
      const s = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(products.nameAr, s),
          ilike(products.nameEn, s),
          ilike(products.descriptionAr, s),
          ilike(products.descriptionEn, s)
        )
      );
    }

    let query = db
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
      .$dynamic();

    if (conditions.length > 0) {
      query = query.where(and(...conditions));
    }

    if (sort === "price_asc") {
      query = query.orderBy(products.price);
    } else if (sort === "price_desc") {
      query = query.orderBy(desc(products.price));
    } else {
      query = query.orderBy(desc(products.createdAt));
    }

    if (limit) {
      query = query.limit(limit);
    }

    const rawProducts = await query;

    if (rawProducts.length === 0) {
      return NextResponse.json({ products: [] });
    }

    const productIds = rawProducts.map((p) => p.id);

    // Fetch images and variants
    const allImages = await db
      .select(productImageColumns)
      .from(productImages)
      .where(sql`${productImages.productId} IN ${productIds}`)
      .orderBy(productImages.displayOrder);

    const allVariants = await db
      .select()
      .from(productVariants)
      .where(sql`${productVariants.productId} IN ${productIds}`);

    const result = rawProducts.map((p) => ({
      ...p,
      images: allImages.filter((img) => img.productId === p.id),
      variants: allVariants.filter((v) => v.productId === p.id),
      totalStock: allVariants
        .filter((v) => v.productId === p.id)
        .reduce((sum, v) => sum + (v.stock || 0), 0),
    }));

    return NextResponse.json({ products: result });
  } catch (err) {
    console.error("Fetch products error:", err);
    return NextResponse.json({ error: "Failed to fetch products" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح لك بالقيام بهذه العملية" }, { status: 401 });
  }

  try {
    const { body, imageFiles } = await readProductRequest(request);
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
      images = [],
      variants = [],
    } = body;

    if (typeof nameAr !== "string" || !nameAr.trim() || typeof nameEn !== "string" || !nameEn.trim() || typeof slug !== "string" || !slug.trim() || !price) {
      return NextResponse.json({ error: "يرجى ملء الحقول الأساسية المطلوبة" }, { status: 400 });
    }

    const imageRows = await prepareProductImageRows(images, imageFiles, nameAr, false);
    const cleanSlug = slug
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");

    const newProduct = await db.transaction(async (tx) => {
      const [createdProduct] = await tx
        .insert(products)
        .values({
          nameAr: nameAr.trim(),
          nameEn: nameEn.trim(),
          slug: cleanSlug,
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
        })
        .returning();

      if (imageRows.length > 0) {
        await tx.insert(productImages).values(imageRows.map((image) => ({
          productId: createdProduct.id,
          imageUrl: image.imageUrl,
          imageData: image.imageData ?? null,
          contentType: image.contentType ?? null,
          altText: image.altText,
          displayOrder: image.displayOrder,
          isPrimary: image.isPrimary,
        })));
      }

      if (variants.length > 0) {
        for (const variant of variants) {
          if (variant.size && variant.colorNameAr) {
            await tx.insert(productVariants).values({
              productId: createdProduct.id,
              colorNameAr: variant.colorNameAr.trim(),
              colorNameEn: variant.colorNameEn?.trim() || variant.colorNameAr.trim(),
              colorHex: variant.colorHex || "#111111",
              size: variant.size.trim(),
              stock: parseInt(variant.stock, 10) || 0,
              sku: variant.sku?.trim() || `5H-${createdProduct.id}-${variant.size}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
            });
          }
        }
      }

      return createdProduct;
    });

    return NextResponse.json({ success: true, product: newProduct });
  } catch (err: any) {
    if (err instanceof ProductRequestError || err instanceof ProductImageInputError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Create product error:", err);
    if (err?.code === "23505") {
      return NextResponse.json({ error: "الاسم المستعار (slug) مستخدم بالفعل لمنتج آخر" }, { status: 400 });
    }
    return NextResponse.json({ error: "فشل حفظ المنتج الجديد" }, { status: 500 });
  }
}
