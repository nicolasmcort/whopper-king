-- Platos de la carta UI (Figma/catálogo) que faltaban en Neon.
-- Idempotente por nombre exacto. No pisa precios ya existentes.
INSERT INTO seleccionable (tipo, nombre, precio, descripcion, categoria, subcategoria)
SELECT * FROM (VALUES
  ('producto', 'Whopper King', 21400::numeric, 'Hamburguesa gigante - Ensalada de huevo - Papas - Anillos de cebolla', 'hamburguesas', 'clasicas'),
  ('producto', 'Whopper Hawaiana', 19000::numeric, 'Jamón - Queso - Tocineta', 'hamburguesas', 'clasicas'),
  ('producto', 'Cow Boy', 30000::numeric, 'Cubierta con frijoles - Carne de res - Salsas de la casa', 'hamburguesas', 'especiales'),
  ('producto', 'Whopper Pollo Milanesa', 15000::numeric, 'Pollo apanado - Ensalada de verduras', 'hamburguesas', 'pollo'),
  ('producto', 'Cheese Whopper', 11600::numeric, '150 gr de res - Queso doble crema', 'hamburguesas', 'clasicas'),
  ('producto', 'Big Boy', 20000::numeric, 'Pollo apanado - Ensalada de verduras', 'hamburguesas', 'pollo'),
  ('producto', 'Whopper Criolla', 18000::numeric, '150 gr de res - Queso doble crema - Toque criollo', 'hamburguesas', 'clasicas'),
  ('producto', 'Todo Terreno Especial', 31900::numeric, '150 gr de res - 140 gr de pollo - Jamón', 'hamburguesas', 'especiales'),
  ('producto', 'Almuerzo Carne Sudada', 14500::numeric, 'Arroz - Papa - Bebida - Principio - Sopa - Ensalada', 'almuerzos', 'carnes'),
  ('producto', 'Almuerzo Carne Asada', 14500::numeric, 'Arroz - Papa - Bebida - Principio - Sopa - Ensalada', 'almuerzos', 'carnes'),
  ('producto', 'Almuerzo Hígado Asado', 14500::numeric, 'Arroz - Papa - Bebida - Principio - Sopa - Ensalada', 'almuerzos', 'carnes'),
  ('producto', 'Almuerzo Hígado Sudado', 14500::numeric, 'Arroz - Papa - Bebida - Principio - Sopa - Ensalada', 'almuerzos', 'carnes'),
  ('producto', 'Chuleta de Cerdo', 14500::numeric, 'Chuleta apanada - Arroz - Papa - Bebida - Sopa', 'almuerzos', 'carnes'),
  ('producto', 'Pescado Apanado', 14500::numeric, 'Basa apanada - Arroz - Papa - Bebida - Sopa', 'almuerzos', 'pescado'),
  ('producto', 'Almuerzo Chuleta Pollo', 14500::numeric, 'Chuleta de pollo - Arroz - Papa - Bebida - Sopa', 'almuerzos', 'pollo'),
  ('producto', 'Almuerzo Pollo Broster', 14500::numeric, 'Pollo broster - Arroz - Papa - Bebida - Sopa', 'almuerzos', 'pollo'),
  ('producto', 'Almuerzo Cordon Bleu', 18000::numeric, 'Cordon bleu - Arroz - Papa - Bebida - Sopa', 'almuerzos', 'pollo'),
  ('producto', 'Almuerzo Trucha', 18000::numeric, 'Trucha frita - Arroz - Papa - Bebida - Sopa', 'almuerzos', 'pescado'),
  ('producto', 'Pollo Familiar', 58000::numeric, 'Pollo familiar - Papas fritas', 'pollo', 'familiar'),
  ('producto', 'Pollo Grillet o Chuleta', 29000::numeric, 'Papas fritas - Arroz - Ensalada', 'pollo', 'plancha'),
  ('producto', 'Bandeja Broaster', 20000::numeric, 'Dos presas - Ensalada - Arroz - Papa francesa', 'pollo', 'bandejas'),
  ('producto', 'Arroz con Pollo', 24000::numeric, 'Papas fritas - Rodajas de tomate', 'pollo', 'arroz'),
  ('producto', 'Steak Mixto 1', 22100::numeric, 'Carne de res - Pollo a la plancha', 'carnes', 'mixto'),
  ('producto', 'Churrasco', 30700::numeric, 'Carne - Acompañamientos de la casa', 'carnes', 'asados'),
  ('producto', 'Steak Mixto 2', 22100::numeric, 'Carne de res - Cerdo a la plancha', 'carnes', 'mixto'),
  ('producto', 'Filete Pescado', 30700::numeric, 'Basa apanada - Salsa tártara - Arroz - Papa - Ensalada', 'pescado', 'filetes'),
  ('producto', 'Trucha Arco Iris', 30000::numeric, 'Apanada o frita - Salsa tártara - Arroz - Papa - Ensalada', 'pescado', 'trucha'),
  ('producto', 'Jugos en Agua', 6500::numeric, 'Mora - Mango - Fresa - Maracuyá', 'bebidas', 'jugos'),
  ('producto', 'Gaseosas 300 c.c', 3000::numeric, 'Postobón - Coca-Cola - Sprite - Colombiana', 'bebidas', 'gaseosas')
) AS v(tipo, nombre, precio, descripcion, categoria, subcategoria)
WHERE NOT EXISTS (
  SELECT 1 FROM seleccionable s WHERE lower(trim(s.nombre)) = lower(trim(v.nombre))
);
