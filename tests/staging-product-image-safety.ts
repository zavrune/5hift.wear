import {
  buildPostgresPoolConfig,
  createStagingDatabaseFingerprint,
} from "../src/lib/staging-database-identity";
import type { NormalizedPostgresConnectionSettings } from "../src/lib/staging-database-identity";

export const STAGING_IMAGE_TEST_CONFIRMATION = "I_HAVE_VERIFIED_THIS_IS_STAGING";

export interface StagingTargetInput {
  baseUrl?: string | null;
  databaseUrl?: string | null;
  allowedAppHostnames?: string | null;
  productionHostnames?: string | null;
  allowedDatabaseHostnames?: string | null;
  productionDatabaseHostnames?: string | null;
  expectedDatabasePort?: string | null;
  expectedDatabaseName?: string | null;
  expectedEnvironmentId?: string | null;
  confirmation?: string | null;
}

export interface ValidatedStagingTarget {
  baseUrl: URL;
  /** Normalized target and transport settings passed directly to pg.Pool. */
  databaseConnection: NormalizedPostgresConnectionSettings;
  databaseName: string;
  environmentId: string;
}

export interface StagingAppIdentity {
  environmentId: string;
  deploymentEnvironment: string;
  databaseFingerprint: string;
}

export interface StagingCleanupPool {
  query<T = Record<string, unknown>>(
    queryText: string,
    values?: unknown[],
  ): Promise<{ rows: T[] }>;
  end(): Promise<void>;
}

function required(value: string | null | undefined, name: string) {
  const result = value?.trim();
  if (!result) throw new Error(`${name} is required for staging image writes.`);
  return result;
}

function normalizeHostname(hostname: string) {
  return hostname.toLowerCase().replace(/\.$/, "");
}

function parseExactHostnames(value: string | null | undefined, name: string) {
  const entries = required(value, name).split(",").map((entry) => normalizeHostname(entry.trim()));
  if (entries.some((entry) => !entry || entry.includes("*") || entry.includes("/") || entry.includes(":"))) {
    throw new Error(`${name} must be a comma-separated list of exact hostnames without wildcards, ports, or paths.`);
  }

  const hostnames = new Set<string>();
  for (const hostname of entries) {
    let parsed: URL;
    try {
      parsed = new URL(`https://${hostname}/`);
    } catch {
      throw new Error(`${name} contains an invalid hostname.`);
    }
    if (normalizeHostname(parsed.hostname) !== hostname || parsed.port || parsed.username || parsed.password || parsed.pathname !== "/") {
      throw new Error(`${name} must contain exact hostnames only.`);
    }
    hostnames.add(hostname);
  }

  if (hostnames.size === 0) throw new Error(`${name} must include at least one hostname.`);
  return hostnames;
}

function isProductionLike(hostname: string) {
  return /(^|[.-])prod(?:uction)?([.-]|$)/i.test(hostname);
}

export function validateStagingImageTarget(input: StagingTargetInput): ValidatedStagingTarget {
  if (input.confirmation !== STAGING_IMAGE_TEST_CONFIRMATION) {
    throw new Error("Explicit staging write confirmation is required.");
  }

  const environmentId = required(input.expectedEnvironmentId, "STAGING_ENVIRONMENT_ID");
  if (environmentId.length > 128 || !/^[a-zA-Z0-9._:-]+$/.test(environmentId)) {
    throw new Error("STAGING_ENVIRONMENT_ID must be a short, non-secret identifier.");
  }

  const appAllowlist = parseExactHostnames(input.allowedAppHostnames, "STAGING_ALLOWED_HOSTNAMES");
  const productionHosts = parseExactHostnames(input.productionHostnames, "PRODUCTION_HOSTNAMES");
  const databaseAllowlist = parseExactHostnames(
    input.allowedDatabaseHostnames,
    "STAGING_ALLOWED_DATABASE_HOSTNAMES",
  );

  let baseUrl: URL;
  try {
    baseUrl = new URL(required(input.baseUrl, "STAGING_BASE_URL"));
  } catch {
    throw new Error("STAGING_BASE_URL must be an absolute HTTPS URL.");
  }
  const appHostname = baseUrl.hostname.toLowerCase();
  if (
    baseUrl.protocol !== "https:" ||
    baseUrl.port ||
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.search ||
    baseUrl.hash ||
    baseUrl.pathname !== "/"
  ) {
    throw new Error("STAGING_BASE_URL must be an HTTPS origin without credentials, path, query, or fragment.");
  }

  // Deny known Production domains before considering the staging allowlist. This
  // makes an accidental overlap fail closed rather than treating it as staging.
  if (productionHosts.has(appHostname) || isProductionLike(appHostname)) {
    throw new Error("Production host rejected; refusing all staging image-test requests.");
  }
  if (!appAllowlist.has(appHostname)) {
    throw new Error("STAGING_BASE_URL hostname is not in the exact staging allowlist.");
  }

  const productionDatabaseHosts = parseExactHostnames(
    input.productionDatabaseHostnames,
    "PRODUCTION_DATABASE_HOSTNAMES",
  );
  let databaseConnection: NormalizedPostgresConnectionSettings;
  try {
    databaseConnection = buildPostgresPoolConfig(required(input.databaseUrl, "STAGING_DATABASE_URL"));
  } catch (error) {
    // Parser messages are intentionally credential-free; do not include the URL
    // or the underlying exception in a test failure.
    if (error instanceof Error) throw error;
    throw new Error("STAGING_DATABASE_URL is invalid or contains unsupported connection parameters.");
  }

  const databaseHostname = normalizeHostname(databaseConnection.host);
  if (
    productionDatabaseHosts.has(databaseHostname) ||
    isProductionLike(databaseHostname)
  ) {
    throw new Error("Production database host rejected; refusing staging image-test requests.");
  }
  if (!databaseAllowlist.has(databaseHostname)) {
    throw new Error("STAGING_DATABASE_URL effective hostname is not in the exact staging database allowlist.");
  }

  const expectedDatabasePort = required(input.expectedDatabasePort, "STAGING_EXPECTED_DATABASE_PORT");
  if (!/^\d{1,5}$/.test(expectedDatabasePort) || Number(expectedDatabasePort) < 1 || Number(expectedDatabasePort) > 65535) {
    throw new Error("STAGING_EXPECTED_DATABASE_PORT must be a valid TCP port.");
  }
  if (databaseConnection.port !== Number(expectedDatabasePort)) {
    throw new Error("STAGING_DATABASE_URL does not match STAGING_EXPECTED_DATABASE_PORT.");
  }

  const databaseName = databaseConnection.database;
  const expectedDatabaseName = required(input.expectedDatabaseName, "STAGING_EXPECTED_DATABASE_NAME");
  if (databaseName !== expectedDatabaseName) {
    throw new Error("STAGING_DATABASE_URL does not match STAGING_EXPECTED_DATABASE_NAME.");
  }

  return {
    baseUrl,
    databaseConnection,
    databaseName,
    environmentId,
  };
}

