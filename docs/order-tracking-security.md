# Public order tracking security

## Verification and response

The public tracking endpoint requires both the normalized order number and the registered Algerian phone number. It performs an exact `AND` lookup; neither identifier alone reaches the order query. Missing identifiers receive HTTP 400, mismatched pairs receive the same generic HTTP 404, and successful responses are `private, no-store`. The response contains the customer-facing receipt and tracking fields only after the pair matches; internal Admin notes and database/variant IDs are excluded.

New order numbers use 128 bits from Node's cryptographic random generator. The `5HIFT-` prefix remains, while the previous low-entropy month/four-digit format is no longer generated. Existing historical order numbers remain usable only with the registered phone and are protected by the same rate limits.

The order confirmation page no longer reads customer details by order number from its server route. Immediately after checkout, the browser may keep the registered phone in tab-scoped `sessionStorage` for 15 minutes and submit it to the protected tracking endpoint. It removes that value after successful verification. If storage is unavailable or expired, the customer enters the phone on the confirmation page. Phone numbers are never placed in the confirmation/tracking URL.

## Shared rate limits

Rate limits are enforced in PostgreSQL so they are shared across serverless instances and survive application restarts. Each request increments keyed HMAC digests—not raw identifiers—for these fixed 15-minute buckets:

| Scope | Maximum attempts |
| --- | ---: |
| Ingress client IP | 20 |
| Normalized phone | 10 |
| Normalized order number | 10 |

Failed/mismatched attempts count. A blocked request returns HTTP 429 and `Retry-After`; a limiter/database error fails closed with HTTP 503 and does not query orders. Old aggregate rows are pruned after 24 hours. HMAC keys use `ADMIN_SESSION_SECRET`; rotating that secret resets active limiter buckets.

The route accepts a valid `X-Real-IP` value, falling back to the first `X-Forwarded-For` value. The deployed ingress **must overwrite/sanitize these headers**, not forward client-supplied values unchanged. If neither header provides a valid IP, the endpoint returns HTTP 503. The actual Vercel/CDN/reverse-proxy header behavior has not been verified in this repository; confirm it in the target staging environment before launch.

## Migration and verification prerequisite

`migrations/0004_order_tracking_rate_limits.sql` creates the required PostgreSQL table and window-start cleanup index. It must be applied to the intended environment before enabling this application revision. The endpoint intentionally fails closed if the table or grants are missing. Verify the composite primary key, cleanup index, and application database role's insert/update/delete permissions in staging. Do not use `npm run db:push` as a substitute for the versioned migration.

No staging or Production request, database inspection, migration, or ingress-header verification was performed as part of this code change. Tests cover handler behavior and the counter policy with in-memory dependencies only; they do not verify PostgreSQL concurrency or external proxy headers.
