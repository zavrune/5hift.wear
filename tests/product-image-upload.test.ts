import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import {
  MAX_PRODUCT_IMAGE_DIMENSION,
  MAX_PRODUCT_IMAGE_FILE_COUNT,
  MAX_PRODUCT_IMAGE_TOTAL_PIXELS,
  MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES,
  MAX_PRODUCT_IMAGE_UPLOAD_BYTES,
  MAX_PRODUCT_MULTIPART_FIELD_COUNT,
  MAX_PRODUCT_IMAGE_REQUEST_BYTES,
} from "../src/lib/product-image-limits";
import {
  prepareProductImageRows,
  ProductImageInputError,
} from "../src/lib/product-image-storage";
import { canAccessProductImage } from "../src/lib/product-image-access";
import { ProductRequestError, readProductRequest } from "../src/lib/product-request";

const formats = [
  { type: "png", mime: "image/png" },
  { type: "jpeg", mime: "image/jpeg" },
  { type: "webp", mime: "image/webp" },
] as const;

type TestFormat = (typeof formats)[number]["type"];

function makeFile(bytes: Uint8Array, mime: string, name = "product-image") {
  const copiedBytes = Uint8Array.from(bytes);
  return new File([copiedBytes.buffer as ArrayBuffer], name, { type: mime });
}

async function makeImage(format: TestFormat, width = 32, height = 24) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 46, g: 88, b: 130 },
    },
  })[format]().toBuffer();
}

function makeMultipartRequest(formData: FormData) {
  return new Request("https://store.test/api/products", {
    method: "POST",
    body: formData,
  });
}

function makeImageEntries(count: number) {
  const formData = new FormData();
  formData.set("product", JSON.stringify({
    nameAr: "هودي",
    images: Array.from({ length: count }, (_, uploadKey) => ({ uploadKey })),
  }));
  for (let index = 0; index < count; index += 1) {
    formData.append(`product-image-${index}`, new File([new Uint8Array([1])], `image-${index}.png`, { type: "image/png" }));
  }
  return formData;
}

test("valid JPEG, PNG, and WebP uploads decode and are re-encoded as bounded WebP", async () => {
  for (const [uploadKey, format] of formats.entries()) {
    const source = await makeImage(format.type);
    const rows = await prepareProductImageRows(
      [{ uploadKey, altText: `image ${format.type}` }],
      new Map([[uploadKey, makeFile(source, format.mime, `image.${format.type}`)]]),
      "product",
      false,
    );

    assert.equal(rows.length, 1);
    assert.equal(rows[0].contentType, "image/webp");
    assert.ok(rows[0].imageData instanceof Buffer);
    assert.ok(rows[0].imageData!.byteLength <= MAX_PRODUCT_IMAGE_UPLOAD_BYTES);
    const outputMetadata = await sharp(rows[0].imageData!).metadata();
    assert.equal(outputMetadata.format, "webp");
    assert.ok(outputMetadata.width! <= MAX_PRODUCT_IMAGE_DIMENSION);
    assert.ok(outputMetadata.height! <= MAX_PRODUCT_IMAGE_DIMENSION);
  }
});

test("malformed and unsupported files return safe validation errors", async () => {
  const malformed = makeFile(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00]), "image/png", "broken.png");
  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 0 }], new Map([[0, malformed]]), "product", false),
    (error: unknown) => error instanceof ProductImageInputError && /تالف|فك ترميزه/.test(error.message),
  );

  const svg = makeFile(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), "image/svg+xml", "vector.svg");
  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 0 }], new Map([[0, svg]]), "product", false),
    (error: unknown) => error instanceof ProductImageInputError && /غير مدعومة/.test(error.message),
  );
});

test("declared MIME types must match the decoded image signature and format", async () => {
  const png = await makeImage("png");
  const wrongMime = makeFile(png, "image/jpeg", "mismatch.jpg");
  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 0 }], new Map([[0, wrongMime]]), "product", false),
    (error: unknown) => error instanceof ProductImageInputError && /لا يطابق/.test(error.message),
  );

  const jpeg = await makeImage("jpeg");
  const wrongSignature = makeFile(jpeg, "image/png", "mismatch.png");
  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 0 }], new Map([[0, wrongSignature]]), "product", false),
    (error: unknown) => error instanceof ProductImageInputError && /لا يطابق/.test(error.message),
  );
});

test("server rejects excessive dimensions and total decoded pixel counts", async () => {
  const tooWide = await makeImage("png", MAX_PRODUCT_IMAGE_DIMENSION + 1, 8);
  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 0 }], new Map([[0, makeFile(tooWide, "image/png")]]), "product", false),
    (error: unknown) => error instanceof ProductImageInputError && /1600 بكسل/.test(error.message),
  );

  const pixelBomb = await makeImage("png", 1550, 1550);
  assert.ok(1550 * 1550 > MAX_PRODUCT_IMAGE_TOTAL_PIXELS);
  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 0 }], new Map([[0, makeFile(pixelBomb, "image/png")]]), "product", false),
    (error: unknown) => error instanceof ProductImageInputError && /بكسلات/.test(error.message),
  );
});