/** Validates before any request or creation callback can run. */
export async function withValidatedStagingImageTarget<T>(
  input: StagingTargetInput,
  continueAfterValidation: (target: ValidatedStagingTarget) => Promise<T>,
) {
  const target = validateStagingImageTarget(input);
  return continueAfterValidation(target);
}

export function assertStagingAppIdentity(
  identity: StagingAppIdentity,
  expectedEnvironmentId: string,
  expectedDatabaseFingerprint: string,
) {
  if (
    !identity ||
    typeof identity.environmentId !== "string" ||
    typeof identity.deploymentEnvironment !== "string" ||
    typeof identity.databaseFingerprint !== "string"
  ) {
    throw new Error("The application did not return a complete staging identity.");
  }
  if (identity.deploymentEnvironment.toLowerCase() === "production") {
    throw new Error("The application reports a Production deployment; refusing staging writes.");
  }
  if (!["preview", "staging"].includes(identity.deploymentEnvironment.toLowerCase())) {
    throw new Error("The application did not confirm a Preview or staging deployment.");
  }
  if (identity.environmentId !== expectedEnvironmentId) {
    throw new Error("The application environment ID does not match the intended staging environment.");
  }
  if (
    !/^[a-f0-9]{64}$/.test(identity.databaseFingerprint) ||
    identity.databaseFingerprint !== expectedDatabaseFingerprint
  ) {
    throw new Error("The application and cleanup database do not identify the same staging database.");
  }
}

export async function withVerifiedStagingAppIdentity<T>(
  identity: StagingAppIdentity,
  expectedEnvironmentId: string,
  expectedDatabaseFingerprint: string,
  continueAfterVerification: () => Promise<T>,
) {
  assertStagingAppIdentity(identity, expectedEnvironmentId, expectedDatabaseFingerprint);
  return continueAfterVerification();
}

export function createCleanupDatabaseFingerprint(
  databaseConnection: string | NormalizedPostgresConnectionSettings,
  databaseName: string,
  databaseUser: string,
) {
  return createStagingDatabaseFingerprint(databaseConnection, databaseName, databaseUser);
}

export async function cleanupStagingProducts(
  pool: StagingCleanupPool,
  createdSlugs: readonly string[],
) {
  const errors: unknown[] = [];
  const slugs = [...new Set(createdSlugs)];

  if (slugs.length > 0) {
    let productIds: number[] = [];
    try {
      const result = await pool.query<{ id: number }>(
        "SELECT id FROM public.products WHERE slug = ANY($1::text[]) ORDER BY id",
        [slugs],
      );
      productIds = result.rows.map((row) => row.id);
    } catch (error) {
      errors.push(new Error("Could not identify staging image-test products before cleanup.", { cause: error }));
    }

    try {
      await pool.query("DELETE FROM public.products WHERE slug = ANY($1::text[])", [slugs]);
    } catch (error) {
      errors.push(new Error("Could not delete staging image-test products.", { cause: error }));
    }

    try {
      const result = await pool.query<{ slug: string }>(
        "SELECT slug FROM public.products WHERE slug = ANY($1::text[]) ORDER BY slug",
        [slugs],
      );
      if (result.rows.length > 0) {
        errors.push(new Error(`Staging test data remains after cleanup: ${result.rows.map((row) => row.slug).join(", ")}`));
      }
    } catch (error) {
      errors.push(new Error("Could not verify staging image-test product cleanup.", { cause: error }));
    }

    if (productIds.length > 0) {
      try {
        const result = await pool.query<{ id: number }>(
          "SELECT id FROM public.product_images WHERE product_id = ANY($1::int[]) ORDER BY id",
          [productIds],
        );
        if (result.rows.length > 0) {
          errors.push(new Error(`Staging test image rows remain after cleanup: ${result.rows.map((row) => row.id).join(", ")}`));
        }
      } catch (error) {
        errors.push(new Error("Could not verify staging image-row cleanup.", { cause: error }));
      }
    }
  }

  try {
    await pool.end();
  } catch (error) {
    errors.push(new Error("Could not close the staging cleanup database connection.", { cause: error }));
  }

  if (errors.length > 0) {
    throw new AggregateError(errors, "Staging image-test cleanup failed.");
  }
}
