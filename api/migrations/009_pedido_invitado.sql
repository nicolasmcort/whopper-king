-- HU-002: pedidos de invitado + datos de entrega en el pedido (no en libreta permanente).

ALTER TABLE pedido
  ADD COLUMN IF NOT EXISTS nota TEXT,
  ADD COLUMN IF NOT EXISTS contacto_nombre VARCHAR(100),
  ADD COLUMN IF NOT EXISTS contacto_telefono VARCHAR(20);
