# RNF-32 — Exportar reportes a Excel y PDF

## Qué pide
Poder sacar reportes de estadísticas en Excel y PDF.

## Qué hay
- En admin → Estadísticas: botones **Exportar Excel (CSV)** y **Exportar PDF**.
- CSV UTF-8 con BOM (abre bien en Excel): resumen, canales, plato×canal, márgenes del periodo.
- PDF: ventana imprimible (`window.print`) con los mismos datos; el usuario elige «Guardar como PDF».
- Código: `src/shared/reports/exportReport.ts`.

## Cómo probar
1. Entrar al admin con sesión y datos de stats.
2. Pulsar Exportar Excel → archivo `.csv`.
3. Pulsar Exportar PDF → diálogo de impresión → Guardar como PDF.
