import assert from "node:assert/strict";
import { mock, test } from "node:test";
import {
  assertStagingAppIdentity,
  cleanupStagingProducts,
  createCleanupDatabaseFingerprint,
  STAGING_IMAGE_TEST_CONFIRMATION,
  withValidatedStagingImageTarget,
  withVerifiedStagingAppIdentity,
} from "./staging-product-image-safety";
import type { StagingCleanupPool, StagingTargetInput } from "./staging-product-image-safety";

const stagingConfig: StagingTargetInput = {
  baseUrl: "https://preview-5hift.vercel.app/",
  databaseUrl: "postgresql://stage_role:secret@opaque-pooler.db.example:6432/staging_catalog?sslmode=require&channel_binding=require",
  allowedAppHostnames: "preview-5hift.vercel.app",
  productionHostnames: "5hift-wear.vercel.app,shop.5hiftwear.example",
  allowedDatabaseHostnames: "opaque-pooler.db.example",
  productionDatabaseHostnames: "prod-pooler.db.example,production-db.example",
  expectedDatabasePort: "6432",
  expectedDatabaseName: "staging_catalog",
  expectedEnvironmentId: "5hift-staging",
  confirmation: STAGING_IMAGE_TEST_CONFIRMATION,
};

test("staging writes require exact app/database host allowlists and explicit confirmation", async () => {
  const target = await withValidatedStagingImageTarget(stagingConfig, async (value) => value);
  assert.equal(target.baseUrl.hostname, "preview-5hift.vercel.app");
  assert.equal(target.databaseName, "staging_catalog");
  assert.deepEqual(
    {
      host: target.databaseConnection.host,
      port: target.databaseConnection.port,
      database: target.databaseConnection.database,
      user: target.databaseConnection.user,
      ssl: target.databaseConnection.ssl,
      enableChannelBinding: target.databaseConnection.enableChannelBinding,
    },
    {
      host: "opaque-pooler.db.example",
      port: 6432,
      database: "staging_catalog",
      user: "stage_role",
      ssl: {},
      enableChannelBinding: true,
    },
  );
  assert.equal(Object.hasOwn(target, "databaseUrl"), false, "return normalized Pool settings, not a raw URL to reinterpret");

  await assert.rejects(
    withValidatedStagingImageTarget({ ...stagingConfig, baseUrl: "https://other-preview.vercel.app" }, async () => undefined),
    /exact staging allowlist/,
  );
  await assert.rejects(
    withValidatedStagingImageTarget({ ...stagingConfig, databaseUrl: "postgresql://role@unknown-pooler.example/staging_catalog" }, async () => undefined),
    /exact staging database allowlist/,
  );
  await assert.rejects(
    withValidatedStagingImageTarget({ ...stagingConfig, confirmation: "" }, async () => undefined),
    /Explicit staging write confirmation/,
  );
  await assert.rejects(
    withValidatedStagingImageTarget({ ...stagingConfig, productionHostnames: "" }, async () => undefined),
    /PRODUCTION_HOSTNAMES is required/,
  );
  await assert.rejects(
    withValidatedStagingImageTarget({ ...stagingConfig, productionDatabaseHostnames: "" }, async () => undefined),
    /PRODUCTION_DATABASE_HOSTNAMES is required/,
  );
});

