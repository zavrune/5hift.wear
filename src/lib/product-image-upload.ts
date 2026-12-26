import {
  MAX_PRODUCT_IMAGE_CLIENT_SOURCE_DIMENSION,
  MAX_PRODUCT_IMAGE_CLIENT_SOURCE_PIXELS,
  MAX_PRODUCT_IMAGE_DIMENSION,
  MAX_PRODUCT_IMAGE_SOURCE_BYTES,
  MAX_PRODUCT_IMAGE_TOTAL_PIXELS,
  MAX_PRODUCT_IMAGE_UPLOAD_BYTES,
} from "./product-image-limits";

export interface PreparedProductImage {
  file: File;
  previewUrl: string;
}

export interface ProductImageCanvasSize {
  width: number;
  height: number;
  scale: number;
}

const oversizedImageMessage =
  "الصورة كبيرة جداً للمعالجة بأمان في المتصفح (أكثر من 24 ميغابكسل أو 12,000 بكسل على أحد الأضلاع). اختر صورة أصغر أو خفّض دقتها ثم أعد المحاولة.";

/** Validate decoded dimensions and bound the canvas before allocating pixel storage. */
export function getProductImageCanvasSize(width: number, height: number): ProductImageCanvasSize {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    throw new Error("تعذر قراءة أبعاد الصورة.");
  }

  const sourcePixels = width * height;
  if (
    !Number.isSafeInteger(sourcePixels) ||
    width > MAX_PRODUCT_IMAGE_CLIENT_SOURCE_DIMENSION ||
    height > MAX_PRODUCT_IMAGE_CLIENT_SOURCE_DIMENSION ||
    sourcePixels > MAX_PRODUCT_IMAGE_CLIENT_SOURCE_PIXELS
  ) {
    throw new Error(oversizedImageMessage);
  }

  const scale = Math.min(
    1,
    MAX_PRODUCT_IMAGE_DIMENSION / Math.max(width, height),
    Math.sqrt(MAX_PRODUCT_IMAGE_TOTAL_PIXELS / sourcePixels),
  );
  const canvasWidth = Math.max(1, Math.floor(width * scale));
  const canvasHeight = Math.max(1, Math.floor(height * scale));

  return { width: canvasWidth, height: canvasHeight, scale };
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });
}

function safeBaseName(fileName: string) {
  const baseName = fileName.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 60);
  return baseName || "product-image";
}

export async function prepareProductImage(file: File): Promise<PreparedProductImage> {
  if (!file.size) {
    throw new Error("ملف الصورة فارغ.");
  }

  if (file.size > MAX_PRODUCT_IMAGE_SOURCE_BYTES) {
    throw new Error("حجم الصورة الأصلية أكبر من 20 ميغابايت.");
  }

  if (file.type && !file.type.startsWith("image/")) {
    throw new Error("يرجى اختيار ملف صورة صالح.");
  }

  const sourceUrl = URL.createObjectURL(file);

  try {
    const image = new window.Image();
    image.decoding = "async";
    image.src = sourceUrl;
    await image.decode();

    const canvasSize = getProductImageCanvasSize(image.naturalWidth, image.naturalHeight);
    let scale = canvasSize.scale;
    let quality = 0.86;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("متصفحك لا يدعم تجهيز الصور.");
    }

    for (let attempt = 0; attempt < 15; attempt += 1) {
      canvas.width = Math.max(1, Math.floor(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.floor(image.naturalHeight * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const blob = await canvasToBlob(canvas, "image/webp", quality);
      if (!blob) {
        throw new Error("تعذر تجهيز الصورة بهذا المتصفح.");
      }

      if (["image/webp", "image/png", "image/jpeg"].includes(blob.type) && blob.size <= MAX_PRODUCT_IMAGE_UPLOAD_BYTES) {
        const extension = blob.type === "image/jpeg" ? ".jpg" : blob.type === "image/png" ? ".png" : ".webp";
        const preparedFile = new File([blob], `${safeBaseName(file.name)}${extension}`, {
          type: blob.type,
          lastModified: Date.now(),
        });

        return {
          file: preparedFile,
          previewUrl: URL.createObjectURL(blob),
        };
      }

      if ((attempt + 1) % 3 === 0) {
        scale *= 0.82;
        quality = 0.82;
      } else {
        quality = Math.max(0.42, quality - 0.12);
      }
    }

    throw new Error("تعذر ضغط الصورة إلى الحجم المطلوب. جرّب صورة أصغر.");
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith("تعذر") || error.message === oversizedImageMessage)
    ) {
      throw error;
    }
    throw new Error("تعذر قراءة الصورة. جرّب صيغة صورة يدعمها متصفحك.");
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}
