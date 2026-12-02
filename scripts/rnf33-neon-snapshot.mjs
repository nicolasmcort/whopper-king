/**
 * RNF-33 · Snapshot diario Neon + retención ≥ 30 días.
 *
 * Uso:
 *   NEON_API_KEY=... NEON_PROJECT_ID=late-paper-69946892 NEON_BRANCH_ID=br-solitary-fog-bde6dqbm \
 *   node scripts/rnf33-neon-snapshot.mjs
 *
 * Programar en Windows (Task Scheduler) o GitHub Actions una vez al día.
 * El plan free no permite set_snapshot_schedule vía API; este script es la automatización.
 */
const API = 'https://console.neon.tech/api/v2';
const key = process.env.NEON_API_KEY;
const projectId = process.env.NEON_PROJECT_ID || 'late-paper-69946892';
const branchId = process.env.NEON_BRANCH_ID || 'br-solitary-fog-bde6dqbm';
const retainDays = Number(process.env.NEON_SNAPSHOT_RETAIN_DAYS || 30);

if (!key) {
  console.error('Falta NEON_API_KEY');
  process.exit(1);
}

async function neon(path, opts = {}) {
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    throw new Error(`${res.status} ${path}: ${typeof body === 'string' ? body : JSON.stringify(body)}`);
  }
  return body;
}

const stamp = new Date().toISOString().slice(0, 10);
const name = `rnf33-daily-${stamp}`;

const created = await neon(
  `/projects/${projectId}/branches/${branchId}/snapshots`,
  {
    method: 'POST',
    body: JSON.stringify({
      snapshot: {
        name,
        expires_at: new Date(
          Date.now() + retainDays * 24 * 60 * 60 * 1000,
        ).toISOString(),
      },
    }),
  },
);

console.log('Snapshot creado:', created?.snapshot?.id || created?.id || name);

const listed = await neon(`/projects/${projectId}/branches/${branchId}/snapshots`);
const snaps = listed?.snapshots || listed || [];
const cutoff = Date.now() - retainDays * 24 * 60 * 60 * 1000;
let deleted = 0;
for (const s of snaps) {
  const createdAt = new Date(s.created_at || s.createdAt || 0).getTime();
  if (!createdAt || createdAt >= cutoff) continue;
  if (s.manual === false) continue; // no tocar automáticos del plan
  try {
    await neon(
      `/projects/${projectId}/branches/${branchId}/snapshots/${s.id}`,
      { method: 'DELETE' },
    );
    deleted += 1;
    console.log('Eliminado por retención:', s.id, s.name);
  } catch (e) {
    console.warn('No se pudo borrar', s.id, e.message);
  }
}

console.log(
  JSON.stringify(
    {
      status: 'ok',
      snapshot: name,
      retain_days: retainDays,
      deleted_old: deleted,
      total_listed: Array.isArray(snaps) ? snaps.length : 0,
    },
    null,
    2,
  ),
);
