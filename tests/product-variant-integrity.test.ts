import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { applyOrderLifecycleUpdate } from "../src/lib/order-lifecycle";
import {
  planProductVariantUpdates,
  ProductVariantUpdateError,
  type ProductVariantInput,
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
  stockVersion: 3,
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
    [{ ...existingVariant, stock: 6, expectedStock: 8, expectedStockVersion: 3 }],
    new Set([existingVariant.id]),
  );

  assert.deepEqual(plan, {
    updates: [{
      id: existingVariant.id,
      colorNameAr: existingVariant.colorNameAr,
      colorNameEn: existingVariant.colorNameEn,
      colorHex: existingVariant.colorHex,
      size: existingVariant.size,
      sku: existingVariant.sku,
      stock: 6,
      expectedStockVersion: 3,
    }],
    inserts: [],
    deletes: [],
  });
});

test("an order deduction survives an unrelated save from a stale Admin product form", async () => {
  const formOpenedVariant = { ...existingVariant, stock: 8, stockVersion: 3 };
  let currentVariant = { ...formOpenedVariant };
  let order = { id: 42, status: "pending", stockDeducted: false };

  await applyOrderLifecycleUpdate({
    lockOrder: async (id) => id === order.id ? { ...order } : null,
    getOrderItems: async () => [{ variantId: currentVariant.id, quantity: 2 }],
    decrementStockIfAvailable: async (variantId, quantity) => {
      if (variantId !== currentVariant.id || currentVariant.stock < quantity) return false;
      currentVariant = {
        ...currentVariant,
        stock: currentVariant.stock - quantity,
        stockVersion: currentVariant.stockVersion + 1,
      };
      return true;
    },
    restoreStock: async (variantId, quantity) => {
      if (variantId !== currentVariant.id) return false;
      currentVariant = {
        ...currentVariant,
        stock: currentVariant.stock + quantity,
        stockVersion: currentVariant.stockVersion + 1,
      };
      return true;
    },
    updateOrder: async (_id, update) => {
      order = { ...order, status: update.status, stockDeducted: update.stockDeducted };
      return { ...order };
    },
  }, order.id, { status: "confirmed" });

  assert.equal(currentVariant.stock, 6, "confirmation deducts two units from the opening stock of eight");

  const staleFormInput: ProductVariantInput = {
    id: formOpenedVariant.id,
    colorNameAr: formOpenedVariant.colorNameAr,
    colorNameEn: formOpenedVariant.colorNameEn,
    colorHex: formOpenedVariant.colorHex,
    size: formOpenedVariant.size,
    sku: formOpenedVariant.sku,
    stock: formOpenedVariant.stock,
    expectedStock: formOpenedVariant.stock,
    expectedStockVersion: formOpenedVariant.stockVersion,
  };
  const plan = planProductVariantUpdates(
    [currentVariant],
    [staleFormInput],
    new Set([currentVariant.id]),
  );

  assert.equal(plan.updates[0].stock, undefined, "unchanged form stock is not an inventory write");
  const { stock: _stock, expectedStockVersion: _version, ...identityOnlyUpdate } = plan.updates[0];
  currentVariant = { ...currentVariant, ...identityOnlyUpdate };

  assert.equal(currentVariant.stock, 6, "the unrelated Admin save leaves the deducted quantity intact");
  assert.equal(currentVariant.stockVersion, 4);

  const productRoute = readSource("src/app/api/products/[id]/route.ts");
  const orderRoute = readSource("src/app/api/orders/[id]/route.ts");
  assert.match(productRoute, /if \(variant\.stock === undefined\)[\s\S]*?\.set\(identityValues\)/);
  assert.match(orderRoute, /stockVersion: sql`\$\{productVariants\.stockVersion\} \+ 1`/);
});

test("an intentional stock edit is accepted only against the current stock version", () => {
  const freshEdit = planProductVariantUpdates(
    [existingVariant],
    [{ ...existingVariant, stock: 5, expectedStock: 8, expectedStockVersion: 3 }],
    new Set(),
  );
  assert.equal(freshEdit.updates[0].stock, 5);
  assert.equal(freshEdit.updates[0].expectedStockVersion, 3);

  assertVariantError(() => planProductVariantUpdates(
    [{ ...existingVariant, stock: 6, stockVersion: 4 }],
    [{ ...existingVariant, stock: 5, expectedStock: 8, expectedStockVersion: 3 }],
    new Set(),
  ), "stale-stock");
});

test("concurrent Admin stock edits use the version as a compare-and-swap token", () => {
  const firstAdminEdit = planProductVariantUpdates(
    [existingVariant],
    [{ ...existingVariant, stock: 12, expectedStock: 8, expectedStockVersion: 3 }],
    new Set(),
  );
  assert.equal(firstAdminEdit.updates[0].stock, 12);

  const rowAfterFirstCommit = { ...existingVariant, stock: 12, stockVersion: 4 };
  assertVariantError(() => planProductVariantUpdates(
    [rowAfterFirstCommit],
    [{ ...existingVariant, stock: 6, expectedStock: 8, expectedStockVersion: 3 }],
    new Set(),
  ), "stale-stock");

  const route = readSource("src/app/api/products/[id]/route.ts");
  assert.match(route, /\.for\("update"\)/);
  assert.match(route, /eq\(productVariants\.stockVersion, variant\.expectedStockVersion!\)/);
  assert.match(route, /status = err\.code === "historical-variant-modified"[\s\S]*?err\.code === "stale-stock"/);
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

test("the inventory dashboard performs a versioned compare-and-swap and reports stale edits", () => {
  const route = readSource("src/app/api/inventory/route.ts");
  const manager = readSource("src/components/AdminInventoryManager.tsx");
  const migration = readSource("migrations/0005_variant_stock_versions.sql");

  assert.match(route, /stockVersion: productVariants\.stockVersion/);
  assert.match(route, /eq\(productVariants\.stock, expectedStock\)/);
  assert.match(route, /eq\(productVariants\.stockVersion, expectedStockVersion\)/);
  assert.match(route, /stockVersion: sql`\$\{productVariants\.stockVersion\} \+ 1`/);
  assert.match(route, /status: 409/);
  assert.match(manager, /expectedStockVersion: variant\.stockVersion/);
  assert.match(migration, /ADD COLUMN stock_version bigint NOT NULL DEFAULT 0/);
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