test("staging-looking PostgreSQL URLs cannot redirect the effective host or port", async () => {
  const assertRejectedBeforeWrite = async (databaseUrl: string, expectedMessage: RegExp) => {
    let writeRequestCount = 0;
    let productCreationCount = 0;
    await assert.rejects(
      withValidatedStagingImageTarget({ ...stagingConfig, databaseUrl }, async () => {
        writeRequestCount += 1;
        productCreationCount += 1;
      }),
      expectedMessage,
    );
    assert.equal(writeRequestCount, 0, "unsafe target must fail before any request callback");
    assert.equal(productCreationCount, 0, "unsafe target must fail before product creation");
  };

  const redirectedHostUrl =
    "postgresql://stage_role:secret@opaque-pooler.db.example:6432/staging_catalog?sslmode=require&host=production-db.example";
  await assertRejectedBeforeWrite(redirectedHostUrl, /unsupported query parameters|target overrides/);

  const hostOverrideUrl =
    "postgresql://stage_role:secret@opaque-pooler.db.example:6432/staging_catalog?host=another-staging.db.example";
  await assertRejectedBeforeWrite(hostOverrideUrl, /unsupported query parameters|target overrides/);

  const portOverrideUrl =
    "postgresql://stage_role:secret@opaque-pooler.db.example:6432/staging_catalog?port=5432";
  await assertRejectedBeforeWrite(portOverrideUrl, /unsupported query parameters|target overrides/);

  const roleAndOptionsOverrideUrl =
    "postgresql://stage_role:secret@opaque-pooler.db.example:6432/staging_catalog?user=prod_role&options=-c%20role%3Dprod_role";
  await assertRejectedBeforeWrite(roleAndOptionsOverrideUrl, /unsupported query parameters|target overrides/);

  await assert.rejects(
    withValidatedStagingImageTarget({
      ...stagingConfig,
      databaseUrl: "postgresql://stage_role:secret@primary-pooler.db.example.:6432/staging_catalog",
      // Even an accidental overlap with the staging list must not override this explicit denylist.
      allowedDatabaseHostnames: "opaque-pooler.db.example,primary-pooler.db.example",
      productionDatabaseHostnames: "primary-pooler.db.example",
    }, async () => {
      throw new Error("write callback must not run");
    }),
    /Production database host rejected/,
  );
});

test("staging database query parameters fail without exposing credentials", async () => {
  await assert.rejects(
    withValidatedStagingImageTarget({
      ...stagingConfig,
      databaseUrl: "postgresql://stage_role:very-secret@opaque-pooler.db.example:6432/staging_catalog?host=production-db.example",
    }, async () => undefined),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /unsupported query parameters|target overrides/);
      assert.doesNotMatch(error.message, /very-secret|production-db\.example/);
      return true;
    },
  );
});

test("a Production Vercel alias with an opaque database hostname is refused before requests or creation", async () => {
  let mutatingRequestCount = 0;
  let productCreationCount = 0;

  await assert.rejects(
    withValidatedStagingImageTarget({
      ...stagingConfig,
      baseUrl: "https://5hift-wear.vercel.app/",
      // The overlapping entry ensures the explicit Production denylist wins.
      allowedAppHostnames: "preview-5hift.vercel.app,5hift-wear.vercel.app",
      productionHostnames: "5hift-wear.vercel.app",
      // An opaque endpoint is safe only when explicitly configured; it cannot
      // make a Production app target acceptable.
      databaseUrl: "postgresql://stage_role:secret@opaque-pooler.db.example:6432/staging_catalog",
    }, async () => {
      mutatingRequestCount += 1;
      productCreationCount += 1;
    }),
    /Production host rejected/,
  );

  assert.equal(mutatingRequestCount, 0);
  assert.equal(productCreationCount, 0);
});

