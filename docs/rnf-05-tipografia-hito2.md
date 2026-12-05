# RNF-05 (matriz Hito 1) — Tipografía - cambio Hito 2

## Cambio oficial (PDF Hito 2, sección 5 — «Cambios al Hito 1»)

| | Hito 1 | Hito 2 (vigente) |
|---|---|---|
| Texto base | mínimo **16 px** | mínimo **10 px** |
| Datos clave (precios, cantidades, totales) | mínimo **20 px** | mínimo **12 px** |

Motivo: el piso de 16/20 px limitaba diseños y generaba interfaces visualmente cargadas (feedback de usuarios).

## Jerarquía de diseño propuesta (Hito 2, § tipografía)

Mantener Manrope (títulos) + Inter (cuerpo). Escala orientativa:

- Títulos principales ~30 px → en app compactamos a ~22 px
- Títulos de sección ~24 px → ~18 px
- Subtítulos ~20 px → ~16–18 px
- Nombres de producto ~18 px
- Texto general ~16 px → en app **14 px** (tokens `--text-base`)
- Texto secundario ~14 px → **12–13 px**
- Etiquetas ~12 px

## Implementación en código

- Tokens en `src/index.css`: `--text-base` / `--text-key` / `--text-secondary` / `--text-label` / `--text-micro`
- Compactación Figma: reglas CSS sobre `[style*="font-size: 16px|20px|22px…"]` en `.phone-frame`
- Desktop: `src/desktop/desktop.css` cuerpo 14 px, datos clave ~15 px

## Numeración en Notion

- En la página **RNF** (matriz): este requisito es **RNF-05**.
- En **Seguimiento revisión Hito 1 y 2** la tipografía aparece como **RNF-02** (renumeración del anexo de seguimiento). El cambio de mínimos aplica a ese ítem.
- El documento `docs/rnf-05-pasos.md` es el RNF de «≤ 3 pasos» según la numeración del seguimiento (no tipografía).
