-- RNF-28 · Ley 1581 / Decreto 1377 — autorización con fecha y finalidad
ALTER TABLE cliente
  ADD COLUMN IF NOT EXISTS consentimiento_tratamiento BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE cliente
  ADD COLUMN IF NOT EXISTS consentimiento_fecha TIMESTAMPTZ;

ALTER TABLE cliente
  ADD COLUMN IF NOT EXISTS consentimiento_finalidad TEXT;
