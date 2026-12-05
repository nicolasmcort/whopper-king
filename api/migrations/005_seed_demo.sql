-- Datos de prueba (demo) Whopper King — idempotente.
-- Prefijos: cognito_sub demo-seed-*, pedidos SEED-*, personal correo *@seed.whopperking.local
-- Justificación: permitir demos/HU sin depender del local real ni de Loyverse producción.

-- 1) Personal (receptor de lotes; no es cuenta Cognito admin)
INSERT INTO personal (cognito_sub, nombre, correo, telefono, rol)
SELECT * FROM (VALUES
  ('demo-seed-admin-1', 'Ana Dueña', 'ana.admin@seed.whopperking.local', '3001110001', 'administrador'),
  ('demo-seed-admin-2', 'Carlos Admin', 'carlos.admin@seed.whopperking.local', '3001110002', 'administrador')
) AS v(cognito_sub, nombre, correo, telefono, rol)
WHERE NOT EXISTS (SELECT 1 FROM personal p WHERE p.correo = v.correo);

-- 2) Proveedores
INSERT INTO proveedor (nombre)
SELECT v.nombre FROM (VALUES
  ('Carnes del Sur'),
  ('Lácteos Nariño'),
  ('Mercado local Las Cuadras')
) AS v(nombre)
WHERE NOT EXISTS (SELECT 1 FROM proveedor p WHERE p.nombre = v.nombre);

-- 3) Productos ligados a seleccionable (para recetas / insumos)
INSERT INTO producto (tipo, id_seleccionable)
SELECT 'hamburguesa', s.id_seleccionable
FROM seleccionable s
WHERE s.nombre IN ('Whopper', 'Whopper BBQ', 'Texana Especial', 'Pollo Whopper King')
  AND NOT EXISTS (
    SELECT 1 FROM producto p WHERE p.id_seleccionable = s.id_seleccionable
  );

-- 4) Insumos (algunos bajo mínimo → alertas)
INSERT INTO insumo (nombre, cantidad_actual, stock_minimo, unidad, id_producto)
SELECT v.nombre, v.cant, v.minimo, v.unidad, (
  SELECT p.id_producto FROM producto p
  JOIN seleccionable s ON s.id_seleccionable = p.id_seleccionable
  WHERE s.nombre = v.prod LIMIT 1
)
FROM (VALUES
  ('Carne de res (kg)', 2.5::numeric, 5.0::numeric, 'kg', 'Whopper'),
  ('Pan brioche (und)', 18::numeric, 24::numeric, 'und', 'Whopper'),
  ('Queso americano (und)', 40::numeric, 30::numeric, 'und', 'Whopper BBQ'),
  ('Lechuga (kg)', 1.2::numeric, 2.0::numeric, 'kg', 'Texana Especial'),
  ('Pechuga pollo (kg)', 6.0::numeric, 3.0::numeric, 'kg', 'Pollo Whopper King'),
  ('Papas congeladas (kg)', 8.0::numeric, 10.0::numeric, 'kg', 'Whopper'),
  ('Salsa BBQ (L)', 0.4::numeric, 1.0::numeric, 'L', 'Whopper BBQ'),
  ('Tocineta (kg)', 0::numeric, 2.0::numeric, 'kg', 'Whopper BBQ'),
  ('Tomate (kg)', 0::numeric, 3.0::numeric, 'kg', 'Texana Especial')
) AS v(nombre, cant, minimo, unidad, prod)
WHERE NOT EXISTS (SELECT 1 FROM insumo i WHERE i.nombre = v.nombre);

-- 5) Recetas mínimas (ficha técnica demo)
INSERT INTO detalle_receta (id_producto, id_insumo, cantidad_receta)
SELECT p.id_producto, i.id_insumo, v.cant
FROM (VALUES
  ('Whopper', 'Carne de res (kg)', 0.180::numeric),
  ('Whopper', 'Pan brioche (und)', 1::numeric),
  ('Whopper BBQ', 'Carne de res (kg)', 0.180::numeric),
  ('Whopper BBQ', 'Salsa BBQ (L)', 0.030::numeric),
  ('Texana Especial', 'Carne de res (kg)', 0.200::numeric),
  ('Pollo Whopper King', 'Pechuga pollo (kg)', 0.160::numeric)
) AS v(prod, insumo, cant)
JOIN seleccionable s ON s.nombre = v.prod
JOIN producto p ON p.id_seleccionable = s.id_seleccionable
JOIN insumo i ON i.nombre = v.insumo
WHERE NOT EXISTS (
  SELECT 1 FROM detalle_receta d
  WHERE d.id_producto = p.id_producto AND d.id_insumo = i.id_insumo
);

