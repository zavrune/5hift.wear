# Product image uploads and database migration

The Admin product form accepts local images and optional external image URLs. The browser resizes selected source files before upload, but browser checks are usability/resource protections only; the server independently enforces every request, byte, decode, and pixel limit. The browser rejects sources above 20 MiB, 12,000 pixels on either edge, or 24 megapixels before allocating a canvas. It bounds the resized canvas to 1,600 pixels per edge and 2,400,000 pixels. Oversized browser sources receive an explicit Arabic error asking the Admin to choose or prepare a smaller image.

The server accepts JPEG, PNG, and WebP only, verifies the decoded format against the declared MIME type, rejects animated WebP and APNG, and decodes/re-encodes uploads with `sharp` as WebP before storage. Image bytes and their actual output MIME type are saved in PostgreSQL; normal catalog queries select image metadata only. Existing URL-backed rows remain supported and are not migrated or re-uploaded. The server remains authoritative if a client bypasses its checks.

## Image response caching and revocation

The uploaded-image endpoint performs a dynamic token lookup joined to the product's current status for each request. Every image response—including active images, Admin-only inactive images, not-found responses, and errors—uses `Cache-Control: private, no-store`; new responses are not shared or browser-cached, so requests reaching the endpoint observe current status and token state. Deactivating a product hides its images from non-Admins, removing an image deletes its token row, and replacing an upload writes a new UUID token so the previous URL no longer resolves.

This policy prevents new stale cache entries; it cannot recall bytes already delivered with the previous `public, max-age=3600` policy. Such previously cached responses may remain available until their original one-hour freshness expires. No cache-purge mechanism is configured in this repository, so an emergency revocation of already-cached responses requires a supported external CDN purge or waiting for that existing TTL to expire.

## Server-side upload limits

| Input | Enforced limit |
| --- | ---: |
| Complete multipart body | 4,400,000 bytes, counted from the stream before Busboy parses it; an oversized `Content-Length` is rejected before reading |
| JSON product body | 128 KiB |
| Multipart text fields | 1 (`product` only); its JSON value is limited to 128 KiB |
| Multipart file parts | 7 files and 8 total parts (one product field plus files) |
| Each source file | 600 KiB |
| Aggregate source files | 4 MiB |
| Decoded width or height | 1,600 pixels |
| Decoded total pixels | 2,400,000 pixels |
| Stored output per image / aggregate | 600 KiB / 4 MiB |
| Accepted decoded formats | JPEG, PNG, and WebP only; MIME type must match decoded format |

The parser applies file, field, part, field-size, and header-pair limits while streaming. `sharp` uses a pixel limit, rejects warnings/decode failures and animated or multipage images, and fully decodes/re-encodes before persistence. APNG is explicitly identified from its PNG animation-control chunk because Sharp/libvips metadata does not consistently expose APNG frame counts. Output EXIF and other source metadata are not carried forward. Invalid input receives a safe 400/413/415 response; decoder/runtime details are not returned to the caller. New uploads are served as `image/webp`. The 20 MiB source-file and client-side dimension/pixel limits are not server acceptance limits: the server still independently enforces its 600 KiB and decode limits.

## Hosting request-size prerequisite

The product upload Route Handlers explicitly use the **Node.js runtime**. They count the request stream and stop at 4,400,000 bytes before multipart parsing, so chunked requests without a trustworthy `Content-Length` are also bounded. App Router Route Handlers do not use the Pages Router `api.bodyParser.sizeLimit` setting; no unsupported `vercel.json` setting is added here.

The repository contains no `vercel.json`, `now.json`, deployment workflow, Docker configuration, or checked-in ingress limit. Existing setup documentation refers to Vercel and npm, but the external Vercel project settings, canonical Production hostname, actual Preview/staging target, and request ingress/CDN limits are not available from this checkout. **The actual staging ingress limit is unverified.** Do not assume that the application cap means the hosting path will pass that body size. The host must pass `POST` and `PUT /api/products` bodies through at least 4,400,000 bytes without truncation; otherwise do not enable file uploads there.

