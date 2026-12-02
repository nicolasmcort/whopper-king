-- HU-009: flag idempotente al descontar ficha en confirmación.
-- Provisional: fichas = seed; sin sync de salida a Loyverse (documentado en Notion).

ALTER TABLE pedido
  ADD COLUMN IF NOT EXISTS stock_descontado BOOLEAN NOT NULL DEFAULT FALSE;
