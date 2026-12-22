-- Shared, privacy-preserving fixed-window counters for public order tracking.
-- Only keyed digests and aggregate attempt counts are stored; raw IPs, phones,
-- and order numbers are never written to this table.
BEGIN;

CREATE TABLE public.order_tracking_rate_limits (
  key_hash varchar(64) NOT NULL,
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts > 0),
  CONSTRAINT order_tracking_rate_limits_pk PRIMARY KEY (key_hash, window_start)
);

CREATE INDEX order_tracking_rate_limits_window_start_idx
  ON public.order_tracking_rate_limits (window_start);

COMMIT;
