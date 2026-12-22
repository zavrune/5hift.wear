const ALLOWED_PRODUCT_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const PRODUCT_IMAGE_CACHE_CONTROL = "private, no-store";

export interface ProductImageResponseData {
  imageData: Uint8Array | null;
  contentType: string | null;
  productStatus: string;
}

type ValidProductImageResponseData = ProductImageResponseData & {
  imageData: Uint8Array;
  contentType: string;
};

export function canAccessProductImage(productStatus: string, isAdmin: boolean): boolean {
  return productStatus === "active" || isAdmin;
}

export function createProductImageNotFoundResponse(): Response {
  return new Response(null, {
    status: 404,
    headers: { "Cache-Control": PRODUCT_IMAGE_CACHE_CONTROL },
  });
}

export function hasValidProductImagePayload(
  image: ProductImageResponseData | null | undefined,
): image is ValidProductImageResponseData {
  return Boolean(image?.imageData && image.contentType && ALLOWED_PRODUCT_IMAGE_TYPES.has(image.contentType));
}

/** Build a no-store response after re-checking the image's current product visibility. */
export function createProductImageResponse(
  image: ProductImageResponseData | null | undefined,
  isAdmin: boolean,
): Response {
  if (!hasValidProductImagePayload(image) || !canAccessProductImage(image.productStatus, isAdmin)) {
    return createProductImageNotFoundResponse();
  }

  return new Response(new Uint8Array(image.imageData), {
    headers: {
      "Content-Type": image.contentType,
      "Content-Length": String(image.imageData.byteLength),
      "Cache-Control": PRODUCT_IMAGE_CACHE_CONTROL,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