The opt-in staging test below sends valid multipart `POST` and `PUT` requests with bodies at least 95% of the application cap, followed by a `PUT` that is one byte over the cap and must receive 413. Run it against the exact staging hostname through the real ingress. Never run upload-limit probes against Production.

## Versioned SQL migrations

Apply the migrations in numerical order. `migrations/0001_product_image_storage.sql` is a short transaction that adds only the two nullable columns. `migrations/0002_product_image_uploaded_url_idx.sql` builds the **non-unique partial B-tree index** separately with `CREATE INDEX CONCURRENTLY`. It must be run as a standalone SQL script, outside any transaction; PostgreSQL does not allow `CREATE INDEX CONCURRENTLY` inside a transaction block. The index matches the uploaded-image lookup (`image_url = token URL` and `image_data IS NOT NULL`) and excludes legacy URL-backed rows. `image_url` is not assumed unique. The Drizzle schema describes the final index state. The release also requires `0003_preserve_order_item_variants.sql` and `0004_order_tracking_rate_limits.sql`; both are short transactional migrations described below. No migration runner is configured in this repository.

Exact SQL in `0001_product_image_storage.sql` (transactional):

```sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.product_images
  ADD COLUMN image_data bytea,
  ADD COLUMN content_type varchar(50);

COMMIT;
```

Exact SQL in `0002_product_image_uploaded_url_idx.sql` (not transactional):

```sql
SET lock_timeout = '5s';
SET statement_timeout = '30s';

CREATE INDEX CONCURRENTLY product_images_uploaded_image_url_idx
  ON public.product_images USING btree (image_url)
  WHERE image_data IS NOT NULL;

RESET lock_timeout;
RESET statement_timeout;
```

The order/inventory and tracking migrations are also required before running this application revision:

- `migrations/0003_preserve_order_item_variants.sql` replaces the `order_items.variant_id` foreign key with `ON DELETE RESTRICT`. It discovers and replaces the existing single-column foreign key to `product_variants(id)` inside a transaction; it fails safely if that expected relationship is absent. Existing `NULL` variant references are not repaired automatically. Confirm those historical rows before relying on cancellation/restock behavior.
- `migrations/0004_order_tracking_rate_limits.sql` creates the shared PostgreSQL fixed-window limiter table and its cleanup index. The public tracking endpoint fails closed with HTTP 503 until this table exists.

Run `0003` and `0004` after `0001` and the separately completed `0002` index build, against the intended non-Production test database first. Verify the foreign-key delete action is `RESTRICT`, the rate-limit table/primary key/index exist, and the app's database role can insert, update, and delete rows from the limiter table. Tracking verification, limits, and the ingress-header trust prerequisite are documented in `docs/order-tracking-security.md`. Do not run these migrations from this task.

Use the documented `psql` commands below; do not run either image migration through a tool that wraps it in a transaction. **Do not use `npm run db:push` for this rollout.** The column migration is one-time and non-idempotent; if the columns already exist, stop and inspect. The concurrent index build is intentionally not transactional and may leave an invalid index if interrupted. Do not treat a returned error as proof that no index object was created.

#### Index failure recovery

After a failed or interrupted `0002` run, inspect the index before retrying:

```sql
SELECT i.indexrelid::regclass AS index_name,
       i.indisready,
       i.indisvalid,
       pg_get_indexdef(i.indexrelid) AS index_definition
FROM pg_index AS i
WHERE i.indexrelid = to_regclass('public.product_images_uploaded_image_url_idx');
```

- If no row is returned, rerun `0002` as a standalone script after checking the database target and capacity.
- If the index is valid, ready, and has the expected definition, treat the index step as complete; do not rerun it.
- If an invalid index remains, remove only that invalid index with the following standalone statement (also outside a transaction), verify it is gone, then rerun `0002`:

  ```sql
  DROP INDEX CONCURRENTLY IF EXISTS public.product_images_uploaded_image_url_idx;
  ```

- If a valid index has a different definition, stop for review; do not drop or replace it automatically.

