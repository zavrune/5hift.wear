# Public order tracking security

## Verification and response

The public tracking endpoint requires both the normalized order number and the registered Algerian phone number. It performs an exact `AND` lookup; neither identifier alone reaches the order query. Missing identifiers receive HTTP 400, mismatched pairs receive the same generic HTTP 404, and successful responses are `private, no-store`. The response contains the customer-facing receipt and tracking fields only after the pair matches; internal Admin notes and database/variant IDs are excluded.

New order numbers use 128 bits from Node's cryptographic random generator. The `5HIFT-` prefix remains, while the previous low-entropy month/four-digit format is no longer generated. Existing historical order numbers remain usable only with the registered phone; after trusted ingress identity is verified and tracking is enabled, they will use the same rate limits.

The order confirmation page no longer reads customer details by order number from its server route. Immediately after checkout, the browser may keep the registered phone in tab-scoped `sessionStorage` for 15 minutes and submit it to the protected tracking endpoint. It removes that value after successful verification. If storage is unavailable or expired, the customer enters the phone on the confirmation page. The tracking page ignores `?phone=` and never auto-submits a phone from the URL; customers enter it manually. Phone numbers are never placed in the confirmation/tracking URL, and the existing confirmation `sessionStorage` flow is unchanged.

## Shared rate limits

The shared limiter is implemented in PostgreSQL so its counters can span serverless instances and restarts. **It is not currently reachable:** the handler returns HTTP 503 before counting or looking up orders until a trusted ingress IP source is verified and wired. Once enabled, each request increments keyed HMAC digests—not raw identifiers—for these fixed 15-minute buckets:

| Scope | Maximum attempts |
| --- | ---: |
| Ingress client IP | 20 |
| Normalized phone | 10 |
| Normalized order number | 10 |

Failed/mismatched attempts count. A blocked request returns HTTP 429 and `Retry-After`; a limiter/database error fails closed with HTTP 503 and does not query orders. Old aggregate rows are pruned after 24 hours. HMAC keys use `ADMIN_SESSION_SECRET`; rotating that secret resets active limiter buckets.

The application currently trusts **no request-supplied IP header**. The Web `Request` API exposes headers but not the socket peer address, and this repository contains no Vercel configuration or evidence establishing which deployed header is overwritten by trusted ingress. Therefore `X-Real-IP`, `X-Forwarded-For`, and other forwarding headers are ignored; until an ingress source is verified and wired explicitly, the tracking handler returns HTTP 503 before rate limiting or order lookup. This is intentionally fail-closed, not launch-ready tracking availability. In staging, verify the actual Vercel/CDN ingress boundary with a direct request carrying forged and conflicting forwarding headers, prove the trusted value cannot be selected by the client, then implement and retest only the documented trusted source. Do not enable header-based IP buckets based solely on header presence or syntax.

## Migration and verification prerequisite

`migrations/0004_order_tracking_rate_limits.sql` creates the required PostgreSQL table and window-start cleanup index. It must be applied to the intended environment before enabling the limiter. The endpoint intentionally fails closed if the table or grants are missing. Verify the composite primary key, cleanup index, and application database role's insert/update/delete permissions in staging. `migrations/0005_variant_stock_versions.sql` adds the monotonic `product_variants.stock_version` used to reject stale Admin stock edits; it must also be applied before deploying this application revision. Do not use `npm run db:push` as a substitute for either versioned migration.

No staging or Production request, database inspection, migration, or ingress-header verification was performed as part of this code change. Tests cover handler behavior and the counter policy with in-memory dependencies only; they do not verify PostgreSQL concurrency or external proxy headers.
