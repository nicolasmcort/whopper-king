-- Demo canal: ventas Loyverse con mezcla distinta en ventas vs utilidades.
-- Domicilio: combos + papas/gaseosa (sin ficha → suben ventas, no utilidad).
-- Salón (local): Pollo Whopper King (mejor margen).
-- stock_descontado = true → no vuelven a bajar inventario.

DELETE FROM venta_loyverse_linea WHERE receipt_number LIKE 'DEMO-CANAL-%';
DELETE FROM venta_loyverse WHERE receipt_number LIKE 'DEMO-CANAL-%';

INSERT INTO venta_loyverse (
  receipt_number, store_id, receipt_date, total_money, canal, note, stock_descontado
) VALUES
  ('DEMO-CANAL-DOM-1', 'demo', NOW() - INTERVAL '2 hours', 73200, 'domicilio',
   'canal:domicilio demo UI comparar', true),
  ('DEMO-CANAL-DOM-2', 'demo', NOW() - INTERVAL '1 day', 77600, 'domicilio',
   'canal:domicilio demo UI comparar', true),
  ('DEMO-CANAL-DOM-3', 'demo', NOW() - INTERVAL '3 days', 49300, 'domicilio',
   'canal:domicilio demo UI comparar', true),
  ('DEMO-CANAL-LOC-1', 'demo', NOW() - INTERVAL '3 hours', 53700, 'local',
   'canal:local demo UI comparar', true),
  ('DEMO-CANAL-LOC-2', 'demo', NOW() - INTERVAL '2 days', 53700, 'local',
   'canal:local demo UI comparar', true),
  ('DEMO-CANAL-LLV-1', 'demo', NOW() - INTERVAL '1 day 4 hours', 18900, 'para_llevar',
   'canal:para_llevar demo UI comparar', true);

INSERT INTO venta_loyverse_linea (
  receipt_number, item_name, quantity, price, id_seleccionable
)
SELECT x.receipt_number, x.item_name, x.qty, x.price, s.id_seleccionable
FROM (VALUES
  ('DEMO-CANAL-DOM-1', 'Maxi Combo Whopper', 2::numeric, 29900::numeric),
  ('DEMO-CANAL-DOM-1', 'Papas grandes', 1::numeric, 8900::numeric),
  ('DEMO-CANAL-DOM-1', 'Gaseosa 400ml', 1::numeric, 4500::numeric),
  ('DEMO-CANAL-DOM-2', 'Maxi Combo Whopper', 2::numeric, 29900::numeric),
  ('DEMO-CANAL-DOM-2', 'Papas grandes', 2::numeric, 8900::numeric),
  ('DEMO-CANAL-DOM-3', 'Maxi Combo Whopper', 1::numeric, 29900::numeric),
  ('DEMO-CANAL-DOM-3', 'Papas grandes', 1::numeric, 8900::numeric),
  ('DEMO-CANAL-DOM-3', 'Gaseosa 400ml', 1::numeric, 4500::numeric),
  ('DEMO-CANAL-LOC-1', 'Pollo Whopper King', 3::numeric, 17900::numeric),
  ('DEMO-CANAL-LOC-2', 'Pollo Whopper King', 2::numeric, 17900::numeric),
  ('DEMO-CANAL-LOC-2', 'Texana Especial', 1::numeric, 21900::numeric),
  ('DEMO-CANAL-LLV-1', 'Whopper', 1::numeric, 18900::numeric)
) AS x(receipt_number, item_name, qty, price)
JOIN seleccionable s ON lower(s.nombre) = lower(x.item_name);
