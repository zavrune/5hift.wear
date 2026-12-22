import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  planProductVariantUpdates,
  ProductVariantUpdateError,
  type ProductVariantSnapshot,
} from "../src/lib/product-variant-updates";

const root = process.cwd();
const readSource = (path: string) => readFileSync(join(root, path), "utf8");
const existingVariant: ProductVariantSnapshot = {
  id: 12,
  colorNameAr: "أسود",
  colorNameEn: "Black",
  colorHex: "#111111",
  size: "M",
  stock: 8,
  sku: "5H-12-M-BLK",
};

function assertVariantError(
  callback: () => unknown,
  code: ProductVariantUpdateError["code"],
) {
  assert.throws(callback, (error: unknown) =>
    error instanceof ProductVariantUpdateError && error.code === code,
  );
}

test("editing a historical variant's stock preserves its ID and order reference", () => {
  const plan = planProductVariantUpdates(
    [existingVariant],
    [{ ...existingVariant, stock: 6 }],
    new Set([existingVariant.id]),
  );

  assert.deepEqual(plan, {
    updates: [{ ...existingVariant, stock: 6 }],
    inserts: [],
    deletes: [],
  });
});

test("renaming or reclassifying a variant referenced by an order is rejected", () => {
  assertVariantError(() => planProductVariantUpdates(
    [existingVariant],
    [{ ...existingVariant, colorNameEn: "Midnight" }],
    new Set([existingVariant.id]),
  ), "historical-variant-modified");

  assertVariantError(() => planProductVariantUpdates(
    [existingVariant],
    [{ ...existingVariant, size: "L" }],
    new Set([existingVariant.id]),
  ), "historical-variant-modified");
});

test("removing a variant referenced by an order is rejected", () => {
  assertVariantError(() => planProductVariantUpdates(
    [existingVariant],
    [],
    new Set([existingVariant.id]),
  ), "historical-variant-removed");
});

test("unreferenced variants can be removed and new variants can be added", () => {
  const plan = planProductVariantUpdates(
    [existingVariant],
    [{ colorNameAr: "أبيض", colorNameEn: "White", colorHex: "#ffffff", size: "L", stock: 4 }],
    new Set(),
  );

  assert.deepEqual(plan, {
    updates: [],
    inserts: [{
      colorNameAr: "أبيض",
      colorNameEn: "White",
      colorHex: "#ffffff",
      size: "L",
      stock: 4,
      sku: null,
    }],
    deletes: [existingVariant.id],
  });
});

test("a submitted variant ID cannot be reused from another product or duplicated", () => {
  assertVariantError(() => planProductVariantUpdates(
    [existingVariant],
    [{ ...existingVariant, id: 999 }],
    new Set(),
  ), "invalid-variant-id");

  assertVariantError(() => planProductVariantUpdates(
    [existingVariant],
    [existingVariant, existingVariant],
    new Set(),
  ), "duplicate-variant-id");
});

test("product edits lock and reconcile variants, while the database FK restricts historical deletion", () => {
  const route = readSource("src/app/api/products/[id]/route.ts");
  const schema = readSource("src/db/schema.ts");
  const migration = readSource("migrations/0003_preserve_order_item_variants.sql");

  assert.match(route, /\.for\("update"\)/);
  assert.match(route, /planProductVariantUpdates\(existingVariants, variants, referencedVariantIds\)/);
  assert.match(route, /ProductVariantUpdateError/);
  assert.match(route, /status: 409/);
  assert.match(route, /\.delete\(products\)[\s\S]*?\.returning\(\{ id: products\.id \}\)/);
  assert.match(route, /where\(eq\(orderItems\.productId, productId\)\)/);
  assert.match(route, /err\.code === "23503"/);
  assert.match(schema, /references\(\(\) => productVariants\.id, \{ onDelete: "restrict" \}\)/);
  assert.match(migration, /ON DELETE RESTRICT/);
});
