import { createHash } from "node:crypto";

/**
 * A PostgreSQL connection configuration derived from the URL authority only.
 * Password is needed only by pg.Pool and is never included in fingerprints or
 * error messages. Target-affecting query parameters are rejected.
 */
export interface NormalizedPostgresConnectionSettings {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  /** Explicit TLS setting prevents node-postgres from consulting PGSSLMODE. */
  ssl: false | Record<string, never>;
}

const SUPPORTED_SSL_MODES = new Set(["prefer", "require", "verify-ca", "verify-full"]);

/**
 * Parse the subset of PostgreSQL URLs this app supports into the exact values
 * passed to pg.Pool. pg-connection-string applies query parameters before the
 * authority and can therefore let `?host=`, `?port=`, or `?user=` override the
 * apparent target. To avoid relying on that second interpretation, only the
 * TLS mode is accepted in the query and the returned config has no URL to
 * reinterpret.
 */
export function parsePostgresConnectionString(connectionString: string): NormalizedPostgresConnectionSettings {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("PostgreSQL connection URL is invalid.");
  }

  if (!new Set(["postgres:", "postgresql:"]).has(url.protocol) || !url.hostname) {
    throw new Error("PostgreSQL connection URL must identify a supported protocol and host.");
  }
  if (!url.username) {
    throw new Error("PostgreSQL connection URL must include a role.");
  }
  if (url.hash) {
    throw new Error("PostgreSQL connection URL fragments are not supported.");
  }

  const queryEntries = [...url.searchParams.entries()];
  if (queryEntries.some(([key]) => key !== "sslmode")) {
    throw new Error("PostgreSQL connection URL contains unsupported query parameters; target overrides are not allowed.");
  }
  if (queryEntries.filter(([key]) => key === "sslmode").length > 1) {
    throw new Error("PostgreSQL connection URL contains duplicate TLS settings.");
  }

  const sslModeValue = url.searchParams.get("sslmode");
  if (sslModeValue !== null && !sslModeValue.trim()) {
    throw new Error("PostgreSQL connection URL contains an empty TLS mode.");
  }
  const sslMode = sslModeValue?.toLowerCase();
  if (sslMode && !SUPPORTED_SSL_MODES.has(sslMode)) {
    throw new Error("PostgreSQL connection URL uses an unsupported TLS mode.");
  }

  let user: string;
  let password: string;
  let database: string;
  try {
    user = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
    // Match pg-connection-string's decoding of the URI path component.
    database = decodeURI(url.pathname.replace(/^\//, ""));
  } catch {
    throw new Error("PostgreSQL connection URL contains invalid encoded values.");
  }
  if (!user || !database || database.includes("/") || database.includes("\\")) {
    throw new Error("PostgreSQL connection URL must include one database name and one role.");
  }

  const port = url.port ? Number(url.port) : 5432;
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error("PostgreSQL connection URL has an invalid port.");
  }

  return {
    // Match pg-connection-string's host representation, including unbracketed
    // IPv6 literals. Staging allowlists still require exact hostnames.
    host: url.hostname.toLowerCase().replace(/^\[(.+)\]$/, "$1"),
    port,
    database,
    user,
    password,
    // pg defaults to plaintext when sslmode is absent, but otherwise consults
    // PGSSLMODE. Pin both cases so environment variables cannot alter the Pool.
    ssl: sslMode ? {} : false,
  };
}

/** Build the complete, URL-only config passed to application and cleanup Pools. */
export function buildPostgresPoolConfig(connectionString: string): NormalizedPostgresConnectionSettings {
  const settings = parsePostgresConnectionString(connectionString);
  return {
    host: settings.host,
    port: settings.port,
    database: settings.database,
    user: settings.user,
    password: settings.password,
    ssl: settings.ssl,
  };
}

/**
 * Return a non-secret fingerprint for the effective PostgreSQL target and the
 * identity observed by a connection. The URL is normalized using the same
 * authority-only settings passed to pg.Pool, including whether TLS is enabled;
 * passwords and query overrides are never included.
 */
export function createStagingDatabaseFingerprint(
  connection: string | NormalizedPostgresConnectionSettings,
  databaseName: string,
  databaseUser: string,
) {
  const settings = typeof connection === "string"
    ? buildPostgresPoolConfig(connection)
    : connection;

  if (!databaseName || !databaseUser) {
    throw new Error("The connected staging database identity is incomplete.");
  }
  if (databaseName !== settings.database || databaseUser !== settings.user) {
    throw new Error("The connected database identity does not match its configured target.");
  }

  const identity = [
    "postgres",
    settings.host.toLowerCase(),
    String(settings.port),
    databaseName,
    databaseUser,
    settings.ssl === false ? "tls-disabled" : "tls-enabled",
  ].join("\0");

  return createHash("sha256").update(identity).digest("hex");
}
