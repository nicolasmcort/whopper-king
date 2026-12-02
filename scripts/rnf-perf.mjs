/**
 * Pruebas de rendimiento RNF-14 / RNF-15 / RNF-16 / RNF-17
 * (equivalente práctico a k6/JMeter: usuarios virtuales concurrentes).
 *
 * Uso: node scripts/rnf-perf.mjs
 * Env: API_URL, FRONT_URL, VUS (default 15), DURATION_MS (default 45000)
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const API = (process.env.API_URL || 'https://3-145-177-172.sslip.io').replace(/\/$/, '');
const FRONT = (process.env.FRONT_URL || 'https://whopper-king.pages.dev').replace(/\/$/, '');
const VUS = Number(process.env.VUS || 15);
const DURATION_MS = Number(process.env.DURATION_MS || 45_000);
const ADMIN_TOKEN = (process.env.ADMIN_TOKEN || '').trim();

function pct(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[i];
}

function summarize(samples) {
  const ok = samples.filter((s) => s.ok);
  const times = ok.map((s) => s.ms).sort((a, b) => a - b);
  const fails = samples.length - ok.length;
  return {
    n: samples.length,
    ok: ok.length,
    fail: fails,
    min_ms: times[0] ?? null,
    p50_ms: pct(times, 50),
    p95_ms: pct(times, 95),
    p99_ms: pct(times, 99),
    max_ms: times[times.length - 1] ?? null,
    mean_ms: times.length
      ? Math.round(times.reduce((a, b) => a + b, 0) / times.length)
      : null,
  };
}

async function timedFetch(url, { method = 'GET', token, body } = {}) {
  const t0 = performance.now();
  let status = 0;
  let ok = false;
  let err = null;
  let json = null;
  try {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: 'follow',
    });
    status = res.status;
    const text = await res.text();
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    ok = res.ok;
  } catch (e) {
    err = String(e?.message || e);
  }
  return { ms: Math.round(performance.now() - t0), status, ok, err, url, method, json };
}

async function timedGet(url, { auth = false, token } = {}) {
  return timedFetch(url, { method: 'GET', token: auth ? token : undefined });
}

async function runVu(vuId, until, targets, out) {
  let i = 0;
  while (Date.now() < until) {
    const t = targets[i % targets.length];
    i += 1;
    const sample = await timedGet(t.url, t);
    sample.vu = vuId;
    out.push(sample);
    // think time leve (usuarios reales pausan)
    await new Promise((r) => setTimeout(r, 80 + Math.floor(Math.random() * 120)));
  }
}

async function sequential(label, urls, rounds = 5) {
  const samples = [];
  for (let r = 0; r < rounds; r++) {
    for (const url of urls) {
      samples.push(await timedGet(url));
    }
  }
  return { label, ...summarize(samples), samples: samples.slice(0, 8) };
}

const report = {
  when: new Date().toISOString(),
  api: API,
  front: FRONT,
  tool: 'node scripts/rnf-perf.mjs (usuarios virtuales; clase k6/JMeter)',
  criteria: {
    'RNF-14': 'Pantallas/stock ≤ 2000 ms (ref. 25 Mbps — medición desde red del agente)',
    'RNF-15': 'Descuento inventario ≤ 5000 ms (requiere auth admin; se documenta alcance)',
    'RNF-16': '≥15 VU; p95 ≤ 1000 ms; max ≤ 2000 ms',
    'RNF-17': 'Reporte mensual ≤ 20000 ms (endpoint stats; requiere auth)',
  },
};

console.log(`API=${API}\nFRONT=${FRONT}\nVUS=${VUS} DURATION=${DURATION_MS}ms\n`);

// --- RNF-14: latencia pantallas / menú (secuencial, varias rondas) ---
console.log('→ RNF-14 secuencial…');
report.rnf14 = {
  menu: await sequential('GET /api/v1/menu', [`${API}/api/v1/menu`], 8),
  health: await sequential('GET /health', [`${API}/health`], 8),
  front_shell: await sequential('GET front', [FRONT + '/'], 5),
};
const r14pass =
  (report.rnf14.menu.p95_ms ?? 99999) <= 2000 &&
  (report.rnf14.front_shell.p95_ms ?? 99999) <= 2000;
report.rnf14.verdict = r14pass ? 'CUMPLE (p95 ≤ 2 s en menú y shell)' : 'REVISAR';

// --- RNF-15: descuento inventario (producción PEPS) ---
console.log('→ RNF-15…');
if (!ADMIN_TOKEN) {
  const insumos = await timedGet(`${API}/api/v1/insumos`);
  report.rnf15 = {
    note:
      'Sin ADMIN_TOKEN: no se muta stock. Pasa ADMIN_TOKEN=<JWT admin> para medir POST /cocina/produccion ≤ 5 s.',
    insumos_probe: insumos,
    verdict: 'PARCIAL — falta corrida autenticada de descuento ≤ 5 s',
  };
} else {
  const list = await timedFetch(`${API}/api/v1/insumos`, { token: ADMIN_TOKEN });
  const rows = Array.isArray(list.json) ? list.json : [];
  const pick =
    rows.find((r) => Number(r.cantidad_actual || r.stock || 0) >= 0.01) || rows[0];
  const idInsumo = pick?.id_insumo ?? pick?.id;
  const qty = 0.01;
  const discount = idInsumo
    ? await timedFetch(`${API}/api/v1/cocina/produccion`, {
        method: 'POST',
        token: ADMIN_TOKEN,
        body: {
          id_insumo_origen: idInsumo,
          cantidad_salida: qty,
          nota: 'rnf-perf RNF-15',
          turno: 'rnf-perf',
        },
      })
    : { ms: null, status: 0, ok: false, err: 'sin insumos', url: `${API}/api/v1/cocina/produccion` };
  const pass = Boolean(discount.ok) && (discount.ms ?? 99999) <= 5000;
  report.rnf15 = {
    note: `Descuento PEPS vía POST /cocina/produccion (insumo=${idInsumo}, qty=${qty}).`,
    list_probe: { status: list.status, ms: list.ms, n: rows.length },
    discount_probe: {
      status: discount.status,
      ms: discount.ms,
      ok: discount.ok,
      err: discount.err,
      detail: discount.json?.detail || discount.json?.mensaje || null,
    },
    verdict: pass
      ? `CUMPLE (descuento ${discount.ms} ms ≤ 5000)`
      : `REVISAR — status=${discount.status} ms=${discount.ms}`,
  };
}

// --- RNF-16: 15 VU concurrentes ---
console.log(`→ RNF-16 carga ${VUS} VU…`);
const loadSamples = [];
const until = Date.now() + DURATION_MS;
const targets = [
  { url: `${API}/api/v1/menu` },
  { url: `${API}/health` },
  { url: `${FRONT}/` },
];
await Promise.all(
  Array.from({ length: VUS }, (_, i) => runVu(i + 1, until, targets, loadSamples)),
);
const byUrl = {};
for (const s of loadSamples) {
  (byUrl[s.url] ||= []).push(s);
}
report.rnf16 = {
  vus: VUS,
  duration_ms: DURATION_MS,
  overall: summarize(loadSamples),
  by_url: Object.fromEntries(
    Object.entries(byUrl).map(([u, arr]) => [u, summarize(arr)]),
  ),
};
const o = report.rnf16.overall;
const r16pass =
  o.fail === 0 &&
  (o.p95_ms ?? 99999) <= 1000 &&
  (o.max_ms ?? 99999) <= 2000;
const r16soft =
  (o.p95_ms ?? 99999) <= 1000 && (o.max_ms ?? 99999) <= 2000;
report.rnf16.verdict = r16pass
  ? 'CUMPLE (15 VU, p95≤1s, max≤2s, 0 fallos)'
  : r16soft
    ? `CASI — p95/max OK pero fallos=${o.fail}`
    : `REVISAR — p95=${o.p95_ms} max=${o.max_ms} fail=${o.fail}`;

// --- RNF-17: reporte mensual ---
console.log('→ RNF-17…');
const stats = await timedFetch(`${API}/api/v1/estadisticas/resumen?periodo=mes`, {
  token: ADMIN_TOKEN || undefined,
});
report.rnf17 = {
  note: ADMIN_TOKEN
    ? 'GET /estadisticas/resumen?periodo=mes con Bearer admin.'
    : 'Endpoint protegido. Sin ADMIN_TOKEN no se mide generación real del reporte.',
  probe: { status: stats.status, ms: stats.ms, ok: stats.ok, err: stats.err },
  verdict:
    !ADMIN_TOKEN && stats.status === 401
      ? 'PARCIAL — endpoint existe; falta medición autenticada ≤ 20 s'
      : stats.ok && (stats.ms ?? 99999) <= 20000
        ? `CUMPLE (${stats.ms} ms ≤ 20000)`
        : `REVISAR — status=${stats.status} ms=${stats.ms}`,
};

const outDir = join(__dirname, '..', 'docs', 'perf');
mkdirSync(outDir, { recursive: true });
const outJson = join(outDir, 'rnf-perf-latest.json');
const outMd = join(outDir, 'rnf-perf-latest.md');
writeFileSync(outJson, JSON.stringify(report, null, 2));

const md = `# Resultados rendimiento (RNF-14…17)

- **Fecha:** ${report.when}
- **API:** ${API}
- **Front:** ${FRONT}
- **Herramienta:** ${report.tool}

## RNF-14 (≤ 2 s)
| Objetivo | p50 | p95 | max | n OK | Veredicto parcial |
|---|---:|---:|---:|---:|---|
| Menú API | ${report.rnf14.menu.p50_ms} | ${report.rnf14.menu.p95_ms} | ${report.rnf14.menu.max_ms} | ${report.rnf14.menu.ok}/${report.rnf14.menu.n} | |
| Health | ${report.rnf14.health.p50_ms} | ${report.rnf14.health.p95_ms} | ${report.rnf14.health.max_ms} | ${report.rnf14.health.ok}/${report.rnf14.health.n} | |
| Shell Pages | ${report.rnf14.front_shell.p50_ms} | ${report.rnf14.front_shell.p95_ms} | ${report.rnf14.front_shell.max_ms} | ${report.rnf14.front_shell.ok}/${report.rnf14.front_shell.n} | |
**Veredicto:** ${report.rnf14.verdict}

## RNF-15 (descuento ≤ 5 s)
${report.rnf15.note}
${
  report.rnf15.discount_probe
    ? `- List insumos: status=${report.rnf15.list_probe.status} ms=${report.rnf15.list_probe.ms} n=${report.rnf15.list_probe.n}
- Descuento: status=${report.rnf15.discount_probe.status} ms=${report.rnf15.discount_probe.ms} ok=${report.rnf15.discount_probe.ok}`
    : `- Probe insumos: status=${report.rnf15.insumos_probe?.status} ms=${report.rnf15.insumos_probe?.ms}`
}
**Veredicto:** ${report.rnf15.verdict}

## RNF-16 (≥ 15 VU, p95 ≤ 1 s, max ≤ 2 s)
- VU: ${VUS}, duración: ${DURATION_MS} ms
- Overall: n=${o.n} ok=${o.ok} fail=${o.fail} p50=${o.p50_ms} p95=${o.p95_ms} max=${o.max_ms} mean=${o.mean_ms}
**Veredicto:** ${report.rnf16.verdict}

### Por URL
${Object.entries(report.rnf16.by_url)
  .map(
    ([u, s]) =>
      `- \`${u}\`: p95=${s.p95_ms} max=${s.max_ms} ok=${s.ok}/${s.n}`,
  )
  .join('\n')}

## RNF-17 (reporte mensual ≤ 20 s)
${report.rnf17.note}
- Probe: status=${report.rnf17.probe.status} ms=${report.rnf17.probe.ms}
**Veredicto:** ${report.rnf17.verdict}

## Notas
- Red del agente ≠ laboratorio 25 Mbps del PDF; los tiempos incluyen RTT a Lightsail/Cloudflare.
- Usuarios virtuales (no personas reales), como pide el RNF-16 (JMeter/k6).
`;

writeFileSync(outMd, md);
console.log('\n=== RESUMEN ===');
console.log('RNF-14', report.rnf14.verdict);
console.log('RNF-15', report.rnf15.verdict);
console.log('RNF-16', report.rnf16.verdict);
console.log('RNF-17', report.rnf17.verdict);
console.log(`\nEscrito: ${outJson}\n${outMd}`);
