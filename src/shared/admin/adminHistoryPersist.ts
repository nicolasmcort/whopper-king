/**
 * Persistencia admin móvil (Figma): correcciones / eliminaciones / pedidos
 * que antes solo navegaban en navMap.
 */
import type { NavTarget } from '@/shared/interactive/navMap';
import type { MovimientoStockRow } from '@/shared/api/adminOpsApi';

const LIVE_MOV_KEY = 'wk_live_movimiento';
const MOV_DRAFT_KEY = 'wk_mov_corr_draft';

export type LiveMovementSel = {
  id_movimiento: number;
  id_insumo: number;
  insumo: string;
  unidad: string;
  tipo: string;
  cantidad: number;
  ya_revertido?: boolean;
};

export type MovCorrDraft = {
  id_movimiento: number;
  id_insumo: number;
  insumo: string;
  unidad: string;
  cantidad_original: number;
  cantidad_nueva: number;
  motivo: string;
};

export function setLiveMovement(row: LiveMovementSel) {
  sessionStorage.setItem(LIVE_MOV_KEY, JSON.stringify(row));
}

export function getLiveMovement(): LiveMovementSel | null {
  try {
    const raw = sessionStorage.getItem(LIVE_MOV_KEY);
    return raw ? (JSON.parse(raw) as LiveMovementSel) : null;
  } catch {
    return null;
  }
}

export function clearLiveMovement() {
  sessionStorage.removeItem(LIVE_MOV_KEY);
}

export function setMovCorrDraft(draft: MovCorrDraft) {
  sessionStorage.setItem(MOV_DRAFT_KEY, JSON.stringify(draft));
}

export function getMovCorrDraft(): MovCorrDraft | null {
  try {
    const raw = sessionStorage.getItem(MOV_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as MovCorrDraft) : null;
  } catch {
    return null;
  }
}

export function clearMovCorrDraft() {
  sessionStorage.removeItem(MOV_DRAFT_KEY);
}

/** Detalle vivo de «Ajustes» (sheet Figma). */
const AJUSTE_DETAIL_KEY = 'wk_ajuste_detail';
const MOV_CACHE_KEY = 'wk_mov_rows_cache';
const PED_CORR_CACHE_KEY = 'wk_ped_corr_cache';

export type AjusteDetailView = {
  kind: 'mov' | 'ped';
  titulo: string;
  subtitulo: string;
  fila1Label: string;
  fila1Valor: string;
  fila2Label: string;
  fila2Valor: string;
  fila3Label: string;
  fila3Valor: string;
  motivo: string;
  responsable: string;
  fecha: string;
  productos?: string;
};

export function setAjusteDetail(view: AjusteDetailView) {
  sessionStorage.setItem(AJUSTE_DETAIL_KEY, JSON.stringify(view));
}

export function getAjusteDetail(): AjusteDetailView | null {
  try {
    const raw = sessionStorage.getItem(AJUSTE_DETAIL_KEY);
    return raw ? (JSON.parse(raw) as AjusteDetailView) : null;
  } catch {
    return null;
  }
}

export function clearAjusteDetail() {
  sessionStorage.removeItem(AJUSTE_DETAIL_KEY);
}

function cacheMovRows(rows: MovimientoStockRow[]) {
  try {
    sessionStorage.setItem(MOV_CACHE_KEY, JSON.stringify(rows.slice(0, 120)));
  } catch {
    /* ignore quota */
  }
}

function readMovCache(): MovimientoStockRow[] {
  try {
    const raw = sessionStorage.getItem(MOV_CACHE_KEY);
    return raw ? (JSON.parse(raw) as MovimientoStockRow[]) : [];
  } catch {
    return [];
  }
}

type PedCorrCache = {
  numero_pedido: string;
  rows: import('@/shared/api/adminOpsApi').CorreccionRow[];
};

function cachePedCorrs(numero: string, rows: import('@/shared/api/adminOpsApi').CorreccionRow[]) {
  try {
    const payload: PedCorrCache = { numero_pedido: numero, rows };
    sessionStorage.setItem(PED_CORR_CACHE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

function readPedCorrCache(numero: string): import('@/shared/api/adminOpsApi').CorreccionRow[] {
  try {
    const raw = sessionStorage.getItem(PED_CORR_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PedCorrCache;
    if (parsed.numero_pedido !== numero) return [];
    return parsed.rows || [];
  } catch {
    return [];
  }
}

function formatActorLabel(sub?: string | null): string {
  if (!sub) return 'Sistema';
  const t = String(sub).trim();
  if (!t) return 'Sistema';
  if (t.length > 24 || t.includes('-')) return 'Personal admin';
  return t;
}

function formatAjusteWhen(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(iso);
  }
}

function formatSignedQty(n: number, unidad: string): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  const abs = Math.abs(n);
  const nice = Number.isInteger(abs) ? String(abs) : abs.toFixed(2).replace(/\.?0+$/, '');
  return `${sign}${nice} ${unidad}`.trim();
}

/** Compensaciones ligadas al movimiento original (RNF-20). */
export function findMovAjustes(
  all: MovimientoStockRow[],
  idOrigen: number,
): MovimientoStockRow[] {
  return all
    .filter((r) => r.id_movimiento_origen === idOrigen)
    .sort((a, b) => String(b.creado_en || '').localeCompare(String(a.creado_en || '')));
}

function findCorrectionReentry(
  all: MovimientoStockRow[],
  original: MovimientoStockRow,
  sinceIso?: string | null,
): MovimientoStockRow | null {
  const since = sinceIso ? new Date(sinceIso).getTime() : 0;
  const candidates = all
    .filter((r) => {
      if (r.id_movimiento === original.id_movimiento) return false;
      if (r.id_movimiento_origen) return false;
      if (r.id_insumo !== original.id_insumo) return false;
      if (!/^correcci[oó]n/i.test(String(r.nota || ''))) return false;
      if (since && r.creado_en) {
        const t = new Date(r.creado_en).getTime();
        if (Number.isFinite(t) && t + 120_000 < since) return false;
      }
      return true;
    })
    .sort((a, b) => String(b.creado_en || '').localeCompare(String(a.creado_en || '')));
  return candidates[0] || null;
}

export function buildMovAjusteDetail(
  original: MovimientoStockRow,
  all: MovimientoStockRow[],
): AjusteDetailView | null {
  const ajustes = findMovAjustes(all, original.id_movimiento);
  if (!ajustes.length && !original.ya_revertido) return null;
  const first = ajustes[0];
  if (!first && !original.ya_revertido) return null;
  const reentry = first
    ? findCorrectionReentry(all, original, first.creado_en)
    : null;
  const cantidad_original = original.cantidad;
  const cantidad_nueva = reentry ? reentry.cantidad : 0;
  const diff = cantidad_nueva - cantidad_original;
  const unidad = original.unidad || 'u';
  const tipoNice = String(original.tipo || '').replace(/_/g, ' ');
  const motivoRaw =
    (reentry?.nota || '').replace(/^Corrección:\s*/i, '').trim() ||
    (first?.nota || '').replace(/^revierte\s*#\d+\s*-?\s*/i, '').trim() ||
    (original.ya_revertido ? 'Movimiento compensado' : 'Ajuste de inventario');
  return {
    kind: 'mov',
    titulo: `MOV-${original.id_movimiento} - ${tipoNice}`,
    subtitulo: original.insumo,
    fila1Label: 'Cantidad original',
    fila1Valor: `${cantidad_original} ${unidad}`,
    fila2Label: 'Cantidad nueva',
    fila2Valor: `${cantidad_nueva} ${unidad}`,
    fila3Label: 'Diferencia',
    fila3Valor: formatSignedQty(diff, unidad),
    motivo: motivoRaw || 'Sin motivo registrado',
    responsable: formatActorLabel(first?.actor_sub || reentry?.actor_sub || original.actor_sub),
    fecha: formatAjusteWhen(first?.creado_en || reentry?.creado_en || original.creado_en),
  };
}

export function buildPedAjusteDetail(
  pedido: {
    numero_pedido: string;
    lugar?: string | null;
    numero_mesa?: string | null;
    total?: number;
  },
  corrs: import('@/shared/api/adminOpsApi').CorreccionRow[],
): AjusteDetailView | null {
  if (!corrs.length) return null;
  const latestTs = corrs[0]?.creado_en;
  const batch = corrs.filter((c) => c.creado_en === latestTs);
  const lines = batch.length ? batch : corrs.slice(0, 8);
  const platos = [...new Set(lines.map((c) => c.plato).filter(Boolean))];
  const productos = platos.length
    ? platos.map((p) => `• ${p}`).join('\n')
    : lines
        .map((c) => {
          const prev = c.cantidad_anterior;
          const cur = c.cantidad;
          const delta =
            prev != null ? `${prev} → ${cur}` : String(cur);
          return `• ${c.insumo || c.plato}: ${delta}`;
        })
        .join('\n');
  const place = pedido.numero_mesa
    ? `Mesa ${pedido.numero_mesa}`
    : pedido.lugar || 'Pedido';
  const sumPrev = lines.reduce((s, c) => s + (c.cantidad_anterior ?? 0), 0);
  const sumNew = lines.reduce((s, c) => s + (c.cantidad ?? 0), 0);
  const motivo =
    lines.find((c) => c.nota)?.nota?.trim() || 'Corrección de pedido';
  return {
    kind: 'ped',
    titulo: `${pedido.numero_pedido} - ${place}`,
    subtitulo: '',
    fila1Label: 'Cant. anterior (insumos)',
    fila1Valor: String(Math.round(sumPrev * 100) / 100),
    fila2Label: 'Cant. nueva (insumos)',
    fila2Valor: String(Math.round(sumNew * 100) / 100),
    fila3Label: 'Líneas ajustadas',
    fila3Valor: String(lines.length),
    motivo,
    responsable: formatActorLabel(lines[0]?.actor_sub),
    fecha: formatAjusteWhen(lines[0]?.creado_en),
    productos,
  };
}

function findAjustesControl(root: HTMLElement, kind: 'mov' | 'ped'): HTMLElement | null {
  const scopeSel =
    kind === 'mov' ? '[data-figma-id="713:1064"]' : '[data-figma-id="713:1186"]';
  const scope = root.querySelector<HTMLElement>(scopeSel) || root;
  const marked = scope.querySelector<HTMLElement>('[data-proto-ajustes-btn]');
  if (marked) return marked;
  let hit: HTMLElement | null = null;
  scope.querySelectorAll<HTMLElement>('span, div').forEach((el) => {
    if (hit || el.childElementCount > 0) return;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!/^Ajustes\s*\(\d+\)$/i.test(t)) return;
    hit =
      (el.closest(
        '[data-figma-id="713:1186"], [data-figma-id="713:1065"], [data-figma-id="713:1066"], [data-figma-id="713:1064"]',
      ) as HTMLElement | null) ||
      el.parentElement ||
      el;
  });
  return hit;
}

function setAjustesCountLabel(root: HTMLElement, kind: 'mov' | 'ped', count: number) {
  const hit = findAjustesControl(root, kind);
  if (!hit) return;
  const label = `Ajustes (${count})`;
  const leaf = Array.from(hit.querySelectorAll<HTMLElement>('span, div')).find(
    (el) =>
      el.childElementCount === 0 &&
      /^Ajustes\s*\(\d+\)$/i.test((el.textContent || '').replace(/\s+/g, ' ').trim()),
  );
  if (leaf) leaf.textContent = label;
  else if (hit.childElementCount === 0) hit.textContent = label;
  hit.setAttribute('data-proto-ajustes-count', String(count));
  hit.setAttribute('aria-label', label);
}

type AjustesNav = (t: NavTarget) => void;

function wireAjustesOpen(
  root: HTMLElement,
  kind: 'mov' | 'ped',
  navigate: AjustesNav | undefined,
  open: () => void | Promise<void>,
) {
  const hit = findAjustesControl(root, kind);
  if (!hit) return;
  hit.setAttribute('data-proto-ajustes-btn', '1');
  hit.setAttribute('data-proto-local-ui', '1');
  hit.setAttribute('data-proto-action', 'ajustes');
  hit.style.cursor = 'pointer';
  if (hit.getAttribute('data-proto-ajustes-open-wired') === '1') return;
  hit.setAttribute('data-proto-ajustes-open-wired', '1');
  hit.addEventListener(
    'click',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      void (async () => {
        await open();
      })();
    },
    true,
  );
  // navigate tip unused here — open() decides toast vs navigate
  void navigate;
}

function setFieldByLabel(root: HTMLElement, labelRe: RegExp, value: string) {
  const labels = Array.from(root.querySelectorAll<HTMLElement>('span, p, div'));
  const label = labels.find((el) => {
    if (el.childElementCount > 2) return false;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return labelRe.test(t) && t.length < 48;
  });
  if (!label) return;
  const parent = label.parentElement;
  if (!parent) return;
  const spans = Array.from(parent.querySelectorAll<HTMLElement>('span'));
  const valueEl =
    spans.find((s) => s !== label && !labelRe.test((s.textContent || '').trim())) ||
    (label.nextElementSibling as HTMLElement | null);
  if (valueEl && valueEl !== label) {
    valueEl.textContent = value;
    valueEl.style.whiteSpace = 'normal';
  }
}

function setQtyRowValue(row: HTMLElement | null, value: string) {
  if (!row) return;
  const spans = Array.from(row.querySelectorAll<HTMLElement>('span'));
  const valueEl = spans[spans.length - 1];
  if (valueEl) {
    valueEl.textContent = value;
    valueEl.style.whiteSpace = 'normal';
  }
}

/** Rellena el sheet Figma de detalle con el ajuste vivo. */
export function hydrateAjusteSheet(root: HTMLElement, screenId: string): void {
  const view = getAjusteDetail();
  if (!view) return;
  const wantMov = screenId === 'ajuste-mov-184';
  const wantPed = screenId === 'ajuste-ped-1048';
  if (wantMov && view.kind !== 'mov') return;
  if (wantPed && view.kind !== 'ped') return;

  const titleSel = wantMov ? '[data-figma-id="713:2267"]' : '[data-figma-id="713:2310"]';
  const title = root.querySelector<HTMLElement>(titleSel);
  if (title) {
    title.textContent = view.titulo;
    title.style.whiteSpace = 'normal';
  }

  if (wantMov) {
    const sub = root.querySelector<HTMLElement>('[data-figma-id="713:2278"]');
    if (sub) {
      sub.textContent = view.subtitulo;
      sub.style.whiteSpace = 'normal';
    }
    setQtyRowValue(root.querySelector('[data-figma-id="713:2269"]'), view.fila1Valor);
    setQtyRowValue(root.querySelector('[data-figma-id="713:2272"]'), view.fila2Valor);
    setQtyRowValue(root.querySelector('[data-figma-id="713:2275"]'), view.fila3Valor);
  }

  if (wantPed) {
    const mapLabels: Array<[string, string, string]> = [
      ['713:2312', view.fila1Label, view.fila1Valor],
      ['713:2315', view.fila2Label, view.fila2Valor],
      ['713:2318', view.fila3Label, view.fila3Valor],
    ];
    for (const [id, label, value] of mapLabels) {
      const row = root.querySelector<HTMLElement>(`[data-figma-id="${id}"]`);
      if (!row) continue;
      const spans = Array.from(row.querySelectorAll<HTMLElement>('span'));
      if (spans[0]) spans[0].textContent = label;
      if (spans[1]) {
        spans[1].textContent = value;
        spans[1].style.whiteSpace = 'normal';
      }
    }
  }

  setFieldByLabel(root, /^motivo$/i, view.motivo);
  setFieldByLabel(root, /^responsable$/i, view.responsable);
  setFieldByLabel(root, /^fecha del ajuste$/i, view.fecha);

  if (view.productos) {
    const prodLabel = Array.from(root.querySelectorAll<HTMLElement>('span')).find((el) =>
      /productos del ajuste/i.test((el.textContent || '').trim()),
    );
    const block = prodLabel?.parentElement;
    if (block) {
      const valueSpan = Array.from(block.querySelectorAll<HTMLElement>('span')).find(
        (s) => s !== prodLabel && !/productos del ajuste/i.test((s.textContent || '').trim()),
      );
      if (valueSpan) {
        valueSpan.textContent = view.productos;
        valueSpan.style.whiteSpace = 'pre-wrap';
        valueSpan.style.position = 'relative';
        valueSpan.querySelectorAll('span').forEach((n) => n.remove());
      }
    }
  }
}

export function movementFromApiRow(m: MovimientoStockRow): LiveMovementSel {
  return {
    id_movimiento: m.id_movimiento,
    id_insumo: m.id_insumo,
    insumo: m.insumo,
    unidad: m.unidad,
    tipo: m.tipo,
    cantidad: m.cantidad,
    ya_revertido: m.ya_revertido,
  };
}

function shellVal(root: HTMLElement, id: string): string {
  const shell = root.querySelector<HTMLElement>(`[data-figma-id="${id}"]`);
  if (!shell) return '';
  const c = shell.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    'input, textarea, select',
  );
  if (c) return String(c.value || '').trim();
  return (shell.textContent || '').replace(/\s+/g, ' ').trim();
}

