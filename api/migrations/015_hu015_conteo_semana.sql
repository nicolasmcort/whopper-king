-- HU-015: conteo físico semanal vs stock del sistema.

CREATE TABLE IF NOT EXISTS conteo_semana (
  id_conteo          SERIAL PRIMARY KEY,
  semana_inicio      DATE NOT NULL,
  abierto_en         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cerrado_en         TIMESTAMPTZ,
  duracion_minutos   NUMERIC(10,2),
  pct_diferencia     NUMERIC(10,3),
  actor_sub          VARCHAR(128),
  nota               TEXT
);

CREATE TABLE IF NOT EXISTS conteo_semana_linea (
  id_linea           SERIAL PRIMARY KEY,
  id_conteo          INT4 NOT NULL REFERENCES conteo_semana (id_conteo) ON DELETE CASCADE,
  id_insumo          INT4 NOT NULL REFERENCES insumo (id_insumo) ON DELETE CASCADE,
  stock_sistema      NUMERIC(10,3) NOT NULL,
  conteo_fisico      NUMERIC(10,3),
  diferencia         NUMERIC(10,3),
  pct_diferencia     NUMERIC(10,3),
  causa              TEXT,
  es_fuga            BOOLEAN NOT NULL DEFAULT FALSE,
  prioridad          BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (id_conteo, id_insumo)
);

CREATE INDEX IF NOT EXISTS idx_conteo_semana_abierto
  ON conteo_semana (cerrado_en NULLS FIRST, abierto_en DESC);
