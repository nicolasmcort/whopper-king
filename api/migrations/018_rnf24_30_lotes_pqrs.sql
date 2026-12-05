-- RNF-24 - alertas de vencimiento / trazabilidad lotes
CREATE INDEX IF NOT EXISTS idx_lote_vencimiento
  ON lote (vencimiento)
  WHERE cantidad_restante IS NULL OR cantidad_restante > 0;

ALTER TABLE lote
  ADD COLUMN IF NOT EXISTS es_perecedero BOOLEAN NOT NULL DEFAULT TRUE;

-- RNF-30 - SLA 15 días hábiles + atención
ALTER TABLE pqrs
  ADD COLUMN IF NOT EXISTS estado VARCHAR(30) NOT NULL DEFAULT 'abierta';

ALTER TABLE pqrs
  ADD COLUMN IF NOT EXISTS fecha_limite DATE;

ALTER TABLE pqrs
  ADD COLUMN IF NOT EXISTS respuesta TEXT;

ALTER TABLE pqrs
  ADD COLUMN IF NOT EXISTS atendido_por VARCHAR(128);

ALTER TABLE pqrs
  ADD COLUMN IF NOT EXISTS atendido_en TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_pqrs_estado_limite
  ON pqrs (estado, fecha_limite);

-- RNF-31 - vínculo opcional pedido ↔ recibo Loyverse (evitar doble descuento)
ALTER TABLE pedido
  ADD COLUMN IF NOT EXISTS loyverse_receipt_number VARCHAR(64);

ALTER TABLE venta_loyverse
  ADD COLUMN IF NOT EXISTS id_pedido INT4 REFERENCES pedido (id_pedido) ON DELETE SET NULL;
