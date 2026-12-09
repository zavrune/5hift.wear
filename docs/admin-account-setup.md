# Initial admin account setup

The admin user is created by a one-time, server-side CLI command. There is no public registration route. The command takes a transaction-scoped PostgreSQL advisory lock and inserts an account only if `admin_users` has no rows; if any admin already exists, it makes no changes.

## 1. Configure Vercel

In **Vercel → 5HIFT project → Settings → Environment Variables**, add the following values without a `NEXT_PUBLIC_` prefix:

| Variable | Purpose |
| --- | --- |
| `ADMIN_USERNAME` | Initial admin's username (1–50 letters, numbers, `.`, `_`, or `-`) |
| `ADMIN_PASSWORD` | Initial password, at least 16 characters; use a unique password manager-generated value |
| `ADMIN_EMAIL` | Initial admin's email address |
| `ADMIN_NAME` | Name shown for the admin account |
| `ADMIN_SESSION_SECRET` | Random session-signing key, at least 32 bytes |
| `DATABASE_URL` | Existing Neon PostgreSQL connection string; keep the existing value |

Set these for **Production**. Add them to Preview only if you intentionally want a separate preview environment to have admin access. Never commit these values or place them in client-side variables. Generate a session secret locally with:

```sh
openssl rand -base64 48
```

Paste the output into the Vercel `ADMIN_SESSION_SECRET` value field. Do not print it into source files or build logs. Redeploy after changing Vercel environment variables so the running app receives the new session secret.

## 2. Apply the schema if needed

The Neon database must already have the Drizzle schema, including `admin_users`. If it has not been applied, configure `DATABASE_URL` locally and run:

```sh
npm run db:push
```

## 3. Create the first admin

Link the local checkout to the Vercel project if it is not already linked, then pull the Production variables into the ignored local `.env.local` file and run the bootstrap command:

```sh
npx vercel link
npx vercel env pull .env.local --environment=production
npm install
npm run db:admin-bootstrap
```

The CLI intentionally prints no credential values. It reports success only after inserting the initial account. Running it again when any admin account exists is a no-op; it will not reset or replace an existing account. `.env.local` is ignored by Git.

After bootstrap succeeds, visit `/admin/login` and enter the exact `ADMIN_USERNAME` and `ADMIN_PASSWORD` you configured. These values are not used to authenticate each request; the login API verifies against the salted password hash stored in `admin_users`. New hashes use scrypt (`N=32768`, `r=8`, `p=1`, 64-byte key). Existing PBKDF2 hashes remain verifiable and are upgraded to scrypt after a successful login.

If the CLI reports that an admin already exists, stop rather than deleting or replacing records blindly. Review the existing `admin_users` data and resolve that account deliberately before bootstrapping.
