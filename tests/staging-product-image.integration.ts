import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { Pool } from "pg";
import sharp from "sharp";
import {
  MAX_PRODUCT_IMAGE_FILE_COUNT,
  MAX_PRODUCT_IMAGE_REQUEST_BYTES,
  MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES,
  MAX_PRODUCT_IMAGE_UPLOAD_BYTES,
} from "../src/lib/product-image-limits";
import { makePngOfExactSize } from "./product-image-fixtures";
import {
  cleanupStagingProducts,
  createCleanupDatabaseFingerprint,
  STAGING_IMAGE_TEST_CONFIRMATION,
  withValidatedStagingImageTarget,
  withVerifiedStagingAppIdentity,
} from "./staging-product-image-safety";

const enabled = process.env.RUN_STAGING_IMAGE_INTEGRATION === "1";

interface CreatedProduct {
  id: number;
  slug: string;
}

interface ProductImageRow {
  id: number;
  image_url: string;
  image_data: Buffer | null;
  content_type: string | null;
}

async function readJson(response: Response) {
  try {
    return await response.json() as Record<string, any>;
  } catch {
    return {};
  }
}

function makeProduct(slug: string, status: "active" | "draft", images: Array<Record<string, unknown>>) {
  return {
    nameAr: `اختبار مرحلي ${slug}`,
    nameEn: `Staging image ${slug}`,
    slug,
    descriptionAr: "اختبار تكامل مرحلي للصور.",
    descriptionEn: "Staging product image integration test.",
    price: 1000,
    discountPrice: null,
    categoryId: null,
    gender: "unisex",
    status,
    isFeatured: false,
    isNewArrival: false,
    isBestSeller: false,
    images,
    variants: [],
  };
}

function makeMultipartProduct(product: Record<string, unknown>, files: Array<{ index: number; file: File }>) {
  const form = new FormData();
  form.set("product", JSON.stringify(product));
  for (const { index, file } of files) form.set(`product-image-${index}`, file);
  return form;
}

async function buildNearLimitForm(
  slug: string,
  status: "active" | "draft",
  existingIds?: number[],
) {
  const fileSizes = Array.from({ length: MAX_PRODUCT_IMAGE_FILE_COUNT }, () => MAX_PRODUCT_IMAGE_UPLOAD_BYTES);
  fileSizes[fileSizes.length - 1] =
    MAX_PRODUCT_IMAGE_TOTAL_UPLOAD_BYTES - MAX_PRODUCT_IMAGE_UPLOAD_BYTES * (fileSizes.length - 1);
  const images = fileSizes.map((_, uploadKey) => ({
    ...(existingIds ? { id: existingIds[uploadKey] } : {}),
    uploadKey,
    altText: `Staging near-limit image ${uploadKey + 1}`,
  }));
  const product = makeProduct(slug, status, images);
  const files: Array<{ index: number; file: File }> = [];

  for (let index = 0; index < fileSizes.length; index += 1) {
    const bytes = await makePngOfExactSize(fileSizes[index]);
    files.push({
      index,
      file: new File([new Uint8Array(bytes)], `near-limit-${index}.png`, { type: "image/png" }),
    });
  }

  return makeMultipartProduct(product, files);
}

