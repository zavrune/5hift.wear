BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.product_images
  ADD COLUMN image_data bytea,
  ADD COLUMN content_type varchar(50);

COMMIT;
