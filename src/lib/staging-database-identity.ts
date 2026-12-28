import { createHash } from "node:crypto";

/**
 * A PostgreSQL connection configuration derived from the URL authority plus
 * explicitly validated transport/authentication settings. Password is needed
 * only by pg.Pool and is never included in fingerprints or error messages.
 */
export interface NormalizedPostgresConnectionSettings {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  /** Explicit TLS setting prevents node-postgres from consulting PGSSLMODE. */
  ssl: false | Record<string, never>;
  /** pg's opt-in for SCRAM-SHA-256-PLUS when the server offers it. */
  enableChannelBinding?: boolean;
}

const SUPPORTED_SSL_MODES = new Set(["prefer", "require", "verify-ca", "verify-full"]);
const SUPPORTED_CHANNEL_BINDING_MODES = new Set(["disable", "prefer", "require"]);

/**
 * Parse the subset of PostgreSQL URLs this app supports into the exact values
 * passed to pg.Pool. pg-connection-string applies query parameters before the
 * authority and can therefore let `?host=`, `?port=`, or `?user=` override the
 * apparent target. Only TLS mode and SCRAM channel-binding mode are accepted
 * as query settings; all target overrides and other implicit driver options
 * are rejected, and the returned config has no URL to reinterpret.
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
  const supportedQueryParameters = new Set(["sslmode", "channel_binding"]);
  if (queryEntries.some(([key]) => !supportedQueryParameters.has(key))) {
    throw new Error("PostgreSQL connection URL contains unsupported query parameters; target overrides are not allowed.");
  }

  const queryParameterCounts = new Map<string, number>();
  for (const [key] of queryEntries) {
    queryParameterCounts.set(key, (queryParameterCounts.get(key) ?? 0) + 1);
  }
  if ((queryParameterCounts.get("sslmode") ?? 0) > 1) {
    throw new Error("PostgreSQL connection URL contains duplicate TLS settings.");
  }
  if ((queryParameterCounts.get("channel_binding") ?? 0) > 1) {
    throw new Error("PostgreSQL connection URL contains duplicate channel-binding settings.");
  }

  const sslModeValue = url.searchParams.get("sslmode");
  if (sslModeValue !== null && !sslModeValue.trim()) {
    throw new Error("PostgreSQL connection URL contains an empty TLS mode.");
  }
  const sslMode = sslModeValue?.toLowerCase();
  if (sslMode && !SUPPORTED_SSL_MODES.has(sslMode)) {
    throw new Error("PostgreSQL connection URL uses an unsupported TLS mode.");
  }

  const channelBindingValue = url.searchParams.get("channel_binding");
  if (channelBindingValue !== null && !channelBindingValue.trim()) {
    throw new Error("PostgreSQL connection URL contains an empty channel-binding mode.");
  }
  const channelBindingMode = channelBindingValue?.toLowerCase();
  if (channelBindingMode && !SUPPORTED_CHANNEL_BINDING_MODES.has(channelBindingMode)) {
    throw new Error("PostgreSQL connection URL uses an unsupported channel-binding mode.");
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
    // Channel binding requires TLS, so prefer/require also pin TLS on when the
    // URL omits sslmode. `enableChannelBinding` maps to pg's native opt-in;
    // pg-connection-string itself does not apply channel_binding query values.
    ssl: sslMode || channelBindingMode === "prefer" || channelBindingMode === "require" ? {} : false,
    ...(channelBindingMode === undefined
      ? {}
      : { enableChannelBinding: channelBindingMode !== "disable" }),
  };
}

/** Build the complete normalized config passed to Pools without retaining the raw URL. */
export function buildPostgresPoolConfig(connectionString: string): NormalizedPostgresConnectionSettings {
  const settings = parsePostgresConnectionString(connectionString);
  return {
    host: settings.host,
    port: settings.port,
    database: settings.database,
    user: settings.user,
    password: settings.password,
    ssl: settings.ssl,
    ...(settings.enableChannelBinding === undefined
      ? {}
      : { enableChannelBinding: settings.enableChannelBinding }),
  };
}

/**
 * Return a non-secret fingerprint for the effective PostgreSQL target and the
 * identity observed by a connection. The URL is normalized using the same
 * validated target and TLS settings passed to pg.Pool; passwords and
 * query-based target overrides are never included.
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
