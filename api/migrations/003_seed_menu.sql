-- Catálogo provisional (hasta sync Loyverse). Idempotente por nombre.
INSERT INTO seleccionable (tipo, nombre, precio, descripcion, categoria, subcategoria)
SELECT * FROM (VALUES
  ('producto', 'Whopper', 18900::numeric, 'Carne a la parrilla, vegetales y salsa', 'hamburguesas', 'clasicas'),
  ('producto', 'Whopper BBQ', 19900::numeric, 'Whopper con salsa BBQ', 'hamburguesas', 'clasicas'),
  ('producto', 'Texana Especial', 21900::numeric, 'Carne, queso y toque texano', 'hamburguesas', 'especiales'),
  ('producto', 'Pollo Whopper King', 17900::numeric, 'Pechuga empanizada', 'hamburguesas', 'pollo'),
  ('producto', 'Papas medianas', 6900::numeric, 'Porción de papas', 'acompanamientos', 'papas'),
  ('producto', 'Papas grandes', 8900::numeric, 'Porción grande de papas', 'acompanamientos', 'papas'),
  ('producto', 'Gaseosa 400ml', 4500::numeric, 'Bebida', 'bebidas', 'gaseosas'),
  ('producto', 'Gaseosa 1.5L', 7900::numeric, 'Bebida familiar', 'bebidas', 'gaseosas'),
  ('combo', 'Mini Combo Whopper', 24900::numeric, 'Whopper + papas + bebida', 'combos', 'mini'),
  ('combo', 'Maxi Combo Whopper', 29900::numeric, 'Whopper + papas grandes + bebida', 'combos', 'maxi')
) AS v(tipo, nombre, precio, descripcion, categoria, subcategoria)
WHERE NOT EXISTS (
  SELECT 1 FROM seleccionable s WHERE s.nombre = v.nombre
);