`CREATE INDEX CONCURRENTLY` avoids the long write-blocking lock of a regular index build, but it still scans the table, consumes I/O/CPU, and can wait on old transactions. Observe the `5s` lock timeout and `30s` statement timeout. If the build times out, assess table size and staging/Production load before retrying. With `psql --set=ON_ERROR_STOP=1`, an error stops the script; the session-scoped settings disappear when that connection closes, even if the `RESET` statements were not reached.

### Staging rollout

1. Take a staging database backup/snapshot and verify that it can be restored to an isolated database. Confirm with a read-only catalog query that the target is staging, `public.product_images` exists, and neither new column nor the index already exists. Do not print connection URLs or enable shell tracing.
2. Obtain `STAGING_DATABASE_URL` from the secret manager and run this exact command from the repository root. The environment variable must identify the **staging-only** database; do not paste a URL literal into a shared terminal transcript:

   ```sh
   : "${STAGING_DATABASE_URL:?Set the staging-only database URL from the secret manager}"
   psql --no-psqlrc --set=ON_ERROR_STOP=1 \
     --dbname="$STAGING_DATABASE_URL" \
     --file=migrations/0001_product_image_storage.sql
   ```

   This first script is only migration 0001. Verify its columns in step 3 before starting the index migration; do not run both migrations back-to-back without inspecting the first result.

3. Verify the migrations in staging:

   ```sql
   SELECT column_name, data_type, udt_name, is_nullable, character_maximum_length
   FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'product_images'
     AND column_name IN ('image_data', 'content_type')
   ORDER BY column_name;
   ```

   Expect two rows: `image_data` → `bytea`, nullable; `content_type` → `character varying` with length 50, nullable. Stop if either row is missing or differs. Once confirmed, run migration 0002 separately, outside a transaction:

   ```sh
   psql --no-psqlrc --set=ON_ERROR_STOP=1 \
     --dbname="$STAGING_DATABASE_URL" \
     --file=migrations/0002_product_image_uploaded_url_idx.sql
   ```

   Then verify the index definition and state:

   ```sql
   SELECT i.indisready,
          i.indisvalid,
          pg_get_indexdef(i.indexrelid) AS index_definition
   FROM pg_index AS i
   WHERE i.indexrelid = to_regclass('public.product_images_uploaded_image_url_idx');
   ```

   Expect one row with `indisready = true`, `indisvalid = true`, and a non-unique B-tree on `image_url` with predicate `image_data IS NOT NULL`. Stop if the results differ. If the concurrent build failed or was interrupted, use the index failure recovery steps above before retrying.

   After recording that verification, apply the two remaining transactional migrations separately:

   ```sh
   psql --no-psqlrc --set=ON_ERROR_STOP=1 \
     --dbname="$STAGING_DATABASE_URL" \
     --file=migrations/0003_preserve_order_item_variants.sql && \
   psql --no-psqlrc --set=ON_ERROR_STOP=1 \
     --dbname="$STAGING_DATABASE_URL" \
     --file=migrations/0004_order_tracking_rate_limits.sql
   ```

   Verify that `order_items_variant_id_product_variants_id_fk` references `product_variants(id)` with `confdeltype = 'r'` (RESTRICT), and verify that `order_tracking_rate_limits` has its composite primary key and cleanup index. Confirm the app database role can write/delete limiter rows. Inspect existing `order_items.variant_id IS NULL` rows and leave those orders for manual reconciliation; do not fabricate references.
