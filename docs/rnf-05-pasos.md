# RNF-05 — Flujos críticos ≤ 3 pasos

## Criterio
Las tareas frecuentes del cliente se completan en **como máximo 3 pasos** de decisión/acción principal.

## Flujos verificados
| Tarea | Pasos | Ruta |
|-------|-------|------|
| Pedir en local | 1) Elegir platos → 2) Mesa/QR → 3) Pagar | Inicio → carrito → mesa → pago |
| Domicilio | 1) Platos → 2) Datos entrega → 3) Pagar | Carrito → EntregaDomicilio → pago |
| Para llevar | 1) Platos → 2) Confirmar → 3) Pagar | Carrito → pago |
| Registro rápido | 1) Datos → 2) (opcional) confirmar correo → listo | DatosCliente / Cognito |

Auth Google o “continuar como invitado” reduce pasos de cuenta a ≤2 antes del menú.