-- 6) Lotes de entrada
INSERT INTO lote (num_lote, cantidad, fecha, vencimiento, id_insumo, id_proveedor, id_personal)
SELECT
  v.num,
  v.cant,
  v.fecha::date,
  v.vence::date,
  i.id_insumo,
  (SELECT id_proveedor FROM proveedor WHERE nombre = v.prov LIMIT 1),
  (SELECT id_personal FROM personal WHERE correo = 'ana.admin@seed.whopperking.local' LIMIT 1)
FROM (VALUES
  ('CAR-SEED-01', 10::numeric, '2026-11-18', '2026-11-28', 'Carne de res (kg)', 'Carnes del Sur'),
  ('PAN-SEED-01', 48::numeric, '2026-11-19', '2026-11-26', 'Pan brioche (und)', 'Mercado local Las Cuadras'),
  ('BBQ-SEED-01', 2::numeric, '2026-11-15', '2027-02-15', 'Salsa BBQ (L)', 'Mercado local Las Cuadras'),
  ('POL-SEED-01', 8::numeric, '2026-11-20', '2026-11-27', 'Pechuga pollo (kg)', 'Carnes del Sur')
) AS v(num, cant, fecha, vence, insumo, prov)
JOIN insumo i ON i.nombre = v.insumo
WHERE NOT EXISTS (SELECT 1 FROM lote l WHERE l.num_lote = v.num);

-- 7) Corrección de lote (historial gramaje / ajuste demo)
INSERT INTO modificacion_lote (
  numero_mod, cantidad_anterior, cantidad_corregida, motivo, fecha, id_lote, id_personal
)
SELECT
  'MOD-SEED-001',
  12.0,
  10.0,
  'Ajuste por merma de recepción (seed)',
  NOW() - INTERVAL '3 days',
  l.id_lote,
  (SELECT id_personal FROM personal WHERE correo = 'carlos.admin@seed.whopperking.local' LIMIT 1)
FROM lote l
WHERE l.num_lote = 'CAR-SEED-01'
  AND NOT EXISTS (SELECT 1 FROM modificacion_lote m WHERE m.numero_mod = 'MOD-SEED-001');

-- 8) Clientes demo (no son logins Cognito reales)
INSERT INTO cliente (cognito_sub, correo, nombre, telefono)
SELECT * FROM (VALUES
  ('demo-seed-cli-001', 'maria.cliente@seed.whopperking.local', 'María Pérez', '3105550101'),
  ('demo-seed-cli-002', 'juan.cliente@seed.whopperking.local', 'Juan López', '3105550102'),
  ('demo-seed-cli-003', 'laura.cliente@seed.whopperking.local', 'Laura Gómez', '3105550103')
) AS v(cognito_sub, correo, nombre, telefono)
WHERE NOT EXISTS (SELECT 1 FROM cliente c WHERE c.correo = v.correo);

INSERT INTO direccion (nombre, direccion, barrio, apartamento, indicacion_adicional, predeterminado, id_cliente)
SELECT
  'Casa',
  'Calle 18 # 25-10',
  'Las Cuadras',
  'Apto 302',
  'Portería: tocar 302',
  TRUE,
  c.id_cliente
FROM cliente c
WHERE c.correo = 'maria.cliente@seed.whopperking.local'
  AND NOT EXISTS (SELECT 1 FROM direccion d WHERE d.id_cliente = c.id_cliente AND d.nombre = 'Casa');

INSERT INTO direccion (nombre, direccion, barrio, apartamento, indicacion_adicional, predeterminado, id_cliente)
SELECT
  'Trabajo',
  'Carrera 33 # 18-40',
  'Centro',
  NULL,
  'Entregar en recepción',
  TRUE,
  c.id_cliente
FROM cliente c
WHERE c.correo = 'juan.cliente@seed.whopperking.local'
  AND NOT EXISTS (SELECT 1 FROM direccion d WHERE d.id_cliente = c.id_cliente AND d.nombre = 'Trabajo');

