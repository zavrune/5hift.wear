import { NextResponse } from "next/server";
import { db } from "@/db";
import { productImageColumns, products, productImages, productVariants, categories, orderItems } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { ProductImageInputError, prepareProductImageRows } from "@/lib/product-image-storage";
import { planProductImageUpdates } from "@/lib/product-image-updates";
import {
  planProductVariantUpdates,
  ProductVariantUpdateError,
  STALE_PRODUCT_STOCK_MESSAGE,
} from "@/lib/product-variant-updates";
import { ProductRequestError, readProductRequest } from "@/lib/product-request";
import { and, eq, inArray, or, sql } from "drizzle-orm";

export const runtime = "nodejs";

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
      .select(productImageColumns)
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
      images,
      variants,
    } = body;

    if (typeof nameAr !== "string" || !nameAr.trim() || typeof nameEn !== "string" || !nameEn.trim() || typeof slug !== "string" || !slug.trim() || !price) {
      return NextResponse.json({ error: "يرجى ملء الحقول الأساسية المطلوبة" }, { status: 400 });
    }

    if (images === undefined && imageFiles.size > 0) {
      throw new ProductImageInputError("ملفات الصور مرفقة دون بيانات صور المنتج.");
    }
    if (variants !== undefined && !Array.isArray(variants)) {
      return NextResponse.json({ error: "بيانات المقاسات والألوان غير صالحة" }, { status: 400 });
    }

    const imageRows = images === undefined
      ? undefined
      : await prepareProductImageRows(images, imageFiles, nameAr, true);

    const updatedProduct = await db.transaction(async (tx) => {
      // Serialize edits with checkout, which locks the same product before reading its variants.
      const [lockedProduct] = await tx
        .select({ id: products.id })
        .from(products)
        .where(eq(products.id, productId))
        .limit(1)
        .for("update");
      if (!lockedProduct) return null;

      const [updated] = await tx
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

      if (!updated) return null;

      if (imageRows) {
        const existingImages = await tx
          .select({
            id: productImages.id,
            imageUrl: productImages.imageUrl,
            hasImageData: sql<boolean>`${productImages.imageData} IS NOT NULL`,
          })
          .from(productImages)
          .where(eq(productImages.productId, productId));
        const updatePlan = planProductImageUpdates(existingImages, imageRows);

        for (const image of updatePlan.updates) {
          await tx
            .update(productImages)
            .set({
              imageUrl: image.imageUrl,
              altText: image.altText,
              displayOrder: image.displayOrder,
              isPrimary: image.isPrimary,
              ...(image.imageData === undefined
                ? {}
                : { imageData: image.imageData, contentType: image.contentType ?? null }),
            })
            .where(and(eq(productImages.id, image.id!), eq(productImages.productId, productId)));
        }

        for (const image of updatePlan.inserts) {
          await tx.insert(productImages).values({
            productId,
            imageUrl: image.imageUrl,
            imageData: image.imageData ?? null,
            contentType: image.contentType ?? null,
            altText: image.altText,
            displayOrder: image.displayOrder,
            isPrimary: image.isPrimary,
          });
        }

        if (updatePlan.removedImageIds.length > 0) {
          await tx
            .delete(productImages)
            .where(and(eq(productImages.productId, productId), inArray(productImages.id, updatePlan.removedImageIds)));
        }
      }

      if (variants !== undefined) {
        const existingVariants = await tx
          .select({
            id: productVariants.id,
            colorNameAr: productVariants.colorNameAr,
            colorNameEn: productVariants.colorNameEn,
            colorHex: productVariants.colorHex,
            size: productVariants.size,
            stock: productVariants.stock,
            stockVersion: productVariants.stockVersion,
            sku: productVariants.sku,
          })
          .from(productVariants)
          .where(eq(productVariants.productId, productId))
          .orderBy(productVariants.id)
          .for("update");
        const existingVariantIds = existingVariants.map((variant) => variant.id);
        const referencedOrderItems = existingVariantIds.length === 0
          ? []
          : await tx
              .select({ variantId: orderItems.variantId })
              .from(orderItems)
              .where(inArray(orderItems.variantId, existingVariantIds));
        const referencedVariantIds = new Set(
          referencedOrderItems.flatMap((item) => item.variantId === null ? [] : [item.variantId]),
        );
        const updatePlan = planProductVariantUpdates(existingVariants, variants, referencedVariantIds);

        for (const variant of updatePlan.updates) {
          const identityValues = {
            colorNameAr: variant.colorNameAr,
            colorNameEn: variant.colorNameEn,
            colorHex: variant.colorHex,
            size: variant.size,
            sku: variant.sku,
          };
          const variantCondition = and(
            eq(productVariants.id, variant.id),
            eq(productVariants.productId, productId),
          );

          if (variant.stock === undefined) {
            // The Admin did not edit stock. Never write the form's stale snapshot
            // back when only product details or variant identity changed.
            await tx
              .update(productVariants)
              .set(identityValues)
              .where(variantCondition);
            continue;
          }

          const [stockUpdated] = await tx
            .update(productVariants)
            .set({
              ...identityValues,
              stock: variant.stock,
              stockVersion: sql`${productVariants.stockVersion} + 1`,
            })
            .where(and(
              variantCondition,
              eq(productVariants.stockVersion, variant.expectedStockVersion!),
            ))
            .returning({ id: productVariants.id });
          if (!stockUpdated) {
            throw new ProductVariantUpdateError("stale-stock", STALE_PRODUCT_STOCK_MESSAGE);
          }
        }

        for (const variant of updatePlan.inserts) {
          await tx.insert(productVariants).values({
            productId,
            colorNameAr: variant.colorNameAr,
            colorNameEn: variant.colorNameEn,
            colorHex: variant.colorHex,
            size: variant.size,
            stock: variant.stock,
            sku: variant.sku || `5H-${productId}-${variant.size}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
          });
        }

        if (updatePlan.deletes.length > 0) {
          await tx
            .delete(productVariants)
            .where(and(eq(productVariants.productId, productId), inArray(productVariants.id, updatePlan.deletes)));
        }
      }

      return updated;
    });

    if (!updatedProduct) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    return NextResponse.json({ success: true, product: updatedProduct });
  } catch (err: any) {
    if (err instanceof ProductRequestError || err instanceof ProductImageInputError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof ProductVariantUpdateError) {
      const status = err.code === "historical-variant-modified"
        || err.code === "historical-variant-removed"
        || err.code === "stale-stock"
        ? 409
        : 400;
      return NextResponse.json({ error: err.message }, { status });
    }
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
    const deletion = await db.transaction(async (tx) => {
      // Match checkout's product lock so a concurrent order cannot appear
      // between the history check and the product/variant cascade.
      const [lockedProduct] = await tx
        .select({ id: products.id })
        .from(products)
        .where(eq(products.id, productId))
        .limit(1)
        .for("update");
      if (!lockedProduct) return "missing" as const;

      const [historicalOrderItem] = await tx
        .select({ id: orderItems.id })
        .from(orderItems)
        .where(eq(orderItems.productId, productId))
        .limit(1);
      if (historicalOrderItem) return "referenced" as const;

      const [deletedProduct] = await tx
        .delete(products)
        .where(eq(products.id, productId))
        .returning({ id: products.id });
      return deletedProduct ? "deleted" as const : "missing" as const;
    });

    if (deletion === "missing") {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }
    if (deletion === "referenced") {
      return NextResponse.json(
        { error: "لا يمكن حذف هذا المنتج لأنه مرتبط بطلبات سابقة. غيّر حالته بدلاً من حذفه." },
        { status: 409 },
      );
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    if (typeof err === "object" && err !== null && "code" in err && err.code === "23503") {
      return NextResponse.json(
        { error: "لا يمكن حذف هذا المنتج لأنه مرتبط بطلبات سابقة. غيّر حالته بدلاً من حذفه." },
        { status: 409 },
      );
    }
    console.error("Delete product error:", err);
    return NextResponse.json({ error: "فشل حذف المنتج" }, { status: 500 });
  }
}
