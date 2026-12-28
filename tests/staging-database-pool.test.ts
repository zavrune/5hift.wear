import assert from "node:assert/strict";
import { Client, type Pool } from "pg";
import { test } from "node:test";
import {
  buildPostgresPoolConfig,
  createStagingDatabaseFingerprint,
} from "../src/lib/staging-database-identity";
import {
  createCleanupDatabaseFingerprint,
  STAGING_IMAGE_TEST_CONFIRMATION,
  validateStagingImageTarget,
} from "./staging-product-image-safety";

const databaseUrl = "postgresql://stage_role:test-only-password@db.staging.example/staging_catalog";
const identityInput = {
  baseUrl: "https://preview.staging.example/",
  databaseUrl,
  allowedAppHostnames: "preview.staging.example",
  productionHostnames: "shop.production.example",
  allowedDatabaseHostnames: "db.staging.example",
  productionDatabaseHostnames: "db.production.example",
  expectedDatabasePort: "5432",
  expectedDatabaseName: "staging_catalog",
  expectedEnvironmentId: "pool-config-test",
  confirmation: STAGING_IMAGE_TEST_CONFIRMATION,
};

type PublicPoolSettings = {
  host?: string;
  port?: number;
  database?: string;
  user?: string;
  ssl?: unknown;
};

function publicPoolSettings(settings: PublicPoolSettings) {
  return {
    host: settings.host,
    port: settings.port,
    database: settings.database,
    user: settings.user,
    ssl: settings.ssl,
  };
}

