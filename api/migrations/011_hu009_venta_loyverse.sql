-- HU-009 / HU-005: ventas leídas de Loyverse (recibos POS) + líneas.

CREATE TABLE IF NOT EXISTS venta_loyverse (
  receipt_number     VARCHAR(64) PRIMARY KEY,
  store_id           VARCHAR(64),
  receipt_date       TIMESTAMPTZ NOT NULL,
  total_money        NUMERIC(12,2) NOT NULL DEFAULT 0,
  canal              VARCHAR(40) NOT NULL DEFAULT 'local',
  note               TEXT,
  stock_descontado   BOOLEAN NOT NULL DEFAULT FALSE,
  importado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS venta_loyverse_linea (
  id_linea           SERIAL PRIMARY KEY,
  receipt_number     VARCHAR(64) NOT NULL
                       REFERENCES venta_loyverse (receipt_number) ON DELETE CASCADE,
  item_id            VARCHAR(64),
  variant_id         VARCHAR(64),
  item_name          VARCHAR(200) NOT NULL,
  quantity           NUMERIC(10,3) NOT NULL,
  price              NUMERIC(12,2) NOT NULL DEFAULT 0,
  id_seleccionable   INT4 REFERENCES seleccionable (id_seleccionable)
                       ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_venta_lv_fecha
  ON venta_loyverse (receipt_date DESC);

CREATE INDEX IF NOT EXISTS idx_venta_lv_linea_receipt
  ON venta_loyverse_linea (receipt_number);

CREATE TABLE IF NOT EXISTS loyverse_sync_estado (
  id                 INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ultima_sync_en     TIMESTAMPTZ,
  ultimo_resultado   TEXT,
  recibos_importados INT NOT NULL DEFAULT 0,
  errores            TEXT
);

CREATE TABLE IF NOT EXISTS movimiento_stock (
  id_movimiento      SERIAL PRIMARY KEY,
  id_insumo          INT4 NOT NULL REFERENCES insumo (id_insumo) ON DELETE CASCADE,
  tipo               VARCHAR(40) NOT NULL,
  cantidad           NUMERIC(10,3) NOT NULL,
  receipt_number     VARCHAR(64),
  item_name          VARCHAR(200),
  turno              VARCHAR(20),
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_sub          VARCHAR(128),
  nota               TEXT
);

CREATE INDEX IF NOT EXISTS idx_mov_stock_receipt
  ON movimiento_stock (receipt_number);
