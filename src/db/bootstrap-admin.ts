import dotenv from "dotenv";

class BootstrapError extends Error {}

function requiredValue(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new BootstrapError(`Missing required environment variable: ${name}.`);
  return value;
}

async function main() {
  // Vercel's env pull writes .env.local; dotenv itself otherwise only reads .env.
  dotenv.config({ path: ".env.local" });
  dotenv.config();

  let pool: { end: () => Promise<void> } | undefined;
  try {
    const [{ db, pool: dbPool }, { adminUsers }, { hashPassword }, { sql }, { getSessionSecret }] = await Promise.all([
      import("./index"),
      import("./schema"),
      import("../lib/password"),
      import("drizzle-orm"),
      import("../lib/session-secret"),
    ]);
    pool = dbPool;
    getSessionSecret();

    const outcome = await db.transaction(async (tx) => {
      // Serialize concurrent bootstrap attempts so only one can create the first account.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('5hift-admin-initial-setup')::bigint)`);
      const [existing] = await tx.select({ id: adminUsers.id }).from(adminUsers).limit(1);
      if (existing) return "already-exists" as const;

      const username = requiredValue("ADMIN_USERNAME");
      const password = process.env.ADMIN_PASSWORD;
      if (!password) throw new BootstrapError("Missing required environment variable: ADMIN_PASSWORD.");
      const email = requiredValue("ADMIN_EMAIL").toLowerCase();
      const name = requiredValue("ADMIN_NAME");

      if (username.length > 50 || !/^[\p{L}\p{N}._-]+$/u.test(username)) {
        throw new BootstrapError("ADMIN_USERNAME must be 1–50 letters, numbers, dots, underscores, or hyphens.");
      }
      if (password.length < 16 || password.length > 1024) {
        throw new BootstrapError("ADMIN_PASSWORD must be between 16 and 1024 characters.");
      }
      if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new BootstrapError("ADMIN_EMAIL must be a valid email address of at most 100 characters.");
      }
      if (name.length > 100) {
        throw new BootstrapError("ADMIN_NAME must be at most 100 characters.");
      }

      const passwordHash = await hashPassword(password);
      await tx.insert(adminUsers).values({ username, email, name, passwordHash });
      return "created" as const;
    });

    if (outcome === "created") {
      console.log("Initial admin account created. No credentials were printed.");
    } else {
      console.log("An admin account already exists. No account or credential was changed.");
    }
  } catch (error) {
    if (error instanceof BootstrapError) {
      console.error(error.message);
    } else {
      // Database errors can contain bound values; never print raw errors here.
      console.error("Initial admin setup failed. Check the database connection, schema, and server environment configuration. No credential values were logged.");
    }
    process.exitCode = 1;
  } finally {
    await pool?.end().catch(() => undefined);
  }
}

void main();