function restoreEnvironment(previous: Map<string, string | undefined>) {
  for (const [key, value] of previous) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test("application and cleanup Pools pin omitted URL port and TLS despite conflicting PG environment", async () => {
  const keys = ["DATABASE_URL", "PGPORT", "PGSSLMODE"];
  const previousEnvironment = new Map(keys.map((key) => [key, process.env[key]]));
  const globalForDb = globalThis as typeof globalThis & {
    __arenaNextJsPostgresqlPool?: Pool;
    __arenaNextJsPostgresqlPoolConfig?: ReturnType<typeof buildPostgresPoolConfig>;
  };
  const previousGlobalPool = globalForDb.__arenaNextJsPostgresqlPool;
  const previousGlobalConfig = globalForDb.__arenaNextJsPostgresqlPoolConfig;
  let applicationPool: Pool | undefined;

  try {
    process.env.DATABASE_URL = databaseUrl;
    process.env.PGPORT = "6543";
    process.env.PGSSLMODE = "require";

    // Isolate the app module initialization so the Pool is built from the URL
    // and the conflicting PG* values above are present at construction time.
    delete globalForDb.__arenaNextJsPostgresqlPool;
    delete globalForDb.__arenaNextJsPostgresqlPoolConfig;
    const appDatabase = await import("../src/db/index");
    applicationPool = appDatabase.pool;

    const cleanupTarget = validateStagingImageTarget(identityInput);
    const normalized = buildPostgresPoolConfig(databaseUrl);
    const appSettings = publicPoolSettings(appDatabase.databaseConnection);
    const cleanupSettings = publicPoolSettings(cleanupTarget.databaseConnection);

    assert.equal(normalized.port, 5432);
    assert.equal(normalized.ssl, false, "an omitted sslmode is explicitly pinned to node-postgres's no-TLS default");
    assert.deepEqual(appSettings, publicPoolSettings(normalized));
    assert.deepEqual(cleanupSettings, publicPoolSettings(normalized));
    assert.deepEqual(publicPoolSettings(applicationPool.options), publicPoolSettings(normalized));

    // Exercise node-postgres's actual parameter construction without connecting.
    const appClient = new Client(applicationPool.options);
    assert.equal(appClient.host, normalized.host);
    assert.equal(appClient.port, 5432);
    assert.equal(appClient.database, normalized.database);
    assert.equal(appClient.user, normalized.user);
    assert.equal(appClient.ssl, false);

    const rawUrlClient = new Client({ connectionString: databaseUrl });
    assert.equal(rawUrlClient.port, 6543, "raw pg connection strings fall back to PGPORT when the URL omits a port");
    assert.equal(rawUrlClient.ssl, true, "raw pg connection strings consult PGSSLMODE when sslmode is omitted");

    const appFingerprint = createStagingDatabaseFingerprint(
      appDatabase.databaseConnection,
      "staging_catalog",
      "stage_role",
    );
    const cleanupFingerprint = createCleanupDatabaseFingerprint(
      cleanupTarget.databaseConnection,
      "staging_catalog",
      "stage_role",
    );
    assert.equal(appFingerprint, cleanupFingerprint);
  } finally {
    if (applicationPool && applicationPool !== previousGlobalPool) {
      await applicationPool.end();
    }
    if (previousGlobalPool === undefined) delete globalForDb.__arenaNextJsPostgresqlPool;
    else globalForDb.__arenaNextJsPostgresqlPool = previousGlobalPool;
    if (previousGlobalConfig === undefined) delete globalForDb.__arenaNextJsPostgresqlPoolConfig;
    else globalForDb.__arenaNextJsPostgresqlPoolConfig = previousGlobalConfig;
    restoreEnvironment(previousEnvironment);
  }
});

test("explicit URL port and sslmode pin effective pg settings and identity", () => {
  const keys = ["PGPORT", "PGSSLMODE"];
  const previousEnvironment = new Map(keys.map((key) => [key, process.env[key]]));

  try {
    process.env.PGPORT = "7543";
    process.env.PGSSLMODE = "disable";
    const explicitUrl =
      "postgresql://stage_role:test-only-password@db.staging.example:6432/staging_catalog?sslmode=require";
    const settings = buildPostgresPoolConfig(explicitUrl);
    const client = new Client(settings);

    assert.equal(settings.port, 6432);
    assert.deepEqual(settings.ssl, {});
    assert.equal(client.port, 6432);
    assert.deepEqual(client.ssl, {}, "an explicit URL TLS mode must override PGSSLMODE=disable");

    const plainSettings = buildPostgresPoolConfig(databaseUrl);
    assert.notEqual(
      createStagingDatabaseFingerprint(plainSettings, "staging_catalog", "stage_role"),
      createStagingDatabaseFingerprint(settings, "staging_catalog", "stage_role"),
      "the identity fingerprint must distinguish TLS-enabled from TLS-disabled Pool configurations",
    );
  } finally {
    restoreEnvironment(previousEnvironment);
  }
});

test("Neon channel_binding settings are normalized without allowing target overrides", () => {
  const neonUrl =
    "postgresql://stage_role:test-only-password@db.staging.example/staging_catalog?sslmode=require&channel_binding=require";
  const settings = buildPostgresPoolConfig(neonUrl);
  const client = new Client(settings);

  assert.equal(settings.host, "db.staging.example");
  assert.equal(settings.port, 5432);
  assert.deepEqual(settings.ssl, {}, "channel binding must use the explicitly TLS-enabled Pool config");
  assert.equal(settings.enableChannelBinding, true);
  assert.equal(
    (client as Client & { enableChannelBinding: boolean }).enableChannelBinding,
    true,
    "the normalized option must reach node-postgres without re-parsing the URL",
  );

  const channelBindingWithoutSslmode = buildPostgresPoolConfig(
    "postgresql://stage_role:test-only-password@db.staging.example/staging_catalog?channel_binding=require",
  );
  assert.deepEqual(channelBindingWithoutSslmode.ssl, {}, "channel binding must pin TLS even without sslmode");

  const disabled = buildPostgresPoolConfig(
    "postgresql://stage_role:test-only-password@db.staging.example/staging_catalog?channel_binding=disable",
  );
  assert.equal(disabled.ssl, false);
  assert.equal(disabled.enableChannelBinding, false);

  assert.throws(
    () => buildPostgresPoolConfig(`${neonUrl}&channel_binding=disable`),
    /duplicate channel-binding settings/,
  );
  assert.throws(
    () => buildPostgresPoolConfig(`${neonUrl}&host=production.example`),
    /unsupported query parameters|target overrides/,
  );
  assert.throws(
    () => buildPostgresPoolConfig(`${neonUrl}&options=-c%20role%3Dproduction`),
    /unsupported query parameters|target overrides/,
  );
});