function parseQty(raw: string): number {
  const n = Number.parseFloat(String(raw).replace(/[^\d.,-]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.abs(n) : NaN;
}

/** Placeholders / vacíos que no cuentan como justificación de ajuste. */
function isRealPedidoMotivo(raw: string): boolean {
  const t = (raw || '').replace(/\s+/g, ' ').trim();
  if (t.length < 3) return false;
  if (/^porque(\s+s[ií])?\.?…?$/i.test(t)) return false;
  if (/^(escribe|motivo|justific|ajuste de cantidades)\b/i.test(t)) return false;
  return true;
}

function readPedidoMotivo(root: HTMLElement): string {
  const marked = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    'input[data-proto-ped-nota], textarea[data-proto-ped-nota]',
  );
  if (marked?.value?.trim()) return marked.value.trim();

  // Campo Figma «Motivo de la corrección» (404:3413 / 404:820)
  const fromShell =
    shellVal(root, '404:3413') ||
    shellVal(root, '404:820') ||
    shellVal(root, '404:3643');
  if (fromShell) return fromShell;

  const label = Array.from(root.querySelectorAll<HTMLElement>('span, label, p')).find((el) =>
    /motivo de la correcci[oó]n/i.test((el.textContent || '').trim()),
  );
  const near =
    label?.parentElement?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      'input, textarea',
    ) ||
    label?.nextElementSibling?.querySelector?.('input, textarea') ||
    (label?.nextElementSibling instanceof HTMLInputElement ||
    label?.nextElementSibling instanceof HTMLTextAreaElement
      ? label.nextElementSibling
      : null);
  if (near && 'value' in near) return String(near.value || '').trim();
  return '';
}

function movKind(tipo: string): 'entrada' | 'salida' | 'otro' {
  const t = (tipo || '').toLowerCase();
  if (t.includes('entrada')) return 'entrada';
  if (t.includes('salida') || t.includes('consumo') || t.includes('merma')) return 'salida';
  return 'otro';
}

function formatMovTitle(tipo: string): string {
  const k = movKind(tipo);
  if (k === 'entrada') return 'Entrada seleccionada';
  if (k === 'salida') return 'Salida seleccionada';
  return 'Movimiento seleccionado';
}

function formatMovQty(m: Pick<MovimientoStockRow, 'tipo' | 'cantidad' | 'unidad'>): string {
  const sign = movKind(m.tipo) === 'salida' ? '−' : '+';
  return `${sign}${m.cantidad} ${m.unidad}`;
}