test("app identity must match the intended Preview/staging environment and cleanup database", () => {
  const databaseUrl = "postgresql://stage_role:secret@opaque-pooler.db.example:6432/staging_catalog?sslmode=require";
  const fingerprint = createCleanupDatabaseFingerprint(databaseUrl, "staging_catalog", "stage_role");

  assert.doesNotThrow(() => assertStagingAppIdentity({
    environmentId: "5hift-staging",
    deploymentEnvironment: "preview",
    databaseFingerprint: fingerprint,
  }, "5hift-staging", fingerprint));

  const otherHostFingerprint = createCleanupDatabaseFingerprint(
    "postgresql://stage_role:secret@another-pooler.db.example:6432/staging_catalog?sslmode=require",
    "staging_catalog",
    "stage_role",
  );
  assert.notEqual(otherHostFingerprint, fingerprint, "host is part of the effective database target fingerprint");
  assert.throws(() => assertStagingAppIdentity({
    environmentId: "5hift-staging",
    deploymentEnvironment: "preview",
    databaseFingerprint: otherHostFingerprint,
  }, "5hift-staging", fingerprint), /same staging database/);
  assert.throws(() => createCleanupDatabaseFingerprint(databaseUrl, "other_catalog", "stage_role"), /configured target/);
  assert.throws(() => createCleanupDatabaseFingerprint(databaseUrl, "staging_catalog", "other_role"), /configured target/);

  assert.throws(() => assertStagingAppIdentity({
    environmentId: "5hift-staging",
    deploymentEnvironment: "production",
    databaseFingerprint: fingerprint,
  }, "5hift-staging", fingerprint), /Production deployment/);
  assert.throws(() => assertStagingAppIdentity({
    environmentId: "other-staging",
    deploymentEnvironment: "preview",
    databaseFingerprint: fingerprint,
  }, "5hift-staging", fingerprint), /environment ID/);
  assert.throws(() => assertStagingAppIdentity({
    environmentId: "5hift-staging",
    deploymentEnvironment: "preview",
    databaseFingerprint: "0".repeat(64),
  }, "5hift-staging", fingerprint), /same staging database/);
});

test("failed app identity verification prevents login and all subsequent writes", async () => {
  let loginRequestCount = 0;
  let productWriteRequestCount = 0;

  await assert.rejects(
    withVerifiedStagingAppIdentity({
      environmentId: "5hift-staging",
      deploymentEnvironment: "preview",
      databaseFingerprint: "0".repeat(64),
    }, "5hift-staging", "1".repeat(64), async () => {
      loginRequestCount += 1;
      productWriteRequestCount += 1;
    }),
    /same staging database/,
  );

  assert.equal(loginRequestCount, 0);
  assert.equal(productWriteRequestCount, 0);
});

