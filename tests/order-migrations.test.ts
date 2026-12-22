import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { orderTrackingRateLimits, orderItems } from "../src/db/schema";
import { getTableConfig } from "drizzle-orm/pg-core";

const readSource = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("variant integrity migration replaces the historical order-item FK without rewriting order data", () => {
  const migration = readSource("migrations/0003_preserve_order_item_variants.sql");
  const schema = readSource("src/db/schema.ts");
  assert.match(migration, /^(?:\s*--[^\n]*\n)*\s*BEGIN;/i);
  assert.match(migration, /order_items/);
  assert.match(migration, /product_variants/);
  assert.match(migration, /ON DELETE RESTRICT/i);
  assert.match(migration, /COMMIT;\s*$/i);
  assert.doesNotMatch(migration, /\b(?:DELETE\s+FROM|UPDATE\s+public\.order_items)\b/i);
  assert.match(schema, /variantId: integer\("variant_id"\)\.references\(\(\) => productVariants\.id, \{ onDelete: "restrict" \}\)/);
  assert.ok(getTableConfig(orderItems).foreignKeys.length > 0);
});

test("tracking rate-limit migration and Drizzle schema share hashed window counters", () => {
  const migration = readSource("migrations/0004_order_tracking_rate_limits.sql");
  const schema = readSource("src/db/schema.ts");
  const tableConfig = getTableConfig(orderTrackingRateLimits);

  assert.match(migration, /^(?:\s*--[^\n]*\n)*\s*BEGIN;/i);
  assert.match(migration, /CREATE TABLE public\.order_tracking_rate_limits/i);
  assert.match(migration, /key_hash varchar\(64\) NOT NULL/i);
  assert.match(migration, /window_start timestamptz NOT NULL/i);
  assert.match(migration, /PRIMARY KEY \(key_hash, window_start\)/i);
  assert.match(migration, /order_tracking_rate_limits_window_start_idx/i);
  assert.match(migration, /COMMIT;\s*$/i);
  assert.match(schema, /primaryKey\(\{ columns: \[table\.keyHash, table\.windowStart\]/);
  assert.ok(tableConfig.primaryKeys.some((key) => key.name === "order_tracking_rate_limits_pk"));
  assert.ok(tableConfig.indexes.some((index) => index.config.name === "order_tracking_rate_limits_window_start_idx"));
});
