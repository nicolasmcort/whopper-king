# RNF-34 — Documentación por módulo

Mapa del sistema Whopper King (API FastAPI + fronts Pages).

| Módulo | Rutas / UI | Responsabilidad |
|---|---|---|
| **Clientes** | `/api/v1/clientes`, Privacidad | Alta/me, consentimiento Ley 1581, exportación de datos |
| **Menú** | `/api/v1/menu`, store cliente | Catálogo seleccionable (Loyverse sync) |
| **Pedidos** | `/api/v1/pedidos` | Pedido autenticado / invitado + pago |
| **Direcciones** | `/api/v1/direcciones` | Domicilios del cliente |
| **PQRS** | `/api/v1/pqrs`, Atención admin | Radicado, SLA 15 días hábiles, respuesta |
| **Admin menú** | `/api/v1/admin/menu` | CRUD ítems del menú |
| **Admin ops** | `/api/v1/insumos`, lotes, movimientos, pedidos, estadísticas | Inventario PEPS, anulación, reportes, historial |
| **Cocina** | `/api/v1/cocina` | Producción (descuento) y merma del turno |
| **Conteo** | `/api/v1/conteo` | Conteo semanal de inventario |
| **Integraciones** | `/api/v1/integraciones` | Estado / sync manual Loyverse |
| **Sync** | `/sync/loyverse` | Pull/push + dedupe ventas |

## Auth
- Cognito (grupos `cliente`, `administrador`; cocina/técnico vía claims/allowlist).
- Paneles: `whopper-king.pages.dev` (cliente) y `whopper-king-admin.pages.dev` (admin).

## Datos
- Neon Postgres (migraciones `api/migrations/001`…`018`).
- Evidencias RNF en `docs/rnf-*.md` y páginas Notion bajo Seguimiento.
