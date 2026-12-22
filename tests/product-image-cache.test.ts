import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createProductImageResponse,
  PRODUCT_IMAGE_CACHE_CONTROL,
} from "../src/lib/product-image-access";
import {
  PRODUCT_IMAGE_ROUTE_PREFIX,
  prepareProductImageRows,
} from "../src/lib/product-image-storage";
import type { ProductImageWriteRecord } from "../src/lib/product-image-storage";
import { planProductImageUpdates } from "../src/lib/product-image-updates";
import { makePngOfExactSize } from "./product-image-fixtures";

const activeImage = {
  imageData: Buffer.from([0x52, 0x49, 0x46, 0x46]),
  contentType: "image/webp",
  productStatus: "active",
};

function assertNoStore(response: Response) {
  assert.equal(response.headers.get("cache-control"), PRODUCT_IMAGE_CACHE_CONTROL);
}

test("active product image responses are private and never cached", async () => {
  const response = createProductImageResponse(activeImage, false);

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/webp");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), activeImage.imageData);
  assertNoStore(response);
});

test("an active-to-inactive transition revokes public access while preserving Admin access", () => {
  const activeResponse = createProductImageResponse(activeImage, false);
  assert.equal(activeResponse.status, 200);
  assertNoStore(activeResponse);

  const inactiveImage = { ...activeImage, productStatus: "draft" };
  const anonymousResponse = createProductImageResponse(inactiveImage, false);
  assert.equal(anonymousResponse.status, 404);
  assertNoStore(anonymousResponse);

  const adminResponse = createProductImageResponse(inactiveImage, true);
  assert.equal(adminResponse.status, 200);
  assertNoStore(adminResponse);
});

test("removed and replaced image tokens no longer return the old bytes", async () => {
  const oldImageUrl = `${PRODUCT_IMAGE_ROUTE_PREFIX}123e4567-e89b-12d3-a456-426614174000`;
  const existingImage = { id: 41, imageUrl: oldImageUrl, hasImageData: true };
  const imageResponseForToken = (
    currentRows: readonly ProductImageWriteRecord[],
    imageUrl: string,
  ) => {
    const row = currentRows.find((image) => image.imageUrl === imageUrl);
    if (!(row?.imageData instanceof Uint8Array) || typeof row.contentType !== "string") {
      return createProductImageResponse(null, false);
    }
    return createProductImageResponse({
      imageData: row.imageData,
      contentType: row.contentType,
      productStatus: "active",
    }, false);
  };

  const removalPlan = planProductImageUpdates([existingImage], []);
  assert.deepEqual(removalPlan.removedImageIds, [existingImage.id]);
  const removedResponse = imageResponseForToken(
    [...removalPlan.updates, ...removalPlan.inserts],
    oldImageUrl,
  );
  assert.equal(removedResponse.status, 404);
  assertNoStore(removedResponse);

  const replacementBytes = await makePngOfExactSize(2048);
  const replacementFile = new File([new Uint8Array(replacementBytes)], "replacement.png", { type: "image/png" });
  const replacementRows = await prepareProductImageRows(
    [{ id: existingImage.id, uploadKey: 0 }],
    new Map([[0, replacementFile]]),
    "Product",
    true,
  );
  const replacementPlan = planProductImageUpdates([existingImage], replacementRows);
  const currentRows = [...replacementPlan.updates, ...replacementPlan.inserts];
  const newImageUrl = currentRows[0]?.imageUrl;

  assert.ok(newImageUrl);
  assert.notEqual(newImageUrl, oldImageUrl, "replacement must receive a fresh revocation-safe token");

  const oldTokenResponse = imageResponseForToken(currentRows, oldImageUrl);
  assert.equal(oldTokenResponse.status, 404);
  assertNoStore(oldTokenResponse);

  const replacementResponse = imageResponseForToken(currentRows, newImageUrl);
  assert.equal(replacementResponse.status, 200);
  assertNoStore(replacementResponse);
});

test("unauthorized requests for inactive images remain 404 and no-store", () => {
  const response = createProductImageResponse({ ...activeImage, productStatus: "out_of_stock" }, false);

  assert.equal(response.status, 404);
  assertNoStore(response);
});
