-- HU-008: historial de gramaje + modo de porción (fijo / a ojo).

-- modo_porcion: fijo = gramaje fijo; a_ojo = porción a ojo
ALTER TABLE detalle_receta
  ADD COLUMN IF NOT EXISTS modo_porcion VARCHAR(20) NOT NULL DEFAULT 'fijo';

CREATE TABLE IF NOT EXISTS historial_receta (
  id_historial       SERIAL PRIMARY KEY,
  id_producto        INT4 NOT NULL REFERENCES producto (id_producto) ON DELETE CASCADE ON UPDATE CASCADE,
  id_insumo          INT4 NOT NULL REFERENCES insumo (id_insumo) ON DELETE CASCADE ON UPDATE CASCADE,
  cantidad_anterior  NUMERIC(10,3),
  cantidad_nueva     NUMERIC(10,3),
  modo_anterior      VARCHAR(20),
  modo_nuevo         VARCHAR(20),
  registrado_en      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_sub          VARCHAR(128)
);

CREATE INDEX IF NOT EXISTS idx_historial_receta_producto
  ON historial_receta (id_producto, registrado_en DESC);
