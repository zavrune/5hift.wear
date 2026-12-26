-- Run this file as a standalone psql script, outside any transaction.
-- CREATE INDEX CONCURRENTLY cannot execute inside a transaction block.
SET lock_timeout = '5s';
SET statement_timeout = '30s';

CREATE INDEX CONCURRENTLY product_images_uploaded_image_url_idx
  ON public.product_images USING btree (image_url)
  WHERE image_data IS NOT NULL;

RESET lock_timeout;
RESET statement_timeout;
