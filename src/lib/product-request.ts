import Busboy from "busboy";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import {
  MAX_PRODUCT_IMAGE_FILE_COUNT,
  MAX_PRODUCT_IMAGE_REQUEST_BYTES,
  MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES,
  MAX_PRODUCT_IMAGE_UPLOAD_BYTES,
  MAX_PRODUCT_MULTIPART_FIELD_COUNT,
  MAX_PRODUCT_MULTIPART_PART_COUNT,
  MAX_PRODUCT_REQUEST_JSON_BYTES,
} from "./product-image-limits";
import type { ProductImageUploadFile } from "./product-image-storage";

export class ProductRequestError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "ProductRequestError";
  }
}

export interface ProductRequestData {
  body: Record<string, any>;
  imageFiles: Map<number, ProductImageUploadFile>;
}

function validateDeclaredLength(request: Request, limit: number) {
  const rawLength = request.headers.get("content-length");
  if (rawLength === null) return;

  if (!/^\d+$/.test(rawLength)) {
    throw new ProductRequestError("حجم الطلب غير صالح.");
  }

  const length = Number(rawLength);
  if (!Number.isSafeInteger(length)) {
    throw new ProductRequestError("حجم الطلب غير صالح.");
  }
  if (length > limit) {
    throw new ProductRequestError("حجم الطلب يتجاوز الحد المسموح به.", 413);
  }
}

async function readBoundedJson(request: Request) {
  validateDeclaredLength(request, MAX_PRODUCT_REQUEST_JSON_BYTES);
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > MAX_PRODUCT_REQUEST_JSON_BYTES) {
        await reader.cancel();
        throw new ProductRequestError("بيانات المنتج تتجاوز الحد المسموح به.", 413);
      }
      chunks.push(Buffer.from(value));
    }
  } catch (error) {
    if (error instanceof ProductRequestError) throw error;
    throw new ProductRequestError("بيانات المنتج غير صالحة.");
  }

  return Buffer.concat(chunks, totalBytes);
}

function parseProductJson(value: string): Record<string, any> {
  let body: unknown;
  try {
    body = JSON.parse(value);
  } catch {
    throw new ProductRequestError("بيانات المنتج غير صالحة.");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ProductRequestError("بيانات المنتج غير صالحة.");
  }

  return body as Record<string, any>;
}

function toUploadFile(data: Buffer, type: string, name: string | undefined): ProductImageUploadFile {
  return {
    name,
    type: type.toLowerCase(),
    size: data.byteLength,
    async arrayBuffer() {
      return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    },
  };
}

