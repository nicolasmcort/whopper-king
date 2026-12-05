-- Insumos agotados de ejemplo (stock 0) para Inventario / En alerta.
INSERT INTO insumo (nombre, cantidad_actual, stock_minimo, unidad, id_producto, costo_unitario)
SELECT v.nombre, v.cant, v.minimo, v.unidad,
  (
    SELECT p.id_producto FROM producto p
    JOIN seleccionable s ON s.id_seleccionable = p.id_seleccionable
    WHERE s.nombre = v.prod LIMIT 1
  ),
  v.costo
FROM (VALUES
  ('Tocineta (kg)', 0::numeric, 2.0::numeric, 'kg', 'Whopper BBQ', 28000::numeric),
  ('Tomate (kg)', 0::numeric, 3.0::numeric, 'kg', 'Texana Especial', 4500::numeric)
) AS v(nombre, cant, minimo, unidad, prod, costo)
WHERE NOT EXISTS (SELECT 1 FROM insumo i WHERE i.nombre = v.nombre);
