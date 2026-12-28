import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { getTableConfig } from "drizzle-orm/pg-core";
import { shippingCompanies, shippingShipments } from "../src/db/schema";

const root = process.cwd();
const readSource = (path: string) => readFileSync(join(root, path), "utf8");

test("shipping migration adds isolated configuration and a unique shipment-per-order record without rewriting orders", () => {
  const migration = readSource("migrations/0006_shipping_companies_and_shipments.sql");
  const companies = getTableConfig(shippingCompanies);
  const shipments = getTableConfig(shippingShipments);

  assert.match(migration, /^\s*--[\s\S]*?BEGIN;/i);
  assert.match(migration, /CREATE TABLE public\.shipping_companies/i);
  assert.match(migration, /encrypted_token text/i);
  assert.match(migration, /shipping_companies_single_enabled_uq/i);
  assert.match(migration, /CREATE TABLE public\.shipping_shipments/i);
  assert.match(migration, /UNIQUE \(order_id\)/i);
  assert.match(migration, /shipping_shipments_provider_tracking_uq/i);
  assert.match(migration, /ON DELETE RESTRICT/i);
  assert.match(migration, /COMMIT;\s*$/i);
  assert.doesNotMatch(migration, /\b(?:DELETE\s+FROM|UPDATE\s+public\.(?:orders|order_items|product_variants))\b/i);

  assert.ok(companies.indexes.some((index) => index.config.name === "shipping_companies_single_enabled_uq"));
  assert.ok(shipments.indexes.some((index) => index.config.name === "shipping_shipments_order_id_uq"));
  assert.ok(shipments.indexes.some((index) => index.config.name === "shipping_shipments_provider_tracking_uq"));
  assert.ok(shipments.indexes.some((index) => index.config.name === "shipping_shipments_status_updated_idx"));
  assert.ok(shipments.checks.some((entry) => entry.name === "shipping_shipments_attempt_count_positive"));
  assert.match(migration, /shipping_shipments_attempt_count_positive CHECK \(attempt_count > 0\)/i);
});

test("shipping guide explicitly documents non-Production setup and lack of live DHD verification", () => {
  const guide = readSource("docs/shipping-dhd-ecotrack.md");
  assert.match(guide, /not an officially verified DHD integration/i);
  assert.match(guide, /official platform documentation could not be fetched/i);
  assert.match(guide, /dedicated, isolated Preview\/staging PostgreSQL database/i);
  assert.match(guide, /never apply it to Production under this task/i);
  assert.match(guide, /do not paste them into chat/i);
});
