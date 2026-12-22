# Order and inventory lifecycle

## Policy

Pending checkout orders are **not reservations**. Order creation checks the selected variant's current availability and records the order with `stockDeducted: false`, but it does not change stock. Stock may change before an administrator confirms the order, so confirmation performs the authoritative availability check.

Stock is deducted when an order transitions into `confirmed`, `preparing`, `shipped`, or `delivered` while `stockDeducted` is false. Moving between those fulfillment statuses does not deduct again. If the order transitions to `cancelled` while `stockDeducted` is true, the recorded variant quantities are restored and the flag is cleared. Cancelling a pending, unreserved order does not change inventory. If a legacy order item already has `variantId: null`, a confirmation or stock-restoring cancellation fails with HTTP 409 and leaves both the order status and `stockDeducted` unchanged for manual reconciliation; it is never silently skipped.

## Variant editing and historical records

Admin product edits preserve submitted variant IDs and reconcile rows rather than deleting/reinserting every variant. Stock may be adjusted, but a variant referenced by an order cannot be renamed/reclassified or removed; the Admin must retain it and create a separate replacement variant. Product deletion is rejected when its cascade would delete a referenced variant. The database foreign key uses `ON DELETE RESTRICT` after `migrations/0003_preserve_order_item_variants.sql`; the API-level check is for a clear message, while the constraint is the final guard. Existing `variantId: null` history cannot be reconstructed automatically and requires manual reconciliation.

## Atomicity and concurrency

Checkout creates the order and all current order-item rows in one PostgreSQL transaction. It locks the active product and selected variant while validating stock and uses `ON CONFLICT DO NOTHING` on the unique order number. A collision retries with a new 128-bit cryptographic identifier; any item insert failure aborts the transaction and rolls the order back. Customer synchronization remains best-effort after the committed order and cannot create a partial order.

The Admin order status PATCH runs the lifecycle operation in one database transaction:

1. Lock the order row with `SELECT ... FOR UPDATE`, then read its current status and stock flag.
2. Read its order items and aggregate quantities by variant (in variant-id order).
3. On deduction, update each variant only if its current stock is at least the full aggregated quantity. A missing variant or insufficient stock fails the transition; stock is never clamped to zero.
4. On cancellation, restore each existing variant's recorded quantity.
5. Update the status, `stockDeducted`, and any internal notes before the same transaction commits.

The order lock serializes duplicate/concurrent transitions on one order. The conditional stock update also protects inventory shared by different orders. Any stock or order update failure aborts the transaction, so stock, status, and the flag remain unchanged together. A confirmation blocked by insufficient stock returns HTTP 409 for the Admin UI to handle; invalid statuses remain HTTP 400. Existing Admin authentication, status names, and order presentation are unchanged.

## Regression coverage

`tests/order-inventory-lifecycle.test.ts` exercises normal, insufficient, duplicate, and concurrent confirmation/cancellation; unreserved pending cancellation; null legacy variants; multiple variants and repeated variant lines; transaction rollback after stock/order update failures; and the route's row-lock/conditional-update wiring. `tests/product-variant-integrity.test.ts` covers referenced variant edits/removals and protected product edit wiring. `tests/order-creation-atomicity.test.ts` covers unique-number collision retries and full transaction rollback on item-write failure.
