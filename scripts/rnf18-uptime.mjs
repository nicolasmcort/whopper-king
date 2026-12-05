/**
 * RNF-18 - sondeo mínimo de disponibilidad (health + menú + shell Pages).
 * Uso: node scripts/rnf18-uptime.mjs
 * Env: API_URL, FRONT_URL, SAMPLES (default 20), INTERVAL_MS (default 2000)
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const API = (process.env.API_URL || 'https://3-145-177-172.sslip.io').replace(/\/$/, '');
const FRONT = (process.env.FRONT_URL || 'https://whopper-king.pages.dev').replace(/\/$/, '');
const SAMPLES = Number(process.env.SAMPLES || 20);
const INTERVAL_MS = Number(process.env.INTERVAL_MS || 2000);

const targets = [
  { name: 'api_health', url: `${API}/health` },
  { name: 'api_menu', url: `${API}/api/v1/menu` },
  { name: 'front_shell', url: `${FRONT}/` },
];

async function probe(url) {
  const t0 = performance.now();
  try {
    const res = await fetch(url, { redirect: 'follow' });
    await res.arrayBuffer();
    return { ok: res.ok, status: res.status, ms: Math.round(performance.now() - t0) };
  } catch (e) {
    return { ok: false, status: 0, ms: Math.round(performance.now() - t0), err: String(e?.message || e) };
  }
}

const byTarget = Object.fromEntries(targets.map((t) => [t.name, []]));

for (let i = 0; i < SAMPLES; i++) {
  for (const t of targets) {
    byTarget[t.name].push(await probe(t.url));
  }
  if (i < SAMPLES - 1) await new Promise((r) => setTimeout(r, INTERVAL_MS));
}

function summarize(samples) {
  const ok = samples.filter((s) => s.ok).length;
  const uptime = samples.length ? (ok / samples.length) * 100 : 0;
  const times = samples.filter((s) => s.ok).map((s) => s.ms).sort((a, b) => a - b);
  return {
    n: samples.length,
    ok,
    fail: samples.length - ok,
    uptime_pct: Math.round(uptime * 100) / 100,
    p50_ms: times[Math.floor(times.length / 2)] ?? null,
    max_ms: times[times.length - 1] ?? null,
  };
}

const summary = Object.fromEntries(
  Object.entries(byTarget).map(([k, v]) => [k, summarize(v)]),
);
const worst = Math.min(...Object.values(summary).map((s) => s.uptime_pct));
const report = {
  when: new Date().toISOString(),
  api: API,
  front: FRONT,
  samples: SAMPLES,
  interval_ms: INTERVAL_MS,
  summary,
  verdict:
    worst >= 99
      ? `CUMPLE (peor uptime ${worst}% ≥ 99% en ventana de sondeo)`
      : worst >= 95
        ? `PARCIAL (peor uptime ${worst}% — ampliar ventana / monitoreo continuo)`
        : `REVISAR (peor uptime ${worst}%)`,
};

const outDir = join(__dirname, '..', 'docs', 'perf');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'rnf18-uptime-latest.json'), JSON.stringify(report, null, 2));
const md = `# RNF-18 uptime (sondeo)

- **Fecha:** ${report.when}
- **API:** ${API}
- **Front:** ${FRONT}
- **Muestras:** ${SAMPLES} × cada ${INTERVAL_MS} ms

| Objetivo | OK | Fail | Uptime % | p50 ms | max ms |
|---|---:|---:|---:|---:|---:|
${Object.entries(summary)
  .map(
    ([k, s]) =>
      `| ${k} | ${s.ok} | ${s.fail} | ${s.uptime_pct} | ${s.p50_ms} | ${s.max_ms} |`,
  )
  .join('\n')}

**Veredicto:** ${report.verdict}

## Notas
- Es un sondeo desde la red del agente (no un APM 30 días).
- Producción: \`GET /health\` + Pages; reinicio automático vía \`whopper-api.service\` (\`Restart=always\`).
- Para monitoreo continuo: Task Scheduler / cron con este script, o uptime externo apuntando a health.
`;
writeFileSync(join(outDir, 'rnf18-uptime-latest.md'), md);
console.log(JSON.stringify(report.summary, null, 2));
console.log(report.verdict);
