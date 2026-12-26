import { NextResponse } from "next/server";
import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { productImages, products } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { PRODUCT_IMAGE_ROUTE_PREFIX } from "@/lib/product-image-storage";
import {
  createProductImageNotFoundResponse,
  createProductImageResponse,
  hasValidProductImagePayload,
  PRODUCT_IMAGE_CACHE_CONTROL,
} from "@/lib/product-image-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
      return createProductImageNotFoundResponse();
    }

    const [image] = await db
      .select({
        imageData: productImages.imageData,
        contentType: productImages.contentType,
        productStatus: products.status,
      })
      .from(productImages)
      .innerJoin(products, eq(productImages.productId, products.id))
      .where(
        and(
          eq(productImages.imageUrl, `${PRODUCT_IMAGE_ROUTE_PREFIX}${token}`),
          isNotNull(productImages.imageData),
        ),
      )
      .limit(1);

    if (!hasValidProductImagePayload(image)) {
      return createProductImageNotFoundResponse();
    }

    const isAdmin = image.productStatus === "active" ? false : Boolean(await getAdminSession());
    return createProductImageResponse(image, isAdmin);
  } catch (error) {
    console.error("Fetch product image error:", error);
    return NextResponse.json(
      { error: "فشل تحميل صورة المنتج" },
      { status: 500, headers: { "Cache-Control": PRODUCT_IMAGE_CACHE_CONTROL } },
    );
  }
}
