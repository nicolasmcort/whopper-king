-- Vincula catálogo local con ítems Loyverse (cuenta de prueba o producción).
ALTER TABLE seleccionable
  ADD COLUMN IF NOT EXISTS loyverse_item_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS loyverse_variant_id VARCHAR(64);

CREATE UNIQUE INDEX IF NOT EXISTS uq_seleccionable_loyverse_item
  ON seleccionable (loyverse_item_id)
  WHERE loyverse_item_id IS NOT NULL;
