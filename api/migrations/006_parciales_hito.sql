-- Cierre de parciales (HU-004, HU-006, HU-010, Tabla 10 precios, inventario BD).
-- Supuestos: ver Notion «Seguimiento» / toggle supuestos Hito 1–2.

ALTER TABLE insumo
  ADD COLUMN IF NOT EXISTS costo_unitario NUMERIC(12,2) NOT NULL DEFAULT 0;

ALTER TABLE detalle_pedido
  ADD COLUMN IF NOT EXISTS cantidad_efectiva INT4;

ALTER TABLE pedido
  ADD COLUMN IF NOT EXISTS aviso_cliente BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE modificacion_pedido
  ADD COLUMN IF NOT EXISTS creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS actor_sub VARCHAR(64),
  ADD COLUMN IF NOT EXISTS cantidad_anterior NUMERIC(10,3),
  ADD COLUMN IF NOT EXISTS nota TEXT;

CREATE TABLE IF NOT EXISTS historial_precio (
  id_historial        SERIAL PRIMARY KEY,
  id_seleccionable    INT4 NOT NULL REFERENCES seleccionable (id_seleccionable)
                        ON DELETE CASCADE ON UPDATE CASCADE,
  precio_anterior     NUMERIC(10,2) NOT NULL,
  precio_nuevo        NUMERIC(10,2) NOT NULL,
  motivo              TEXT,
  registrado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_sub           VARCHAR(64)
);

CREATE INDEX IF NOT EXISTS idx_historial_precio_sel
  ON historial_precio (id_seleccionable, registrado_en DESC);

-- Costos unitarios demo (COP) para margen HU-006
UPDATE insumo SET costo_unitario = 28000 WHERE nombre = 'Carne de res (kg)' AND costo_unitario = 0;
UPDATE insumo SET costo_unitario = 800 WHERE nombre = 'Pan brioche (und)' AND costo_unitario = 0;
UPDATE insumo SET costo_unitario = 450 WHERE nombre = 'Queso americano (und)' AND costo_unitario = 0;
UPDATE insumo SET costo_unitario = 6000 WHERE nombre = 'Lechuga (kg)' AND costo_unitario = 0;
UPDATE insumo SET costo_unitario = 22000 WHERE nombre = 'Pechuga pollo (kg)' AND costo_unitario = 0;
UPDATE insumo SET costo_unitario = 4500 WHERE nombre = 'Papas congeladas (kg)' AND costo_unitario = 0;
UPDATE insumo SET costo_unitario = 12000 WHERE nombre = 'Salsa BBQ (L)' AND costo_unitario = 0;

-- Historial de precios (Tabla 10): 2 cambios seed por plato principal
INSERT INTO historial_precio (id_seleccionable, precio_anterior, precio_nuevo, motivo, registrado_en)
SELECT s.id_seleccionable, v.ant, v.nuevo, v.motivo, NOW() - (v.days || ' days')::interval
FROM (VALUES
  ('Whopper', 17500::numeric, 18900::numeric, 'Ajuste semanal seed (Tabla 10)', 20),
  ('Whopper BBQ', 18500::numeric, 19900::numeric, 'Ajuste semanal seed (Tabla 10)', 18),
  ('Texana Especial', 20500::numeric, 21900::numeric, 'Ajuste semanal seed (Tabla 10)', 15),
  ('Mini Combo Whopper', 23500::numeric, 24900::numeric, 'Ajuste semanal seed (Tabla 10)', 10)
) AS v(nombre, ant, nuevo, motivo, days)
JOIN seleccionable s ON s.nombre = v.nombre
WHERE NOT EXISTS (
  SELECT 1 FROM historial_precio h
  WHERE h.id_seleccionable = s.id_seleccionable AND h.motivo LIKE '%Tabla 10%'
);