async function readMultipartProductRequest(
  request: Request,
  contentType: string,
): Promise<ProductRequestData> {
  validateDeclaredLength(request, MAX_PRODUCT_IMAGE_REQUEST_BYTES);
  if (!request.body) {
    throw new ProductRequestError("تعذر قراءة ملفات المنتج.");
  }

  let parser: ReturnType<typeof Busboy>;
  try {
    parser = Busboy({
      headers: { "content-type": contentType },
      limits: {
        fieldNameSize: 100,
        fieldSize: MAX_PRODUCT_REQUEST_JSON_BYTES,
        fields: MAX_PRODUCT_MULTIPART_FIELD_COUNT,
        // Busboy's limit event fires when its exact byte ceiling is reached; allow
        // one sentinel byte so a file of exactly 600 KiB is accepted, then reject >600 KiB below.
        fileSize: MAX_PRODUCT_IMAGE_UPLOAD_BYTES + 1,
        files: MAX_PRODUCT_IMAGE_FILE_COUNT,
        // Busboy emits partsLimit when its count reaches the configured value;
        // use one sentinel so exactly eight parts remain valid.
        parts: MAX_PRODUCT_MULTIPART_PART_COUNT + 1,
        headerPairs: 50,
      },
    });
  } catch {
    throw new ProductRequestError("صيغة طلب الصور غير صالحة.");
  }

  let productJson: string | undefined;
  let fieldCount = 0;
  let fileCount = 0;
  let totalFileBytes = 0;
  let parseError: ProductRequestError | undefined;
  const imageFiles = new Map<number, ProductImageUploadFile>();
  const seenIndexes = new Set<number>();

  const fail = (message: string, status = 400) => {
    parseError ??= new ProductRequestError(message, status);
  };

  parser.on("field", (fieldName, value, info) => {
    fieldCount += 1;
    if (info.nameTruncated || info.valueTruncated) {
      fail("حقل بيانات المنتج يتجاوز الحد المسموح به.", info.valueTruncated ? 413 : 400);
      return;
    }
    if (fieldCount > MAX_PRODUCT_MULTIPART_FIELD_COUNT) {
      fail("عدد حقول الطلب يتجاوز الحد المسموح به.");
      return;
    }
    if (fieldName !== "product" || productJson !== undefined) {
      fail("يجب إرسال بيانات المنتج في حقل واحد صالح.");
      return;
    }
    productJson = value;
  });

  parser.on("file", (fieldName, fileStream, info) => {
    fileCount += 1;
    if (fileCount > MAX_PRODUCT_IMAGE_FILE_COUNT) {
      fail("عدد ملفات الصور يتجاوز الحد المسموح به.");
      fileStream.resume();
      return;
    }

    const match = /^product-image-(\d{1,5})$/.exec(fieldName);
    if (!match) {
      fail("اسم أحد حقول ملفات الصور غير صالح.");
      fileStream.resume();
      return;
    }

    const index = Number(match[1]);
    if (!Number.isSafeInteger(index) || seenIndexes.has(index)) {
      fail("مرجع أحد ملفات الصور غير صالح.");
      fileStream.resume();
      return;
    }
    seenIndexes.add(index);

    const chunks: Buffer[] = [];
    let fileBytes = 0;
    let fileWasTruncated = false;

    fileStream.on("error", () => fail("تعذر قراءة أحد ملفات الصور."));
    fileStream.on("limit", () => {
      fileWasTruncated = true;
      fail("يجب ألا يتجاوز حجم الصورة الواحدة 600 كيلوبايت.", 413);
    });
    fileStream.on("data", (chunk: Buffer) => {
      fileBytes += chunk.byteLength;
      totalFileBytes += chunk.byteLength;

      if (fileBytes > MAX_PRODUCT_IMAGE_UPLOAD_BYTES) {
        fileWasTruncated = true;
        fail("يجب ألا يتجاوز حجم الصورة الواحدة 600 كيلوبايت.", 413);
        return;
      }
      if (totalFileBytes > MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES) {
        fail("إجمالي حجم صور المنتج أكبر من 4 ميغابايت.", 413);
        return;
      }
      chunks.push(Buffer.from(chunk));
    });
    fileStream.on("end", () => {
      if (fileWasTruncated || parseError) return;
      imageFiles.set(index, toUploadFile(Buffer.concat(chunks, fileBytes), info.mimeType, info.filename));
    });
  });

  parser.on("filesLimit", () => fail("عدد ملفات الصور يتجاوز الحد المسموح به."));
  parser.on("fieldsLimit", () => fail("عدد حقول الطلب يتجاوز الحد المسموح به."));
  parser.on("partsLimit", () => fail("عدد أجزاء الطلب يتجاوز الحد المسموح به."));
  parser.on("error", () => fail("صيغة طلب الصور غير مكتملة أو غير صالحة."));

  let requestBytes = 0;
  const bodyLimiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      requestBytes += chunk.byteLength;
      if (requestBytes > MAX_PRODUCT_IMAGE_REQUEST_BYTES) {
        callback(new ProductRequestError("حجم طلب الصور يتجاوز الحد المسموح به.", 413));
        return;
      }
      callback(null, chunk);
    },
  });

  const source = Readable.fromWeb(request.body as unknown as NodeReadableStream<Uint8Array>);
  try {
    await pipeline(source, bodyLimiter, parser);
  } catch (error) {
    if (error instanceof ProductRequestError) throw error;
    if (parseError) throw parseError;
    throw new ProductRequestError("تعذر قراءة ملفات المنتج.");
  }

  if (parseError) throw parseError;
  if (fieldCount !== 1 || productJson === undefined) {
    throw new ProductRequestError("بيانات المنتج غير موجودة.");
  }

  return {
    body: parseProductJson(productJson),
    imageFiles,
  };
}

export async function readProductRequest(request: Request): Promise<ProductRequestData> {
  const contentType = request.headers.get("content-type") || "";

  if (/^multipart\/form-data(?:\s*;|$)/i.test(contentType)) {
    return readMultipartProductRequest(request, contentType);
  }

  if (contentType && !/^application\/json(?:\s*;|$)/i.test(contentType)) {
    throw new ProductRequestError("نوع بيانات المنتج غير مدعوم.", 415);
  }

  const bytes = await readBoundedJson(request);
  return { body: parseProductJson(bytes.toString("utf8")), imageFiles: new Map() };
}
