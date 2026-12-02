# RNF-06 — Aprendible con los manuales (+ RNF-36)

> Auditoría 30 nov: hub sin solapes; tour cliente 6/6 con spotlight en control real;
> paso «Mi cuenta» usa el tab bar clonado (visible) y tarjeta arriba para no taparlo.

## Criterio (PDF / Seguimiento)
El sistema se puede aprender con los manuales. El RNF-36 pide un manual corto con capturas (cliente + admin).

## Enfoque adoptado
Guía **in-app** (estilo tour / panel «Guía») en lugar de un PDF de pantallazos:
- Botón **?** / **Guía** (reemplaza la campana de Inicio).
- Panel índice con temas en español sencillo.
- Modo paso a paso con resaltado de zonas de la UI cuando el selector existe.

## Dónde
- Cliente móvil: ícono `?` en Inicio (`data-proto-action="guia"`).
- Cliente PC: nav **Guía**.
- Admin / Cocina: nav **Guía**.
- Código: `src/shared/guide/guideContent.ts`, `src/shared/guide/AppGuideHost.tsx`.

## HU-004
El aviso de pedido confirmado sigue por toast en pantalla + notificación del navegador (si se permite). Ya no depende de la campana.