test("staging product-image persistence, lifecycle, and ingress limits are safe", {
  skip: enabled
    ? false
    : "Set the exact staging and Production host allowlists/denylists, expected identities, credentials, and write confirmation before running.",
}, async (t) => {
  await withValidatedStagingImageTarget({
    baseUrl: process.env.STAGING_BASE_URL,
    databaseUrl: process.env.STAGING_DATABASE_URL,
    allowedAppHostnames: process.env.STAGING_ALLOWED_HOSTNAMES,
    productionHostnames: process.env.PRODUCTION_HOSTNAMES,
    allowedDatabaseHostnames: process.env.STAGING_ALLOWED_DATABASE_HOSTNAMES,
    productionDatabaseHostnames: process.env.PRODUCTION_DATABASE_HOSTNAMES,
    expectedDatabasePort: process.env.STAGING_EXPECTED_DATABASE_PORT,
    expectedDatabaseName: process.env.STAGING_EXPECTED_DATABASE_NAME,
    expectedEnvironmentId: process.env.STAGING_ENVIRONMENT_ID,
    confirmation: process.env.STAGING_IMAGE_TEST_CONFIRMATION,
  }, async (target) => {
    const username = process.env.STAGING_ADMIN_USERNAME;
    const password = process.env.STAGING_ADMIN_PASSWORD;
    if (!username || !password) {
      throw new Error("STAGING_ADMIN_USERNAME and STAGING_ADMIN_PASSWORD are required for the staging integration test.");
    }

    const pool = new Pool({
      ...target.databaseConnection,
      max: 1,
      connectionTimeoutMillis: 8_000,
      query_timeout: 15_000,
      allowExitOnIdle: true,
    });
    const createdSlugs: string[] = [];
    let adminCookie = "";

    t.after(async () => cleanupStagingProducts(pool, createdSlugs));

    const request = (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (adminCookie) headers.set("Cookie", adminCookie);
      return fetch(new URL(path, target.baseUrl.origin), {
        ...init,
        headers,
        redirect: "manual",
      });
    };

    const getProductImages = async (productId: number) => {
      const result = await pool.query<ProductImageRow>(
        `SELECT id, image_url, image_data, content_type
         FROM public.product_images
         WHERE product_id = $1
         ORDER BY display_order`,
        [productId],
      );
      return result.rows;
    };

    const cleanupIdentity = await pool.query<{ database_name: string; database_user: string }>(
      "SELECT current_database() AS database_name, current_user AS database_user",
    );
    const connectedDatabase = cleanupIdentity.rows[0];
    assert.ok(connectedDatabase, "cleanup connection must identify its database and role");
    assert.equal(connectedDatabase.database_name, target.databaseName, "cleanup Pool must connect to the expected staging database");
    assert.equal(connectedDatabase.database_user, target.databaseConnection.user, "cleanup Pool must use the validated staging role");
    const expectedFingerprint = createCleanupDatabaseFingerprint(
      target.databaseConnection,
      connectedDatabase.database_name,
      connectedDatabase.database_user,
    );

    // This endpoint is intentionally read-only and available before Admin login.
    // No authentication or product request is made until the app target matches
    // the validated cleanup Pool target.
    const identityResponse = await request("/api/staging-image-test/identity");
    assert.equal(identityResponse.status, 200, "staging identity probe must be enabled on this Preview/staging app");
    const identity = await readJson(identityResponse);
    await withVerifiedStagingAppIdentity(identity as {
      environmentId: string;
      deploymentEnvironment: string;
      databaseFingerprint: string;
    }, target.environmentId, expectedFingerprint, async () => {
      const login = await fetch(new URL("/api/auth/login", target.baseUrl.origin), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
        redirect: "manual",
      });
      assert.equal(login.status, 200, "staging Admin credentials should authenticate");
      const setCookies = login.headers.getSetCookie();
      adminCookie = setCookies.map((value) => value.split(";", 1)[0]).filter(Boolean).join("; ");
      assert.ok(adminCookie, "login should return the Admin session cookie");
    });

    const createProduct = async (
      slug: string,
      status: "active" | "draft",
      image: "upload" | "url",
    ): Promise<CreatedProduct> => {
      createdSlugs.push(slug);
      const product = makeProduct(slug, status, image === "upload"
        ? [{ uploadKey: 0, altText: "Staging upload test" }]
        : [{ imageUrl: "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg", altText: "Legacy URL image" }]);

      let response: Response;
      if (image === "upload") {
        const png = await sharp({
          create: {
            width: 96,
            height: 80,
            channels: 3,
            background: { r: 70, g: 110, b: 150 },
          },
        }).png().toBuffer();
        const form = makeMultipartProduct(product, [{
          index: 0,
          file: new File([new Uint8Array(png)], "staging.png", { type: "image/png" }),
        }]);
        response = await request("/api/products", { method: "POST", body: form });
      } else {
        response = await request("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(product),
        });
      }

      const data = await readJson(response);
      assert.equal(response.status, 200, "Admin product creation/upload should succeed in staging");
      assert.ok(Number.isSafeInteger(data.product?.id), "API should return the saved product id");
      return { id: data.product.id as number, slug };
    };

    const putProduct = async (
      product: CreatedProduct,
      images: Array<Record<string, unknown>>,
      files: Array<{ index: number; file: File }> = [],
    ) => {
      const form = makeMultipartProduct(makeProduct(product.slug, "active", images), files);
      return request(`/api/products/${product.id}`, { method: "PUT", body: form });
    };

    const activeSlug = `staging-image-${randomUUID()}`;
    const activeProduct = await createProduct(activeSlug, "active", "upload");

    let storedImages = await getProductImages(activeProduct.id);
    assert.equal(storedImages.length, 1, "Admin upload should save one product_images row");
    let storedImage = storedImages[0];
    assert.ok(storedImage.image_data instanceof Buffer && storedImage.image_data.length > 0, "database should contain re-encoded image bytes");
    assert.equal(storedImage.content_type, "image/webp");
    assert.match(storedImage.image_url, /^\/api\/product-images\/[0-9a-f-]{36}$/i);

    const retentionResponse = await putProduct(activeProduct, [{
      id: storedImage.id,
      imageUrl: storedImage.image_url,
      altText: "Retained staging image",
      isPrimary: true,
    }]);
    assert.equal(retentionResponse.status, 200, "PUT should retain an existing upload without replacing its bytes");
    storedImages = await getProductImages(activeProduct.id);
    assert.equal(storedImages.length, 1);
    assert.equal(storedImages[0].id, storedImage.id);
    assert.equal(storedImages[0].image_url, storedImage.image_url);
    assert.deepEqual(storedImages[0].image_data, storedImage.image_data);

    const oldImageUrl = storedImage.image_url;
    const originalImageId = storedImage.id;
    const replacementPng = await sharp({
      create: { width: 72, height: 64, channels: 3, background: { r: 180, g: 70, b: 55 } },
    }).png().toBuffer();
    const replacementResponse = await putProduct(
      activeProduct,
      [{ id: storedImage.id, uploadKey: 0, altText: "Replacement staging image", isPrimary: true }],
      [{ index: 0, file: new File([new Uint8Array(replacementPng)], "replacement.png", { type: "image/png" }) }],
    );
    assert.equal(replacementResponse.status, 200, "PUT should replace an uploaded image while retaining its row ID");
    storedImages = await getProductImages(activeProduct.id);
    assert.equal(storedImages.length, 1);
    storedImage = storedImages[0];
    assert.equal(storedImage.id, originalImageId, "replacement should update the existing image row");
    assert.notEqual(storedImage.image_url, oldImageUrl, "replacement should get a fresh UUID token");
    assert.ok(storedImage.image_data instanceof Buffer && storedImage.image_data.length > 0);
    assert.equal(storedImage.content_type, "image/webp");
    assert.equal((await fetch(new URL(oldImageUrl, target.baseUrl.origin))).status, 404, "replaced token should no longer resolve");

    const firstRefresh = await request(`/admin/products/${activeProduct.id}/edit`);
    assert.equal(firstRefresh.status, 200, "Admin edit page should refresh after upload");
    assert.ok((await firstRefresh.text()).includes(storedImage.image_url), "refreshed Admin page should render the replacement image URL");
    const secondRefresh = await request(`/admin/products/${activeProduct.id}/edit`);
    assert.equal(secondRefresh.status, 200);
    assert.ok((await secondRefresh.text()).includes(storedImage.image_url), "a subsequent page load should retain the saved image");

    const publicImage = await fetch(new URL(storedImage.image_url, target.baseUrl.origin));
    assert.equal(publicImage.status, 200, "active product image should be retrievable publicly");
    assert.equal(publicImage.headers.get("content-type"), "image/webp");
    assert.deepEqual(Buffer.from(await publicImage.arrayBuffer()), storedImage.image_data);

    const listingResponse = await fetch(new URL(`/api/products?search=${encodeURIComponent(activeSlug)}&limit=5`, target.baseUrl.origin));
    assert.equal(listingResponse.status, 200);
    const listing = await readJson(listingResponse);
    const listedProduct = listing.products?.find((item: Record<string, any>) => item.slug === activeSlug);
    assert.ok(listedProduct, "public product listing should include the active test product");
    const listedImage = listedProduct.images?.find((image: Record<string, any>) => image.imageUrl === storedImage.image_url);
    assert.ok(listedImage, "listing should include image metadata");
    assert.equal(Object.hasOwn(listedImage, "imageData"), false);
    assert.equal(Object.hasOwn(listedImage, "contentType"), false);

    const draftSlug = `staging-image-draft-${randomUUID()}`;
    const draftProduct = await createProduct(draftSlug, "draft", "upload");
    const draftImages = await getProductImages(draftProduct.id);
    assert.equal(draftImages.length, 1, "draft upload should be saved for the Admin");
    const privateImage = await fetch(new URL(draftImages[0].image_url, target.baseUrl.origin));
    assert.equal(privateImage.status, 404, "inactive product image must not be available without an Admin cookie");
    const adminPrivateImage = await request(draftImages[0].image_url);
    assert.equal(adminPrivateImage.status, 200, "Admin should retain access to an inactive product image");

    const crossProductResponse = await putProduct(activeProduct, [{
      id: draftImages[0].id,
      imageUrl: draftImages[0].image_url,
      altText: "Foreign product image ID",
      isPrimary: true,
    }]);
    assert.equal(crossProductResponse.status, 400, "PUT must reject an image ID owned by a different product");
    const afterForeignId = await getProductImages(activeProduct.id);
    assert.equal(afterForeignId.length, 1);
    assert.equal(afterForeignId[0].image_url, storedImage.image_url, "foreign-ID rejection must roll back product changes");
    assert.deepEqual(afterForeignId[0].image_data, storedImage.image_data);

    const legacySlug = `staging-image-url-${randomUUID()}`;
    const legacyProduct = await createProduct(legacySlug, "active", "url");
    const [legacyImage] = await getProductImages(legacyProduct.id);
    assert.equal(legacyImage.image_url, "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg");
    assert.equal(legacyImage.image_data, null, "legacy URL-backed row should not gain binary storage data");
    assert.equal(legacyImage.content_type, null);

    const legacyPage = await fetch(new URL(`/products/${legacySlug}`, target.baseUrl.origin));
    assert.equal(legacyPage.status, 200, "URL-backed product page should continue to render");
    assert.ok((await legacyPage.text()).includes(legacyImage.image_url));

    const removalResponse = await putProduct(activeProduct, []);
    assert.equal(removalResponse.status, 200, "PUT with an empty image list should remove all product images");
    assert.deepEqual(await getProductImages(activeProduct.id), []);
    assert.equal((await fetch(new URL(storedImage.image_url, target.baseUrl.origin))).status, 404);

    const nearLimitSlug = `staging-image-near-limit-${randomUUID()}`;
    createdSlugs.push(nearLimitSlug);
    const nearLimitPostForm = await buildNearLimitForm(nearLimitSlug, "active");
    const nearLimitPostPreview = new Request(new URL("/api/products", target.baseUrl.origin), {
      method: "POST",
      body: nearLimitPostForm,
    });
    const nearLimitPostBytes = (await nearLimitPostPreview.clone().arrayBuffer()).byteLength;
    assert.ok(nearLimitPostBytes >= MAX_PRODUCT_IMAGE_REQUEST_BYTES * 0.95, "POST probe should be near the application request cap");
    assert.ok(nearLimitPostBytes < MAX_PRODUCT_IMAGE_REQUEST_BYTES, "POST probe must remain under the application request cap");
    const nearLimitPost = await request("/api/products", { method: "POST", body: nearLimitPostForm });
    assert.equal(nearLimitPost.status, 200, "hosting ingress must accept a near-limit valid multipart POST");
    const nearLimitPostData = await readJson(nearLimitPost);
    assert.ok(Number.isSafeInteger(nearLimitPostData.product?.id));
    const nearLimitProduct: CreatedProduct = { id: nearLimitPostData.product.id, slug: nearLimitSlug };
    const nearLimitImageRows = await getProductImages(nearLimitProduct.id);
    assert.equal(nearLimitImageRows.length, MAX_PRODUCT_IMAGE_FILE_COUNT);

    const nearLimitPutForm = await buildNearLimitForm(nearLimitSlug, "active", nearLimitImageRows.map((image) => image.id));
    const nearLimitPutPreview = new Request(new URL(`/api/products/${nearLimitProduct.id}`, target.baseUrl.origin), {
      method: "PUT",
      body: nearLimitPutForm,
    });
    const nearLimitPutBytes = (await nearLimitPutPreview.clone().arrayBuffer()).byteLength;
    assert.ok(nearLimitPutBytes >= MAX_PRODUCT_IMAGE_REQUEST_BYTES * 0.95, "PUT probe should be near the application request cap");
    assert.ok(nearLimitPutBytes < MAX_PRODUCT_IMAGE_REQUEST_BYTES, "PUT probe must remain under the application request cap");
    const nearLimitPut = await request(`/api/products/${nearLimitProduct.id}`, { method: "PUT", body: nearLimitPutForm });
    assert.equal(nearLimitPut.status, 200, "hosting ingress must accept a near-limit valid multipart PUT");
    const beforeOverLimit = await getProductImages(nearLimitProduct.id);
    assert.equal(beforeOverLimit.length, MAX_PRODUCT_IMAGE_FILE_COUNT);

    const overLimitResponse = await request(`/api/products/${nearLimitProduct.id}`, {
      method: "PUT",
      headers: { "Content-Type": "multipart/form-data; boundary=staging-over-limit" },
      body: new Uint8Array(MAX_PRODUCT_IMAGE_REQUEST_BYTES + 1),
    });
    assert.equal(overLimitResponse.status, 413, "an over-limit PUT must be rejected at or before the request-size guard");
    const afterOverLimit = await getProductImages(nearLimitProduct.id);
    assert.deepEqual(afterOverLimit.map((image) => image.image_url), beforeOverLimit.map((image) => image.image_url));
    assert.deepEqual(afterOverLimit.map((image) => image.image_data), beforeOverLimit.map((image) => image.image_data));
  });
});
