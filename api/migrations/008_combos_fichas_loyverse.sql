-- Combos Texana + fichas para combos + IDs Loyverse en insumos.
-- Soporta: personalización→API, baja stock→Loyverse, edición de fichas.

ALTER TABLE insumo
  ADD COLUMN IF NOT EXISTS loyverse_item_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS loyverse_variant_id VARCHAR(64);

-- Combos Texana (espejo de Whopper mini/maxi)
INSERT INTO seleccionable (tipo, nombre, precio, descripcion, categoria, subcategoria)
SELECT v.tipo, v.nombre, v.precio, v.descripcion, v.categoria, v.subcategoria
FROM (VALUES
  ('combo', 'Mini Combo Texana', 28900::numeric, 'Texana + papas + bebida', 'combos', 'mini'),
  ('combo', 'Maxi Combo Texana', 33900::numeric, 'Texana + papas grandes + bebida', 'combos', 'maxi')
) AS v(tipo, nombre, precio, descripcion, categoria, subcategoria)
WHERE NOT EXISTS (
  SELECT 1 FROM seleccionable s WHERE s.nombre = v.nombre
);

-- Producto + ficha para platos/combos que aún no tengan fila en producto
INSERT INTO producto (tipo, id_seleccionable)
SELECT
  CASE WHEN s.tipo = 'combo' THEN 'combo' ELSE 'producto' END,
  s.id_seleccionable
FROM seleccionable s
WHERE s.nombre IN (
  'Whopper', 'Whopper BBQ', 'Texana Especial', 'Pollo Whopper King',
  'Mini Combo Whopper', 'Maxi Combo Whopper',
  'Mini Combo Texana', 'Maxi Combo Texana'
)
AND NOT EXISTS (
  SELECT 1 FROM producto p WHERE p.id_seleccionable = s.id_seleccionable
);

-- Recetas base (idempotente por PK producto+insumo)
INSERT INTO detalle_receta (id_producto, id_insumo, cantidad_receta)
SELECT p.id_producto, i.id_insumo, v.cant
FROM (VALUES
  ('Whopper', 'Carne de res (kg)', 0.180::numeric),
  ('Whopper', 'Pan brioche (und)', 1::numeric),
  ('Mini Combo Whopper', 'Carne de res (kg)', 0.180::numeric),
  ('Mini Combo Whopper', 'Pan brioche (und)', 1::numeric),
  ('Mini Combo Whopper', 'Papas congeladas (kg)', 0.150::numeric),
  ('Maxi Combo Whopper', 'Carne de res (kg)', 0.180::numeric),
  ('Maxi Combo Whopper', 'Pan brioche (und)', 1::numeric),
  ('Maxi Combo Whopper', 'Papas congeladas (kg)', 0.250::numeric),
  ('Mini Combo Texana', 'Carne de res (kg)', 0.200::numeric),
  ('Mini Combo Texana', 'Lechuga (kg)', 0.030::numeric),
  ('Mini Combo Texana', 'Papas congeladas (kg)', 0.150::numeric),
  ('Maxi Combo Texana', 'Carne de res (kg)', 0.200::numeric),
  ('Maxi Combo Texana', 'Lechuga (kg)', 0.030::numeric),
  ('Maxi Combo Texana', 'Papas congeladas (kg)', 0.250::numeric)
) AS v(plato, insumo, cant)
JOIN seleccionable s ON s.nombre = v.plato
JOIN producto p ON p.id_seleccionable = s.id_seleccionable
JOIN insumo i ON i.nombre = v.insumo
ON CONFLICT (id_producto, id_insumo) DO NOTHING;
