# RNF-04 — Contraste texto/fondo WCAG 2.1 AA (4.5:1)

Fecha: 2026-11-30

## Criterio

Contraste mínimo **4.5:1** entre texto y fondo (WCAG 2.1 nivel AA). Texto grande (≥24px o ≥18.67px negrita) admite 3:1; en la práctica se fijó la paleta para cumplir **4.5:1** también en CTAs de 16px.

## Cambios de tokens

| Rol | Antes | Después | Notas |
| --- | --- | --- | --- |
| Texto secundario (muted) | `#82776e` | `#635a52` | Fallaba ~4.3:1 sobre cream |
| Marca / CTAs (coral) | `#ed6047` / `#e75338` | `#b83d2c` | Blanco sobre coral y coral sobre cream ahora ≥4.5:1 |
| CSS `--dk-muted` | `#6b635c` | `#635a52` | Alineado |
| CSS `--wk-*` | — | cream / ink / muted / brand | Tokens RNF-04 en `:root` |

## Ratios verificados (script `scripts/contrast-audit.mjs`)

| Par | Ratio | AA 4.5 |
| --- | ---: | --- |
| `#635a52` sobre `#fffcf8` | 6.59 | OK |
| `#635a52` sobre `#fff1eb` | 6.11 | OK |
| `#b83d2c` sobre `#fffcf8` | 5.49 | OK |
| `#ffffff` sobre `#b83d2c` | 5.61 | OK |
| `#29241f` sobre `#fffcf8` | 15.03 | OK |
| `#2457c5` sobre `#f4f6fa` (admin) | ≥6 | OK |

## Alcance

Cliente (móvil/desktop) y admin: textos muted, placeholders, botones rellenos y acentos de marca. Iconos decorativos no cuentan como texto.