4. Configure the **staging app** with `STAGING_IMAGE_TEST_ENABLED=1` and a non-secret `STAGING_ENVIRONMENT_ID` that identifies this intended staging environment. On Vercel Preview, `VERCEL_ENV` must be `preview`; for a non-Vercel staging deployment, set `STAGING_DEPLOYMENT_ENVIRONMENT=staging`. The identity endpoint is available only when explicitly enabled in Preview/staging, is disabled on Vercel Production, and is intentionally callable before login so the integration test can preflight safely. It returns only a non-secret environment ID, deployment environment, and database-target fingerprint. Deploy the candidate app only after the schema is ready.
5. In a local shell, load the following values from a secret manager; never commit them or put them in client-side variables:

   - `STAGING_BASE_URL`: the exact HTTPS staging origin, without a path.
   - `STAGING_ALLOWED_HOSTNAMES`: comma-separated exact staging hostname allowlist; no wildcards.
   - `PRODUCTION_HOSTNAMES`: a required comma-separated exact denylist containing every canonical Production hostname and Production Vercel alias; no wildcards. A known Production host is rejected before the staging allowlist is considered.
   - `STAGING_DATABASE_URL`: staging cleanup connection string.
   - `STAGING_ALLOWED_DATABASE_HOSTNAMES`: comma-separated exact database hostname allowlist (an opaque pooler hostname is acceptable only when explicitly listed).
   - `PRODUCTION_DATABASE_HOSTNAMES`: comma-separated exact Production database hostname denylist. Populate it from the deployment/secret manager; do not infer the real production endpoint from this repository. Common `prod`/`production` hostname labels are denied as a secondary guard.
   - `STAGING_EXPECTED_DATABASE_PORT`: exact TCP port from that URL (5432 when the URL omits a port).
   - `STAGING_EXPECTED_DATABASE_NAME`: exact database name expected from that URL.
   - `STAGING_ENVIRONMENT_ID`: expected non-secret ID; it must equal the value configured in the staging app.
   - `STAGING_ADMIN_USERNAME` and `STAGING_ADMIN_PASSWORD`: staging-only Admin credentials.
   - `STAGING_IMAGE_TEST_CONFIRMATION=I_HAVE_VERIFIED_THIS_IS_STAGING`.

   The test fails closed if any safety input is absent. It compares the app host and database hosts against exact allowlists, rejects explicit Production hosts even if accidentally added to the staging allowlist, accepts only the explicitly parsed `sslmode` and `channel_binding` connection-string settings, and passes normalized host/port/database/role settings directly to the cleanup `pg.Pool` (never the raw URL). Query-based target overrides such as `host`, `port`, and `user` remain rejected; `channel_binding` is translated to node-postgres's channel-binding option and TLS is pinned on when `prefer` or `require` is requested. Set `PRODUCTION_DATABASE_HOSTNAMES` to a required exact denylist of known Production database hosts; conventional `prod`/`production` host labels are also rejected. The same effective target fields are used for the identity fingerprint. After the read-only identity probe confirms Preview/staging, environment ID, and database target, the test logs in and only then sends product requests. Credentials are excluded from validation errors, fingerprints, and identity responses.
6. Run the staging-only test through the real public ingress:

   ```sh
   RUN_STAGING_IMAGE_INTEGRATION=1 npm run test:staging-images
   ```

   It covers Admin authentication, database identity, image persistence/refresh/serving, PUT retention/replacement/removal, cross-product image-ID rejection, external URL-backed rows, and draft-image privacy. It also sends a valid near-limit multipart `POST`, a valid near-limit multipart `PUT`, and an over-limit `PUT` expected to receive 413. Unique disposable products are deleted directly from the verified staging database afterward. Cleanup errors are surfaced, and the test fails if any generated product or associated image row remains. Confirm the test exits successfully; never test these limits in Production.
7. Keep both columns and the index if rolling the application back. They are additive; old code ignores the new storage fields. Do not drop them as part of an application rollback.

### Manual staging verification if configuration is unavailable

Staging credentials, exact Production and staging hostnames, the actual staging database endpoint, and the hosting ingress configuration were not available from this repository checkout; no staging request or cleanup query has been run. To verify later:

