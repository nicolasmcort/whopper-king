-- HU-011 producción del turno + HU-012 merma.

CREATE TABLE IF NOT EXISTS produccion_turno (
  id_produccion        SERIAL PRIMARY KEY,
  fecha                DATE NOT NULL DEFAULT (CURRENT_DATE),
  turno                VARCHAR(20) NOT NULL,
  id_insumo_origen     INT4 NOT NULL REFERENCES insumo (id_insumo),
  cantidad_salida      NUMERIC(10,3) NOT NULL,
  id_insumo_preparado  INT4 REFERENCES insumo (id_insumo),
  cantidad_entrada     NUMERIC(10,3),
  actor_sub            VARCHAR(128),
  creado_en            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  nota                 TEXT
);

CREATE INDEX IF NOT EXISTS idx_produccion_fecha ON produccion_turno (fecha);

CREATE TABLE IF NOT EXISTS merma (
  id_merma             SERIAL PRIMARY KEY,
  fecha                DATE NOT NULL DEFAULT (CURRENT_DATE),
  turno                VARCHAR(20) NOT NULL,
  id_insumo            INT4 NOT NULL REFERENCES insumo (id_insumo),
  cantidad             NUMERIC(10,3) NOT NULL,
  motivo               VARCHAR(40) NOT NULL,
  asume_costo          VARCHAR(40) NOT NULL,
  costo_estimado       NUMERIC(12,2) NOT NULL DEFAULT 0,
  actor_sub            VARCHAR(128),
  creado_en            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  nota                 TEXT
);

CREATE INDEX IF NOT EXISTS idx_merma_fecha ON merma (fecha);
