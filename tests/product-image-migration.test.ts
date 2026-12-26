import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { getTableConfig } from "drizzle-orm/pg-core";
import { productImageColumns, productImages } from "../src/db/schema";

const root = process.cwd();
const readSource = (path: string) => readFileSync(join(root, path), "utf8");

test("column migration is short and transactional; concurrent index migration is standalone", () => {
  const columnsMigration = readSource("migrations/0001_product_image_storage.sql");
  assert.match(columnsMigration, /^\s*BEGIN;/i);
  assert.match(columnsMigration, /ALTER TABLE public\.product_images\s+ADD COLUMN image_data bytea,\s+ADD COLUMN content_type varchar\(50\);/i);
  assert.match(columnsMigration, /COMMIT;\s*$/i);
  assert.equal((columnsMigration.match(/\bADD COLUMN\b/gi) || []).length, 2);
  assert.doesNotMatch(columnsMigration, /ADD COLUMN[^;]*(?:NOT NULL|DEFAULT)/i);
  assert.doesNotMatch(columnsMigration, /\b(?:UPDATE|DROP|CREATE\s+INDEX)\b/i);

  const indexMigration = readSource("migrations/0002_product_image_uploaded_url_idx.sql");
  assert.doesNotMatch(indexMigration, /\b(?:BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION)\b/i);
  assert.doesNotMatch(indexMigration, /SET\s+LOCAL\b/i);
  const indexSql = indexMigration.match(/^\s*CREATE\s+INDEX\s+CONCURRENTLY\s+product_images_uploaded_image_url_idx[\s\S]*?;/im)?.[0];
  assert.ok(indexSql, "second migration must build the uploaded-image index concurrently");
  assert.match(indexSql, /ON public\.product_images USING btree \(image_url\)/i);
  assert.match(indexSql, /WHERE image_data IS NOT NULL/i);
  assert.doesNotMatch(indexSql, /UNIQUE/i, "image URLs must not be assumed unique");
  assert.equal((indexMigration.match(/^\s*CREATE\s+INDEX\s/gmi) || []).length, 1);
  assert.match(indexMigration, /SET\s+lock_timeout\s*=\s*'5s'/i);
  assert.match(indexMigration, /SET\s+statement_timeout\s*=\s*'30s'/i);

  const lookupRoute = readSource("src/app/api/product-images/[token]/route.ts");
  assert.match(lookupRoute, /eq\(productImages\.imageUrl,/);
  assert.match(lookupRoute, /isNotNull\(productImages\.imageData\)/);

  const uploadedImageIndex = getTableConfig(productImages).indexes.find(
    (index) => index.config.name === "product_images_uploaded_image_url_idx",
  );
  assert.ok(uploadedImageIndex, "Drizzle schema should mirror the final database index");
  assert.equal(uploadedImageIndex.config.unique, false);
  assert.equal(uploadedImageIndex.config.method, "btree");
  assert.equal((uploadedImageIndex.config.columns[0] as { name?: string }).name, "image_url");
  assert.ok(uploadedImageIndex.config.where, "Drizzle index must remain partial");
});

test("migration guide documents order, non-transactional concurrent build, and invalid-index recovery", () => {
  const documentation = readSource("docs/product-image-storage.md");
  const columnsFile = documentation.indexOf("migrations/0001_product_image_storage.sql");
  const indexFile = documentation.indexOf("migrations/0002_product_image_uploaded_url_idx.sql");
  assert.ok(columnsFile >= 0 && indexFile > columnsFile, "guide must execute column migration before index migration");
  assert.match(documentation, /does not allow `CREATE INDEX CONCURRENTLY` inside a transaction block/i);
  assert.match(documentation, /DROP INDEX CONCURRENTLY IF EXISTS public\.product_images_uploaded_image_url_idx/i);
  assert.match(documentation, /indisvalid/);
});

test("product image metadata projections never select the binary storage column", () => {
  assert.deepEqual(Object.keys(productImageColumns), [
    "id",
    "productId",
    "imageUrl",
    "altText",
    "displayOrder",
    "isPrimary",
  ]);
  const selectedColumnNames = new Set(Object.values(productImageColumns).map((column) => column.name));
  assert.equal(selectedColumnNames.has(productImages.imageData.name), false);
  assert.equal(selectedColumnNames.has(productImages.contentType.name), false);

  for (const route of [
    "src/app/api/products/route.ts",
    "src/app/api/products/[id]/route.ts",
    "src/app/admin/products/[id]/edit/page.tsx",
    "src/app/page.tsx",
    "src/app/collection/[type]/page.tsx",
    "src/app/categories/[slug]/page.tsx",
  ]) {
    const source = readSource(route);
    assert.match(source, /\.select\(productImageColumns\)\s*\.from\(productImages\)/, `${route} must use the metadata-only image projection`);
    assert.doesNotMatch(source, /\.select\(\)\s*\.from\(productImages\)/, `${route} must not select every image column`);
  }
});
