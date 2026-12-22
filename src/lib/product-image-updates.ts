import { PRODUCT_IMAGE_ROUTE_PREFIX, ProductImageInputError } from "./product-image-storage";
import type { ProductImageWriteRecord } from "./product-image-storage";

export interface ExistingProductImageState {
  id: number;
  imageUrl: string;
  hasImageData: boolean;
}

export interface ProductImageUpdatePlan {
  updates: ProductImageWriteRecord[];
  inserts: ProductImageWriteRecord[];
  removedImageIds: number[];
}

/**
 * Build the database changes for a PUT after loading images owned by that
 * product. Uploaded bytes are left undefined for retained rows, replaced rows
 * carry new bytes, and omitted existing IDs are removed.
 */
export function planProductImageUpdates(
  existingImages: readonly ExistingProductImageState[],
  imageRows: readonly ProductImageWriteRecord[],
): ProductImageUpdatePlan {
  const existingById = new Map(existingImages.map((image) => [image.id, image]));
  const retainedIds = new Set<number>();
  const updates: ProductImageWriteRecord[] = [];
  const inserts: ProductImageWriteRecord[] = [];

  for (const image of imageRows) {
    if (image.id === undefined) {
      inserts.push(image);
      continue;
    }

    const existingImage = existingById.get(image.id);
    if (!existingImage) {
      throw new ProductImageInputError("إحدى الصور لا تنتمي إلى هذا المنتج.");
    }

    // A retained uploaded token must still point to the bytes already stored
    // on this product. A record carrying new bytes is a legitimate replacement
    // and receives a fresh token from prepareProductImageRows.
    if (
      image.imageData === undefined &&
      image.imageUrl.startsWith(PRODUCT_IMAGE_ROUTE_PREFIX) &&
      (existingImage.imageUrl !== image.imageUrl || !existingImage.hasImageData)
    ) {
      throw new ProductImageInputError("تعذر التحقق من الصورة المحفوظة لهذا المنتج.");
    }

    retainedIds.add(image.id);
    updates.push(image);
  }

  const removedImageIds = existingImages
    .map((image) => image.id)
    .filter((imageId) => !retainedIds.has(imageId));

  return { updates, inserts, removedImageIds };
}