test("staging identity is pre-login, redacted, and disabled on Vercel Production", async (t) => {
  const environmentKeys = [
    "DATABASE_URL",
    "STAGING_IMAGE_TEST_ENABLED",
    "STAGING_ENVIRONMENT_ID",
    "STAGING_DEPLOYMENT_ENVIRONMENT",
    "VERCEL_ENV",
  ] as const;
  const previousEnvironment = new Map(environmentKeys.map((key) => [key, process.env[key]]));
  process.env.DATABASE_URL = "postgresql://stage_role:very-secret@opaque-pooler.db.example:6432/staging_catalog?sslmode=require";
  process.env.STAGING_IMAGE_TEST_ENABLED = "1";
  process.env.STAGING_ENVIRONMENT_ID = "5hift-staging";
  process.env.STAGING_DEPLOYMENT_ENVIRONMENT = "";
  process.env.VERCEL_ENV = "preview";

  const [{ GET }, { pool }] = await Promise.all([
    import("../src/app/api/staging-image-test/identity/route"),
    import("../src/db/index"),
  ]);
  const queryStub = mock.method(pool, "query", async () => ({
    rows: [{ database_name: "staging_catalog", database_user: "stage_role" }],
  }) as never);

  t.after(async () => {
    queryStub.mock.restore();
    await pool.end();
    for (const key of environmentKeys) {
      const previous = previousEnvironment.get(key);
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
  });

  const response = await GET();
  assert.equal(response.status, 200, "Preview identity must be available without an Admin login");
  const body = await response.json() as Record<string, unknown>;
  assert.deepEqual(Object.keys(body).sort(), ["databaseFingerprint", "deploymentEnvironment", "environmentId"]);
  assert.equal(body.environmentId, "5hift-staging");
  assert.equal(body.deploymentEnvironment, "preview");
  assert.equal(body.databaseFingerprint, createCleanupDatabaseFingerprint(
    "postgresql://stage_role:very-secret@opaque-pooler.db.example:6432/staging_catalog?sslmode=require",
    "staging_catalog",
    "stage_role",
  ));
  assert.doesNotMatch(JSON.stringify(body), /very-secret|stage_role|opaque-pooler/);
  assert.equal(queryStub.mock.callCount(), 1);

  process.env.STAGING_IMAGE_TEST_ENABLED = "0";
  process.env.VERCEL_ENV = "preview";
  const disabledResponse = await GET();
  assert.equal(disabledResponse.status, 404);
  assert.equal(queryStub.mock.callCount(), 1, "Preview identity must require explicit enablement");

  process.env.STAGING_IMAGE_TEST_ENABLED = "1";
  process.env.VERCEL_ENV = "production";
  const productionResponse = await GET();
  assert.equal(productionResponse.status, 404);
  assert.equal(queryStub.mock.callCount(), 1, "Production must not query or disclose staging identity");
});

test("staging cleanup surfaces delete errors and fails when test data remains", async () => {
  const queries: string[] = [];
  let poolEnded = false;
  const pool: StagingCleanupPool = {
    async query<T>(queryText: string) {
      queries.push(queryText);
      if (queryText.startsWith("DELETE")) throw new Error("simulated delete denial");
      if (queryText.startsWith("SELECT id FROM public.products")) return { rows: [{ id: 7 }] as T[] };
      if (queryText.startsWith("SELECT slug FROM public.products")) return { rows: [{ slug: "staging-image-left-behind" }] as T[] };
      if (queryText.startsWith("SELECT id FROM public.product_images")) return { rows: [{ id: 9 }] as T[] };
      return { rows: [] as T[] };
    },
    async end() {
      poolEnded = true;
    },
  };

  await assert.rejects(
    cleanupStagingProducts(pool, ["staging-image-left-behind"]),
    (error: unknown) => error instanceof AggregateError && /cleanup failed/i.test(error.message) && error.errors.length >= 2,
  );
  assert.equal(queries.length, 4, "cleanup must identify, delete, and verify product and image rows");
  assert.equal(poolEnded, true, "database pool must close even after cleanup fails");
});

test("staging cleanup fails if orphaned test image rows remain after deleting products", async () => {
  let poolEnded = false;
  const pool: StagingCleanupPool = {
    async query<T>(queryText: string) {
      if (queryText.startsWith("SELECT id FROM public.products")) return { rows: [{ id: 7 }] as T[] };
      if (queryText.startsWith("SELECT id FROM public.product_images")) return { rows: [{ id: 99 }] as T[] };
      return { rows: [] as T[] };
    },
    async end() {
      poolEnded = true;
    },
  };

  await assert.rejects(
    cleanupStagingProducts(pool, ["staging-image-cleanup-check"]),
    (error: unknown) => error instanceof AggregateError && /image rows remain/i.test(error.errors.map(String).join(" ")),
  );
  assert.equal(poolEnded, true);
});

test("staging cleanup fails if deletion returns but a test product remains", async () => {
  let poolEnded = false;
  const pool: StagingCleanupPool = {
    async query<T>(queryText: string) {
      if (queryText.startsWith("SELECT id FROM public.products")) return { rows: [{ id: 7 }] as T[] };
      if (queryText.startsWith("SELECT slug FROM public.products")) return { rows: [{ slug: "staging-image-left-behind" }] as T[] };
      return { rows: [] as T[] };
    },
    async end() {
      poolEnded = true;
    },
  };

  await assert.rejects(
    cleanupStagingProducts(pool, ["staging-image-left-behind"]),
    (error: unknown) => error instanceof AggregateError && /staging test data remains/i.test(error.errors.map(String).join(" ")),
  );
  assert.equal(poolEnded, true);
});
