export class ProductRequestError extends Error {}

export interface ProductRequestData {
  body: Record<string, any>;
  imageFiles: Map<number, File>;
}

function isFileEntry(value: FormDataEntryValue | null): value is File {
  return Boolean(
    value &&
      typeof value === "object" &&
      "arrayBuffer" in value &&
      typeof value.arrayBuffer === "function" &&
      "size" in value &&
      "type" in value,
  );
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

export async function readProductRequest(request: Request): Promise<ProductRequestData> {
  const contentType = request.headers.get("content-type") || "";

  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ProductRequestError("بيانات المنتج غير صالحة.");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ProductRequestError("بيانات المنتج غير صالحة.");
    }

    return { body: body as Record<string, any>, imageFiles: new Map() };
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    throw new ProductRequestError("تعذر قراءة ملفات المنتج.");
  }

  const productJson = formData.get("product");
  if (typeof productJson !== "string") {
    throw new ProductRequestError("بيانات المنتج غير موجودة.");
  }

  const imageFiles = new Map<number, File>();
  for (const [name, value] of formData.entries()) {
    const match = /^product-image-(\d+)$/.exec(name);
    if (!match) continue;
    if (!isFileEntry(value)) {
      throw new ProductRequestError("ملف صورة المنتج غير صالح.");
    }

    const index = Number(match[1]);
    if (!Number.isSafeInteger(index) || imageFiles.has(index)) {
      throw new ProductRequestError("ملف صورة المنتج غير صالح.");
    }
    imageFiles.set(index, value);
  }

  return { body: parseProductJson(productJson), imageFiles };
}
