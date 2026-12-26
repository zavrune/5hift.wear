-- Preserve historical order_items.variant_id references. Variant/product edits
-- and deletions must not silently detach inventory records from their variants.
BEGIN;

DO $$
DECLARE
  fk_record record;
  dropped_count integer := 0;
BEGIN
  FOR fk_record IN
    SELECT constraint_row.conname
    FROM pg_constraint AS constraint_row
    JOIN pg_class AS source_table ON source_table.oid = constraint_row.conrelid
    JOIN pg_namespace AS source_schema ON source_schema.oid = source_table.relnamespace
    JOIN pg_class AS target_table ON target_table.oid = constraint_row.confrelid
    JOIN pg_namespace AS target_schema ON target_schema.oid = target_table.relnamespace
    WHERE constraint_row.contype = 'f'
      AND source_schema.nspname = 'public'
      AND source_table.relname = 'order_items'
      AND target_schema.nspname = 'public'
      AND target_table.relname = 'product_variants'
      AND array_length(constraint_row.conkey, 1) = 1
      AND (
        SELECT source_column.attname
        FROM pg_attribute AS source_column
        WHERE source_column.attrelid = source_table.oid
          AND source_column.attnum = constraint_row.conkey[1]
      ) = 'variant_id'
      AND array_length(constraint_row.confkey, 1) = 1
      AND (
        SELECT target_column.attname
        FROM pg_attribute AS target_column
        WHERE target_column.attrelid = target_table.oid
          AND target_column.attnum = constraint_row.confkey[1]
      ) = 'id'
  LOOP
    EXECUTE format('ALTER TABLE public.order_items DROP CONSTRAINT %I', fk_record.conname);
    dropped_count := dropped_count + 1;
  END LOOP;

  IF dropped_count = 0 THEN
    RAISE EXCEPTION 'Expected an order_items.variant_id foreign key to product_variants(id); inspect the existing schema before applying this migration';
  END IF;
END $$;

ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_variant_id_product_variants_id_fk
  FOREIGN KEY (variant_id)
  REFERENCES public.product_variants(id)
  ON DELETE RESTRICT;

COMMIT;
