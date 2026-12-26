import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import {
  MAX_PRODUCT_IMAGE_FILE_COUNT,
  MAX_PRODUCT_IMAGE_REQUEST_BYTES,
  MAX_PRODUCT_IMAGE_TOTAL_PIXELS,
  MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES,
  MAX_PRODUCT_IMAGE_UPLOAD_BYTES,
  MAX_PRODUCT_MULTIPART_PART_COUNT,
  MAX_PRODUCT_REQUEST_JSON_BYTES,
} from "../src/lib/product-image-limits";
import {
  ProductImageInputError,
  PRODUCT_IMAGE_ROUTE_PREFIX,
  prepareProductImageRows,
} from "../src/lib/product-image-storage";
import { planProductImageUpdates } from "../src/lib/product-image-updates";
import { ProductRequestError, readProductRequest } from "../src/lib/product-request";
import { getProductImageCanvasSize } from "../src/lib/product-image-upload";
import {
  makeAnimatedApng,
  makeAnimatedWebp,
  makePngOfExactSize,
} from "./product-image-fixtures";

const root = process.cwd();
const readSource = (path: string) => readFileSync(join(root, path), "utf8");

function fileFrom(bytes: Uint8Array, type: string, name = "fixture.png") {
  return new File([Uint8Array.from(bytes).buffer as ArrayBuffer], name, { type });
}

function multipartRequest(formData: FormData) {
  return new Request("https://store.test/api/products", { method: "POST", body: formData });
}

async function makePng(width = 32, height = 24) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 60, g: 90, b: 130 } },
  }).png().toBuffer();
}

test("animated WebP and APNG are both rejected by authoritative server validation", async () => {
  const animatedWebp = await makeAnimatedWebp();
  assert.equal((await sharp(animatedWebp).metadata()).pages, 2);
  await assert.rejects(
    prepareProductImageRows(
      [{ uploadKey: 0 }],
      new Map([[0, fileFrom(animatedWebp, "image/webp", "moving.webp")]]),
      "product",
      false,
    ),
    (error: unknown) => error instanceof ProductImageInputError && /الصور المتحركة أو متعددة الصفحات/.test(error.message),
  );

  const animatedApng = makeAnimatedApng();
  assert.ok(animatedApng.includes(Buffer.from("acTL", "ascii")));
  assert.equal((await sharp(animatedApng).metadata()).format, "png");
  await assert.rejects(
    prepareProductImageRows(
      [{ uploadKey: 0 }],
      new Map([[0, fileFrom(animatedApng, "image/png", "moving.png")]]),
      "product",
      false,
    ),
    (error: unknown) => error instanceof ProductImageInputError && /الصور المتحركة أو متعددة الصفحات/.test(error.message),
  );
});

test("a valid file of exactly 600 KiB is accepted by multipart parsing and image storage", async () => {
  const exactBytes = await makePngOfExactSize(MAX_PRODUCT_IMAGE_UPLOAD_BYTES);
  assert.equal(exactBytes.byteLength, 600 * 1024);
  const exactFile = fileFrom(exactBytes, "image/png", "exact-600-kib.png");

  const formData = new FormData();
  formData.set("product", JSON.stringify({ nameAr: "hoodie", images: [{ uploadKey: 0 }] }));
  formData.set("product-image-0", exactFile);
  const parsed = await readProductRequest(multipartRequest(formData));
  assert.equal(parsed.imageFiles.get(0)?.size, MAX_PRODUCT_IMAGE_UPLOAD_BYTES);

  const stored = await prepareProductImageRows(
    [{ uploadKey: 0 }],
    new Map([[0, exactFile]]),
    "hoodie",
    false,
  );
  assert.equal(stored.length, 1);
  assert.equal(stored[0].contentType, "image/webp");
  assert.ok(stored[0].imageData && stored[0].imageData.byteLength <= MAX_PRODUCT_IMAGE_UPLOAD_BYTES);
});

