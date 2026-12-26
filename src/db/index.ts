import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { buildPostgresPoolConfig } from "@/lib/staging-database-identity";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

export const databaseConnection = buildPostgresPoolConfig(databaseUrl);

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
  __arenaNextJsPostgresqlPoolConfig?: typeof databaseConnection;
};

const cachedPoolConfig = globalForDb.__arenaNextJsPostgresqlPoolConfig;
if (globalForDb.__arenaNextJsPostgresqlPool && !cachedPoolConfig) {
  throw new Error("The cached PostgreSQL pool has no validated connection configuration; restart the server.");
}

if (cachedPoolConfig && JSON.stringify(cachedPoolConfig) !== JSON.stringify(databaseConnection)) {
  throw new Error("The cached PostgreSQL pool configuration does not match DATABASE_URL; restart the server.");
}

export const pool = globalForDb.__arenaNextJsPostgresqlPool ?? new Pool(databaseConnection);

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
  globalForDb.__arenaNextJsPostgresqlPoolConfig = databaseConnection;
}

export const db = drizzle(pool);
