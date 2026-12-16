import { NextResponse } from "next/server";
import { db } from "@/db";
import { productImageColumns, products, productImages, productVariants, categories } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { ProductImageInputError, prepareProductImageRows } from "@/lib/product-image-storage";
import { ProductRequestError, readProductRequest } from "@/lib/product-request";
import { and, eq, inArray, or, sql } from "drizzle-orm";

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
    const imageRows = images === undefined
      ? undefined
      : await prepareProductImageRows(images, imageFiles, nameAr, true);

    const updatedProduct = await db.transaction(async (tx) => {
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
        const existingById = new Map(existingImages.map((image) => [image.id, image]));
        const retainedImageIds = new Set<number>();

        for (const image of imageRows) {
          if (image.id !== undefined) {
            const existingImage = existingById.get(image.id);
            if (!existingImage) {
              throw new ProductImageInputError("إحدى الصور لا تنتمي إلى هذا المنتج.");
            }
            if (
              image.imageUrl.startsWith("/api/product-images/") &&
              (existingImage.imageUrl !== image.imageUrl || !existingImage.hasImageData)
            ) {
              throw new ProductImageInputError("تعذر التحقق من الصورة المحفوظة لهذا المنتج.");
            }

            retainedImageIds.add(image.id);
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
              .where(and(eq(productImages.id, image.id), eq(productImages.productId, productId)));
          } else {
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
        }

        const removedImageIds = existingImages
          .map((image) => image.id)
          .filter((imageId) => !retainedImageIds.has(imageId));
        if (removedImageIds.length > 0) {
          await tx
            .delete(productImages)
            .where(and(eq(productImages.productId, productId), inArray(productImages.id, removedImageIds)));
        }
      }

      if (variants && Array.isArray(variants)) {
        await tx.delete(productVariants).where(eq(productVariants.productId, productId));
        for (const variant of variants) {
          if (variant.size && variant.colorNameAr) {
            await tx.insert(productVariants).values({
              productId,
              colorNameAr: variant.colorNameAr.trim(),
              colorNameEn: variant.colorNameEn?.trim() || variant.colorNameAr.trim(),
              colorHex: variant.colorHex || "#111111",
              size: variant.size.trim(),
              stock: parseInt(variant.stock, 10) || 0,
              sku: variant.sku?.trim() || `5H-${productId}-${variant.size}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
            });
          }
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
      return NextResponse.json({ error: err.message }, { status: 400 });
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
    await db.delete(products).where(eq(products.id, productId));
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Delete product error:", err);
    return NextResponse.json({ error: "فشل حذف المنتج" }, { status: 500 });
  }
}