test("seven valid files totaling exactly 4 MiB fit near the multipart request cap", async () => {
  const fileSizes = Array.from({ length: MAX_PRODUCT_IMAGE_FILE_COUNT }, () => MAX_PRODUCT_IMAGE_UPLOAD_BYTES);
  fileSizes[fileSizes.length - 1] =
    MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES - MAX_PRODUCT_IMAGE_UPLOAD_BYTES * (fileSizes.length - 1);
  const images = fileSizes.map((_, uploadKey) => ({ uploadKey }));
  const formData = new FormData();
  formData.set("product", JSON.stringify({ nameAr: "hoodie", images }));
  const files = new Map<number, File>();

  for (let uploadKey = 0; uploadKey < fileSizes.length; uploadKey += 1) {
    const bytes = await makePngOfExactSize(fileSizes[uploadKey]);
    const file = fileFrom(bytes, "image/png", `near-limit-${uploadKey}.png`);
    files.set(uploadKey, file);
    formData.set(`product-image-${uploadKey}`, file);
  }

  const request = multipartRequest(formData);
  const requestBytes = (await request.clone().arrayBuffer()).byteLength;
  assert.equal([...files.values()].reduce((total, file) => total + file.size, 0), MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES);
  assert.ok(requestBytes >= MAX_PRODUCT_IMAGE_REQUEST_BYTES * 0.95);
  assert.ok(requestBytes < MAX_PRODUCT_IMAGE_REQUEST_BYTES);

  const parsed = await readProductRequest(request);
  assert.equal(parsed.imageFiles.size, MAX_PRODUCT_IMAGE_FILE_COUNT);
  const storedRows = await prepareProductImageRows(images, files, "hoodie", false);
  assert.equal(storedRows.length, MAX_PRODUCT_IMAGE_FILE_COUNT);
  assert.ok(storedRows.reduce((total, image) => total + (image.imageData?.byteLength ?? 0), 0) <= MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES);
});

test("multipart parser rejects malformed, truncated, oversized-field, and over-part requests", async () => {
  const malformedBoundary = new Request("https://store.test/api/products", {
    method: "POST",
    headers: { "Content-Type": "multipart/form-data" },
    body: "not a multipart form",
  });
  await assert.rejects(
    readProductRequest(malformedBoundary),
    (error: unknown) => error instanceof ProductRequestError && error.status === 400,
  );

  const boundary = "intentionally-truncated-boundary";
  const truncatedBody = [
    `--${boundary}`,
    'Content-Disposition: form-data; name="product"',
    "Content-Type: application/json",
    "",
    JSON.stringify({ nameAr: "hoodie", images: [] }),
    `--${boundary}`,
    'Content-Disposition: form-data; name="product-image-0"; filename="partial.png"',
    "Content-Type: image/png",
    "",
    "incomplete file bytes",
  ].join("\r\n");
  const truncated = new Request("https://store.test/api/products", {
    method: "POST",
    headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body: truncatedBody,
  });
  await assert.rejects(
    readProductRequest(truncated),
    (error: unknown) => error instanceof ProductRequestError && error.status === 400,
  );

  const oversizedField = new FormData();
  oversizedField.set("product", "x".repeat(MAX_PRODUCT_REQUEST_JSON_BYTES + 1));
  await assert.rejects(
    readProductRequest(multipartRequest(oversizedField)),
    (error: unknown) => error instanceof ProductRequestError && error.status === 413,
  );

  const partsBoundary = "too-many-multipart-parts";
  const multipartParts = [
    `--${partsBoundary}`,
    'Content-Disposition: form-data; name="product"',
    "",
    JSON.stringify({ nameAr: "hoodie", images: [] }),
  ];
  for (let index = 0; index < MAX_PRODUCT_IMAGE_FILE_COUNT; index += 1) {
    multipartParts.push(
      `--${partsBoundary}`,
      `Content-Disposition: form-data; name="product-image-${index}"; filename="image-${index}.png"`,
      "Content-Type: image/png",
      "",
      "x",
    );
  }
  // This malformed extra part is counted by Busboy but is neither a field nor a file,
  // so the total-parts limit itself (rather than a field/file limit) must reject it.
  multipartParts.push(`--${partsBoundary}`, "X-Extra: ignored", "", "extra", `--${partsBoundary}--`, "");
  const tooManyParts = new Request("https://store.test/api/products", {
    method: "POST",
    headers: { "Content-Type": `multipart/form-data; boundary=${partsBoundary}` },
    body: multipartParts.join("\r\n"),
  });
  assert.equal(MAX_PRODUCT_MULTIPART_PART_COUNT, MAX_PRODUCT_IMAGE_FILE_COUNT + 1);
  await assert.rejects(
    readProductRequest(tooManyParts),
    (error: unknown) => error instanceof ProductRequestError && /أجزاء الطلب/.test(error.message),
  );

  const overLimitBody = new Request("https://store.test/api/products", {
    method: "POST",
    headers: { "Content-Type": "multipart/form-data; boundary=oversized" },
    body: new Uint8Array(MAX_PRODUCT_IMAGE_REQUEST_BYTES + 1),
  });
  await assert.rejects(
    readProductRequest(overLimitBody),
    (error: unknown) => error instanceof ProductRequestError && error.status === 413,
  );
});