-- 9) Pedidos por canal (local / domicilio / para_llevar) + estados
WITH cli AS (
  SELECT id_cliente, correo FROM cliente WHERE correo LIKE '%@seed.whopperking.local'
),
ins AS (
  INSERT INTO pedido (
    id_cliente, total, fecha, numero_pedido, lugar, numero_mesa, estado, metodo_pago
  )
  SELECT * FROM (VALUES
    (
      (SELECT id_cliente FROM cli WHERE correo = 'maria.cliente@seed.whopperking.local'),
      37800::numeric,
      NOW() - INTERVAL '2 hours',
      'PED-1048',
      'local',
      '4',
      'confirmado',
      'efectivo'
    ),
    (
      (SELECT id_cliente FROM cli WHERE correo = 'juan.cliente@seed.whopperking.local'),
      38800::numeric,
      NOW() - INTERVAL '5 hours',
      'PED-1047',
      'domicilio',
      NULL,
      'pagado',
      'nequi'
    ),
    (
      (SELECT id_cliente FROM cli WHERE correo = 'laura.cliente@seed.whopperking.local'),
      24900::numeric,
      NOW() - INTERVAL '1 day',
      'PED-1046',
      'para_llevar',
      NULL,
      'por_cobrar',
      'efectivo'
    ),
    (
      (SELECT id_cliente FROM cli WHERE correo = 'maria.cliente@seed.whopperking.local'),
      18900::numeric,
      NOW() - INTERVAL '3 days',
      'PED-1040',
      'local',
      '2',
      'entregado',
      'breb'
    ),
    (
      (SELECT id_cliente FROM cli WHERE correo = 'juan.cliente@seed.whopperking.local'),
      56800::numeric,
      NOW() - INTERVAL '6 days',
      'PED-1035',
      'domicilio',
      NULL,
      'entregado',
      'en_linea'
    ),
    (
      (SELECT id_cliente FROM cli WHERE correo = 'laura.cliente@seed.whopperking.local'),
      29900::numeric,
      NOW() - INTERVAL '12 days',
      'PED-1020',
      'para_llevar',
      NULL,
      'entregado',
      'efectivo'
    )
  ) AS v(id_cliente, total, fecha, numero_pedido, lugar, numero_mesa, estado, metodo_pago)
  WHERE NOT EXISTS (SELECT 1 FROM pedido p WHERE p.numero_pedido = v.numero_pedido)
  RETURNING id_pedido, numero_pedido
)
SELECT count(*) AS pedidos_insertados FROM ins;

-- Detalles de pedidos seed
INSERT INTO detalle_pedido (id_pedido, id_seleccionable, cantidad, precio_unitario)
SELECT p.id_pedido, s.id_seleccionable, v.cant, s.precio
FROM (VALUES
  ('PED-1048', 'Whopper', 1),
  ('PED-1048', 'Texana Especial', 1),
  ('PED-1047', 'Whopper', 2),
  ('PED-1047', 'Papas medianas', 1),
  ('PED-1046', 'Mini Combo Whopper', 1),
  ('PED-1040', 'Whopper', 1),
  ('PED-1035', 'Maxi Combo Whopper', 1),
  ('PED-1035', 'Whopper BBQ', 1),
  ('PED-1020', 'Maxi Combo Whopper', 1)
) AS v(num, nombre, cant)
JOIN pedido p ON p.numero_pedido = v.num
JOIN seleccionable s ON s.nombre = v.nombre
WHERE NOT EXISTS (
  SELECT 1 FROM detalle_pedido d
  WHERE d.id_pedido = p.id_pedido AND d.id_seleccionable = s.id_seleccionable
);

-- 10) Corrección de pedido (HU-010 demo): movimiento aparte vía modificacion_pedido
INSERT INTO modificacion_pedido (id_detalle, id_insumo, tipo, cantidad)
SELECT d.id_detalle, i.id_insumo, 'ajuste', 0.180
FROM pedido p
JOIN detalle_pedido d ON d.id_pedido = p.id_pedido
JOIN seleccionable s ON s.id_seleccionable = d.id_seleccionable AND s.nombre = 'Whopper'
JOIN insumo i ON i.nombre = 'Carne de res (kg)'
WHERE p.numero_pedido = 'PED-1048'
  AND NOT EXISTS (
    SELECT 1 FROM modificacion_pedido m WHERE m.id_detalle = d.id_detalle AND m.tipo = 'ajuste'
  );

-- 11) PQRS de ejemplo (textos realistas; sin marcar “seed/demo” en la UI)
INSERT INTO pqrs (tipo, descripcion, evidencia, num_radicado, id_cliente, estado, fecha_limite)
SELECT
  'peticion',
  'Quisiera confirmar si el mini combo incluye gaseosa de 400 ml o si se cobra aparte.',
  NULL,
  'PQRS-20241122-8841',
  c.id_cliente,
  'abierta',
  CURRENT_DATE + 10
FROM cliente c
WHERE c.correo = 'maria.cliente@seed.whopperking.local'
  AND NOT EXISTS (
    SELECT 1 FROM pqrs q
    WHERE q.num_radicado IN ('PQRS-SEED-001', 'PQRS-20241122-8841')
  );

INSERT INTO pqrs (tipo, descripcion, evidencia, num_radicado, id_cliente, estado, fecha_limite)
SELECT
  'queja',
  'El pedido #PED-1047 llegó incompleto: faltaban las papas a la francesa que pedí con la hamburguesa.',
  NULL,
  'PQRS-20241122-8842',
  c.id_cliente,
  'abierta',
  CURRENT_DATE - 2
FROM cliente c
WHERE c.correo = 'juan.cliente@seed.whopperking.local'
  AND NOT EXISTS (
    SELECT 1 FROM pqrs q
    WHERE q.num_radicado IN ('PQRS-SEED-002', 'PQRS-20241122-8842')
  );
