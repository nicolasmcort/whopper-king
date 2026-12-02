# RNF-18 uptime (sondeo)

- **Fecha:** 2026-12-01T01:50:21.467Z
- **API:** https://3-145-177-172.sslip.io
- **Front:** https://whopper-king.pages.dev
- **Muestras:** 15 × cada 1000 ms

| Objetivo | OK | Fail | Uptime % | p50 ms | max ms |
|---|---:|---:|---:|---:|---:|
| api_health | 15 | 0 | 100 | 131 | 411 |
| api_menu | 15 | 0 | 100 | 135 | 348 |
| front_shell | 15 | 0 | 100 | 85 | 240 |

**Veredicto:** CUMPLE (peor uptime 100% ≥ 99% en ventana de sondeo)

## Notas
- Es un sondeo desde la red del agente (no un APM 30 días).
- Producción: `GET /health` + Pages; reinicio automático vía `whopper-api.service` (`Restart=always`).
- Para monitoreo continuo: Task Scheduler / cron con este script, o uptime externo apuntando a health.
