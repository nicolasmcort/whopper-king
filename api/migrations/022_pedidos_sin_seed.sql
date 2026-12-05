-- Datos de demo: sin “SEED” visible en la UI (pedidos / lotes / mods).
UPDATE pedido
SET numero_pedido = regexp_replace(numero_pedido, '^SEED-PED-', 'PED-')
WHERE numero_pedido LIKE 'SEED-PED-%';

UPDATE lote
SET num_lote = replace(num_lote, '-SEED-', '-')
WHERE num_lote LIKE '%SEED%';

UPDATE modificacion_lote
SET numero_mod = regexp_replace(numero_mod, 'SEED-', '')
WHERE numero_mod ILIKE '%SEED%';