test("per-image and aggregate upload byte limits are enforced before decoding", async () => {
  const oversized = makeFile(new Uint8Array(MAX_PRODUCT_IMAGE_UPLOAD_BYTES + 1), "image/png", "large.png");
  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 0 }], new Map([[0, oversized]]), "product", false),
    (error: unknown) => error instanceof ProductImageInputError && error.status === 413 && /600 كيلوبايت/.test(error.message),
  );

  const files = new Map<number, File>();
  const images = Array.from({ length: MAX_PRODUCT_IMAGE_FILE_COUNT }, (_, uploadKey) => {
    files.set(uploadKey, makeFile(new Uint8Array(MAX_PRODUCT_IMAGE_UPLOAD_BYTES), "image/png"));
    return { uploadKey };
  });
  assert.ok(MAX_PRODUCT_IMAGE_FILE_COUNT * MAX_PRODUCT_IMAGE_UPLOAD_BYTES > MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES);
  await assert.rejects(
    prepareProductImageRows(images, files, "product", false),
    (error: unknown) => error instanceof ProductImageInputError && error.status === 413 && /4 ميغابايت/.test(error.message),
  );
});

test("external URL-backed images remain supported without binary data", async () => {
  const rows = await prepareProductImageRows(
    [{ imageUrl: "https://cdn.example.test/hoodie.jpg", altText: "" }],
    new Map(),
    "هودي 5HIFT",
    false,
  );

  assert.equal(rows[0].imageUrl, "https://cdn.example.test/hoodie.jpg");
  assert.equal(rows[0].imageData, null);
  assert.equal(rows[0].contentType, null);
  assert.equal(rows[0].altText, "هودي 5HIFT");
});

test("multipart parsing retains legacy JSON payloads while enforcing part/file/field limits", async () => {
  const validForm = makeImageEntries(1);
  const parsedMultipart = await readProductRequest(makeMultipartRequest(validForm));
  assert.equal(parsedMultipart.body.nameAr, "هودي");
  assert.equal(parsedMultipart.imageFiles.get(0)?.name, "image-0.png");

  const tooManyFiles = makeImageEntries(MAX_PRODUCT_IMAGE_FILE_COUNT + 1);
  await assert.rejects(
    readProductRequest(makeMultipartRequest(tooManyFiles)),
    (error: unknown) => error instanceof ProductRequestError && /عدد ملفات الصور|أجزاء الطلب/.test(error.message),
  );

  const tooManyFields = new FormData();
  tooManyFields.set("product", JSON.stringify({ nameAr: "هودي", images: [] }));
  tooManyFields.set("unexpected", "field");
  await assert.rejects(
    readProductRequest(makeMultipartRequest(tooManyFields)),
    (error: unknown) => error instanceof ProductRequestError && /حقول الطلب/.test(error.message),
  );

  const oversizedFileForm = new FormData();
  oversizedFileForm.set("product", JSON.stringify({ nameAr: "هودي", images: [{ uploadKey: 0 }] }));
  oversizedFileForm.set("product-image-0", new File([
    new Uint8Array(MAX_PRODUCT_IMAGE_UPLOAD_BYTES + 1).buffer as ArrayBuffer,
  ], "large.png", { type: "image/png" }));
  await assert.rejects(
    readProductRequest(makeMultipartRequest(oversizedFileForm)),
    (error: unknown) => error instanceof ProductRequestError && error.status === 413 && /600 كيلوبايت/.test(error.message),
  );

  const aggregateForm = new FormData();
  aggregateForm.set("product", JSON.stringify({
    nameAr: "هودي",
    images: Array.from({ length: MAX_PRODUCT_IMAGE_FILE_COUNT }, (_, uploadKey) => ({ uploadKey })),
  }));
  for (let uploadKey = 0; uploadKey < MAX_PRODUCT_IMAGE_FILE_COUNT; uploadKey += 1) {
    aggregateForm.set(`product-image-${uploadKey}`, new File([
      new Uint8Array(MAX_PRODUCT_IMAGE_UPLOAD_BYTES).buffer as ArrayBuffer,
    ], `image-${uploadKey}.png`, { type: "image/png" }));
  }
  await assert.rejects(
    readProductRequest(makeMultipartRequest(aggregateForm)),
    (error: unknown) => error instanceof ProductRequestError && error.status === 413 && /4 ميغابايت/.test(error.message),
  );

  const jsonRequest = new Request("https://store.test/api/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nameAr: "هودي", images: [] }),
  });
  const parsedJson = await readProductRequest(jsonRequest);
  assert.equal(parsedJson.body.nameAr, "هودي");
  assert.equal(parsedJson.imageFiles.size, 0);
  assert.equal(MAX_PRODUCT_MULTIPART_FIELD_COUNT, 1);
});

test("streamed request byte limit rejects oversized multipart bodies before parsing", async () => {
  const body = new Uint8Array(MAX_PRODUCT_IMAGE_REQUEST_BYTES + 1);
  const request = new Request("https://store.test/api/products", {
    method: "POST",
    headers: { "Content-Type": "multipart/form-data; boundary=bounded-test" },
    body,
  });

  await assert.rejects(
    readProductRequest(request),
    (error: unknown) => error instanceof ProductRequestError && error.status === 413 && /حجم طلب الصور/.test(error.message),
  );
});

test("inactive product images are private unless the caller has an Admin session", () => {
  assert.equal(canAccessProductImage("active", false), true);
  assert.equal(canAccessProductImage("draft", false), false);
  assert.equal(canAccessProductImage("out_of_stock", false), false);
  assert.equal(canAccessProductImage("draft", true), true);
});
