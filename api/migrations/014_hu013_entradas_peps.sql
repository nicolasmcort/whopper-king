-- HU-013: entradas de mercancía + PEPS (cantidad restante por lote).

ALTER TABLE lote
  ADD COLUMN IF NOT EXISTS precio_compra NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ubicacion VARCHAR(40),
  ADD COLUMN IF NOT EXISTS calidad VARCHAR(40) DEFAULT 'ok',
  ADD COLUMN IF NOT EXISTS cantidad_restante NUMERIC(10,3),
  ADD COLUMN IF NOT EXISTS actor_sub VARCHAR(128);

-- Receptor Cognito sin fila en personal
ALTER TABLE lote ALTER COLUMN id_personal DROP NOT NULL;

UPDATE lote
SET cantidad_restante = cantidad
WHERE cantidad_restante IS NULL;

ALTER TABLE lote
  ALTER COLUMN cantidad_restante SET DEFAULT 0;

UPDATE lote SET ubicacion = 'bodega' WHERE ubicacion IS NULL;
