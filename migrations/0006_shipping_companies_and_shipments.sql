-- Shipping provider credentials and idempotent shipment records.
-- Apply only to a verified, isolated Preview/staging database after backing it up.
-- Never run this migration against Production without explicit approval.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE public.shipping_companies (
  provider varchar(50) PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  encrypted_token text,
  last_connection_test_at timestamptz,
  last_connection_test_ok boolean,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX shipping_companies_single_enabled_uq
  ON public.shipping_companies (enabled)
  WHERE enabled = true;

CREATE TABLE public.shipping_shipments (
  id serial PRIMARY KEY,
  order_id integer NOT NULL
    REFERENCES public.orders(id) ON DELETE RESTRICT,
  provider varchar(50) NOT NULL
    REFERENCES public.shipping_companies(provider) ON DELETE RESTRICT,
  tracking_number varchar(120),
  status varchar(30) NOT NULL,
  provider_status varchar(100),
  failure_phase varchar(30),
  retryable boolean NOT NULL DEFAULT false,
  attempt_count integer NOT NULL DEFAULT 1,
  last_error text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shipping_shipments_order_id_uq UNIQUE (order_id),
  CONSTRAINT shipping_shipments_attempt_count_positive CHECK (attempt_count > 0)
);

CREATE UNIQUE INDEX shipping_shipments_provider_tracking_uq
  ON public.shipping_shipments (provider, tracking_number)
  WHERE tracking_number IS NOT NULL;

CREATE INDEX shipping_shipments_status_updated_idx
  ON public.shipping_shipments (status, updated_at);

COMMIT;
