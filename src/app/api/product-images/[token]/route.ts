import { NextResponse } from "next/server";
import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { productImages, products } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { PRODUCT_IMAGE_ROUTE_PREFIX } from "@/lib/product-image-storage";

const allowedContentTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
      return new NextResponse(null, { status: 404 });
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

    if (!image?.imageData || !image.contentType || !allowedContentTypes.has(image.contentType)) {
      return new NextResponse(null, { status: 404 });
    }

    if (image.productStatus !== "active" && !(await getAdminSession())) {
      return new NextResponse(null, { status: 404 });
    }

    return new Response(new Uint8Array(image.imageData), {
      headers: {
        "Content-Type": image.contentType,
        "Content-Length": String(image.imageData.byteLength),
        "Cache-Control": image.productStatus === "active" ? "public, max-age=3600" : "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Fetch product image error:", error);
    return NextResponse.json({ error: "فشل تحميل صورة المنتج" }, { status: 500 });
  }
}
