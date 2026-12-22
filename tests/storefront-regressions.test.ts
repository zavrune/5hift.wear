import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  CUSTOM_COMMUNE_OPTION,
  selectCommuneOption,
  updateCustomCommune,
} from "../src/lib/commune-selection";
import { validateVariantOrder } from "../src/lib/order-validation";
import { getProductStatusCondition } from "../src/lib/product-visibility";

const root = process.cwd();
const readSource = (path: string) => readFileSync(join(root, path), "utf8");

test("mobile navigation is viewport-level, dismissible, and restores page scrolling", () => {
  const header = readSource("src/components/Header.tsx");
  const headerEnd = header.indexOf("</header>");
  const drawerStart = header.indexOf("{isMobileMenuOpen && (");

  assert.ok(headerEnd >= 0 && drawerStart > headerEnd, "drawer must be a sibling, not a fixed descendant of the blurred header");
  assert.match(header, /className="fixed inset-0 z-50 lg:hidden"/);
  assert.match(header, /className="absolute inset-y-0 right-0 max-w-xs w-full/);
  assert.match(header, /aria-modal="true"/);
  assert.match(header, /event\.key === "Escape"/);
  assert.match(header, /onClick=\{\(\) => setIsMobileMenuOpen\(false\)\}/);
  assert.match(header, /document\.body\.style\.overflow = "hidden"/);
  assert.match(header, /document\.body\.style\.overflow = bodyOverflow/);
  assert.match(header, /document\.documentElement\.style\.overflow = rootOverflow/);
  assert.match(header, /window\.matchMedia\("\(min-width: 1024px\)"\)/);
  assert.match(header, /preserveFocusForSearchRef/);
});

test("custom commune entry remains in custom mode while the customer types", () => {
  const initial = selectCommuneOption(CUSTOM_COMMUNE_OPTION);
  assert.deepEqual(initial, { mode: "custom", value: "" });

  const typed = updateCustomCommune("الخروب");
  assert.deepEqual(typed, { mode: "custom", value: "الخروب" });
  assert.notEqual(typed.value, CUSTOM_COMMUNE_OPTION);
  assert.deepEqual(selectCommuneOption("قسنطينة"), { mode: "listed", value: "قسنطينة" });

  const checkout = readSource("src/components/DirectCheckoutForm.tsx");
  assert.match(checkout, /communeSelection\.mode === "custom"/);
  assert.match(checkout, /setCommuneSelection\(updateCustomCommune\(e\.target\.value\)\)/);
  assert.match(checkout, /commune: communeSelection\.value\.trim\(\)/);
  assert.match(checkout, /02 أو 05 أو 06 أو 07/);
});

test("public product status filters cannot be widened with a draft status query", () => {
  const dialect = new PgDialect();
  const publicCondition = getProductStatusCondition(false, "draft");
  assert.ok(publicCondition);
  assert.deepEqual(dialect.sqlToQuery(publicCondition).params, ["active"]);

  const defaultPublicCondition = getProductStatusCondition(false, null);
  assert.ok(defaultPublicCondition);
  assert.deepEqual(dialect.sqlToQuery(defaultPublicCondition).params, ["active"]);

  assert.equal(getProductStatusCondition(true, null), undefined);
  const adminDraftCondition = getProductStatusCondition(true, "draft");
  assert.ok(adminDraftCondition);
  assert.deepEqual(dialect.sqlToQuery(adminDraftCondition).params, ["draft"]);
});

test("admin-only product listing and detail APIs keep inactive products private", () => {
  const listRoute = readSource("src/app/api/products/route.ts");
  const adminGuard = listRoute.indexOf("if (includeAll && !(await getAdminSession()))");
  const queryStart = listRoute.indexOf("let query = db");
  assert.ok(adminGuard >= 0 && adminGuard < queryStart, "authenticate includeAll before querying products");
  assert.match(listRoute, /getProductStatusCondition\(includeAll, status\)/);
  assert.match(readSource("src/components/AdminProductList.tsx"), /api\/products\?includeAll=true/);

  const detailApi = readSource("src/app/api/products/[id]/route.ts");
  assert.match(detailApi, /product\.status !== "active" && !\(await getAdminSession\(\)\)/);
});

test("public product and category pages only render active products and count active items", () => {
  const productPage = readSource("src/app/products/[slug]/page.tsx");
  assert.ok((productPage.match(/eq\(products\.status, "active"\)/g) || []).length >= 3);

  const categoryPage = readSource("src/app/categories/[slug]/page.tsx");
  assert.match(categoryPage, /eq\(products\.status, "active"\)/);

  const categoriesPage = readSource("src/app/categories/page.tsx");
  assert.match(categoriesPage, /leftJoin\(products, and\(eq\(categories\.id, products\.categoryId\), eq\(products\.status, "active"\)\)\)/);
});

test("orders require a real matching size/color variant with sufficient stock", () => {
  assert.deepEqual(validateVariantOrder(undefined, 1), {
    ok: false,
    reason: "missing",
    availableStock: 0,
  });
  assert.deepEqual(validateVariantOrder({ id: 3, stock: 1 }, 2), {
    ok: false,
    reason: "insufficient-stock",
    availableStock: 1,
  });
  assert.deepEqual(validateVariantOrder({ id: 3, stock: 2 }, 2), {
    ok: true,
    variant: { id: 3, stock: 2 },
  });

  const orderRoute = readSource("src/app/api/orders/route.ts");
  assert.match(orderRoute, /validateVariantOrder\(variant, parsedQty\)/);
  assert.match(orderRoute, /variantId: selectedVariant\.id/);
});

test("homepage and footer share the Admin-configured Instagram setting", () => {
  const footer = readSource("src/components/Footer.tsx");
  const homepage = readSource("src/app/page.tsx");
  const hook = readSource("src/hooks/useStoreContactSettings.ts");
  assert.match(footer, /href=\{settings\?\.instagramUrl \|\| DEFAULT_INSTAGRAM_URL\}/);
  assert.match(homepage, /const instagramUrl = settings\?\.instagramUrl \|\| DEFAULT_INSTAGRAM_URL/);
  assert.match(homepage, /href=\{instagramUrl\}/);
  assert.match(homepage, /getInstagramHandle\(instagramUrl\)/);
  assert.doesNotMatch(homepage, /href="https:\/\/instagram\.com\/5hift\.dz"/);
  assert.match(hook, /instagramUrl:\s*typeof data\.settings\.instagramUrl === "string"/);
});
