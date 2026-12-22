import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = process.cwd();
const readSource = (path: string) => readFileSync(join(root, path), "utf8");

test("homepage hero retains the new-arrivals CTA and category browsing replaces gender showcases", () => {
  const home = readSource("src/app/page.tsx");
  const heroStart = home.indexOf("{/* HERO SECTION */}");
  const categoriesStart = home.indexOf("{/* FEATURED CATEGORIES SECTION */}");
  assert.ok(heroStart >= 0 && categoriesStart > heroStart);

  const hero = home.slice(heroStart, categoriesStart);
  assert.match(hero, /تسوق القطع الجديدة/);
  assert.doesNotMatch(hero, /تشكيلة الرجال|تشكيلة النساء|collection\/(?:men|women)/);
  assert.match(home, /categoryList\.slice\(0, 8\)/);
  assert.match(home, /href=\{`\/categories\/\$\{cat\.slug\}`\}/);
  assert.doesNotMatch(home, /MEN'S COLLECTION SHOWCASE|WOMEN'S COLLECTION SHOWCASE|menCollection|womenCollection/);
});

test("admin product form previews local images and submits files without requiring an image URL", () => {
  const form = readSource("src/components/AdminProductForm.tsx");
  assert.match(form, /type="file"/);
  assert.match(form, /accept="image\/\*"/);
  assert.match(form, /prepareProductImage\(file\)/);
  assert.match(form, /previewUrl: preparedImage\.previewUrl/);
  assert.match(readSource("src/lib/product-image-upload.ts"), /URL\.createObjectURL\(blob\)/);
  assert.match(form, /formData\.append\(`product-image-\$\{index\}`/);
  assert.match(form, /formData\.append\("product"/);
  assert.match(form, /!image\.uploadFile && !image\.imageUrl\.trim\(\)/);
  assert.doesNotMatch(form, /type="url"[^>]*required/);
});

test("uploaded image bytes are stored in PostgreSQL and served without exposing them in product listings", () => {
  const schema = readSource("src/db/schema.ts");
  const imageApi = readSource("src/app/api/product-images/[token]/route.ts");
  const createApi = readSource("src/app/api/products/route.ts");
  const updateApi = readSource("src/app/api/products/[id]/route.ts");

  assert.match(schema, /imageData: bytea\("image_data"\)/);
  assert.match(schema, /productImageColumns = \{/);
  assert.doesNotMatch(schema.slice(schema.indexOf("export const productImageColumns"), schema.indexOf("export const productVariants")), /imageData/);
  assert.match(createApi, /prepareProductImageRows\(images, imageFiles/);
  assert.match(updateApi, /prepareProductImageRows\(images, imageFiles/);
  assert.match(updateApi, /planProductImageUpdates\(existingImages, imageRows\)/);
  assert.match(readSource("src/lib/product-image-updates.ts"), /image\.imageData === undefined/);
  const imageAccess = readSource("src/lib/product-image-access.ts");
  assert.match(imageAccess, /Content-Type/);
  assert.match(imageAccess, /X-Content-Type-Options/);
  assert.match(imageAccess, /"Cache-Control": PRODUCT_IMAGE_CACHE_CONTROL/);
  assert.match(imageApi, /dynamic = "force-dynamic"/);
  assert.match(imageApi, /createProductImageResponse\(image, isAdmin\)/);
  assert.match(imageApi, /image\.productStatus === "active" \? false : Boolean\(await getAdminSession\(\)\)/);
  assert.match(imageAccess, /canAccessProductImage\(image\.productStatus, isAdmin\)/);
  assert.match(readSource("src/app/page.tsx"), /\.select\(productImageColumns\)/);
});
