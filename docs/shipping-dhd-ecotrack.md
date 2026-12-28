# DHD EcoTrack shipping integration

## Scope and safety status

This checkout contains a server-side DHD EcoTrack adapter, Admin controls, shipment lifecycle handling, encrypted credential storage, a migration, and mocked tests. The adapter is restricted to the provisional host `https://platform.dhd-dz.com`; it does not accept an Admin-supplied host or make carrier requests from browser code.

**This is not an officially verified DHD integration.** No DHD token was supplied, no DHD request or shipment was made, no migration was applied, and no deployment or Production setting was changed. The sandbox network allowlist excludes `platform.dhd-dz.com`, so the official platform documentation could not be fetched from this workspace. A GitHub search found third-party EcoTrack implementations, including [dz-delivery's provider notes](https://github.com/developing-off/dz-delivery/blob/main/docs/PROVIDERS.md#ecotrack), but those notes are not official DHD documentation. The `DHD-DZ` GitHub account's public `UI-LIB` repository is not an API specification and does not establish an official API contract.

## Readiness: not verified and fail-closed

**No DHD operation is verified against official documentation or a DHD test-account response.** Provider tests use mocked HTTP responses only. `DHD_API_CONTRACT_VERIFIED` is deliberately `false` in `src/lib/shipping/dhd-contract-status.ts`. While false:

- Admin cannot enable DHD or enter/save a token.
- The connection-test endpoint returns a local `503` without contacting DHD.
- New shipment submission, validation retries, and tracking synchronization do not contact DHD.
- Provider unit tests still run against mocks; they are not evidence of DHD compatibility.

Do not change the verification constant until the official contract is obtained, the adapter and fixtures are reconciled against it, and a non-production DHD account is available. Do not unlock this integration for Production under this task.

## Current implementation compared with the available evidence

The items below describe the adapter's **research-only proposal**, not a verified DHD contract. All API details remain unverified:

| Area | Current adapter proposal | Verification status |
| --- | --- | --- |
| Host/version | `https://platform.dhd-dz.com/api/v1` | Not confirmed by an official specification |
| Authentication | `Authorization: Bearer <token>` | Token format, scopes, expiry, and tenant requirements unknown |
| Read-only data | `GET /get/wilayas`, `GET /get/communes?wilaya_id=...` | Paths and response schemas unverified |
| Create | `POST /create/order`, query parameters such as `nom_client`, `telephone`, `adresse`, `code_wilaya`, `commune`, `montant`, `produit`, `type`, `stop_desk`, and `reference` | Method, content type, names, required fields, and accepted values unverified |
| COD and delivery | Uses the saved order total in DZD; home delivery uses a street address; office delivery uses a matched commune stop-desk code | Amount semantics, fee inclusion, phone/address formats, wilaya/commune identifiers, and stop-desk schema unverified |
| Validation | `POST /valid/order?tracking=...`; code `10001` is tentatively treated as already validated | Path, method, response/error codes, and replay semantics unverified |
| Tracking | `GET /get/tracking/info?tracking=...`; maps third-party status names to local states | Path, payload shape, activity ordering, native status vocabulary, and lifecycle meanings unverified |

The current local safeguards—AES-256-GCM credential encryption, Admin authorization, same-origin mutation checks, no-store responses, durable per-order claims, and non-automatic retry of ambiguous creates—are code-level protections. They do not verify DHD's API contract.

## What must be obtained from DHD

Obtain these items from DHD support or the authenticated DHD merchant portal before declaring the integration ready:

1. The official EcoTrack API specification for the account's tenant: base URL/API version, authentication header/token format, scopes, expiration/refresh rules, and any IP allowlist requirements.
2. Official request and response examples for the read-only wilaya/commune operations, shipment creation, validation, and tracking.
3. The exact required field names, types, limits, and accepted values for customer name/phone, street address, wilaya and commune identifiers, home/office delivery, stop-desk/postal codes, product description, COD amount/currency, and order reference. Confirm whether the COD amount includes delivery fees.
4. DHD's create idempotency/reference guarantees and its guidance for network timeouts, 4xx/5xx responses, missing tracking numbers, and safe retry decisions.
5. The validation response/error-code meanings, including whether `10001` truly means the same tracking number was already validated and whether validation is safe to repeat.
6. The complete tracking response schema and official status list, including which states mean handed to carrier, in transit, delivered, cancelled, suspended, and returned, plus event ordering rules.
7. A non-production DHD test tenant/token that cannot create a real shipment. Supply credentials only through an approved secret manager for Preview; do not paste them into chat, source control, or logs.

Without an isolated test tenant, create/validate behavior cannot be verified without risking a real dispatch. Do not use a production token as a substitute.

## Preview-only verification sequence (not performed)

1. Obtain and review the official DHD contract and non-production account above. Correct the adapter and mocked fixtures first; only then may the verification constant be intentionally changed for a Preview validation run.
2. Use a dedicated, isolated Preview/staging PostgreSQL database and verify its host, database name, role, and identity are not Production. A Preview environment name or deployment URL alone is not proof.
3. Add a Preview-only `SHIPPING_CREDENTIALS_ENCRYPTION_KEY` containing a fresh random 32-byte key encoded as Base64. Keep it outside the repository and do not reuse a Production key. Back it up securely; losing it makes saved credentials unreadable.
4. Apply `migrations/0006_shipping_companies_and_shipments.sql` only to the verified staging database using the reviewed/manual migration process. Do not use `drizzle-kit push` as a substitute and never apply it to Production under this task.
5. In Preview, use only DHD's non-production token. Run the documented read-only test first. Keep DHD disabled unless the test tenant explicitly guarantees create operations are non-production; any shipment exercise must use only a deliberately created staging order and the DHD sandbox.
6. Confirm tracking is saved before validation, safe retry behavior, and status mapping against DHD's actual test responses. Stop if DHD does not provide a non-production test environment.

No automatic polling schedule or DHD webhook is configured. Status sync remains an Admin action after the contract is verified and the integration is explicitly enabled.
