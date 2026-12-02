# RNF-30 — PQR con radicado y 15 días hábiles

## Qué pide
Canal PQR con número de radicado, plazo de 15 días hábiles y alertas de vencimiento.

## Qué hay
- API: `POST/GET /api/v1/pqrs` genera `num_radicado` y `fecha_limite` (+15 días hábiles).
- Admin: `GET /api/v1/pqrs/admin` (abiertas / vencidas / por vencer) + `POST …/responder`.
- Cliente desktop y móvil (`PQRS.tsx`) radican de verdad.
- Panel admin **Atención** con alertas.
- `api/app/business_days.py` (lun–vie; sin festivos nacionales).

## Cómo probar
1. Con sesión cliente, radicar PQRS → ver radicado y fecha límite.
2. En admin → Atención: debe aparecer; responder cierra el caso.
3. Filtrar “Solo vencidas” cuando haya casos con `fecha_limite` pasada.
