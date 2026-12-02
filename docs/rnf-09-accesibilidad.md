# RNF-09 — Accesibilidad WCAG 2.1 AA (errores y foco)

## Criterios cubiertos
- **1.4.1 / 1.4.3 / 1.4.11**: contraste (ver RNF-04); error no solo por color (icono `!` en toast + prefijo en `.wk-field-error` / `.dk-field-error`).
- **3.3.1 / 3.3.3**: identificación y sugerencia de error (mensajes RNF-08).
- **2.4.7**: foco visible (`:focus-visible` azul 2.5px) en móvil (`index.css`) y desktop (`desktop.css`).

## Implementación
- Toast con `role="alert"` / `aria-live`.
- Clases `.wk-field-error` y `.dk-field-error` con `::before` de advertencia.
- Outline de teclado en botones, links e inputs (marco teléfono + `.dk`).
