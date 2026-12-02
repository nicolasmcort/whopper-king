# RNF-20 / RNF-21 / RNF-22 — Inventario (auditoría, anulación, unidades)

## RNF-20 — Movimientos auditados (no borrar, solo revertir)

**Qué pide:** cada cambio de stock con fecha, hora y quién; no borrar, compensar.

**Qué hay:**
- `movimiento_stock` con `creado_en`, `actor_sub` y `id_movimiento_origen` (migración 017).
- Entradas PEPS, ventas, Loyverse, producción, merma, conteo y correcciones dejan fila.
- Correcciones que **devuelven** stock usan `reponer_insumo` → tipo `entrada_correccion`.
- `GET /api/v1/movimientos` y `POST /api/v1/movimientos/{id}/revertir` (compensa con otro movimiento).
- UI Historial → Movimientos lee Neon; botón **Revertir**.

## RNF-21 — Pedido anulado revierte inventario

**Qué pide:** anular pedido y devolver el descuento (Neon + Loyverse).

**Qué hay:**
- `POST /api/v1/pedidos/{id}/anular` → estado `anulado`, `stock_revertido`, reposición por ficha (`entrada_anulacion`) + sync Loyverse.
- Sync Loyverse: `VOID` / `REFUND` / `CANCEL` reponen salidas `salida_loyverse` del recibo original.
- UI Historial → Pedidos: botón **Anular**.

## RNF-22 — Unidades con conversión

**Qué pide:** unidades consistentes y conversión automática en la cadena.

**Qué hay:**
- `api/app/units.py`: kg↔g, L↔ml, und; `to_insumo_unit` en entradas.
- Tabla `unidad_conversion` (referencia) + UI con kg/g/L/ml/und.
- Si mides en g un insumo en kg, se convierte antes de guardar lote/stock/movimiento.

## Cómo probar
1. Registrar entrada de 500 g a un insumo en kg → stock +0.5 kg y nota de conversión.
2. Confirmar pedido → ver salidas en Movimientos → Revertir una (queda el original + compensación).
3. Anular un pedido confirmado → stock vuelve; estado `anulado`.
4. (Opcional) Sync Loyverse con void: reposición `entrada_loyverse_void`.

## Deploy
Redeploy API Lightsail para exponer anular / movimientos / conversiones en producción.
