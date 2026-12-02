# Resultados rendimiento (RNF-14…17)

- **Fecha:** 2026-12-01T01:48:55.858Z
- **API:** https://3-145-177-172.sslip.io
- **Front:** https://whopper-king.pages.dev
- **Herramienta:** node scripts/rnf-perf.mjs (usuarios virtuales; clase k6/JMeter)

## RNF-14 (≤ 2 s)
| Objetivo | p50 | p95 | max | n OK | Veredicto parcial |
|---|---:|---:|---:|---:|---|
| Menú API | 142 | 396 | 396 | 8/8 | |
| Health | 138 | 239 | 239 | 8/8 | |
| Shell Pages | 85 | 665 | 665 | 5/5 | |
**Veredicto:** CUMPLE (p95 ≤ 2 s en menú y shell)

## RNF-15 (descuento ≤ 5 s)
Descuento PEPS vía POST /cocina/produccion (insumo=7, qty=0.01).
- List insumos: status=200 ms=175 n=8
- Descuento: status=200 ms=188 ok=true
**Veredicto:** CUMPLE (descuento 188 ms ≤ 5000)

## RNF-16 (≥ 15 VU, p95 ≤ 1 s, max ≤ 2 s)
- VU: 15, duración: 20000 ms
- Overall: n=1124 ok=1124 fail=0 p50=130 p95=167 max=486 mean=123
**Veredicto:** CUMPLE (15 VU, p95≤1s, max≤2s, 0 fallos)

### Por URL
- `https://3-145-177-172.sslip.io/api/v1/menu`: p95=190 max=486 ok=380/380
- `https://3-145-177-172.sslip.io/health`: p95=166 max=349 ok=375/375
- `https://whopper-king.pages.dev/`: p95=97 max=124 ok=369/369

## RNF-17 (reporte mensual ≤ 20 s)
GET /estadisticas/resumen?periodo=mes con Bearer admin.
- Probe: status=200 ms=127
**Veredicto:** CUMPLE (127 ms ≤ 20000)

## Notas
- Red del agente ≠ laboratorio 25 Mbps del PDF; los tiempos incluyen RTT a Lightsail/Cloudflare.
- Usuarios virtuales (no personas reales), como pide el RNF-16 (JMeter/k6).
