import { randomUUID } from "node:crypto";
import {
  MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES,
  MAX_PRODUCT_IMAGE_UPLOAD_BYTES,
} from "./product-image-limits";

export const PRODUCT_IMAGE_ROUTE_PREFIX = "/api/product-images/";
const STORED_PRODUCT_IMAGE_URL_PATTERN = /^\/api\/product-images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_PRODUCT_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export class ProductImageInputError extends Error {}

export interface ProductImageWriteRecord {
  id?: number;
  imageUrl: string;
  imageData: Buffer | null | undefined;
  contentType: string | null | undefined;
  altText: string;
  displayOrder: number;
  isPrimary: boolean;
}

export function isStoredProductImageUrl(value: string) {
  return STORED_PRODUCT_IMAGE_URL_PATTERN.test(value);
}

export function getVerifiedProductImageType(contentType: string, bytes: Uint8Array) {
  if (!ALLOWED_PRODUCT_IMAGE_TYPES.has(contentType)) return null;

  if (contentType === "image/jpeg" && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return contentType;
  }

  if (
    contentType === "image/png" &&
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return contentType;
  }

  if (
    contentType === "image/webp" &&
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return contentType;
  }

  return null;
}

export async function prepareProductImageRows(
  images: unknown,
  imageFiles: ReadonlyMap<number, File>,
  fallbackAltText: string,
  allowExistingIds: boolean,
): Promise<ProductImageWriteRecord[]> {
  if (!Array.isArray(images)) {
    throw new ProductImageInputError("قائمة صور المنتج غير صالحة.");
  }

  const records: ProductImageWriteRecord[] = [];
  const usedFileIndexes = new Set<number>();
  const usedImageIds = new Set<number>();
  let totalUploadBytes = 0;

  for (const image of images) {
    if (!image || typeof image !== "object" || Array.isArray(image)) {
      throw new ProductImageInputError("بيانات إحدى صور المنتج غير صالحة.");
    }

    const value = image as Record<string, unknown>;
    let id: number | undefined;
    if (value.id !== undefined && value.id !== null) {
      if (!allowExistingIds || !Number.isSafeInteger(value.id) || Number(value.id) <= 0) {
        throw new ProductImageInputError("معرّف صورة المنتج غير صالح.");
      }
      id = Number(value.id);
      if (usedImageIds.has(id)) {
        throw new ProductImageInputError("لا يمكن إضافة صورة المنتج نفسها أكثر من مرة.");
      }
      usedImageIds.add(id);
    }

    let file: File | undefined;
    const hasUploadKey = value.uploadKey !== undefined && value.uploadKey !== null;
    if (hasUploadKey) {
      if (!Number.isSafeInteger(value.uploadKey) || Number(value.uploadKey) < 0) {
        throw new ProductImageInputError("مرجع ملف الصورة غير صالح.");
      }
      const uploadKey = Number(value.uploadKey);
      file = imageFiles.get(uploadKey);
      if (!file || usedFileIndexes.has(uploadKey)) {
        throw new ProductImageInputError("تعذر العثور على ملف الصورة المرفق.");
      }
      usedFileIndexes.add(uploadKey);
      if (!file.size || file.size > MAX_PRODUCT_IMAGE_UPLOAD_BYTES) {
        throw new ProductImageInputError("يجب ألا يتجاوز حجم الصورة الواحدة 600 كيلوبايت.");
      }
      if (!ALLOWED_PRODUCT_IMAGE_TYPES.has(file.type)) {
        throw new ProductImageInputError("صيغة الصورة غير مدعومة. استخدم WebP أو PNG أو JPEG.");
      }

      totalUploadBytes += file.size;
      if (totalUploadBytes > MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES) {
        throw new ProductImageInputError("إجمالي حجم صور المنتج أكبر من الحد المسموح.");
      }
    }

    const imageUrl = typeof value.imageUrl === "string" ? value.imageUrl.trim() : "";
    if (!file && !imageUrl) continue;

    let imageData: Buffer | null | undefined;
    let contentType: string | null | undefined;
    let storedUrl = imageUrl;

    if (file) {
      const bytes = Buffer.from(await file.arrayBuffer());
      const verifiedType = getVerifiedProductImageType(file.type, bytes);
      if (bytes.length !== file.size || !verifiedType) {
        throw new ProductImageInputError("محتوى ملف الصورة لا يطابق صيغته.");
      }
      storedUrl = `${PRODUCT_IMAGE_ROUTE_PREFIX}${randomUUID()}`;
      imageData = bytes;
      contentType = verifiedType;
    } else if (imageUrl.startsWith("data:")) {
      throw new ProductImageInputError("استخدم اختيار ملف الصورة بدلاً من رابط بيانات الصورة.");
    } else if (imageUrl.startsWith(PRODUCT_IMAGE_ROUTE_PREFIX)) {
      if (!allowExistingIds || !id || !isStoredProductImageUrl(imageUrl)) {
        throw new ProductImageInputError("لا يمكن إعادة استخدام ملف صورة غير مرتبط بهذا المنتج.");
      }
      imageData = undefined;
      contentType = undefined;
    } else {
      imageData = null;
      contentType = null;
    }

    records.push({
      ...(id === undefined ? {} : { id }),
      imageUrl: storedUrl,
      imageData,
      contentType,
      altText: (typeof value.altText === "string" && value.altText.trim() ? value.altText.trim() : fallbackAltText).slice(0, 255),
      displayOrder: records.length,
      isPrimary: records.length === 0 || Boolean(value.isPrimary),
    });
  }

  if (usedFileIndexes.size !== imageFiles.size) {
    throw new ProductImageInputError("يوجد ملف صورة غير مرتبط بأي صورة في المنتج.");
  }

  return records;
}
