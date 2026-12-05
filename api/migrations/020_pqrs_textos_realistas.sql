-- Textos PQRS / clientes / personal de demo: sin “seed” ni “demo” visibles en la UI.
UPDATE cliente
SET nombre = 'María Pérez'
WHERE correo = 'maria.cliente@seed.whopperking.local'
  AND nombre ILIKE '%seed%';

UPDATE cliente
SET nombre = 'Juan López'
WHERE correo = 'juan.cliente@seed.whopperking.local'
  AND nombre ILIKE '%seed%';

UPDATE cliente
SET nombre = 'Laura Gómez'
WHERE correo = 'laura.cliente@seed.whopperking.local'
  AND nombre ILIKE '%seed%';

UPDATE personal
SET nombre = 'Ana Dueña'
WHERE correo = 'ana.admin@seed.whopperking.local'
  AND nombre ILIKE '%seed%';

UPDATE personal
SET nombre = 'Carlos Admin'
WHERE correo = 'carlos.admin@seed.whopperking.local'
  AND nombre ILIKE '%seed%';

UPDATE personal
SET nombre = regexp_replace(nombre, '\s*\(seed\)\s*', '', 'gi')
WHERE nombre ILIKE '%seed%';

UPDATE pqrs
SET
  num_radicado = 'PQRS-20241122-8841',
  descripcion = 'Quisiera confirmar si el mini combo incluye gaseosa de 400 ml o si se cobra aparte.',
  evidencia = NULL,
  fecha_limite = COALESCE(fecha_limite, CURRENT_DATE + 10)
WHERE num_radicado = 'PQRS-SEED-001';

UPDATE pqrs
SET
  num_radicado = 'PQRS-20241122-8842',
  descripcion = 'El pedido #PED-1047 llegó incompleto: faltaban las papas a la francesa que pedí con la hamburguesa.',
  evidencia = NULL,
  fecha_limite = COALESCE(fecha_limite, CURRENT_DATE - 2)
WHERE num_radicado = 'PQRS-SEED-002';