1. In the Vercel project settings (or the actual host's deployment console), identify the exact Preview/staging hostname, every Production alias, the Preview/staging `DATABASE_URL` target, and the request-size behavior of the configured CDN/function path. Set the exact allowlists and IDs above; do not infer an environment from `vercel.app` or an opaque DB hostname alone.
2. Set `STAGING_IMAGE_TEST_ENABLED=1`, `STAGING_ENVIRONMENT_ID`, and Preview/staging deployment environment on the staging app only. Deploy the reviewed app and confirm that `GET /api/staging-image-test/identity` returns 200 before login and exposes only the non-secret environment ID, deployment environment, and database fingerprint. Production must return 404 and must not be put on either staging allowlist.
3. Run the staging test command above from a trusted machine with the staging-only secrets. A pass requires both near-limit requests to return 200, the over-limit request to return 413, image data to round-trip, and cleanup to verify no generated slugs remain. If either near-limit request is rejected/truncated by ingress, adjust only the host-supported staging ingress setting or leave uploads disabled; do not raise application limits and do not probe Production.
4. If the integration test cannot be run, manually send equivalent multipart requests only to the exact staging origin: one valid POST and one valid PUT with a body close to (but below) 4,400,000 bytes, then one PUT with a body of 4,400,001 bytes. Verify the first two persist successfully, the last returns 413, and the target product/image rows are unchanged after rejection. Delete only the test products from the verified staging DB and confirm no test data remains.

### Eventual Production rollout (not performed here)

After code review and approval, repeat the backup-and-restore check against Production, verify the target is the intended Production database, and apply migrations in numerical order during the approved maintenance window. Do not enable shell tracing or print the connection URL. Run only migration 0001 first:

```sh
: "${PRODUCTION_DATABASE_URL:?Set the production-only database URL from the secret manager}"
psql --no-psqlrc --set=ON_ERROR_STOP=1 \
  --dbname="$PRODUCTION_DATABASE_URL" \
  --file=migrations/0001_product_image_storage.sql
```

Verify both nullable columns with the catalog query above. Only after those columns are confirmed, run migration 0002 as a standalone, non-transactional script:

```sh
psql --no-psqlrc --set=ON_ERROR_STOP=1 \
  --dbname="$PRODUCTION_DATABASE_URL" \
  --file=migrations/0002_product_image_uploaded_url_idx.sql
```

Verify that the index is valid and ready and matches the expected definition before deploying the application code. If the concurrent build failed, use the documented invalid-index inspection and recovery steps; do not blindly rerun it. Then, under the approved change window, apply `0003_preserve_order_item_variants.sql` followed by `0004_order_tracking_rate_limits.sql` as separate transactional scripts and verify the restricted variant foreign key and limiter table/index as described above. Do not deploy this revision until all four migrations have been confirmed. Never run `db:push` and these versioned migrations as competing schema changes. If the application deployment must be rolled back, leave the columns, index, and stored image bytes in place until a separately reviewed removal plan is approved. **No Production database, migration, deployment, or upload-limit test was performed as part of this work.**

## Package manager and deployment workflow

The repository's package scripts and existing Admin setup instructions use npm; the deployment setup documentation refers to Vercel. `package-lock.json` is the reproducible npm lockfile and `package.json` pins the package manager version. Use `npm ci` for a clean install, then `npm run test:auth`, `npm run typecheck`, `npm run lint -- <target files>`, and `npm run build`. No GitHub Actions deployment workflow, Vercel config file, Docker config, or actual external project settings are checked into this repository, so the deployed build command, exact Production alias, and hosting ingress cap must still be verified in the hosting console.

## Verification coverage

- `npm run test:auth` covers image decoder/encoder behavior, MIME-vs-format checks, animated WebP/APNG rejection, malformed/truncated multipart requests, dimensions, decompression pixel limits, exactly 600 KiB, file/aggregate/body limits, multipart part/field limits, PUT retention/replacement/removal and foreign image-ID rejection, staging target guards/cleanup failure behavior, inactive-image access, migration shape/index, and metadata-only product image projections.
- `npm run test:staging-images` is a separate, opt-in integration test against a real staging app and database. It covers Admin authentication and environment identity, PostgreSQL persistence, repeated Admin page refresh, public image retrieval, PUT retention/replacement/removal, cross-product image-ID rejection, draft image privacy, continued URL-backed behavior, near-limit POST/PUT through ingress, and an over-limit request. It is **not evidence of staging success unless run with staging credentials and the actual staging deployment**.
- The code-level metadata projection check asserts normal product/category listing paths use `productImageColumns`, which excludes `image_data` and `content_type`. The staging API assertion checks those fields are not returned to clients; database query plans should still be reviewed if the query layer changes.