test("PUT planning retains stored bytes, replaces an uploaded image, removes omissions, and rejects foreign IDs", async () => {
  const oldImageUrl = `${PRODUCT_IMAGE_ROUTE_PREFIX}123e4567-e89b-12d3-a456-426614174000`;
  const existing = { id: 41, imageUrl: oldImageUrl, hasImageData: true };

  const retainedRows = await prepareProductImageRows(
    [{ id: existing.id, imageUrl: oldImageUrl, altText: "keep" }],
    new Map(),
    "product",
    true,
  );
  const retainPlan = planProductImageUpdates([existing], retainedRows);
  assert.equal(retainPlan.updates[0].imageData, undefined, "retained bytes are not overwritten");
  assert.equal(retainPlan.updates[0].imageUrl, oldImageUrl);
  assert.deepEqual(retainPlan.removedImageIds, []);

  const replacementFile = fileFrom(await makePng(), "image/png", "replacement.png");
  const replacementRows = await prepareProductImageRows(
    [{ id: existing.id, uploadKey: 0, altText: "replacement" }],
    new Map([[0, replacementFile]]),
    "product",
    true,
  );
  const replacePlan = planProductImageUpdates([existing], replacementRows);
  assert.equal(replacePlan.updates[0].id, existing.id);
  assert.notEqual(replacePlan.updates[0].imageUrl, oldImageUrl, "replacement receives a fresh upload token");
  assert.ok(Buffer.isBuffer(replacePlan.updates[0].imageData));
  assert.equal(replacePlan.updates[0].contentType, "image/webp");
  assert.deepEqual(replacePlan.removedImageIds, []);

  const removalRows = await prepareProductImageRows([], new Map(), "product", true);
  const removePlan = planProductImageUpdates([
    existing,
    { id: 42, imageUrl: "https://cdn.example.test/legacy.jpg", hasImageData: false },
  ], removalRows);
  assert.deepEqual(removePlan.removedImageIds, [41, 42]);
  assert.deepEqual(removePlan.updates, []);
  assert.deepEqual(removePlan.inserts, []);

  const foreignImageRows = await prepareProductImageRows(
    [{ id: 99, imageUrl: `${PRODUCT_IMAGE_ROUTE_PREFIX}123e4567-e89b-12d3-a456-426614174099` }],
    new Map(),
    "other product",
    true,
  );
  assert.throws(
    () => planProductImageUpdates([existing], foreignImageRows),
    (error: unknown) => error instanceof ProductImageInputError && /لا تنتمي إلى هذا المنتج/.test(error.message),
  );

  assert.match(readSource("src/app/api/products/[id]/route.ts"), /planProductImageUpdates\(existingImages, imageRows\)/);
});

test("client canvas dimensions are bounded and oversized sources get a clear error before canvas allocation", () => {
  const uploadSource = readSource("src/lib/product-image-upload.ts");
  assert.ok(
    uploadSource.indexOf("getProductImageCanvasSize(image.naturalWidth") < uploadSource.indexOf('document.createElement("canvas")'),
    "dimension and pixel checks must run before canvas allocation",
  );

  const normal = getProductImageCanvasSize(4000, 3000);
  assert.ok(normal.width <= 1600 && normal.height <= 1600);
  assert.ok(normal.width * normal.height <= MAX_PRODUCT_IMAGE_TOTAL_PIXELS);

  assert.throws(
    () => getProductImageCanvasSize(5000, 5000),
    (error: unknown) => error instanceof Error && /الصورة كبيرة جداً/.test(error.message),
  );
  assert.throws(
    () => getProductImageCanvasSize(12_001, 1),
    (error: unknown) => error instanceof Error && /الصورة كبيرة جداً/.test(error.message),
  );
  assert.throws(
    () => getProductImageCanvasSize(0, 0),
    (error: unknown) => error instanceof Error && /أبعاد الصورة/.test(error.message),
  );
});
