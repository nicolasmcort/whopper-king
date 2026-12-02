# RNF-18 — Disponibilidad / monitoreo mínimo

## Qué hay en producción
- API Lightsail: `https://3-145-177-172.sslip.io/health` (`database`, Cognito, Loyverse, módulos).
- systemd `whopper-api.service` con `Restart=always` / `RestartSec=3`.
- Fronts Cloudflare Pages (CDN + edge).

## Sondeo
```bash
node scripts/rnf18-uptime.mjs
# opcional: set SAMPLES=60 INTERVAL_MS=5000
```
Salida: `docs/perf/rnf18-uptime-latest.md`.

## Criterio pragmático del curso
- Ventana de sondeo con ≥ 99 % OK en health + menú + shell → evidencia de disponibilidad.
- No sustituye un SLA comercial 30 días; documenta el control mínimo operable en el stack free/micro.
