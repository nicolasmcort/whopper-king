-- RNF-20: vínculo de reversión (no borrar movimientos; compensar)
ALTER TABLE movimiento_stock
  ADD COLUMN IF NOT EXISTS id_movimiento_origen INT4
    REFERENCES movimiento_stock (id_movimiento) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_mov_stock_origen
  ON movimiento_stock (id_movimiento_origen);

CREATE INDEX IF NOT EXISTS idx_mov_stock_creado
  ON movimiento_stock (creado_en DESC);

-- RNF-21: marcar pedido anulado con stock revertido (estado='anulado' ya se usa)
ALTER TABLE pedido
  ADD COLUMN IF NOT EXISTS stock_revertido BOOLEAN NOT NULL DEFAULT FALSE;

-- RNF-22: catálogo de conversiones (referencia; la lógica vive en app/units.py)
CREATE TABLE IF NOT EXISTS unidad_conversion (
  unidad_from VARCHAR(20) NOT NULL,
  unidad_to   VARCHAR(20) NOT NULL,
  factor      NUMERIC(18, 9) NOT NULL CHECK (factor > 0),
  PRIMARY KEY (unidad_from, unidad_to)
);

INSERT INTO unidad_conversion (unidad_from, unidad_to, factor) VALUES
  ('g', 'kg', 0.001),
  ('kg', 'g', 1000),
  ('ml', 'L', 0.001),
  ('L', 'ml', 1000),
  ('kg', 'kg', 1),
  ('g', 'g', 1),
  ('L', 'L', 1),
  ('ml', 'ml', 1),
  ('und', 'und', 1)
ON CONFLICT DO NOTHING;
