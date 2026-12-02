ALTER TABLE pedido
  ADD COLUMN IF NOT EXISTS metodo_pago VARCHAR(30);

CREATE INDEX IF NOT EXISTS idx_cliente_telefono ON cliente (telefono);
