-- HU-007: snapshot de cierre del día + duración.

CREATE TABLE IF NOT EXISTS cierre_dia (
  id_cierre          SERIAL PRIMARY KEY,
  fecha              DATE NOT NULL UNIQUE,
  abierto_en         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cerrado_en         TIMESTAMPTZ,
  duracion_minutos   NUMERIC(10,2),
  actor_sub          VARCHAR(128),
  resumen_json       JSONB,
  nota               TEXT
);
