import { randomUUID } from "node:crypto";
import type { Metadata } from "sharp";
import {
  MAX_PRODUCT_IMAGE_DIMENSION,
  MAX_PRODUCT_IMAGE_FILE_COUNT,
  MAX_PRODUCT_IMAGE_TOTAL_PIXELS,
  MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES,
  MAX_PRODUCT_IMAGE_UPLOAD_BYTES,
} from "./product-image-limits";

export const PRODUCT_IMAGE_ROUTE_PREFIX = "/api/product-images/";
const STORED_PRODUCT_IMAGE_URL_PATTERN = /^\/api\/product-images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_PRODUCT_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const CONTENT_TYPE_BY_FORMAT: Record<string, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const OUTPUT_QUALITIES = [82, 72, 62, 52, 42] as const;

export class ProductImageInputError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "ProductImageInputError";
  }
}

export interface ProductImageUploadFile {
  name?: string;
  size: number;
  type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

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

function getImageDecodeError(error: unknown) {
  if (error instanceof Error && /exceeds pixel limit/i.test(error.message)) {
    return new ProductImageInputError("عدد بكسلات الصورة يتجاوز الحد المسموح به.");
  }
  return new ProductImageInputError("ملف الصورة تالف أو لا يمكن فك ترميزه.");
}

function hasApngAnimationControlChunk(input: Buffer) {
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (input.length < pngSignature.length || !input.subarray(0, 8).equals(pngSignature)) return false;

  let offset = 8;
  while (offset + 12 <= input.length) {
    const chunkLength = input.readUInt32BE(offset);
    const chunkType = input.toString("ascii", offset + 4, offset + 8);
    if (chunkType === "acTL") return true;
    if (chunkLength > input.length - offset - 12) return false;
    offset += chunkLength + 12;
    if (chunkType === "IEND") break;
  }
  return false;
}

async function decodeAndReencodeImage(file: ProductImageUploadFile) {
  if (!Number.isSafeInteger(file.size) || file.size <= 0) {
    throw new ProductImageInputError("ملف الصورة فارغ أو غير صالح.");
  }
  if (file.size > MAX_PRODUCT_IMAGE_UPLOAD_BYTES) {
    throw new ProductImageInputError("يجب ألا يتجاوز حجم الصورة الواحدة 600 كيلوبايت.", 413);
  }

  const declaredType = file.type.trim().toLowerCase();
  if (!ALLOWED_PRODUCT_IMAGE_TYPES.has(declaredType)) {
    throw new ProductImageInputError("صيغة الصورة غير مدعومة. استخدم WebP أو PNG أو JPEG.");
  }

  let input: Buffer;
  try {
    input = Buffer.from(await file.arrayBuffer());
  } catch {
    throw new ProductImageInputError("تعذر قراءة ملف الصورة.");
  }
  if (input.byteLength !== file.size) {
    throw new ProductImageInputError("تعذر التحقق من حجم ملف الصورة.");
  }

  const { default: sharp } = await import("sharp");
  const decoderOptions = {
    failOn: "warning" as const,
    limitInputPixels: MAX_PRODUCT_IMAGE_TOTAL_PIXELS,
    sequentialRead: true,
  };

  let metadata: Metadata;
  try {
    metadata = await sharp(input, decoderOptions).metadata();
  } catch (error) {
    throw getImageDecodeError(error);
  }

  const detectedType = metadata.format ? CONTENT_TYPE_BY_FORMAT[metadata.format] : undefined;
  if (!detectedType) {
    throw new ProductImageInputError("صيغة الصورة غير مدعومة. استخدم WebP أو PNG أو JPEG.");
  }
  if (detectedType !== declaredType) {
    throw new ProductImageInputError("نوع الملف لا يطابق محتوى الصورة.");
  }
  if (metadata.format === "png" && hasApngAnimationControlChunk(input)) {
    throw new ProductImageInputError("الصور المتحركة أو متعددة الصفحات غير مدعومة.");
  }

  const width = metadata.width;
  const height = metadata.height;
  if (!width || !height || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)) {
    throw new ProductImageInputError("أبعاد الصورة غير صالحة.");
  }
  if (width > MAX_PRODUCT_IMAGE_DIMENSION || height > MAX_PRODUCT_IMAGE_DIMENSION) {
    throw new ProductImageInputError("يجب ألا يتجاوز عرض الصورة أو ارتفاعها 1600 بكسل.");
  }
  if (width * height > MAX_PRODUCT_IMAGE_TOTAL_PIXELS) {
    throw new ProductImageInputError("عدد بكسلات الصورة يتجاوز الحد المسموح به.");
  }
  if ((metadata.pages ?? 1) > 1) {
    throw new ProductImageInputError("الصور المتحركة أو متعددة الصفحات غير مدعومة.");
  }

  for (const quality of OUTPUT_QUALITIES) {
    let output: Buffer;
    try {
      output = await sharp(input, decoderOptions)
        .rotate()
        .resize({
          width: MAX_PRODUCT_IMAGE_DIMENSION,
          height: MAX_PRODUCT_IMAGE_DIMENSION,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality, effort: 4 })
        .toBuffer();
    } catch (error) {
      throw getImageDecodeError(error);
    }

    if (output.byteLength <= MAX_PRODUCT_IMAGE_UPLOAD_BYTES) {
      return { imageData: output, contentType: "image/webp" as const };
    }
  }

  throw new ProductImageInputError("تعذر ضغط الصورة إلى الحد المسموح به وهو 600 كيلوبايت.", 413);
}

export async function prepareProductImageRows(
  images: unknown,
  imageFiles: ReadonlyMap<number, ProductImageUploadFile>,
  fallbackAltText: string,
  allowExistingIds: boolean,
): Promise<ProductImageWriteRecord[]> {
  if (!Array.isArray(images)) {
    throw new ProductImageInputError("قائمة صور المنتج غير صالحة.");
  }
  if (imageFiles.size > MAX_PRODUCT_IMAGE_FILE_COUNT) {
    throw new ProductImageInputError("عدد ملفات الصور يتجاوز الحد المسموح به وهو 7.");
  }

  let inputFileBytes = 0;
  for (const file of imageFiles.values()) {
    if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_PRODUCT_IMAGE_UPLOAD_BYTES) {
      throw new ProductImageInputError("يجب ألا يتجاوز حجم الصورة الواحدة 600 كيلوبايت.", 413);
    }
    inputFileBytes += file.size;
  }
  if (inputFileBytes > MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES) {
    throw new ProductImageInputError("إجمالي حجم صور المنتج أكبر من 4 ميغابايت.", 413);
  }

  const records: ProductImageWriteRecord[] = [];
  const usedFileIndexes = new Set<number>();
  const usedImageIds = new Set<number>();
  let totalStoredBytes = 0;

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

    let file: ProductImageUploadFile | undefined;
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
    }

    const imageUrl = typeof value.imageUrl === "string" ? value.imageUrl.trim() : "";
    if (!file && !imageUrl) continue;

    let imageData: Buffer | null | undefined;
    let contentType: string | null | undefined;
    let storedUrl = imageUrl;

    if (file) {
      const processed = await decodeAndReencodeImage(file);
      totalStoredBytes += processed.imageData.byteLength;
      if (totalStoredBytes > MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES) {
        throw new ProductImageInputError("إجمالي حجم الصور بعد المعالجة أكبر من 4 ميغابايت.", 413);
      }
      storedUrl = `${PRODUCT_IMAGE_ROUTE_PREFIX}${randomUUID()}`;
      imageData = processed.imageData;
      contentType = processed.contentType;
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