function formatMovWhen(creado_en?: string | null): string {
  if (!creado_en) return '';
  try {
    return new Date(creado_en).toLocaleString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function setHistorialDetailActionsVisible(root: HTMLElement, kind: 'mov' | 'ped', on: boolean) {
  const actionsSel =
    kind === 'mov' ? '[data-figma-id="795:3011"]' : '[data-figma-id="795:3081"]';
  const ajustesSel =
    kind === 'mov' ? '[data-figma-id="713:1064"]' : '[data-figma-id="713:1186"]';
  for (const sel of [actionsSel, ajustesSel]) {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) continue;
    el.style.setProperty('display', on ? 'flex' : 'none', 'important');
    el.setAttribute('aria-hidden', on ? 'false' : 'true');
  }
  // Por si Figma re-muestra botones sueltos fuera del bloque
  const section =
    kind === 'mov'
      ? root.querySelector<HTMLElement>('[data-figma-id="792:3163"]')
      : root.querySelector<HTMLElement>('[data-figma-id="792:3253"]');
  section
    ?.querySelectorAll<HTMLElement>('[data-proto-action="modificar"], [data-proto-action="eliminar"]')
    .forEach((el) => {
      if (on) {
        el.style.removeProperty('visibility');
        el.style.removeProperty('pointer-events');
      } else {
        el.style.setProperty('visibility', 'hidden', 'important');
        el.style.setProperty('pointer-events', 'none', 'important');
      }
    });
}

/** Vacía la card de detalle cuando el filtro no deja nada seleccionado. */
function clearHistorialDetalleCard(root: HTMLElement) {
  clearLiveMovement();
  const card = root.querySelector<HTMLElement>('[data-figma-id="795:3140"]');
  const title = root.querySelector<HTMLElement>('[data-figma-id="713:1051"]');
  const qty = root.querySelector<HTMLElement>('[data-figma-id="713:1052"]');
  const movLine = root.querySelector<HTMLElement>('[data-figma-id="713:1053"]');
  const product = root.querySelector<HTMLElement>('[data-figma-id="713:1054"]');
  const actor = root.querySelector<HTMLElement>('[data-figma-id="713:1055"]');
  if (title) title.textContent = 'Sin movimiento seleccionado';
  if (qty) qty.textContent = '—';
  if (movLine) movLine.textContent = 'Ajusta búsqueda, fechas o filtros arriba.';
  if (product) product.textContent = '';
  if (actor) actor.textContent = '';
  const badge = card?.querySelector<HTMLElement>('[data-proto-mov-detail-badge]');
  if (badge) badge.textContent = 'Ningún movimiento en esta vista';
  setHistorialDetailActionsVisible(root, 'mov', false);
  setAjustesCountLabel(root, 'mov', 0);
}

/** Refleja la selección viva en la tarjeta Figma de detalle (antes “Entrada original”). */
function syncHistorialDetalleCard(
  root: HTMLElement,
  m: MovimientoStockRow | LiveMovementSel,
  allRows?: MovimientoStockRow[],
) {
  const card = root.querySelector<HTMLElement>('[data-figma-id="795:3140"]');
  const title = root.querySelector<HTMLElement>('[data-figma-id="713:1051"]');
  const qty = root.querySelector<HTMLElement>('[data-figma-id="713:1052"]');
  const movLine = root.querySelector<HTMLElement>('[data-figma-id="713:1053"]');
  const product = root.querySelector<HTMLElement>('[data-figma-id="713:1054"]');
  const actor = root.querySelector<HTMLElement>('[data-figma-id="713:1055"]');

  if (title) title.textContent = formatMovTitle(m.tipo);
  if (qty) qty.textContent = formatMovQty(m);
  const when = formatMovWhen('creado_en' in m ? m.creado_en : null);
  if (movLine) {
    movLine.textContent = when
      ? `MOV-${m.id_movimiento} - ${when}`
      : `MOV-${m.id_movimiento}`;
  }
  if (product) product.textContent = m.insumo;
  if (actor) {
    // Texto corto: el hint largo se salía del borde de la card.
    actor.textContent = `Tipo: ${String(m.tipo || '').replace(/_/g, ' ')}`;
  }
  fitHistorialDetailText(card, [movLine, product, actor]);

  if (card && card.getAttribute('data-proto-mov-detail-marked') !== '1') {
    card.setAttribute('data-proto-mov-detail-marked', '1');
    const badge = document.createElement('div');
    badge.setAttribute('data-proto-live-ui', '1');
    badge.setAttribute('data-proto-mov-detail-badge', '1');
    badge.textContent = 'Detalle del movimiento elegido arriba';
    Object.assign(badge.style, {
      order: '-1',
      alignSelf: 'flex-start',
      marginBottom: '4px',
      padding: '4px 10px',
      borderRadius: '999px',
      background: '#dde5f9',
      color: '#14306c',
      fontFamily: "'Manrope', system-ui, sans-serif",
      fontSize: '12px',
      fontWeight: '700',
      letterSpacing: '0.01em',
    });
    card.style.setProperty('display', 'flex', 'important');
    card.style.setProperty('flex-direction', 'column', 'important');
    card.insertBefore(badge, card.firstChild);
  } else {
    const badge = card?.querySelector<HTMLElement>('[data-proto-mov-detail-badge]');
    if (badge) badge.textContent = 'Detalle del movimiento elegido arriba';
  }
  setHistorialDetailActionsVisible(root, 'mov', true);
  const rows = allRows?.length ? allRows : readMovCache();
  const full =
    'creado_en' in m
      ? (m as MovimientoStockRow)
      : rows.find((r) => r.id_movimiento === m.id_movimiento);
  const count = full
    ? findMovAjustes(rows, full.id_movimiento).length || (full.ya_revertido ? 1 : 0)
    : 0;
  setAjustesCountLabel(root, 'mov', count);
}

type MovKindFilter = 'todos' | 'entrada' | 'salida';
type MovPeriodFilter = 'hoy' | '7d' | '30d' | 'todo' | 'dia';

const MOV_PERIODS: Array<{ key: Exclude<MovPeriodFilter, 'dia'>; label: string }> = [
  { key: 'hoy', label: 'Hoy' },
  { key: '7d', label: 'Últimos 7 días' },
  { key: '30d', label: 'Últimos 30 días' },
  { key: 'todo', label: 'Todo el historial' },
];

function startOfLocalDay(d = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function toLocalIsoDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayLabel(isoDay: string): string {
  const [y, m, d] = isoDay.split('-').map(Number);
  if (!y || !m || !d) return isoDay;
  try {
    return new Date(y, m - 1, d).toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return isoDay;
  }
}

function movMatchesDateFilter(
  creado_en: string | null | undefined,
  period: MovPeriodFilter,
  day: string | null,
): boolean {
  if (period === 'todo') return true;
  if (!creado_en) return false;
  const when = new Date(creado_en);
  if (Number.isNaN(when.getTime())) return false;
  if (period === 'dia') {
    if (!day) return true;
    return toLocalIsoDay(when) === day;
  }
  const start = startOfLocalDay();
  if (period === 'hoy') return when >= start;
  const days = period === '7d' ? 7 : 30;
  const from = new Date(start);
  from.setDate(from.getDate() - (days - 1));
  return when >= from;
}

function dateFilterLabel(period: MovPeriodFilter, day: string | null): string {
  if (period === 'dia' && day) return formatDayLabel(day);
  return MOV_PERIODS.find((p) => p.key === period)?.label || 'Periodo';
}

/** Quita inputs falsos del enhancer («Escribe aquí») en el chrome del historial. */
function stripHistorialFakeFields(root: HTMLElement) {
  const scopes = [
    root.querySelector<HTMLElement>('[data-figma-id="713:1662"]'),
    root.querySelector<HTMLElement>('[data-figma-id="713:2082"]'),
    root.querySelector<HTMLElement>('[data-figma-id="713:1664"]'),
    root.querySelector<HTMLElement>('[data-figma-id="713:1665"]'),
    root.querySelector<HTMLElement>('[data-figma-id="713:2084"]'),
    root.querySelector<HTMLElement>('[data-figma-id="713:2085"]'),
  ];
  for (const scope of scopes) {
    if (!scope) continue;
    scope.querySelectorAll<HTMLElement>('input, textarea, [data-proto="field"]').forEach((el) => {
      if (
        el.closest(
          '[data-proto-mov-search], [data-proto-ped-search], [data-proto-mov-date-menu], [data-proto-ped-date-menu], [data-proto-hist-date-hit]',
        )
      ) {
        return;
      }
      if (el.hasAttribute('data-proto-hist-date-input')) return;
      if (el instanceof HTMLInputElement && (el.type === 'search' || el.type === 'date')) return;
      if (el.hasAttribute('data-figma-id')) {
        el.querySelectorAll('input, textarea').forEach((n) => n.remove());
        el.removeAttribute('data-proto');
        return;
      }
      el.remove();
    });
  }
}

function resetHistorialDateLabel(dateLabel: HTMLElement | null, text: string) {
  if (!dateLabel) return;
  dateLabel.querySelectorAll('input, textarea, select').forEach((n) => n.remove());
  dateLabel.removeAttribute('data-proto');
  dateLabel.removeAttribute('data-proto-field-shell');
  dateLabel.classList.remove('proto-pressable');
  dateLabel.style.cursor = 'pointer';
  dateLabel.textContent = text;
}

type HistorialDateWire = {
  paintDateLabel: () => void;
  paintDateMenu: () => void;
};

type HistDateRoot = HTMLElement & {
  __wkHistDateAbort?: AbortController;
  __wkHistDateApply?: (period: MovPeriodFilter, day: string | null) => void;
  __wkHistDateState?: () => { period: MovPeriodFilter; day: string | null };
  __wkHistDateKind?: 'movimientos' | 'pedidos';
  __wkHistIgnoreOutsideUntil?: number;
};

const MOV_DATE_SHELL_SEL = '[data-figma-id="713:1665"]';
const MOV_DATE_LABEL_SEL = '[data-figma-id="713:1668"]';
const MOV_DATE_ROW_SEL = '[data-figma-id="713:1664"]';
const PED_DATE_SHELL_SEL = '[data-figma-id="713:2085"]';
const PED_DATE_LABEL_SEL = '[data-figma-id="713:2088"]';
const PED_DATE_ROW_SEL = '[data-figma-id="713:2084"]';

/**
 * Date picker a prueba de enhancer:
 * - hit transparente encima del chip (nuestro botón)
 * - menú en document.body (fixed real, sin transform de phone-frame)
 * - un solo AbortController; early-return NO lo recrea
 */
function wireHistorialDatePicker(opts: {
  root: HTMLElement;
  kind: 'movimientos' | 'pedidos';
  filterBtn: HTMLElement | null;
  getState: () => { period: MovPeriodFilter; day: string | null };
  onApply: (period: MovPeriodFilter, day: string | null) => void;
}): HistorialDateWire {
  const { root, kind, filterBtn, getState, onApply } = opts;
  const histRoot = root as HistDateRoot;
  const doc = root.ownerDocument;
  const menuAttr =
    kind === 'movimientos' ? 'data-proto-mov-date-menu' : 'data-proto-ped-date-menu';
  const hitAttr = 'data-proto-hist-date-hit';
  const shellSel = kind === 'movimientos' ? MOV_DATE_SHELL_SEL : PED_DATE_SHELL_SEL;
  const labelSel = kind === 'movimientos' ? MOV_DATE_LABEL_SEL : PED_DATE_LABEL_SEL;
  const rowSel = kind === 'movimientos' ? MOV_DATE_ROW_SEL : PED_DATE_ROW_SEL;
  const shellAttr = kind === 'movimientos' ? 'data-proto-mov-date' : 'data-proto-ped-date';

  const prevKind = histRoot.__wkHistDateKind;
  histRoot.__wkHistDateApply = onApply;
  histRoot.__wkHistDateState = getState;
  histRoot.__wkHistDateKind = kind;

  if (filterBtn) {
    filterBtn.style.setProperty('display', 'none', 'important');
    filterBtn.setAttribute('aria-hidden', 'true');
    filterBtn.setAttribute('data-proto-dead', '1');
  }

  const qShell = () => root.querySelector<HTMLElement>(shellSel);
  const qLabel = () => root.querySelector<HTMLElement>(labelSel);
  const qRow = () => root.querySelector<HTMLElement>(rowSel);

  const getMenu = (): HTMLElement => {
    let menu = doc.body.querySelector<HTMLElement>(`[${menuAttr}]`);
    if (menu) return menu;
    menu = doc.createElement('div');
    menu.setAttribute(menuAttr, '1');
    menu.setAttribute('data-proto-live-ui', '1');
    menu.setAttribute('data-open', '0');
    Object.assign(menu.style, {
      display: 'none',
      position: 'fixed',
      zIndex: '2147483646',
      flexDirection: 'column',
      gap: '8px',
      padding: '12px',
      borderRadius: '14px',
      background: '#ffffff',
      boxShadow: '0 12px 32px rgba(20,48,108,0.22), inset 0 0 0 1px #c5d2f0',
      fontFamily: "'Manrope', system-ui, sans-serif",
      pointerEvents: 'auto',
      boxSizing: 'border-box',
      maxHeight: 'min(70vh, 420px)',
      overflowY: 'auto',
    });

    const dayTitle = doc.createElement('strong');
    dayTitle.textContent = 'Elegir día';
    dayTitle.style.cssText = 'font-size:12px;color:#5c6270;font-weight:700';
    menu.appendChild(dayTitle);

    const dayInput = doc.createElement('input');
    dayInput.type = 'date';
    dayInput.setAttribute('data-proto-hist-date-input', '1');
    dayInput.setAttribute('data-proto-live-ui', '1');
    dayInput.setAttribute('aria-label', 'Fecha del historial');
    Object.assign(dayInput.style, {
      width: '100%',
      boxSizing: 'border-box',
      border: '1px solid #93afeb',
      borderRadius: '12px',
      padding: '10px 12px',
      fontFamily: 'inherit',
      fontSize: '15px',
      fontWeight: '700',
      color: '#14306c',
      background: '#f7f9fb',
      minHeight: '44px',
    });
    menu.appendChild(dayInput);

    const presetsTitle = doc.createElement('strong');
    presetsTitle.textContent = 'Atajos';
    presetsTitle.style.cssText = 'font-size:12px;color:#5c6270;font-weight:700;margin-top:2px';
    menu.appendChild(presetsTitle);

    for (const p of MOV_PERIODS) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.textContent = p.label;
      btn.setAttribute('data-proto-mov-period', p.key);
      Object.assign(btn.style, {
        border: 'none',
        borderRadius: '10px',
        padding: '10px 12px',
        textAlign: 'left',
        fontFamily: 'inherit',
        fontSize: '14px',
        fontWeight: '700',
        cursor: 'pointer',
        width: '100%',
      });
      menu.appendChild(btn);
    }
    doc.body.appendChild(menu);
    return menu;
  };

  const placeMenu = (menu: HTMLElement, anchor: HTMLElement) => {
    const r = anchor.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, 260), window.innerWidth - 16);
    let left = r.left;
    if (left + width > window.innerWidth - 8) left = window.innerWidth - width - 8;
    menu.style.left = `${Math.max(8, left)}px`;
    menu.style.top = `${Math.min(r.bottom + 8, window.innerHeight - 160)}px`;
    menu.style.width = `${width}px`;
  };

  const isOpen = (menu: HTMLElement) => menu.getAttribute('data-open') === '1';

  const closeDateMenu = () => {
    const menu = doc.body.querySelector<HTMLElement>(`[${menuAttr}]`);
    if (!menu) return;
    menu.setAttribute('data-open', '0');
    menu.style.display = 'none';
  };

  const paintDateMenu = () => {
    const menu = getMenu();
    const st = (histRoot.__wkHistDateState || getState)();
    menu.querySelectorAll<HTMLButtonElement>('[data-proto-mov-period]').forEach((btn) => {
      const key = btn.getAttribute('data-proto-mov-period') as MovPeriodFilter;
      const on = st.period === key;
      btn.style.background = on ? '#2457c5' : '#ffffff';
      btn.style.color = on ? '#ffffff' : '#14306c';
      btn.style.boxShadow = on ? 'none' : 'inset 0 0 0 1px #93afeb';
    });
    const dayInput = menu.querySelector<HTMLInputElement>('input[data-proto-hist-date-input]');
    if (dayInput) {
      dayInput.value = st.day || (st.period === 'hoy' ? toLocalIsoDay(new Date()) : '');
    }
  };

  const openDateMenu = () => {
    const anchor = qShell() || qRow();
    if (!anchor) return;
    const menu = getMenu();
    histRoot.__wkHistIgnoreOutsideUntil = Date.now() + 450;
    placeMenu(menu, anchor);
    paintDateMenu();
    menu.setAttribute('data-open', '1');
    menu.style.display = 'flex';
  };

  const toggleDateMenu = () => {
    const menu = getMenu();
    if (isOpen(menu)) closeDateMenu();
    else openDateMenu();
  };

  const apply = (period: MovPeriodFilter, day: string | null) => {
    (histRoot.__wkHistDateApply || onApply)(period, day);
    closeDateMenu();
  };

  /**
   * Hit transparente en document.body (fixed), NO dentro del chip Figma.
   * React re-renderiza el artboard (avatar, etc.) y borra hijos inyectados
   * en 713:1665 / 713:2085 — por eso Pedidos fallaba tras el primer paint.
   */
  const placeHitOverShell = (hit: HTMLElement, shell: HTMLElement) => {
    const r = shell.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) {
      hit.style.display = 'none';
      return;
    }
    Object.assign(hit.style, {
      display: 'block',
      position: 'fixed',
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${Math.max(r.height, 44)}px`,
      margin: '0',
      padding: '0',
      border: 'none',
      background: 'transparent',
      cursor: 'pointer',
      zIndex: '2147483645',
      pointerEvents: 'auto',
    });
  };

  const ensureHitButton = () => {
    const dateShell = qShell();
    if (!dateShell) return null;
    dateShell.setAttribute(shellAttr, '1');
    dateShell.setAttribute('data-proto-hist-chrome', '1');
    dateShell.setAttribute('data-proto-mov-chrome', '1');
    dateShell.style.setProperty('position', 'relative', 'important');
    dateShell.style.setProperty('cursor', 'pointer', 'important');
    dateShell.style.setProperty('pointer-events', 'auto', 'important');
    dateShell.style.setProperty('overflow', 'visible', 'important');

    // Limpiar fakes dentro del chip (sin tocar el hit del body)
    dateShell
      .querySelectorAll<HTMLElement>('input:not([data-proto-hist-date-input]), textarea, select')
      .forEach((n) => {
        if (n.closest(`[${hitAttr}]`)) return;
        n.remove();
      });
    const label = qLabel();
    if (label) {
      label.querySelectorAll('input, textarea').forEach((n) => n.remove());
      label.removeAttribute('data-proto');
    }

    // Hits viejos dentro del shell (versión anterior) → fuera
    dateShell.querySelectorAll(`button[${hitAttr}]`).forEach((b) => b.remove());
    // Hits del otro kind / huérfanos en body
    doc.body.querySelectorAll(`button[${hitAttr}]`).forEach((b) => {
      if (b.getAttribute(hitAttr) !== kind) b.remove();
    });

    let hit = doc.body.querySelector<HTMLButtonElement>(`button[${hitAttr}="${kind}"]`);
    if (!hit) {
      hit = doc.createElement('button');
      hit.type = 'button';
      hit.setAttribute(hitAttr, kind);
      hit.setAttribute('data-proto-live-ui', '1');
      hit.setAttribute('aria-label', 'Elegir día del historial');
      hit.setAttribute('aria-haspopup', 'dialog');
      doc.body.appendChild(hit);
    }
    placeHitOverShell(hit, dateShell);
    // pointerdown: abrir antes de que un listener global de click/pointer cierre el panel
    hit.onpointerdown = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      histRoot.__wkHistIgnoreOutsideUntil = Date.now() + 450;
      toggleDateMenu();
    };
    hit.onclick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    return hit;
  };

  const paintDateLabel = () => {
    stripHistorialFakeFields(root);
    const st = (histRoot.__wkHistDateState || getState)();
    resetHistorialDateLabel(qLabel(), dateFilterLabel(st.period, st.day));
    const row = qRow();
    if (row) {
      row.setAttribute('data-proto-hist-chrome', '1');
      row.setAttribute('data-proto-mov-chrome', '1');
      row.style.setProperty('position', 'relative', 'important');
      row.style.setProperty('overflow', 'visible', 'important');
      row.style.setProperty('display', 'flex', 'important');
      row.style.setProperty('width', '100%', 'important');
    }
    ensureHitButton();
  };

  // Listeners globales: solo una vez por root (si ya hay y es el mismo kind, reusar)
  const needNewListeners = !histRoot.__wkHistDateAbort || prevKind !== kind;
  if (needNewListeners) {
    histRoot.__wkHistDateAbort?.abort();
    // Limpiar menú/hit del kind anterior al cambiar Movimientos ↔ Pedidos
    if (prevKind && prevKind !== kind) {
      const oldMenu =
        prevKind === 'pedidos' ? 'data-proto-ped-date-menu' : 'data-proto-mov-date-menu';
      doc.body.querySelectorAll(`[${oldMenu}], button[${hitAttr}="${prevKind}"]`).forEach((n) => {
        n.remove();
      });
    }
    const ac = new AbortController();
    histRoot.__wkHistDateAbort = ac;
    const { signal } = ac;

    doc.addEventListener(
      'pointerdown',
      (ev) => {
        const t = ev.target as HTMLElement | null;
        if (!t) return;
        if (Date.now() < (histRoot.__wkHistIgnoreOutsideUntil || 0)) return;
        // Re-leer kind actual: el listener puede haberse creado en un wire previo
        const kindNow = (root as HistDateRoot).__wkHistDateKind;
        const attrNow =
          kindNow === 'pedidos' ? 'data-proto-ped-date-menu' : 'data-proto-mov-date-menu';
        const menu = doc.body.querySelector<HTMLElement>(`[${attrNow}]`);
        if (!menu || !isOpen(menu)) return;

        if (t.closest(`[${hitAttr}]`)) return;
        if (menu.contains(t)) {
          const periodBtn = t.closest<HTMLElement>('[data-proto-mov-period]');
          if (periodBtn) {
            ev.preventDefault();
            ev.stopPropagation();
            const key = periodBtn.getAttribute('data-proto-mov-period') as MovPeriodFilter;
            const applyNow = (root as HistDateRoot).__wkHistDateApply;
            applyNow?.(key, key === 'hoy' ? toLocalIsoDay(new Date()) : null);
            menu.setAttribute('data-open', '0');
            menu.style.display = 'none';
            return;
          }
          if (t.closest('input[data-proto-hist-date-input]')) return;
          return;
        }
        menu.setAttribute('data-open', '0');
        menu.style.display = 'none';
      },
      { signal, capture: true },
    );

    doc.addEventListener(
      'change',
      (ev) => {
        const t = ev.target;
        if (!(t instanceof HTMLInputElement)) return;
        if (!t.hasAttribute('data-proto-hist-date-input')) return;
        if (!doc.body.contains(t)) return;
        if (!t.value) return;
        const applyNow = (root as HistDateRoot).__wkHistDateApply;
        applyNow?.('dia', t.value);
        const kindNow = (root as HistDateRoot).__wkHistDateKind;
        const attrNow =
          kindNow === 'pedidos' ? 'data-proto-ped-date-menu' : 'data-proto-mov-date-menu';
        const menu = doc.body.querySelector<HTMLElement>(`[${attrNow}]`);
        if (menu) {
          menu.setAttribute('data-open', '0');
          menu.style.display = 'none';
        }
      },
      { signal },
    );

    const syncHitAndMenuPos = () => {
      const kindNow = (root as HistDateRoot).__wkHistDateKind;
      if (!kindNow) return;
      const attrNow =
        kindNow === 'pedidos' ? 'data-proto-ped-date-menu' : 'data-proto-mov-date-menu';
      const shellSelNow =
        kindNow === 'pedidos' ? PED_DATE_SHELL_SEL : MOV_DATE_SHELL_SEL;
      const shell = root.querySelector<HTMLElement>(shellSelNow);
      const hitNow = doc.body.querySelector<HTMLButtonElement>(
        `button[${hitAttr}="${kindNow}"]`,
      );
      if (shell && hitNow) placeHitOverShell(hitNow, shell);
      const menu = doc.body.querySelector<HTMLElement>(`[${attrNow}]`);
      if (menu && shell && isOpen(menu)) placeMenu(menu, shell);
    };

    window.addEventListener('resize', syncHitAndMenuPos, { signal });
    // phone-scroll mueve el chip; el hit fixed debe seguirlo
    const scrollHost =
      root.querySelector<HTMLElement>('[data-proto-scroll]') ||
      root.closest('.phone-scroll') ||
      doc;
    scrollHost.addEventListener('scroll', syncHitAndMenuPos, {
      signal,
      capture: true,
      passive: true,
    } as AddEventListenerOptions);
    window.addEventListener('scroll', syncHitAndMenuPos, {
      signal,
      capture: true,
      passive: true,
    });
  }

  paintDateLabel();
  getMenu();
  // Reposicionar hit tras layout (sticky header / phone-scroll)
  requestAnimationFrame(() => {
    paintDateLabel();
    requestAnimationFrame(() => paintDateLabel());
  });
  return { paintDateLabel, paintDateMenu };
}

/** Repara hit button sin abortar listeners (para early-return / late chrome). */
function refreshHistorialDateHit(root: HTMLElement) {
  stripHistorialFakeFields(root);
  const hr = root as HistDateRoot;
  if (!hr.__wkHistDateApply || !hr.__wkHistDateKind) return;
  wireHistorialDatePicker({
    root,
    kind: hr.__wkHistDateKind,
    filterBtn: root.querySelector<HTMLElement>(
      hr.__wkHistDateKind === 'movimientos'
        ? '[data-figma-id="713:1671"]'
        : '[data-figma-id="713:2091"]',
    ),
    getState:
      hr.__wkHistDateState ||
      (() => ({ period: 'todo' as MovPeriodFilter, day: null })),
    onApply: hr.__wkHistDateApply,
  });
}

/** Historial movimientos: selector vivo + filtros arriba + detalle sincronizado. */
export function hydrateHistorialMovimientos(
  root: HTMLElement,
  navigate?: AjustesNav,
): void {
  cleanupHistorialLiveUi(root, 'movimientos');

  const section = root.querySelector<HTMLElement>('[data-figma-id="792:3163"]');
  const detailCard = root.querySelector<HTMLElement>('[data-figma-id="795:3140"]');
  const dateRow = root.querySelector<HTMLElement>('[data-figma-id="713:1664"]');
  if (!section || !detailCard || !dateRow) {
    root.removeAttribute('data-proto-mov-live');
    root.removeAttribute('data-proto-mov-hydrating');
    return;
  }

  root.querySelectorAll<HTMLElement>('[data-proto-mov-live-list]').forEach((p) => {
    if (!section.contains(p)) p.remove();
  });

  // Ya vivo o fetch en curso → no limpiar la card (eso titilaba «Sin movimiento…»).
  if (
    root.getAttribute('data-proto-mov-live') === '1' ||
    root.getAttribute('data-proto-mov-hydrating') === '1'
  ) {
    refreshHistorialDateHit(root);
    return;
  }

  const host = section;
  root.setAttribute('data-proto-mov-hydrating', '1');
  // Ocultar acciones hasta tener selección; no vaciar texto hasta el resultado del fetch.
  setHistorialDetailActionsVisible(root, 'mov', false);

  void (async () => {
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const rows = await api.fetchMovimientosStock(100);
      cacheMovRows(rows);
      // Originales (también ya revertidos) + entradas nuevas; sin filas de compensación.
      const usable = rows.filter((r) => !r.id_movimiento_origen).slice(0, 50);
      // Seguir aunque no haya filas: el date picker / búsqueda deben vivir igual

      const state = {
        query: '',
        kind: 'todos' as MovKindFilter,
        period: 'todo' as MovPeriodFilter,
        day: null as string | null,
        expanded: false,
        selectedId: getLiveMovement()?.id_movimiento ?? usable[0]?.id_movimiento ?? 0,
      };
      const COLLAPSED_COUNT = 4;
      const chipDefs: Array<{ key: MovKindFilter; label: string }> = [
        { key: 'todos', label: 'Todos' },
        { key: 'entrada', label: 'Entradas' },
        { key: 'salida', label: 'Salidas' },
      ];

      // --- Chips de tipo: subir junto a fecha / icono filtro ---
      const dateRow = root.querySelector<HTMLElement>('[data-figma-id="713:1664"]');
      const tabsRow = root.querySelector<HTMLElement>('[data-figma-id="713:1674"]');
      let filters = root.querySelector<HTMLElement>('[data-proto-mov-filters]');
      if (!filters) {
        filters = document.createElement('div');
        filters.setAttribute('data-proto-mov-filters', '1');
        filters.setAttribute('data-proto-live-ui', '1');
        Object.assign(filters.style, {
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
          width: '100%',
          boxSizing: 'border-box',
          padding: '0 0 2px',
          fontFamily: "'Manrope', system-ui, sans-serif",
        });
        if (dateRow?.parentElement) {
          dateRow.parentElement.insertBefore(filters, tabsRow || dateRow.nextSibling);
        } else if (dateRow) {
          dateRow.insertAdjacentElement('afterend', filters);
        }
      } else {
        filters.innerHTML = '';
      }

      const chipEls = new Map<MovKindFilter, HTMLButtonElement>();
      const paintChips = () => {
        chipEls.forEach((btn, key) => {
          const on = state.kind === key;
          btn.style.background = on ? '#2457c5' : '#ffffff';
          btn.style.color = on ? '#ffffff' : '#14306c';
          btn.style.boxShadow = on ? 'none' : 'inset 0 0 0 1px #93afeb';
        });
      };

      // --- Panel lista: solo dentro de la sección Movimientos (nunca en el scroll) ---
      const sectionNow =
        root.querySelector<HTMLElement>('[data-figma-id="792:3163"]') || host;
      const detailNow =
        root.querySelector<HTMLElement>('[data-figma-id="795:3140"]') ||
        sectionNow.querySelector<HTMLElement>('[data-figma-id="795:3140"]');
      if (!detailNow) {
        root.removeAttribute('data-proto-mov-live');
        root.removeAttribute('data-proto-mov-hydrating');
        return;
      }
      let panel = sectionNow.querySelector<HTMLElement>('[data-proto-mov-live-list]');
      if (!panel) {
        panel = document.createElement('div');
        panel.setAttribute('data-proto-mov-live-list', '1');
        panel.setAttribute('data-proto-live-ui', '1');
      } else {
        panel.innerHTML = '';
      }
      Object.assign(panel.style, {
        margin: '0 0 12px',
        padding: '14px',
        borderRadius: '16px',
        background: '#eff1f5',
        boxShadow: 'inset 0 0 0 1px #c5d2f0',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        fontFamily: "'Manrope', system-ui, sans-serif",
        position: 'relative',
        zIndex: '1',
        width: '100%',
        boxSizing: 'border-box',
        top: 'auto',
        left: 'auto',
        right: 'auto',
        bottom: 'auto',
      });
      const detailParent = detailNow.parentElement || sectionNow;
      if (panel.parentElement !== detailParent || panel.nextElementSibling !== detailNow) {
        detailParent.insertBefore(panel, detailNow);
      }

      const head = document.createElement('div');
      head.style.cssText = 'display:flex;flex-direction:column;gap:4px';
      const title = document.createElement('strong');
      title.textContent = '1 - Elige un movimiento';
      title.style.cssText = 'font-size:15px;color:#14306c;font-weight:800';
      const hint = document.createElement('span');
      hint.textContent =
        'Usa búsqueda, fechas y filtros de arriba. Abajo: detalle + Modificar / Eliminar.';
      hint.style.cssText = 'font-size:12px;color:#5c6270;line-height:1.35;font-weight:600';
      head.append(title, hint);
      panel.appendChild(head);

      const listHost = document.createElement('div');
      listHost.setAttribute('data-proto-mov-list-host', '1');
      Object.assign(listHost.style, {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        maxHeight: '220px',
        overflowY: 'auto',
        paddingRight: '2px',
        WebkitOverflowScrolling: 'touch',
      });
      panel.appendChild(listHost);

      const foot = document.createElement('div');
      foot.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap';
      const countEl = document.createElement('span');
      countEl.style.cssText = 'font-size:12px;color:#5c6270;font-weight:600';
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      Object.assign(moreBtn.style, {
        border: 'none',
        background: 'transparent',
        color: '#2457c5',
        fontFamily: 'inherit',
        fontSize: '13px',
        fontWeight: '800',
        cursor: 'pointer',
        padding: '4px 0',
      });
      moreBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.expanded = !state.expanded;
        renderList();
      });
      foot.append(countEl, moreBtn);
      panel.appendChild(foot);

      const detailHint = document.createElement('div');
      detailHint.textContent = '2 - Detalle y acciones ↓';
      detailHint.style.cssText =
        'font-size:13px;font-weight:800;color:#14306c;padding-top:2px;border-top:1px dashed #c5d2f0';
      panel.appendChild(detailHint);

      const filtered = () => {
        const q = state.query.trim().toLowerCase();
        return usable.filter((m) => {
          if (!movMatchesDateFilter(m.creado_en, state.period, state.day)) return false;
          const k = movKind(m.tipo);
          if (state.kind === 'entrada' && k !== 'entrada') return false;
          if (state.kind === 'salida' && k !== 'salida') return false;
          if (!q) return true;
          const hay =
            `${m.tipo} ${m.insumo} ${m.cantidad} ${m.unidad} MOV-${m.id_movimiento} ${m.nota || ''}`.toLowerCase();
          return hay.includes(q);
        });
      };

      const selectMovement = (m: MovimientoStockRow) => {
        state.selectedId = m.id_movimiento;
        setLiveMovement(movementFromApiRow(m));
        syncHistorialDetalleCard(root, m, rows);
        listHost.querySelectorAll<HTMLElement>('[data-proto-mov-row]').forEach((el) => {
          const on = el.getAttribute('data-proto-mov-id') === String(m.id_movimiento);
          el.style.boxShadow = on ? 'inset 0 0 0 2px #2457c5' : 'none';
          el.style.background = on ? '#eef3ff' : '#fff';
        });
      };

      const openMovAjustes = async () => {
        const { showAuthToast } = await import('@/shared/auth/uiToast');
        const live = getLiveMovement();
        if (!live) {
          showAuthToast('Elige un movimiento de la lista para ver sus ajustes.', 'err');
          return;
        }
        const original =
          rows.find((r) => r.id_movimiento === live.id_movimiento) ||
          readMovCache().find((r) => r.id_movimiento === live.id_movimiento);
        if (!original) {
          showAuthToast('No se encontró el movimiento seleccionado.', 'err');
          return;
        }
        const pool = rows.length ? rows : readMovCache();
        const detail = buildMovAjusteDetail(original, pool);
        if (!detail) {
          showAuthToast('Este movimiento no tiene ajustes registrados.', 'ok');
          return;
        }
        setAjusteDetail(detail);
        if (navigate) navigate('ajuste-mov-184');
        else window.location.hash = '#/ajuste-mov-184';
      };
      wireAjustesOpen(root, 'mov', navigate, openMovAjustes);

      const renderList = () => {
        const all = filtered();
        const stillSelected = all.find((m) => m.id_movimiento === state.selectedId);
        if (!all.length) {
          state.selectedId = 0;
          clearHistorialDetalleCard(root);
        } else if (!stillSelected) {
          // La selección quedó fuera del filtro → pasar al primero visible
          selectMovement(all[0]);
        } else {
          syncHistorialDetalleCard(root, stillSelected, rows);
          setHistorialDetailActionsVisible(root, 'mov', true);
        }

        const shown =
          state.expanded || all.length <= COLLAPSED_COUNT
            ? all
            : all.slice(0, COLLAPSED_COUNT);
        listHost.innerHTML = '';
        if (!shown.length) {
          const empty = document.createElement('div');
          empty.textContent = 'Sin movimientos con esos filtros.';
          empty.style.cssText =
            'padding:12px;border-radius:12px;background:#fff;color:#5c6270;font-size:13px;font-weight:600';
          listHost.appendChild(empty);
        }
        for (const m of shown) {
          const row = document.createElement('button');
          row.type = 'button';
          row.setAttribute('data-proto-mov-row', '1');
          row.setAttribute('data-proto-mov-id', String(m.id_movimiento));
          const on = m.id_movimiento === state.selectedId;
          Object.assign(row.style, {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '2px',
            width: '100%',
            border: '1px solid #93afeb',
            borderRadius: '12px',
            padding: '10px 12px',
            background: on ? '#eef3ff' : '#fff',
            boxShadow: on ? 'inset 0 0 0 2px #2457c5' : 'none',
            cursor: 'pointer',
            textAlign: 'left',
            flexShrink: '0',
          });
          const strong = document.createElement('strong');
          strong.textContent = `${formatMovQty(m)} - ${m.insumo}`;
          strong.style.cssText = 'font-size:14px;color:#111827';
          const small = document.createElement('small');
          const when = formatMovWhen(m.creado_en);
          const ajusteN = findMovAjustes(rows, m.id_movimiento).length;
          const tag = m.ya_revertido
            ? ' - con ajuste'
            : ajusteN
              ? ` - ${ajusteN} ajuste${ajusteN === 1 ? '' : 's'}`
              : '';
          small.textContent = `${String(m.tipo).replace(/_/g, ' ')}${when ? ` - ${when}` : ''} - MOV-${m.id_movimiento}${tag}`;
          small.style.cssText = 'font-size:12px;color:#5c6270';
          row.append(strong, small);
          row.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            selectMovement(m);
          });
          listHost.appendChild(row);
        }

        countEl.textContent = `${all.length} resultado${all.length === 1 ? '' : 's'} - ${dateFilterLabel(state.period, state.day)}`;
        if (all.length > COLLAPSED_COUNT) {
          moreBtn.style.display = '';
          moreBtn.textContent = state.expanded
            ? 'Mostrar menos'
            : `Ver todos (${all.length})`;
        } else {
          moreBtn.style.display = 'none';
        }
      };

      const setKind = (kind: MovKindFilter) => {
        state.kind = kind;
        state.expanded = false;
        paintChips();
        renderList();
      };

      let paintDateLabel = () => {};
      let paintDateMenu = () => {};
      const applyDateFilter = (period: MovPeriodFilter, day: string | null = null) => {
        state.period = period;
        state.day = period === 'dia' ? day : null;
        state.expanded = false;
        paintDateLabel();
        paintDateMenu();
        renderList();
      };

      for (const def of chipDefs) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = def.label;
        btn.setAttribute('data-proto-mov-kind', def.key);
        Object.assign(btn.style, {
          border: 'none',
          borderRadius: '999px',
          padding: '6px 12px',
          fontFamily: 'inherit',
          fontSize: '12px',
          fontWeight: '700',
          cursor: 'pointer',
        });
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          setKind(def.key);
        });
        chipEls.set(def.key, btn);
        filters.appendChild(btn);
      }
      paintChips();

      // --- Fecha: panel fixed (día + atajos) ---
      root.querySelectorAll('[data-proto-mov-period-menu]').forEach((n) => n.remove());
      stripHistorialFakeFields(root);
      const movDate = wireHistorialDatePicker({
        root,
        kind: 'movimientos',
        filterBtn: root.querySelector<HTMLElement>('[data-figma-id="713:1671"]'),
        getState: () => ({ period: state.period, day: state.day }),
        onApply: applyDateFilter,
      });
      paintDateLabel = movDate.paintDateLabel;
      paintDateMenu = movDate.paintDateMenu;

      // --- Búsqueda del shell Figma ---
      const searchShell = root.querySelector<HTMLElement>('[data-figma-id="713:1663"]');
      const searchSpan = root.querySelector<HTMLElement>('[data-figma-id="404:2140"]');
      if (searchShell && searchShell.getAttribute('data-proto-mov-search') !== '1') {
        searchShell.setAttribute('data-proto-mov-search', '1');
        const input = document.createElement('input');
        input.type = 'search';
        input.placeholder = 'Buscar producto, tipo o MOV-…';
        input.setAttribute('data-proto-live-ui', '1');
        input.setAttribute('aria-label', 'Buscar en historial de movimientos');
        Object.assign(input.style, {
          flex: '1 1 0',
          minWidth: '0',
          border: 'none',
          outline: 'none',
          background: 'transparent',
          fontFamily: "'Manrope', system-ui, sans-serif",
          fontSize: '16px',
          fontWeight: '700',
          color: '#111827',
          lineHeight: '23px',
        });
        if (searchSpan) searchSpan.style.display = 'none';
        searchShell.appendChild(input);
        input.addEventListener('input', () => {
          state.query = input.value;
          state.expanded = false;
          renderList();
        });
      } else {
        const existing = searchShell?.querySelector<HTMLInputElement>('input[type="search"]');
        if (existing) {
          existing.oninput = () => {
            state.query = existing.value;
            state.expanded = false;
            renderList();
          };
        }
      }

      renderList();

      const initial =
        filtered().find((m) => m.id_movimiento === state.selectedId) || filtered()[0];
      if (initial) selectMovement(initial);
      else clearHistorialDetalleCard(root);

      root.setAttribute('data-proto-mov-live', '1');
      root.removeAttribute('data-proto-mov-hydrating');

      root.querySelectorAll<HTMLElement>('[data-proto-action]').forEach((el) => {
        const a = (el.getAttribute('data-proto-action') || '').toLowerCase();
        if (a !== 'modificar' && a !== 'eliminar') return;
        if (el.getAttribute('data-proto-mov-sel-wired') === '1') return;
        el.setAttribute('data-proto-mov-sel-wired', '1');
        el.addEventListener(
          'click',
          (ev) => {
            if (!getLiveMovement()) {
              ev.preventDefault();
              ev.stopPropagation();
            }
          },
          true,
        );
      });
    } catch {
      root.removeAttribute('data-proto-mov-live');
      root.removeAttribute('data-proto-mov-hydrating');
      clearHistorialDetalleCard(root);
    }
  })();
}

type PedKindFilter = 'todos' | 'por_cobrar' | 'local' | 'domicilio';

function pedPlace(p: { lugar?: string | null; numero_mesa?: string | null }): 'local' | 'domicilio' | 'otro' {
  const lugar = String(p.lugar || '').toLowerCase();
  if (lugar.includes('domicilio') || lugar.includes('delivery')) return 'domicilio';
  if (lugar.includes('local') || lugar.includes('mesa') || p.numero_mesa) return 'local';
  if (p.numero_mesa) return 'local';
  return 'otro';
}

function formatPedEstado(estado: string): string {
  return String(estado || '').replace(/_/g, ' ');
}

/** Acorta IDs tipo WK-LOC-… para que quepan en la card. */
function formatPedNumeroCompact(numero: string): string {
  const n = String(numero || '').trim();
  if (n.length <= 28) return n;
  // WK-LOC-20261205-204255-8537147FEF → WK-LOC-…8537147FEF
  const parts = n.split('-');
  if (parts.length >= 3) {
    const tail = parts[parts.length - 1];
    return `${parts.slice(0, 2).join('-')}-…${tail.slice(-8)}`;
  }
  return `${n.slice(0, 12)}…${n.slice(-8)}`;
}

/** Evita que líneas de detalle se salgan del borde de la card. */
function fitHistorialDetailText(
  card: HTMLElement | null,
  els: Array<HTMLElement | null | undefined>,
) {
  if (card) {
    card.style.setProperty('overflow', 'hidden', 'important');
    card.style.setProperty('min-width', '0', 'important');
  }
  for (const el of els) {
    if (!el) continue;
    Object.assign(el.style, {
      maxWidth: '100%',
      minWidth: '0',
      overflowWrap: 'anywhere',
      wordBreak: 'break-word',
      whiteSpace: 'normal',
      overflow: 'hidden',
      boxSizing: 'border-box',
    });
  }
}

function clearHistorialPedidoCard(root: HTMLElement) {
  try {
    sessionStorage.removeItem('wk_corr_pedido_id');
  } catch {
    /* ignore */
  }
  const card = root.querySelector<HTMLElement>('[data-figma-id="795:3174"]');
  const title = root.querySelector<HTMLElement>('[data-figma-id="713:1174"]');
  const total = root.querySelector<HTMLElement>('[data-figma-id="713:1175"]');
  const line1 = root.querySelector<HTMLElement>('[data-figma-id="713:1176"]');
  const line2 = root.querySelector<HTMLElement>('[data-figma-id="713:1177"]');
  if (title) title.textContent = 'Sin pedido seleccionado';
  if (total) total.textContent = '—';
  if (line1) line1.textContent = 'Ajusta búsqueda, fechas o filtros arriba.';
  if (line2) line2.textContent = '';
  const badge = card?.querySelector<HTMLElement>('[data-proto-ped-detail-badge]');
  if (badge) badge.textContent = 'Ningún pedido en esta vista';
  setHistorialDetailActionsVisible(root, 'ped', false);
  setAjustesCountLabel(root, 'ped', 0);
}

function syncHistorialPedidoCard(
  root: HTMLElement,
  p: {
    numero_pedido: string;
    total: number;
    fecha: string;
    estado: string;
    cliente_nombre: string;
    lugar?: string | null;
    numero_mesa?: string | null;
  },
  corrCount = 0,
) {
  const card = root.querySelector<HTMLElement>('[data-figma-id="795:3174"]');
  const title = root.querySelector<HTMLElement>('[data-figma-id="713:1174"]');
  const total = root.querySelector<HTMLElement>('[data-figma-id="713:1175"]');
  const line1 = root.querySelector<HTMLElement>('[data-figma-id="713:1176"]');
  const line2 = root.querySelector<HTMLElement>('[data-figma-id="713:1177"]');

  if (title) title.textContent = 'Pedido seleccionado';
  if (total) total.textContent = `$ ${Math.round(p.total).toLocaleString('es-CO')}`;
  const when = (() => {
    try {
      return new Date(p.fecha).toLocaleString('es-CO', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return p.fecha;
    }
  })();
  if (line1) {
    line1.textContent = `${formatPedNumeroCompact(p.numero_pedido)} - ${when}`;
    line1.setAttribute('title', `${p.numero_pedido} - ${when}`);
  }
  const place =
    p.numero_mesa
      ? `Mesa ${p.numero_mesa}`
      : p.lugar || formatPedEstado(p.estado);
  if (line2) line2.textContent = `${p.cliente_nombre} - ${place}`;
  fitHistorialDetailText(card, [line1, line2, title]);

  if (card && card.getAttribute('data-proto-ped-detail-marked') !== '1') {
    card.setAttribute('data-proto-ped-detail-marked', '1');
    const badge = document.createElement('div');
    badge.setAttribute('data-proto-live-ui', '1');
    badge.setAttribute('data-proto-ped-detail-badge', '1');
    badge.textContent = 'Detalle del pedido elegido arriba';
    Object.assign(badge.style, {
      order: '-1',
      alignSelf: 'flex-start',
      marginBottom: '4px',
      padding: '4px 10px',
      borderRadius: '999px',
      background: '#dde5f9',
      color: '#14306c',
      fontFamily: "'Manrope', system-ui, sans-serif",
      fontSize: '12px',
      fontWeight: '700',
    });
    card.style.setProperty('display', 'flex', 'important');
    card.style.setProperty('flex-direction', 'column', 'important');
    card.insertBefore(badge, card.firstChild);
  } else {
    const badge = card?.querySelector<HTMLElement>('[data-proto-ped-detail-badge]');
    if (badge) badge.textContent = 'Detalle del pedido elegido arriba';
  }
  setHistorialDetailActionsVisible(root, 'ped', true);
  setAjustesCountLabel(root, 'ped', corrCount);
}

/** Quita UI viva de historial al cambiar de pantalla / pestaña. */
export function cleanupHistorialLiveUi(
  root: HTMLElement,
  keep?: 'movimientos' | 'pedidos' | null,
) {
  const kill = (sel: string) => {
    root.querySelectorAll(sel).forEach((n) => n.remove());
  };
  const abortDatePicker = () => {
    const hr = root as HistDateRoot;
    hr.__wkHistDateAbort?.abort();
    delete hr.__wkHistDateAbort;
    delete hr.__wkHistDateApply;
    delete hr.__wkHistDateState;
    delete hr.__wkHistDateKind;
    delete hr.__wkHistIgnoreOutsideUntil;
    root.ownerDocument
      .querySelectorAll(
        '[data-proto-mov-date-menu], [data-proto-ped-date-menu], [data-proto-hist-date-hit]',
      )
      .forEach((n) => n.remove());
  };

  /**
   * Abortar solo al salir del historial (keep null) o al cambiar de pestaña
   * (kind actual ≠ keep). Rehidrataciones del mismo kind NO abortan — eso
   * mataba el panel de Pedidos en late-chrome.
   */
  const hr = root as HistDateRoot;
  if (keep == null) {
    abortDatePicker();
  } else if (hr.__wkHistDateKind && hr.__wkHistDateKind !== keep) {
    abortDatePicker();
  }

  if (keep !== 'movimientos') {
    kill(
      '[data-proto-mov-live-list], [data-proto-mov-filters], [data-proto-mov-date-menu], [data-proto-mov-period-menu]',
    );
    root.removeAttribute('data-proto-mov-live');
    root.removeAttribute('data-proto-mov-hydrating');
    root
      .querySelectorAll(
        '[data-proto-mov-search], [data-proto-mov-date], [data-proto-mov-filter-btn], [data-proto-hist-date-wired], [data-proto-mov-chrome], [data-proto-hist-chrome]',
      )
      .forEach((el) => {
        // No tocar chrome de Pedidos si estamos quedándonos en pedidos
        if (
          keep === 'pedidos' &&
          (el.hasAttribute('data-proto-ped-date') ||
            el.getAttribute('data-figma-id') === '713:2084' ||
            el.getAttribute('data-figma-id') === '713:2085')
        ) {
          return;
        }
        el.removeAttribute('data-proto-mov-search');
        el.removeAttribute('data-proto-mov-date');
        el.removeAttribute('data-proto-mov-filter-btn');
        el.removeAttribute('data-proto-hist-date-wired');
        el.removeAttribute('data-proto-mov-chrome');
        el.removeAttribute('data-proto-hist-chrome');
      });
    // Hits/menus de movimientos en body al pasar a pedidos
    if (keep === 'pedidos') {
      root.ownerDocument
        .querySelectorAll(
          '[data-proto-mov-date-menu], button[data-proto-hist-date-hit="movimientos"]',
        )
        .forEach((n) => n.remove());
    }
  }
  if (keep !== 'pedidos') {
    kill(
      '[data-proto-ped-live-list], [data-proto-ped-filters], [data-proto-ped-date-menu]',
    );
    root.removeAttribute('data-proto-ped-live');
    root.removeAttribute('data-proto-ped-hydrating');
    root
      .querySelectorAll(
        '[data-proto-ped-search], [data-proto-ped-date], [data-proto-hist-chrome]',
      )
      .forEach((el) => {
        if (
          keep === 'movimientos' &&
          (el.hasAttribute('data-proto-mov-date') ||
            el.getAttribute('data-figma-id') === '713:1664' ||
            el.getAttribute('data-figma-id') === '713:1665')
        ) {
          return;
        }
        el.removeAttribute('data-proto-ped-search');
        el.removeAttribute('data-proto-ped-date');
        if (!el.hasAttribute('data-proto-mov-date')) {
          el.removeAttribute('data-proto-hist-chrome');
        }
      });
    if (keep === 'movimientos') {
      root.ownerDocument
        .querySelectorAll(
          '[data-proto-ped-date-menu], button[data-proto-hist-date-hit="pedidos"]',
        )
        .forEach((n) => n.remove());
    }
  }
}

function ensurePedidosAnchors(root: HTMLElement): {
  section: HTMLElement;
  detailCard: HTMLElement;
  dateRow: HTMLElement;
} | null {
  const section = root.querySelector<HTMLElement>('[data-figma-id="792:3253"]');
  const detailCard = root.querySelector<HTMLElement>('[data-figma-id="795:3174"]');
  const dateRow = root.querySelector<HTMLElement>('[data-figma-id="713:2084"]');
  if (!section || !detailCard || !dateRow) return null;
  return { section, detailCard, dateRow };
}

/** Historial pedidos: selector vivo + filtros (como movimientos). */
export function hydrateHistorialPedidos(
  root: HTMLElement,
  navigate?: AjustesNav,
): void {
  // Al entrar a Pedidos, tirar basura de Movimientos (y huérfanos en el scroll).
  cleanupHistorialLiveUi(root, 'pedidos');

  const anchors = ensurePedidosAnchors(root);
  if (!anchors) {
    // Figma lazy: no marcar listo; syncLateChrome / retries lo vuelven a intentar.
    root.removeAttribute('data-proto-ped-live');
    root.removeAttribute('data-proto-ped-hydrating');
    return;
  }
  const { section, detailCard, dateRow } = anchors;

  // Eliminar paneles huérfanos fuera de la sección Pedidos (causa del overlap al cambiar tab).
  root.querySelectorAll<HTMLElement>('[data-proto-ped-live-list]').forEach((p) => {
    if (!section.contains(p)) p.remove();
  });
  root.querySelectorAll<HTMLElement>('[data-proto-ped-filters]').forEach((p) => {
    if (!dateRow.parentElement?.contains(p)) p.remove();
  });

  // Ya vivo o fetch en curso → no limpiar «Sin pedido…» (titileo por syncLateChrome).
  if (
    root.getAttribute('data-proto-ped-live') === '1' ||
    root.getAttribute('data-proto-ped-hydrating') === '1'
  ) {
    refreshHistorialDateHit(root);
    return;
  }

  root.setAttribute('data-proto-ped-hydrating', '1');
  setHistorialDetailActionsVisible(root, 'ped', false);

  // Header sticky para que la lista no lo tape al scrollear
  const topChrome = root.querySelector<HTMLElement>('[data-figma-id="713:2081"]');
  if (topChrome) {
    topChrome.style.setProperty('position', 'sticky', 'important');
    topChrome.style.setProperty('top', '0', 'important');
    topChrome.style.setProperty('z-index', '40', 'important');
    topChrome.style.setProperty('background', 'rgba(255,255,255,0.96)', 'important');
  }

  // Estado + date picker YA (sync): no depender del fetch ni de que la API falle
  const state = {
    query: '',
    kind: 'todos' as PedKindFilter,
    period: 'todo' as MovPeriodFilter,
    day: null as string | null,
    expanded: false,
    selectedId: 0,
    renderList: () => {},
  };
  let paintDateLabel = () => {};
  let paintDateMenu = () => {};
  const applyDateFilter = (period: MovPeriodFilter, day: string | null = null) => {
    state.period = period;
    state.day = period === 'dia' ? day : null;
    state.expanded = false;
    paintDateLabel();
    paintDateMenu();
    state.renderList();
  };
  stripHistorialFakeFields(root);
  {
    const pedDate = wireHistorialDatePicker({
      root,
      kind: 'pedidos',
      filterBtn: root.querySelector<HTMLElement>('[data-figma-id="713:2091"]'),
      getState: () => ({ period: state.period, day: state.day }),
      onApply: applyDateFilter,
    });
    paintDateLabel = pedDate.paintDateLabel;
    paintDateMenu = pedDate.paintDateMenu;
  }

  void (async () => {
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const [pedidos, allCorrs] = await Promise.all([
        api.fetchPedidosAdmin('mes'),
        api.fetchCorrecciones().catch(() => [] as import('@/shared/api/adminOpsApi').CorreccionRow[]),
      ]);
      const usable = pedidos.slice(0, 40);
      const corrsFor = (numero: string) =>
        allCorrs.filter((c) => c.numero_pedido === numero);
      // Revalidar anclas por si el artboard se remonta durante el fetch
      const liveAnchors = ensurePedidosAnchors(root);
      if (!liveAnchors) {
        root.removeAttribute('data-proto-ped-live');
        root.removeAttribute('data-proto-ped-hydrating');
        return;
      }
      const sectionNow = liveAnchors.section;
      const detailCardNow = liveAnchors.detailCard;
      const dateRowNow = liveAnchors.dateRow;
      const tabsRow = root.querySelector<HTMLElement>('[data-figma-id="713:2094"]');

      state.selectedId = usable[0]?.id_pedido ?? 0;
      const COLLAPSED_COUNT = 4;
      const chipDefs: Array<{ key: PedKindFilter; label: string }> = [
        { key: 'todos', label: 'Todos' },
        { key: 'por_cobrar', label: 'Por cobrar' },
        { key: 'local', label: 'Local' },
        { key: 'domicilio', label: 'Domicilio' },
      ];

      // Chips arriba, junto a fecha (no dentro de la lista)
      let filters = root.querySelector<HTMLElement>('[data-proto-ped-filters]');
      if (!filters) {
        filters = document.createElement('div');
        filters.setAttribute('data-proto-ped-filters', '1');
        filters.setAttribute('data-proto-live-ui', '1');
        Object.assign(filters.style, {
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
          width: '100%',
          boxSizing: 'border-box',
          padding: '0 0 2px',
          fontFamily: "'Manrope', system-ui, sans-serif",
        });
        if (dateRowNow.parentElement) {
          dateRowNow.parentElement.insertBefore(
            filters,
            tabsRow || dateRowNow.nextSibling,
          );
        } else {
          dateRowNow.insertAdjacentElement('afterend', filters);
        }
      } else {
        filters.innerHTML = '';
        if (dateRowNow.parentElement && !dateRowNow.parentElement.contains(filters)) {
          dateRowNow.parentElement.insertBefore(
            filters,
            tabsRow || dateRowNow.nextSibling,
          );
        }
      }

      const chipEls = new Map<PedKindFilter, HTMLButtonElement>();
      const paintChips = () => {
        chipEls.forEach((btn, key) => {
          const on = state.kind === key;
          btn.style.background = on ? '#2457c5' : '#ffffff';
          btn.style.color = on ? '#ffffff' : '#14306c';
          btn.style.boxShadow = on ? 'none' : 'inset 0 0 0 1px #93afeb';
        });
      };
      // Re-asegurar date hit tras posible remount del artboard
      paintDateLabel();

      // Panel lista: SOLO dentro de 792:3253, antes de la card detalle (nunca en el scroll).
      let panel = sectionNow.querySelector<HTMLElement>('[data-proto-ped-live-list]');
      if (!panel) {
        panel = document.createElement('div');
        panel.setAttribute('data-proto-ped-live-list', '1');
        panel.setAttribute('data-proto-live-ui', '1');
      } else {
        panel.innerHTML = '';
      }
      Object.assign(panel.style, {
        margin: '0 0 12px',
        padding: '14px',
        borderRadius: '16px',
        background: '#eff1f5',
        boxShadow: 'inset 0 0 0 1px #c5d2f0',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        fontFamily: "'Manrope', system-ui, sans-serif",
        position: 'relative',
        zIndex: '1',
        width: '100%',
        boxSizing: 'border-box',
        top: 'auto',
        left: 'auto',
        right: 'auto',
        bottom: 'auto',
      });
      const detailParent = detailCardNow.parentElement || sectionNow;
      if (panel.parentElement !== detailParent || panel.nextElementSibling !== detailCardNow) {
        detailParent.insertBefore(panel, detailCardNow);
      }

      const head = document.createElement('div');
      head.style.cssText = 'display:flex;flex-direction:column;gap:4px';
      const title = document.createElement('strong');
      title.textContent = '1 - Elige un pedido';
      title.style.cssText = 'font-size:15px;color:#14306c;font-weight:800';
      const hint = document.createElement('span');
      hint.textContent =
        'Usa búsqueda, fechas y filtros de arriba. Abajo: detalle + Modificar / Eliminar.';
      hint.style.cssText = 'font-size:12px;color:#5c6270;line-height:1.35;font-weight:600';
      head.append(title, hint);
      panel.appendChild(head);

      const listHost = document.createElement('div');
      listHost.setAttribute('data-proto-ped-list-host', '1');
      Object.assign(listHost.style, {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        maxHeight: '220px',
        overflowY: 'auto',
        paddingRight: '2px',
        WebkitOverflowScrolling: 'touch',
      });
      panel.appendChild(listHost);

      const foot = document.createElement('div');
      foot.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap';
      const countEl = document.createElement('span');
      countEl.style.cssText = 'font-size:12px;color:#5c6270;font-weight:600';
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      Object.assign(moreBtn.style, {
        border: 'none',
        background: 'transparent',
        color: '#2457c5',
        fontFamily: 'inherit',
        fontSize: '13px',
        fontWeight: '800',
        cursor: 'pointer',
        padding: '4px 0',
      });
      moreBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.expanded = !state.expanded;
        renderList();
      });
      foot.append(countEl, moreBtn);
      panel.appendChild(foot);

      const detailHint = document.createElement('div');
      detailHint.textContent = '2 - Detalle y acciones ↓';
      detailHint.style.cssText =
        'font-size:13px;font-weight:800;color:#14306c;padding-top:2px;border-top:1px dashed #c5d2f0';
      panel.appendChild(detailHint);

      const filtered = () => {
        const q = state.query.trim().toLowerCase();
        return usable.filter((p) => {
          if (!movMatchesDateFilter(p.fecha, state.period, state.day)) return false;
          const place = pedPlace(p);
          const est = String(p.estado || '').toLowerCase();
          if (state.kind === 'por_cobrar' && !est.includes('por_cobrar') && !est.includes('cobrar')) {
            return false;
          }
          if (state.kind === 'local' && place !== 'local') return false;
          if (state.kind === 'domicilio' && place !== 'domicilio') return false;
          if (!q) return true;
          const hay =
            `${p.numero_pedido} ${p.estado} ${p.cliente_nombre} ${p.lugar || ''} ${p.numero_mesa || ''} ${p.total}`.toLowerCase();
          return hay.includes(q);
        });
      };

      const selectPedido = (p: (typeof usable)[number]) => {
        state.selectedId = p.id_pedido;
        api.setCorrPedidoId(p.id_pedido);
        const mine = corrsFor(p.numero_pedido);
        cachePedCorrs(p.numero_pedido, mine);
        // Contar eventos de ajuste (mismo timestamp = un ajuste)
        const batches = new Set(mine.map((c) => c.creado_en));
        syncHistorialPedidoCard(root, p, batches.size || mine.length);
        listHost.querySelectorAll<HTMLElement>('[data-proto-ped-row]').forEach((el) => {
          const on = el.getAttribute('data-proto-ped-id') === String(p.id_pedido);
          el.style.boxShadow = on ? 'inset 0 0 0 2px #2457c5' : 'none';
          el.style.background = on ? '#eef3ff' : '#fff';
        });
      };

      const openPedAjustes = async () => {
        const { showAuthToast } = await import('@/shared/auth/uiToast');
        const id = api.getCorrPedidoId();
        const p = usable.find((x) => x.id_pedido === id) || usable.find((x) => x.id_pedido === state.selectedId);
        if (!p) {
          showAuthToast('Elige un pedido de la lista para ver sus ajustes.', 'err');
          return;
        }
        const mine = corrsFor(p.numero_pedido);
        if (!mine.length) {
          showAuthToast('Este pedido no tiene ajustes registrados.', 'ok');
          return;
        }
        const detail = buildPedAjusteDetail(p, mine);
        if (!detail) {
          showAuthToast('Este pedido no tiene ajustes registrados.', 'ok');
          return;
        }
        setAjusteDetail(detail);
        if (navigate) navigate('ajuste-ped-1048');
        else window.location.hash = '#/ajuste-ped-1048';
      };
      wireAjustesOpen(root, 'ped', navigate, openPedAjustes);

      const renderList = () => {
        const all = filtered();
        const stillSelected = all.find((p) => p.id_pedido === state.selectedId);
        if (!all.length) {
          state.selectedId = 0;
          clearHistorialPedidoCard(root);
        } else if (!stillSelected) {
          selectPedido(all[0]);
        } else {
          const mine = corrsFor(stillSelected.numero_pedido);
          const batches = new Set(mine.map((c) => c.creado_en));
          syncHistorialPedidoCard(root, stillSelected, batches.size || mine.length);
          setHistorialDetailActionsVisible(root, 'ped', true);
        }

        const shown =
          state.expanded || all.length <= COLLAPSED_COUNT
            ? all
            : all.slice(0, COLLAPSED_COUNT);
        listHost.innerHTML = '';
        if (!shown.length) {
          const empty = document.createElement('div');
          empty.textContent = 'Sin pedidos con esos filtros.';
          empty.style.cssText =
            'padding:12px;border-radius:12px;background:#fff;color:#5c6270;font-size:13px;font-weight:600';
          listHost.appendChild(empty);
        }
        for (const p of shown) {
          const row = document.createElement('button');
          row.type = 'button';
          row.setAttribute('data-proto-ped-row', '1');
          row.setAttribute('data-proto-ped-id', String(p.id_pedido));
          const on = p.id_pedido === state.selectedId;
          Object.assign(row.style, {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: '2px',
            width: '100%',
            border: '1px solid #93afeb',
            borderRadius: '12px',
            padding: '10px 12px',
            background: on ? '#eef3ff' : '#fff',
            boxShadow: on ? 'inset 0 0 0 2px #2457c5' : 'none',
            cursor: 'pointer',
            textAlign: 'left',
            flexShrink: '0',
          });
          const strong = document.createElement('strong');
          strong.textContent = `${p.numero_pedido} - ${formatPedEstado(p.estado)}`;
          strong.style.cssText = 'font-size:14px;color:#111827';
          const small = document.createElement('small');
          const place = p.numero_mesa ? `Mesa ${p.numero_mesa}` : p.lugar || '—';
          small.textContent = `${p.cliente_nombre} - ${place} - $${Math.round(p.total).toLocaleString('es-CO')}`;
          small.style.cssText = 'font-size:12px;color:#5c6270';
          row.append(strong, small);
          row.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            selectPedido(p);
          });
          listHost.appendChild(row);
        }
        countEl.textContent = `${all.length} resultado${all.length === 1 ? '' : 's'} - ${dateFilterLabel(state.period, state.day)}`;
        if (all.length > COLLAPSED_COUNT) {
          moreBtn.style.display = '';
          moreBtn.textContent = state.expanded
            ? 'Mostrar menos'
            : `Ver todos (${all.length})`;
        } else {
          moreBtn.style.display = 'none';
        }
      };

      const setKind = (kind: PedKindFilter) => {
        state.kind = kind;
        state.expanded = false;
        paintChips();
        renderList();
      };

      for (const def of chipDefs) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = def.label;
        Object.assign(btn.style, {
          border: 'none',
          borderRadius: '999px',
          padding: '6px 12px',
          fontFamily: 'inherit',
          fontSize: '12px',
          fontWeight: '700',
          cursor: 'pointer',
        });
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          setKind(def.key);
        });
        chipEls.set(def.key, btn);
        filters.appendChild(btn);
      }
      paintChips();

      // Búsqueda
      const searchShell = root.querySelector<HTMLElement>('[data-figma-id="713:2083"]');
      const searchSpan = root.querySelector<HTMLElement>(
        '[data-figma-id="713:2083"] span, [data-figma-id="404:2140"]',
      );
      if (searchShell && searchShell.getAttribute('data-proto-ped-search') !== '1') {
        searchShell.setAttribute('data-proto-ped-search', '1');
        const input = document.createElement('input');
        input.type = 'search';
        input.placeholder = 'Buscar pedido, cliente o mesa…';
        input.setAttribute('data-proto-live-ui', '1');
        input.setAttribute('aria-label', 'Buscar en historial de pedidos');
        Object.assign(input.style, {
          flex: '1 1 0',
          minWidth: '0',
          border: 'none',
          outline: 'none',
          background: 'transparent',
          fontFamily: "'Manrope', system-ui, sans-serif",
          fontSize: '16px',
          fontWeight: '700',
          color: '#111827',
          lineHeight: '23px',
        });
        if (searchSpan) searchSpan.style.display = 'none';
        searchShell.appendChild(input);
        input.addEventListener('input', () => {
          state.query = input.value;
          state.expanded = false;
          renderList();
        });
      }

      state.renderList = renderList;
      // Re-wire date hit por si el DOM Figma se remountó durante el fetch
      {
        const pedDate = wireHistorialDatePicker({
          root,
          kind: 'pedidos',
          filterBtn: root.querySelector<HTMLElement>('[data-figma-id="713:2091"]'),
          getState: () => ({ period: state.period, day: state.day }),
          onApply: applyDateFilter,
        });
        paintDateLabel = pedDate.paintDateLabel;
        paintDateMenu = pedDate.paintDateMenu;
      }

      renderList();
      const initial =
        filtered().find((p) => p.id_pedido === state.selectedId) || filtered()[0];
      if (initial) selectPedido(initial);
      else clearHistorialPedidoCard(root);

      root.setAttribute('data-proto-ped-live', '1');
      root.removeAttribute('data-proto-ped-hydrating');
    } catch (err) {
      console.warn('historial pedidos hydrate', err);
      root.removeAttribute('data-proto-ped-hydrating');
      root.removeAttribute('data-proto-ped-live');
      clearHistorialPedidoCard(root);
    }
  })();
}

/**
 * Monta handlers de persistencia según pantalla admin.
 * Devuelve true si el clic fue consumido.
 */
export async function handleAdminPersistClick(
  root: HTMLElement,
  screenId: string,
  actionNorm: string,
  navigate: (t: NavTarget) => void,
): Promise<boolean> {
  const { showAuthToast } = await import('@/shared/auth/uiToast');

  // --- Editar movimiento: capturar borrador antes de confirmar ---
  if (
    screenId === 'editar-movimiento' &&
    (actionNorm.includes('revisar correccion') ||
      actionNorm.includes('revisar corrección') ||
      actionNorm.includes('revisar modificacion'))
  ) {
    const live = getLiveMovement();
    const nuevoRaw =
      shellVal(root, '404:3640') ||
      root.querySelector<HTMLInputElement>('input[type="number"], input.proto-field')?.value ||
      '';
    const motivoRaw =
      root.querySelectorAll<HTMLInputElement>('input.proto-field')[1]?.value ||
      shellVal(root, '404:3642') ||
      'Corrección de cantidad';
    const cantidad_nueva = parseQty(nuevoRaw);
    if (!live) {
      showAuthToast(
        'Elige un movimiento vivo en Historial (lista azul) antes de corregir.',
        'err',
      );
      return true;
    }
    if (!(cantidad_nueva >= 0) || Number.isNaN(cantidad_nueva)) {
      showAuthToast('Indica un nuevo valor válido.', 'err');
      return true;
    }
    setMovCorrDraft({
      id_movimiento: live.id_movimiento,
      id_insumo: live.id_insumo,
      insumo: live.insumo,
      unidad: live.unidad,
      cantidad_original: live.cantidad,
      cantidad_nueva,
      motivo: motivoRaw || 'Corrección',
    });
    navigate('confirmar-correccion');
    return true;
  }

  // --- Confirmar corrección de movimiento: revertir + re-entrada ---
  if (
    screenId === 'confirmar-correccion' &&
    (actionNorm.includes('confirmar modificacion') ||
      actionNorm.includes('confirmar modificación') ||
      actionNorm === 'confirmar' ||
      actionNorm === 'guardar')
  ) {
    const draft = getMovCorrDraft();
    const live = getLiveMovement();
    const id = draft?.id_movimiento || live?.id_movimiento;
    if (!id) {
      showAuthToast('No hay movimiento seleccionado para corregir.', 'err');
      return true;
    }
    try {
      const api = await import('@/shared/api/adminOpsApi');
      await api.revertirMovimientoStock(id);
      const qty = draft?.cantidad_nueva ?? 0;
      const idInsumo = draft?.id_insumo || live?.id_insumo;
      if (qty > 0 && idInsumo) {
        const today = new Date();
        const fecha = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10);
        await api.registrarEntradaLote({
          id_insumo: idInsumo,
          cantidad: qty,
          unidad: draft?.unidad || live?.unidad || 'kg',
          fecha,
          precio: 0,
          ubicacion: 'bodega',
          calidad: 'ok',
          proveedor: 'Ajuste interno',
          nota: draft?.motivo
            ? `Corrección: ${draft.motivo}`
            : 'Corrección de movimiento',
        });
      }
      if (draft) {
        const diff = draft.cantidad_nueva - draft.cantidad_original;
        setAjusteDetail({
          kind: 'mov',
          titulo: `MOV-${draft.id_movimiento} - corrección`,
          subtitulo: draft.insumo,
          fila1Label: 'Cantidad original',
          fila1Valor: `${draft.cantidad_original} ${draft.unidad}`,
          fila2Label: 'Cantidad nueva',
          fila2Valor: `${draft.cantidad_nueva} ${draft.unidad}`,
          fila3Label: 'Diferencia',
          fila3Valor: formatSignedQty(diff, draft.unidad),
          motivo: draft.motivo || 'Corrección',
          responsable: 'Personal admin',
          fecha: formatAjusteWhen(new Date().toISOString()),
        });
      }
      clearMovCorrDraft();
      clearLiveMovement();
      showAuthToast('Corrección aplicada (reversión + nuevo registro).', 'ok');
      navigate('historial-movimientos');
    } catch (e) {
      showAuthToast(
        e instanceof Error ? e.message : 'No se pudo corregir el movimiento.',
        'err',
      );
    }
    return true;
  }

  // --- Eliminar / anular movimiento ---
  if (
    (screenId === 'confirmar-eliminacion' || screenId === 'eliminacion-mov-184') &&
    (actionNorm.includes('si, eliminar') ||
      actionNorm.includes('sí, eliminar') ||
      actionNorm.includes('eliminar registro'))
  ) {
    const live = getLiveMovement();
    if (!live) {
      showAuthToast(
        'Elige un movimiento vivo en Historial antes de eliminar.',
        'err',
      );
      return true;
    }
    if (live.ya_revertido) {
      showAuthToast('Ese movimiento ya fue revertido.', 'err');
      return true;
    }
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const r = await api.revertirMovimientoStock(live.id_movimiento);
      clearLiveMovement();
      clearMovCorrDraft();
      showAuthToast(r.mensaje || 'Movimiento revertido.', 'ok');
      navigate('historial-movimientos');
    } catch (e) {
      showAuthToast(
        e instanceof Error ? e.message : 'No se pudo eliminar/revertir.',
        'err',
      );
    }
    return true;
  }

  // --- Editar pedido: armar borrador desde API ---
  if (
    screenId === 'editar-pedido' &&
    (actionNorm.includes('revisar pedido') || actionNorm === 'continuar')
  ) {
    try {
      const motivo = readPedidoMotivo(root);
      if (!isRealPedidoMotivo(motivo)) {
        showAuthToast(
          'Escribe la justificación del ajuste (motivo de la corrección).',
          'err',
        );
        return true;
      }
      const api = await import('@/shared/api/adminOpsApi');
      let id = api.getCorrPedidoId();
      if (!id) {
        const pedidos = await api.fetchPedidosAdmin('semana');
        const first = pedidos.find(
          (p) => p.estado !== 'anulado' && p.estado !== 'cancelado',
        );
        if (!first) {
          showAuthToast('No hay pedidos para corregir.', 'err');
          return true;
        }
        id = first.id_pedido;
        api.setCorrPedidoId(id);
      }
      const det = await api.fetchPedidoDetalleAdmin(id);
      // Leer cantidades de inputs si existen; si no, usar efectivas
      const lineas = det.lineas.map((l) => {
        const input = root.querySelector<HTMLInputElement>(
          `input[data-proto-ped-line="${l.id_detalle}"]`,
        );
        const q = input ? Number(input.value) : l.cantidad_efectiva;
        return {
          id_detalle: l.id_detalle,
          nombre: l.nombre,
          cantidad_corregida: Number.isFinite(q) && q >= 0 ? q : l.cantidad_efectiva,
        };
      });
      api.setCorrDraft({
        id_pedido: det.id_pedido,
        numero_pedido: det.numero_pedido,
        cliente_nombre: det.cliente_nombre,
        nota: motivo,
        lineas,
      });
      navigate('confirmar-pedido');
    } catch (e) {
      const raw = e instanceof Error ? e.message : '';
      const msg = /pedido de otro cliente|\/detalle para personal/i.test(raw)
        ? 'No se pudo cargar el detalle del pedido para el panel. Si sigue fallando, hay que actualizar la API.'
        : raw || 'No se pudo preparar la corrección.';
      showAuthToast(msg, 'err');
    }
    return true;
  }

  // --- Confirmar pedido ---
  if (
    screenId === 'confirmar-pedido' &&
    (actionNorm.includes('confirmar pedido') ||
      actionNorm.includes('confirmar correccion') ||
      actionNorm.includes('confirmar corrección') ||
      actionNorm === 'confirmar' ||
      actionNorm === 'guardar')
  ) {
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const { corregirPedidoWithOfflineQueue } = await import(
        '@/shared/offline/correctionQueue'
      );
      const draft = api.getCorrDraft();
      if (!draft) {
        showAuthToast('No hay borrador de corrección. Edita el pedido otra vez.', 'err');
        return true;
      }
      if (!isRealPedidoMotivo(draft.nota || '')) {
        showAuthToast(
          'Falta la justificación del ajuste. Vuelve a editar e indica el motivo.',
          'err',
        );
        navigate('editar-pedido');
        return true;
      }
      const { queued } = await corregirPedidoWithOfflineQueue(draft.id_pedido, {
        lineas: draft.lineas.map((l) => ({
          id_detalle: l.id_detalle,
          cantidad_corregida: l.cantidad_corregida,
        })),
        nota: draft.nota,
      });
      api.clearCorrDraft();
      showAuthToast(
        queued
          ? 'Sin conexión: corrección en cola (se enviará al reconectar).'
          : 'Corrección de pedido guardada en el sistema.',
        'ok',
      );
      navigate('historial-pedidos');
    } catch (e) {
      showAuthToast(
        e instanceof Error ? e.message : 'No se pudo guardar la corrección.',
        'err',
      );
    }
    return true;
  }

  return false;
}

/** Quita hosts huérfanos de editar-pedido (p. ej. montados en el scroll por una carrera). */
export function cleanupEditarPedidoLive(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-proto-ped-edit-host]').forEach((el) => el.remove());
  root.removeAttribute('data-proto-ped-edit');
}

/** Hidrata editar-pedido con líneas vivas editables (siempre debajo del título). */
export function mountEditarPedidoLive(root: HTMLElement): void {
  const placeHost = (
    artboard: HTMLElement,
    header: HTMLElement,
  ): HTMLElement => {
    // Huérfanos fuera del artboard = el bug de “panel encima del título”.
    root.querySelectorAll<HTMLElement>('[data-proto-ped-edit-host]').forEach((el) => {
      if (!artboard.contains(el)) el.remove();
    });

    let host = artboard.querySelector<HTMLElement>('[data-proto-ped-edit-host]');
    if (!host) {
      host = document.createElement('div');
      host.setAttribute('data-proto-ped-edit-host', '1');
      host.setAttribute('data-proto-live-ui', '1');
    }
    // Siempre justo debajo del header (aunque el host ya existiera mal ubicado).
    if (header.nextElementSibling !== host) {
      header.insertAdjacentElement('afterend', host);
    }
    Object.assign(host.style, {
      margin: '0 20px 8px',
      padding: '14px',
      borderRadius: '16px',
      background: '#fff',
      boxShadow: 'inset 0 0 0 1px #93afeb',
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      width: 'auto',
      maxWidth: '100%',
      boxSizing: 'border-box',
      alignSelf: 'stretch',
      position: 'relative',
      zIndex: '1',
      order: '0',
      fontFamily: "'Manrope', system-ui, sans-serif",
    });
    return host;
  };

  const fillHost = (
    host: HTMLElement,
    artboard: HTMLElement,
    det: {
      numero_pedido: string;
      cliente_nombre: string;
      lineas: { id_detalle: number; nombre: string; cantidad_efectiva: number }[];
    },
  ) => {
    // Boceto Figma duplica lista/motivo; ocultarlos (se editan en el panel vivo).
    artboard
      .querySelectorAll<HTMLElement>(
        '[data-figma-id="404:3382"], [data-figma-id="792:2911"]',
      )
      .forEach((el) => {
        el.style.setProperty('display', 'none', 'important');
        el.setAttribute('aria-hidden', 'true');
      });

    const already =
      host.getAttribute('data-proto-ped-filled') === String(det.numero_pedido) &&
      host.querySelector('[data-proto-ped-nota]');
    if (already) return;

    host.innerHTML = '';
    host.setAttribute('data-proto-ped-filled', det.numero_pedido);
    const head = document.createElement('strong');
    head.textContent = `${det.numero_pedido} - ${det.cliente_nombre}`;
    head.style.cssText = 'font-size:15px;color:#14306c;font-weight:800';
    host.appendChild(head);
    const hint = document.createElement('span');
    hint.textContent = 'Ajusta cantidades y escribe el motivo del cambio.';
    hint.style.cssText = 'font-size:12px;color:#5c6270;font-weight:600';
    host.appendChild(hint);
    for (const l of det.lineas) {
      const lab = document.createElement('label');
      lab.style.cssText =
        'display:flex;flex-direction:column;gap:4px;font-size:14px;font-weight:600;color:#111827';
      lab.textContent = l.nombre;
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.step = '1';
      input.value = String(l.cantidad_efectiva);
      input.className = 'proto-field';
      input.setAttribute('data-proto-ped-line', String(l.id_detalle));
      input.style.cssText =
        'padding:10px 12px;border-radius:12px;border:1px solid #93afeb;font:inherit';
      lab.appendChild(input);
      host.appendChild(lab);
    }
    const notaLab = document.createElement('label');
    notaLab.style.cssText =
      'display:flex;flex-direction:column;gap:4px;font-size:14px;font-weight:600;color:#111827';
    notaLab.textContent = 'Motivo de la corrección *';
    const nota = document.createElement('input');
    nota.className = 'proto-field';
    nota.setAttribute('data-proto-ped-nota', '1');
    nota.placeholder = 'Porque…';
    nota.value = '';
    nota.setAttribute('aria-label', 'Motivo de la corrección');
    nota.style.cssText =
      'padding:10px 12px;border-radius:12px;border:1px solid #93afeb;font:inherit';
    notaLab.appendChild(nota);
    host.appendChild(notaLab);
  };

  const tryMount = (attempt = 0) => {
    const artboard = root.querySelector<HTMLElement>('[data-figma-id="404:3376"]');
    const header =
      artboard?.querySelector<HTMLElement>('[data-figma-id="788:2788"]') ||
      root.querySelector<HTMLElement>('[data-figma-id="788:2788"]');

    if (!artboard || !header || header.parentElement !== artboard) {
      // No montar en el scroll: eso deja el panel encima del título.
      if (attempt < 16) {
        window.setTimeout(() => tryMount(attempt + 1), 40);
      }
      return;
    }

    const host = placeHost(artboard, header);
    root.setAttribute('data-proto-ped-edit', '1');

    void (async () => {
      try {
        const api = await import('@/shared/api/adminOpsApi');
        let id = api.getCorrPedidoId();
        if (!id) {
          const pedidos = await api.fetchPedidosAdmin('semana');
          const first = pedidos[0];
          if (!first) return;
          id = first.id_pedido;
          api.setCorrPedidoId(id);
        }
        const det = await api.fetchPedidoDetalleAdmin(id);
        // Re-anclar por si React recreó el artboard mientras cargábamos.
        const artNow = root.querySelector<HTMLElement>('[data-figma-id="404:3376"]');
        const headNow =
          artNow?.querySelector<HTMLElement>('[data-figma-id="788:2788"]') || null;
        if (!artNow || !headNow || headNow.parentElement !== artNow) return;
        const hostNow = placeHost(artNow, headNow);
        fillHost(hostNow, artNow, det);
      } catch {
        root.removeAttribute('data-proto-ped-edit');
      }
    })();
  };

  // Si ya había un mount a medias, reintenta anclar igual.
  tryMount(0);
}
