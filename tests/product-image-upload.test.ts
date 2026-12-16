import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getVerifiedProductImageType,
  prepareProductImageRows,
  ProductImageInputError,
} from "../src/lib/product-image-storage";
import { MAX_PRODUCT_IMAGE_UPLOAD_BYTES } from "../src/lib/product-image-limits";
import { readProductRequest } from "../src/lib/product-request";

const pngHeader = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test("uploaded product image bytes must match the allowed image MIME type", () => {
  assert.equal(getVerifiedProductImageType("image/png", pngHeader), "image/png");
  assert.equal(getVerifiedProductImageType("image/jpeg", Uint8Array.from([0xff, 0xd8, 0xff])), "image/jpeg");
  assert.equal(
    getVerifiedProductImageType("image/webp", Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])),
    "image/webp",
  );
  assert.equal(getVerifiedProductImageType("image/png", Uint8Array.from([0xff, 0xd8, 0xff])), null);
  assert.equal(getVerifiedProductImageType("image/svg+xml", pngHeader), null);
});

test("product image uploads become bounded database-backed image records", async () => {
  const file = new File([pngHeader], "hoodie.png", { type: "image/png" });
  const records = await prepareProductImageRows(
    [{ uploadKey: 2, altText: "واجهة الهودي", isPrimary: true }],
    new Map([[2, file]]),
    "هودي 5HIFT",
    false,
  );

  assert.equal(records.length, 1);
  assert.match(records[0].imageUrl, /^\/api\/product-images\/[0-9a-f-]{36}$/i);
  assert.equal(records[0].contentType, "image/png");
  assert.deepEqual(records[0].imageData, Buffer.from(pngHeader));
  assert.equal(records[0].altText, "واجهة الهودي");
  assert.equal(records[0].isPrimary, true);
});

test("existing remote image URLs remain supported without binary uploads", async () => {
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

test("product image uploads reject unsupported, oversized, and unreferenced files", async () => {
  const spoofedFile = new File([pngHeader], "spoofed.png", { type: "image/jpeg" });
  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 0 }], new Map([[0, spoofedFile]]), "منتج", false),
    ProductImageInputError,
  );

  const oversizedFile = new File([new Uint8Array(MAX_PRODUCT_IMAGE_UPLOAD_BYTES + 1)], "large.png", { type: "image/png" });
  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 0 }], new Map([[0, oversizedFile]]), "منتج", false),
    /600 كيلوبايت/,
  );

  await assert.rejects(
    prepareProductImageRows([{ uploadKey: 1 }], new Map([[0, new File([pngHeader], "hoodie.png", { type: "image/png" })]]), "منتج", false),
    /تعذر العثور/,
  );

  const imageBytes = new Uint8Array(MAX_PRODUCT_IMAGE_UPLOAD_BYTES);
  imageBytes.set(pngHeader);
  const files = new Map<number, File>();
  const imageInputs = Array.from({ length: 7 }, (_, uploadKey) => {
    files.set(uploadKey, new File([imageBytes], `image-${uploadKey}.png`, { type: "image/png" }));
    return { uploadKey };
  });
  await assert.rejects(
    prepareProductImageRows(imageInputs, files, "منتج", false),
    /إجمالي حجم صور المنتج/,
  );
});

test("product endpoints accept multipart image files and retain JSON API compatibility", async () => {
  const formData = new FormData();
  formData.set("product", JSON.stringify({ nameAr: "هودي", images: [{ uploadKey: 0 }] }));
  formData.set("product-image-0", new File([pngHeader], "hoodie.png", { type: "image/png" }));
  const parsedMultipart = await readProductRequest(new Request("https://store.test/api/products", {
    method: "POST",
    body: formData,
  }));

  assert.equal(parsedMultipart.body.nameAr, "هودي");
  assert.equal(parsedMultipart.imageFiles.get(0)?.name, "hoodie.png");

  const parsedJson = await readProductRequest(new Request("https://store.test/api/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nameAr: "هودي", images: [] }),
  }));
  assert.equal(parsedJson.body.nameAr, "هودي");
  assert.equal(parsedJson.imageFiles.size, 0);
});
