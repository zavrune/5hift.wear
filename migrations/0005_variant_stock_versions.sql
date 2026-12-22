-- Version every stock mutation so stale Admin snapshots can be rejected.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.product_variants
  ADD COLUMN stock_version bigint NOT NULL DEFAULT 0;

COMMIT;
