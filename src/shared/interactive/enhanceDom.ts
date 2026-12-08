import {
  addProductFromScreen,
  commitOrder,
  getCart,
  cartLimitMessage,
  payScreenForCart,
  PRODUCT_BY_SCREEN,
  setFulfillment,
  subscribeCart,
} from '@/features/cart/state/store';
import { showAuthToast } from '@/shared/auth/uiToast';
import { MSG } from '@/shared/ui/userMessages';
import {
  mountLiveCart,
  syncHeaderCartBadge,
  syncMenuCartBars,
} from '@/shared/components/ui/ClientLiveCart';
import { mountLazyFigmaBackgrounds } from '@/shared/media/lazyFigmaBackgrounds';
import { mountOrderSummary } from '@/shared/components/ui/ClientOrderSummary';
import { mountOrderReceiptActions } from '@/shared/components/ui/ClientOrderReceiptActions';
import { mountPaymentHeader } from '@/shared/components/ui/ClientPaymentHeader';
import { mountTableSelect } from '@/shared/components/ui/ClientTableSelect';
import { mountAuthForms } from '@/shared/auth/mountAuth';
import { mountPrivacyRights } from '@/shared/auth/mountPrivacyRights';
import {
  performDeleteAccount,
  performLogout,
} from '@/shared/auth/accountLifecycle';
import { accountInitials } from '@/shared/account/profile';
import { getAuthState } from '@/shared/auth/session';
import {
  mapPagoScreenToMetodo,
  submitCartOrder,
} from '@/shared/api/submitOrder';
import { hasValidDeliveryDraft } from '@/shared/checkout/deliveryDraft';
import { setCheckoutResume } from '@/shared/checkout/checkoutResume';
import { needsGuestOrderContact } from '@/shared/checkout/guestOrderContact';
import {
  isAdminApp,
  isClientApp,
  POST_AUTH_SCREEN,
} from '@/config/appRole';
import { resolveProduct, storeProductId } from '@/desktop/catalog';
import { VENUE, whatsappMenuShareUrl } from '@/shared/venue';
import {
  isButtonish,
  isEditableLabel,
  isNativeInputScreen,
  normalizeLabel,
  resolveFigmaNav,
  resolveNav,
  STATS_METRIC_LABELS,
  type NavTarget,
} from './navMap';

const MARK = 'data-proto';

function leafText(el: Element): string {
  const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
  // Prefer direct text if short
  if (t.length > 0 && t.length <= 80) return t;
  return '';
}

/** Textos cortos propios del nodo (sin concatenar todo el árbol). */
function ownShortLabels(el: Element): string[] {
  const out: string[] = [];
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (t && t.length <= 40) out.push(t);
    }
  }
  for (const child of Array.from(el.children)) {
    const tag = child.tagName;
    if (tag === 'SPAN' || tag === 'P' || tag === 'LABEL' || tag === 'A' || tag === 'BUTTON') {
      const t = leafText(child);
      if (t && t.length <= 40) out.push(t);
    }
    // Título anidado un nivel (p. ej. span dentro de div de fila)
    if (tag === 'DIV') {
      for (const nested of Array.from(child.children)) {
        if (nested.tagName === 'SPAN' || nested.tagName === 'P') {
          const t = leafText(nested);
          if (t && t.length <= 40) out.push(t);
        }
      }
    }
  }
  return out;
}

/** Botones solo-ícono (sin texto): data-proto-action / data-figma-id antes que label. */
function resolveFromClick(
  target: HTMLElement,
  root: HTMLElement,
  screenId: string,
): NavTarget | null {
  // Zona muerta / inerte / status: no navegar (sí pueden recibir foco)
  if (target.closest('[data-proto-dead], [data-proto-status-bar]')) {
    return null;
  }
  // Enlaces externos (WhatsApp, etc.): no navegan por navMap
  if (target.closest('[data-proto-href]')) {
    return null;
  }
  if (
    target.closest('[data-proto-inert]') &&
    !target.closest('[data-proto-href]')
  ) {
    return null;
  }

  let el: Element | null = target;
  while (el && el !== root) {
    if (el.getAttribute('data-proto-dead') === '1') return null;
    if (el.getAttribute('data-proto-inert') === '1' && !el.getAttribute('data-proto-href')) {
      return null;
    }
    const action = el.getAttribute('data-proto-action');
    // Flecha atrás: destino del navMap si existe (p. ej. login→inicio, registro→login);
    // si no, historial.
    if (action === 'volver' || action === 'atras') {
      const mapped = resolveNav(screenId, action);
      return mapped || '__back__';
    }
    if (action === 'open-product') {
      return 'producto-ficha';
    }
    if (action) {
      const byAction = resolveNav(screenId, action);
      if (byAction) return byAction;
    }
    const figmaId = el.getAttribute('data-figma-id');
    if (figmaId) {
      const byId = resolveFigmaNav(screenId, figmaId);
      if (byId) return byId;
    }
    el = el.parentElement;
  }

  // Solo resolver por texto si el clic fue sobre un control marcado como interactivo.
  // Evita que un fondo vacío “herede” el label «Whopper King» del logo/tarjeta.
  const pressable = target.closest(
    `[${MARK}="btn"], .proto-pressable`,
  ) as HTMLElement | null;
  if (!pressable || pressable === root) return null;
  if (pressable.closest('[data-proto-dead], [data-proto-inert], [data-proto-status-bar]')) {
    return null;
  }

  const categoryTabs = new Set([
    'hamburguesas',
    'los favoritos',
    'favoritos',
    'whoppers',
  ]);
  const labels = ownShortLabels(pressable);
  let fallback: NavTarget | null = null;
  for (const label of labels) {
    const dest = resolveNav(screenId, label);
    if (!dest) continue;
    if (categoryTabs.has(normalizeLabel(label))) {
      fallback ??= dest;
      continue;
    }
    return dest;
  }
  if (fallback) return fallback;
  const t = leafText(pressable);
  if (t) {
    const dest = resolveNav(screenId, t);
    if (dest) return dest;
  }
  return null;
}

/** Solo − / + del stepper. Los dígitos («5», «1») en formularios admin NO son stepper. */
function isQtyStepperToken(text: string): boolean {
  const t = text.replace(/\s+/g, ' ').trim();
  return t === '+' || t === '-' || t === '−';
}

/** ¿El número vive en un stepper − N + (no en un input de recepción)? */
function isInsideQtyStepper(el: HTMLElement): boolean {
  if (el.closest('[data-proto-qty]')) return true;
  const parent = el.parentElement;
  if (!parent) return false;
  const txt = (parent.textContent || '').replace(/\s+/g, ' ').trim();
  return /^[−+\-]\s*\d+\s*[−+]$/.test(txt) || /^[−\-]\s*\d+\s*\+$/.test(txt);
}

const RECEIVER_OPTIONS = ['Ana Torres', 'Camila Ruiz', 'Jaramillo', 'Alba'];

function receptionSelectOptions(label: string): string[] | null {
  const t = label.replace(/\s+/g, ' ').trim().toLowerCase();
  if (/^seleccionar\s+proveedor/.test(t) || t === 'carnes del sur' || t === 'frigorífico central' || t === 'frigorifico central') {
    return [
      'Carnes del Sur',
      'Frigorífico Central',
      'Lácteos Nariño',
      'Panadería Central',
      'Mercado local',
      'Distribuidora Andina',
    ];
  }
  if (
    RECEIVER_OPTIONS.some((r) => r.toLowerCase() === t) ||
    /^seleccionar\s+receptor|^recibido por/.test(t)
  ) {
    return [...RECEIVER_OPTIONS];
  }
  if (/^kilogramos|^gramos|^litros|^mililitros|^unidades/.test(t)) {
    return [
      'Kilogramos (kg)',
      'Gramos (g)',
      'Litros (L)',
      'Mililitros (ml)',
      'Unidades (und)',
    ];
  }
  if (
    t === 'carne de res' ||
    t === 'tocineta' ||
    t === 'queso chedar' ||
    t === 'queso cheddar' ||
    t === 'pan brioche' ||
    t === 'papa criolla' ||
    t === 'arroz blanco'
  ) {
    return [
      'Carne de res',
      'Tocineta',
      'Queso cheddar',
      'Pan brioche',
      'Papa criolla',
      'Arroz blanco',
    ];
  }
  if (t === 'ok' || t === 'regular' || t === 'rechazado (no suma stock)') {
    return ['Ok', 'Regular', 'Rechazado (no suma stock)'];
  }
  if (/cuarto fr[ií]o|nevera|bodega/.test(t)) {
    return ['Cuarto frío (carnes)', 'Nevera (refrigerados)', 'Bodega (secos)'];
  }
  return null;
}

function parseGuideDateToIso(guide: string): string {
  const m = guide.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return '';
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  let yyyy = m[3];
  if (yyyy.length === 2) yyyy = `20${yyyy}`;
  return `${yyyy}-${mm}-${dd}`;
}

/** Título / stock del detalle: solo lectura (nunca select ni input). */
const STOCK_DETAIL_READONLY_IDS = new Set([
  '752:2304', // título «Carne de res»
  '752:2352',
  '752:2303',
  '404:910', // fila cantidad + unidad
  '404:911', // valor stock
  '404:912', // abreviatura unidad (kg)
  '404:913', // gap al mínimo
  '404:907', // «Stock disponible»
  '404:909', // badge estado
  '404:906',
]);

function isStockDetailReadonly(el: HTMLElement): boolean {
  if (el.getAttribute('data-proto-readonly') === '1') return true;
  const id = el.getAttribute('data-figma-id') || '';
  if (STOCK_DETAIL_READONLY_IDS.has(id)) return true;
  return !!el.closest(
    '[data-proto-readonly="1"], [data-figma-id="752:2303"], [data-figma-id="752:2352"], [data-figma-id="404:910"], [data-figma-id="404:906"]',
  );
}

/** Quita un input/select colado y deja texto plano. */
function demoteToPlainText(el: HTMLElement, fallback: string) {
  const select = el.querySelector('select');
  const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    'input, textarea',
  );
  let text = fallback;
  if (select) {
    const opt = select.selectedOptions[0];
    text = (opt?.textContent || select.value || fallback).trim() || fallback;
  } else if (input) {
    text = (input.value || input.placeholder || fallback).trim() || fallback;
  } else if ((el.textContent || '').trim()) {
    text = (el.textContent || '').trim();
  }
  el.textContent = text;
  el.removeAttribute(MARK);
  el.removeAttribute('data-proto-field-shell');
  el.style.cursor = '';
  el.classList.remove('proto-pressable');
}

function formatStockDisplayValue(raw: string): string {
  const n = Number.parseFloat(String(raw).replace(',', '.'));
  if (!Number.isFinite(n)) return String(raw || '—');
  return n.toLocaleString('es-CO', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(n) ? 0 : undefined,
  });
}

function expandStockValueLayout(stockEl: HTMLElement) {
  stockEl.style.setProperty('width', 'auto', 'important');
  stockEl.style.setProperty('max-width', 'none', 'important');
  stockEl.style.setProperty('min-width', '0', 'important');
  stockEl.style.setProperty('flex-shrink', '0', 'important');
  stockEl.style.overflow = 'visible';
  stockEl.style.textOverflow = 'clip';
  stockEl.style.whiteSpace = 'nowrap';
  const row = stockEl.parentElement;
  if (row) {
    row.style.setProperty('width', 'auto', 'important');
    row.style.setProperty('max-width', '100%', 'important');
    row.style.setProperty('min-width', '0', 'important');
    row.style.overflow = 'visible';
    row.style.flexWrap = 'nowrap';
  }
}

/** Chrome de fecha del historial admin: nunca convertir a input de texto. */
const HISTORIAL_DATE_FIGMA_IDS = new Set([
  '713:1663', // búsqueda movimientos
  '713:1664',
  '713:1665',
  '713:1666',
  '713:1668',
  '713:1669',
  '713:2083', // búsqueda pedidos
  '713:2084',
  '713:2085',
  '713:2086',
  '713:2088',
  '713:2089',
]);

function isHistorialDateChrome(el: Element | null | undefined): boolean {
  if (!el || !(el instanceof Element)) return false;
  if (
    el.closest(
      '[data-proto-mov-date], [data-proto-ped-date], [data-proto-mov-chrome], [data-proto-hist-chrome], [data-proto-mov-date-menu], [data-proto-ped-date-menu], [data-proto-mov-search], [data-proto-ped-search], [data-proto-mov-filters], [data-proto-ped-filters], [data-proto-hist-date-hit]',
    )
  ) {
    return true;
  }
  let node: Element | null = el;
  for (let i = 0; i < 6 && node; i++) {
    const id = node.getAttribute('data-figma-id') || '';
    if (HISTORIAL_DATE_FIGMA_IDS.has(id)) return true;
    node = node.parentElement;
  }
  return false;
}

function makeEditable(el: HTMLElement, opts?: { password?: boolean; multiline?: boolean }) {
  if (el.getAttribute(MARK) === 'input' || el.getAttribute(MARK) === 'field') return;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return;
  if (el.closest('[data-proto-status-bar], [data-proto-qty]')) return;
  if (isHistorialDateChrome(el)) return;
  if (isStockDetailReadonly(el)) return;
  // Bloquear solo UIs React que ya traen inputs propios (no login-extras / wrappers)
  const liveHost = el.closest('[data-proto-live-ui]') as HTMLElement | null;
  if (liveHost) {
    const kind = liveHost.getAttribute('data-proto-live-ui') || '';
    if (
      kind === 'product' ||
      kind === 'buscar' ||
      kind === 'mis-datos' ||
      kind === 'mis-datos-form' ||
      kind === 'mi-cuenta' ||
      kind === 'cart' ||
      kind === '1'
    ) {
      return;
    }
  }
  // Asterisco de obligatorio / nodos aria-hidden: nunca input
  if (el.getAttribute('aria-hidden') === 'true' || el.getAttribute('aria-hidden') === '') return;
  const rawText = (el.textContent || '').trim();
  if (rawText === '*' || rawText === '∗') return;
  // Nunca convertir el stepper − / 1 / + en campos de texto
  if (isQtyStepperToken(rawText)) return;

  const text = rawText;
  const asPassword = opts?.password || /^\*+$/.test(text);
  const asMultiline = opts?.multiline || text.includes('\n') || text.length > 55;
  const guide = text.replace(/\n/g, ' ').trim();
  const selectOpts = !asPassword && !asMultiline ? receptionSelectOptions(guide) : null;
  const asDate = !asPassword && !asMultiline && !selectOpts && /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(guide);
  // Valores numéricos de formulario (cantidad, mínimo): conservar como value, no placeholder vacío.
  const asNumber =
    !asPassword &&
    !asMultiline &&
    !selectOpts &&
    !asDate &&
    /^\d+([.,]\d+)?$/.test(guide);
  // Lote / códigos guía: dejar el texto editable (si va vacío el flex mide 0 y unlock lo borra).
  const asGuideValue =
    !asPassword &&
    !asMultiline &&
    !selectOpts &&
    !asDate &&
    !asNumber &&
    (/^a{3,}-/i.test(guide) || /^aceite de girasol$/i.test(guide));

  // background-color (no shorthand): el shorthand anula la flecha CSS de <select>.
  const fieldCss = [
    'display:block',
    'width:100%',
    'min-width:0',
    'max-width:100%',
    'height:auto',
    asMultiline ? 'min-height:3.5em' : 'min-height:1.25em',
    'border:none',
    'outline:none',
    'box-shadow:none',
    'background-color:transparent',
    'font:inherit',
    'font-size:inherit',
    'font-weight:inherit',
    'line-height:inherit',
    'letter-spacing:inherit',
    'color:inherit',
    'text-align:inherit',
    'padding:0',
    'margin:0',
    'box-sizing:border-box',
    'overflow:hidden',
    'text-overflow:ellipsis',
    'resize:none',
  ].join(';');

  let control: HTMLElement;
  if (selectOpts) {
    const select = document.createElement('select');
    select.className = 'proto-field proto-field--select';
    select.setAttribute(MARK, 'input');
    select.setAttribute('data-proto-select', '1');
    // Select: padding derecho para flecha CSS; no pisar background-image.
    select.style.cssText = [
      fieldCss,
      'cursor:pointer',
      'padding-right:36px',
      'overflow:visible',
      'text-overflow:clip',
      'pointer-events:auto',
      'position:relative',
      'z-index:2',
      'min-height:1.5em',
    ].join(';');
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = guide.startsWith('Seleccionar') ? guide : 'Seleccionar…';
    placeholder.disabled = true;
    placeholder.selected = true;
    select.appendChild(placeholder);
    for (const opt of selectOpts) {
      const o = document.createElement('option');
      o.value = opt;
      o.textContent = opt;
      if (normalizeLabel(opt) === normalizeLabel(guide)) {
        placeholder.selected = false;
        o.selected = true;
      }
      select.appendChild(o);
    }
    control = select;
  } else {
    const input = document.createElement(asMultiline ? 'textarea' : 'input');
    if (!asMultiline) {
      (input as HTMLInputElement).type = asPassword
        ? 'password'
        : asDate
          ? 'date'
          : asNumber
            ? 'number'
            : 'text';
    }
    if (asDate) {
      (input as HTMLInputElement).value = parseGuideDateToIso(guide);
    } else if (asNumber) {
      const num = input as HTMLInputElement;
      num.step = 'any';
      num.min = '0';
      num.inputMode = 'decimal';
      num.value = guide.replace(',', '.');
    } else if (asGuideValue) {
      input.value = guide;
      input.setAttribute('placeholder', guide || 'Escribe aquí');
    } else {
      // Placeholders Figma (correo@…): valor vacío
      input.value = '';
    }
    input.className = 'proto-field';
    input.setAttribute(MARK, 'input');
    input.style.setProperty('min-width', '48px', 'important');
    input.style.setProperty('min-height', '24px', 'important');
    if (/^a{3,}-/i.test(guide)) {
      input.setAttribute('data-proto-admin-field', 'lote');
      input.setAttribute('aria-label', 'Lote');
    }
    if (!asDate && !asNumber && !asGuideValue) {
      input.setAttribute(
        'placeholder',
        asPassword ? '--------' : guide || 'Escribe aquí',
      );
    }
    if (asMultiline) {
      (input as HTMLTextAreaElement).rows = 3;
    }
    input.style.cssText = fieldCss;
    control = input;
  }

  // Keep layout: replace text content
  el.textContent = '';
  el.style.minWidth = '0';
  if (!el.closest('[data-proto-qty]')) {
    el.style.flex = el.style.flex || '1 1 0%';
  }
  el.appendChild(control);
  el.style.cursor = selectOpts || asDate ? 'pointer' : 'text';
  el.setAttribute(MARK, 'field');
  el.removeAttribute('data-proto-inert');
  el.removeAttribute('data-proto-dead');
  el.classList.remove('proto-pressable');
  el.addEventListener('click', (e) => e.stopPropagation());
  control.addEventListener('click', (e) => e.stopPropagation());
  control.addEventListener('pointerdown', (e) => e.stopPropagation());

  // Anillo de foco en la caja visible (inset/radius), no en el input interno
  let shell: HTMLElement | null = el;
  for (let i = 0; i < 5 && shell; i++) {
    const box = shell.style.boxShadow || '';
    const radius = shell.style.borderRadius || '';
    if (box.includes('inset') || Number.parseFloat(radius) >= 10) {
      shell.setAttribute('data-proto-field-shell', '1');
      // Chevron Figma: ocultar (usamos flecha CSS con padding) y no bloquear toques
      shell.querySelectorAll<HTMLElement>('svg, [data-figma-id]').forEach((node) => {
        if (node === el || el.contains(node) || node.contains(el)) return;
        if (node.querySelector('input, select, textarea')) return;
        const w = node.offsetWidth || Number.parseFloat(node.style.width) || 0;
        if (w > 0 && w <= 28) {
          node.style.setProperty('pointer-events', 'none', 'important');
          if (selectOpts) {
            node.style.setProperty('display', 'none', 'important');
          }
        }
      });
      shell.style.setProperty('pointer-events', 'auto', 'important');
      shell.style.overflow = 'visible';
      shell.removeAttribute('data-proto-inert');
      shell.removeAttribute('data-proto-dead');
      clearPressable(shell);
      if (selectOpts) {
        // El select ocupa toda la caja para poder abrir el menú nativo.
        el.style.setProperty('flex', '1 1 auto', 'important');
        el.style.setProperty('width', '100%', 'important');
        el.style.setProperty('max-width', '100%', 'important');
        el.style.setProperty('min-width', '0', 'important');
        control.style.setProperty('width', '100%', 'important');
        control.style.setProperty('min-height', '24px', 'important');
      }
      break;
    }
    shell = shell.parentElement;
  }
  if (!el.closest('[data-proto-field-shell]')) {
    el.setAttribute('data-proto-field-shell', '1');
  }
}

const ACTION_ARIA: Record<string, string> = {
  volver: 'Volver',
  atras: 'Volver',
  carrito: 'Carrito',
  agregar: 'Agregar al pedido',
  whopper: 'Whopper',
  'toggle-admin': 'Modo administrador',
  whoppers: 'Whoppers',
  bebidas: 'Bebidas',
  'almuerzos y menus': 'Almuerzos y menús',
  'pollo carne y pescado': 'Pollo, Carne y Pescado',
  inicio: 'Inicio',
  buscar: 'Buscar',
  'mi cuenta': 'Mi cuenta',
};

const FIGMA_ARIA: Record<string, string> = {
  '679:1635': 'Carrito',
  '679:1637': 'Carrito',
  '679:1638': 'Carrito',
  '679:1642': 'Carrito',
  '679:1643': 'Carrito',
  '818:3495': 'Carrito',
  '818:3496': 'Carrito',
  '342:1130': 'Guía',
  '342:1131': 'Guía',
};

function readableAction(action: string): string {
  const n = normalizeLabel(action);
  if (ACTION_ARIA[n]) return ACTION_ARIA[n];
  if (!action) return '';
  return action.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Nombre accesible para iconos / botones sin texto legible. */
function inferAccessibleName(el: HTMLElement): string {
  const existing = (el.getAttribute('aria-label') || '').trim();
  if (existing && !/^\d{1,3}$/.test(existing)) return existing;

  const action = el.getAttribute('data-proto-action');
  if (action) {
    const fromAction = readableAction(action);
    if (fromAction) return fromAction;
  }

  const selfId = el.getAttribute('data-figma-id');
  if (selfId && FIGMA_ARIA[selfId]) return FIGMA_ARIA[selfId];
  for (const [id, label] of Object.entries(FIGMA_ARIA)) {
    if (el.querySelector(`[data-figma-id="${id}"]`)) return label;
  }

  const labels = ownShortLabels(el).filter((t) => t && !/^\d{1,3}$/.test(t));
  if (labels.length) return labels.slice(0, 3).join(' ');

  const full = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (full && full.length <= 60 && !/^\d{1,3}$/.test(full)) return full;

  if (el.getAttribute('data-proto-inert') === '1') {
    return 'Información';
  }
  if (el.querySelector('svg')) return 'Botón';
  return 'Botón';
}

function ensureAccessibleName(el: HTMLElement) {
  const name = inferAccessibleName(el);
  if (name) el.setAttribute('aria-label', name);
}

function unmarkPressable(el: HTMLElement) {
  el.classList.remove('proto-pressable');
  if (el.getAttribute(MARK) === 'btn') el.removeAttribute(MARK);
  el.removeAttribute('tabindex');
  el.removeAttribute('role');
  // El hit real queda en el ancestro; hijos no deben anunciar botón
  if (!el.getAttribute('aria-label') || el.getAttribute('aria-label') === 'Botón') {
    el.removeAttribute('aria-label');
  }
}

/**
 * Lighthouse: un solo control interactivo por widget.
 * Quita role/tabindex de .proto-pressable anidados (deja el más externo).
 */
function flattenNestedPressables(root: HTMLElement) {
  const nodes = Array.from(
    root.querySelectorAll<HTMLElement>('.proto-pressable, [data-proto="btn"]'),
  );
  for (const el of nodes) {
    const parentBtn = el.parentElement?.closest(
      '.proto-pressable, [data-proto="btn"]',
    ) as HTMLElement | null;
    if (parentBtn && parentBtn !== el) {
      unmarkPressable(el);
    }
  }
  root.querySelectorAll<HTMLElement>('.proto-pressable, [data-proto="btn"]').forEach((el) => {
    ensureAccessibleName(el);
  });
}

function isShellChrome(el: HTMLElement): boolean {
  return (
    el.hasAttribute('data-proto-scroll') ||
    el.classList.contains('phone-frame') ||
    el.classList.contains('phone-scroll') ||
    el.classList.contains('app-main') ||
    el.classList.contains('app-shell') ||
    el.classList.contains('app-shell__stage') ||
    el.classList.contains('app-shell__scaler') ||
    el.tagName === 'MAIN' ||
    el.tagName === 'BODY' ||
    el.tagName === 'HTML'
  );
}

function clearPressable(el: HTMLElement) {
  el.classList.remove('proto-pressable');
  el.removeAttribute(MARK);
  el.removeAttribute('role');
  el.removeAttribute('tabindex');
  el.removeAttribute('aria-label');
  el.style.cursor = '';
}

function markPressable(el: HTMLElement) {
  if (el.getAttribute(MARK) === 'input' || el.getAttribute(MARK) === 'field') return;
  if (el.closest('[data-proto-status-bar]')) return;
  // Solo el chrome en sí (no descendientes dentro de .phone-frame / scaler)
  if (isShellChrome(el)) return;
  const h = el.offsetHeight || Number.parseFloat(el.style.height) || 0;
  const w = el.offsetWidth || Number.parseFloat(el.style.width) || 0;
  // Evitar “botones” del tamaño del artboard (tapan toda la UI)
  if (h > 360 || (h > 280 && w > 300)) return;
  el.classList.add('proto-pressable');
  el.style.cursor = 'pointer';
  el.setAttribute(MARK, 'btn');
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  ensureAccessibleName(el);
}

/** Control visualmente interactivo sin navegación (campana, redes, etc.). */
function markInertPressable(el: HTMLElement | null) {
  if (!el) return;
  el.removeAttribute('data-proto-dead');
  el.setAttribute('data-proto-inert', '1');
  markPressable(el);
}

/** Contenedores con aspecto de input (borde inset / alto ~44). */
function looksLikeInputShell(el: HTMLElement): boolean {
  if (el.getAttribute('data-proto-qty') === '1' || el.closest('[data-proto-qty]')) {
    return false;
  }
  const h = el.offsetHeight || Number.parseFloat(el.style.height) || 0;
  // Lote / campos anchos con padding 15px pueden medir ~50–90px
  if (h > 0 && (h < 34 || h > 96)) return false;
  const shadow = el.style.boxShadow || '';
  const bg = (el.style.background || el.style.backgroundColor || '').toLowerCase();
  const inset = shadow.includes('inset');
  const whiteish =
    bg.includes('#fff') ||
    bg.includes('ffffff') ||
    bg.includes('rgb(255') ||
    bg.includes('#fffcf8');
  // Stepper − 1 +: no es un campo de texto
  const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (/^[+−\-]\s*\d+\s*[+]$/.test(txt) || /^[−\-]\s*\d+\s*\+$/.test(txt)) {
    return false;
  }
  return inset || (whiteish && shadow.length > 0 && h >= 34 && h <= 56);
}

/** Fuerza el stepper − 1 + a layout compacto y elimina inputs colados. */
function findQtyParts(box: HTMLElement): {
  minus: HTMLElement | null;
  value: HTMLElement | null;
  plus: HTMLElement | null;
} {
  let minus: HTMLElement | null = null;
  let value: HTMLElement | null = null;
  let plus: HTMLElement | null = null;

  const consider = (el: HTMLElement) => {
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if ((t === '−' || t === '-') && !minus) {
      minus = el;
      return;
    }
    if (t === '+' && !plus) {
      plus = el;
      return;
    }
    if (/^\d{1,3}$/.test(t) && !value) {
      value = el;
    }
  };

  // Preferir hijos directos (botones − / 1 / +)
  Array.from(box.children).forEach((child) => {
    if (child instanceof HTMLElement) consider(child);
  });
  if (!minus || !plus || !value) {
    box.querySelectorAll('span, div').forEach((node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node === box) return;
      consider(node);
    });
  }
  return { minus, value, plus };
}

function lockQtySteppers(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-proto-qty]').forEach((box) => {
    // Ficha viva React: no tocar (usa data-live-stepper)
    if (box.closest('[data-proto-live-ui], [data-proto-product-ficha], [data-live-stepper]')) {
      return;
    }
    if (box.getAttribute('data-proto-qty-ready') === '1') return;

    box.querySelectorAll('input, textarea').forEach((node) => {
      const parent = node.parentElement;
      const ph =
        (node as HTMLInputElement).placeholder ||
        (node as HTMLInputElement).value ||
        '';
      node.remove();
      if (parent && !(parent.textContent || '').trim() && ph) {
        parent.textContent = ph;
      }
      if (parent) {
        parent.removeAttribute(MARK);
        parent.style.flex = '';
        parent.style.cursor = '';
        parent.style.minWidth = '';
      }
    });

    box.style.cssText += [
      ';flex:0 0 132px',
      ';width:132px',
      ';min-width:132px',
      ';max-width:132px',
      ';height:44px',
      ';min-height:44px',
      ';display:flex',
      ';flex-direction:row',
      ';align-items:center',
      ';justify-content:space-between',
      ';box-sizing:border-box',
      ';overflow:hidden',
      ';padding:0',
      ';gap:0',
      ';position:absolute',
      ';right:0',
      ';top:50%',
      ';transform:translateY(-50%)',
      ';z-index:2',
    ].join('');

    Array.from(box.children).forEach((child, idx) => {
      if (!(child instanceof HTMLElement)) return;
      if (idx === 1) {
        child.style.flex = '0 0 44px';
        child.style.width = '44px';
        child.style.minWidth = '44px';
        child.style.maxWidth = '44px';
        child.style.textAlign = 'center';
        child.style.fontVariantNumeric = 'tabular-nums';
        return;
      }
      child.style.flex = '0 0 44px';
      child.style.width = '44px';
      child.style.minWidth = '44px';
      child.style.maxWidth = '44px';
      child.style.height = '44px';
      child.style.minHeight = '44px';
    });

    const row = box.parentElement;
    if (row) {
      row.setAttribute('data-proto-qty-row', '1');
      row.style.position = row.style.position || 'relative';
      row.style.width = '100%';
      row.style.maxWidth = '100%';
      row.style.minWidth = '0';
      row.style.overflow = 'hidden';
      row.style.boxSizing = 'border-box';
      Array.from(row.children).forEach((child) => {
        if (!(child instanceof HTMLElement) || child === box) return;
        child.setAttribute('data-proto-qty-label', '1');
        child.style.flex = '1 1 auto';
        child.style.minWidth = '0';
        child.style.maxWidth = 'calc(100% - 140px)';
        child.style.overflow = 'hidden';
        child.style.paddingRight = '8px';
      });
    }

    const { minus, value, plus } = findQtyParts(box);
    if (!minus || !value || !plus) {
      markInertPressable(box);
      box.setAttribute('data-proto-qty-ready', '1');
      return;
    }

    // Hit area: el contenedor del signo (hijo directo) si existe
    const minusHit =
      (minus.closest('[data-proto-qty] > *') as HTMLElement | null) || minus;
    const plusHit =
      (plus.closest('[data-proto-qty] > *') as HTMLElement | null) || plus;
    const valueEl =
      (value.closest('[data-proto-qty] > *') as HTMLElement | null)?.querySelector(
        'span',
      ) || value;

    const readQty = () => {
      const n = Number.parseInt((valueEl.textContent || '1').trim(), 10);
      return Number.isFinite(n) && n > 0 ? n : 1;
    };
    const writeQty = (n: number) => {
      const next = Math.max(1, Math.min(99, n));
      valueEl.textContent = String(next);
    };

    const onMinus = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      writeQty(readQty() - 1);
    };
    const onPlus = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      writeQty(readQty() + 1);
    };

    markInertPressable(minusHit);
    markInertPressable(plusHit);
    minusHit.setAttribute('data-proto-qty-btn', 'minus');
    plusHit.setAttribute('data-proto-qty-btn', 'plus');
    minusHit.setAttribute('aria-label', 'Quitar uno');
    plusHit.setAttribute('aria-label', 'Agregar uno');
    minusHit.addEventListener('click', onMinus, true);
    plusHit.addEventListener('click', onPlus, true);
    minusHit.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onMinus(e);
      }
    });
    plusHit.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPlus(e);
      }
    });

    // La caja y el número no navegan
    box.setAttribute('data-proto-inert', '1');
    box.removeAttribute('tabindex');
    box.classList.remove('proto-pressable');
    box.style.cursor = 'default';
    box.setAttribute('data-proto-qty-ready', '1');
  });
}

/** Chip píldora de métrica (no la etiqueta «Ventas netas» dentro de una tarjeta). */
function looksLikeMetricChipShell(el: HTMLElement): boolean {
  const br = el.style.borderRadius || '';
  if (br === '90px' || br === '90') return true;
  const shadow = el.style.boxShadow || '';
  return (
    shadow.includes('inset') &&
    (shadow.includes('#2457c5') || shadow.includes('#93afeb') || shadow.includes('36, 87, 197'))
  );
}

const WK_STATS_PERIOD_KEY = 'wk-stats-period';

function readStoredStatsPeriod(): 'dia' | 'ayer' | 'semana' | 'mes' {
  try {
    const raw =
      typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(WK_STATS_PERIOD_KEY)
        : null;
    if (raw === 'ayer' || raw === 'semana' || raw === 'mes' || raw === 'dia') {
      return raw;
    }
  } catch {
    /* ignore */
  }
  return 'dia';
}

function writeStoredStatsPeriod(period: 'dia' | 'ayer' | 'semana' | 'mes') {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(WK_STATS_PERIOD_KEY, period);
    }
  } catch {
    /* ignore */
  }
}

type StatsPeriodId = 'dia' | 'ayer' | 'semana' | 'mes';

type StatsPeriodCtl = {
  select: (period: StatsPeriodId) => void;
  paint: (period: StatsPeriodId) => void;
};

/**
 * Estadísticas (móvil): Hoy / Ayer / Últimos 7 días / Mes — misma lógica que PC.
 * Chips en StatsCategoryTabs. El select vive en root para que late-chrome
 * no aborte listeners ni repinte «semana» encima del toque del usuario.
 */
function mountStatsPeriodTabs(root: HTMLElement) {
  if (!isAdminApp) return;
  type Period = StatsPeriodId;
  const histRoot = root as HTMLElement & { __wkStatsPeriodCtl?: StatsPeriodCtl };

  // Ocultar fila legacy de Frame1 (Hoy/Ayer/7d): los chips viven en StatsCategoryTabs.
  const sharedRow = root.querySelector<HTMLElement>('[data-proto-stats-period-row]');
  const legacyHoy = root.querySelector<HTMLElement>('[data-figma-id="586:2004"]');
  if (sharedRow && legacyHoy?.parentElement) {
    legacyHoy.parentElement.style.setProperty('display', 'none', 'important');
    legacyHoy.parentElement.setAttribute('aria-hidden', 'true');
  }

  const collectChips = (scope: ParentNode): { period: Period; el: HTMLElement }[] =>
    Array.from(scope.querySelectorAll<HTMLElement>('[data-proto-stats-period]'))
      .map((el) => {
        const raw = el.getAttribute('data-proto-stats-period') || '';
        const period: Period | null =
          raw === 'dia' || raw === 'ayer' || raw === 'semana' || raw === 'mes'
            ? raw
            : null;
        return period ? { period, el } : null;
      })
      .filter((x): x is { period: Period; el: HTMLElement } => !!x);

  let chips: { period: Period; el: HTMLElement }[] = sharedRow
    ? collectChips(sharedRow)
    : [];

  // Fallback: chips Figma de «Ventas hoy» (+ Mes si faltaba).
  if (chips.length < 2) {
    const chipSpecs: { id: string; period: Period }[] = [
      { id: '586:2004', period: 'dia' },
      { id: '586:2006', period: 'ayer' },
      { id: '586:2008', period: 'semana' },
    ];
    chips = chipSpecs
      .map((s) => {
        const el = root.querySelector<HTMLElement>(`[data-figma-id="${s.id}"]`);
        return el ? { period: s.period, el } : null;
      })
      .filter((x): x is { period: Period; el: HTMLElement } => !!x);

    const periodRow = chips[0]?.el.parentElement;
    if (periodRow) {
      periodRow.style.setProperty('overflow', 'visible', 'important');
      periodRow.style.setProperty('flex-wrap', 'wrap', 'important');
      let mesEl = periodRow.querySelector<HTMLElement>('[data-proto-stats-period="mes"]');
      if (!mesEl) {
        mesEl = document.createElement('div');
        mesEl.setAttribute('data-proto-stats-period', 'mes');
        mesEl.setAttribute('data-proto-live-ui', '1');
        Object.assign(mesEl.style, {
          background: '#ffffff',
          borderRadius: '9999px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '6px 14px',
          boxSizing: 'border-box',
          cursor: 'pointer',
          width: 'max-content',
          height: '32px',
          flexShrink: '0',
          boxShadow: '0px 1px 2px rgba(0, 0, 0, 0.05)',
          pointerEvents: 'auto',
        });
        const span = document.createElement('span');
        span.textContent = 'Mes';
        Object.assign(span.style, {
          fontFamily: "'Plus Jakarta Sans', 'Manrope', system-ui, sans-serif",
          fontSize: '12px',
          fontWeight: '600',
          color: '#434655',
          letterSpacing: '0.24px',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
        });
        mesEl.appendChild(span);
        periodRow.appendChild(mesEl);
      }
      if (!chips.some((c) => c.period === 'mes')) {
        chips.push({ period: 'mes', el: mesEl });
      }
    }
  }

  if (!chips.some((c) => c.period === 'mes')) {
    const mesEl = root.querySelector<HTMLElement>('[data-proto-stats-period="mes"]');
    if (mesEl) chips.push({ period: 'mes', el: mesEl });
  }

  if (chips.length < 2) return;

  const chipByPeriod = new Map(chips.map((c) => [c.period, c.el]));

  const money = (n: number) =>
    `$ ${Math.round(n).toLocaleString('es-CO')}`;

  const setText = (figmaId: string, value: string) => {
    const el = root.querySelector<HTMLElement>(`[data-figma-id="${figmaId}"]`);
    if (!el) return;
    el.textContent = value;
  };

  const paintPeriod = (period: Period) => {
    // Re-query: React puede haber recreado nodos
    const live = Array.from(
      root.querySelectorAll<HTMLElement>('[data-proto-stats-period]'),
    ).filter((el) => {
      const row = el.closest('[data-proto-stats-period-row]');
      if (sharedRow && !row) return false; // ignorar legacy oculto
      return true;
    });
    const list = live.length >= 2 ? live : chips.map((c) => c.el);
    list.forEach((el) => {
      const p = el.getAttribute('data-proto-stats-period');
      const on = p === period;
      el.style.background = on ? '#2457c5' : '#ffffff';
      el.style.boxShadow = on ? 'none' : '0px 1px 2px rgba(0, 0, 0, 0.05)';
      const span = el.querySelector<HTMLElement>('span');
      if (span) {
        span.style.color = on ? '#ffffff' : '#434655';
        span.style.fontWeight = '600';
      }
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  };

  const paceFromPedidos = (p: Period, pedidos: number) => {
    if (p === 'dia' || p === 'ayer') {
      const hours =
        p === 'dia' ? Math.max(1, new Date().getHours() || 1) : 12;
      const rate = pedidos / hours;
      return `${rate.toFixed(1).replace('.', ',')} / hr`;
    }
    const days = p === 'semana' ? 7 : 30;
    return `~${Math.round(pedidos / days)} / día`;
  };

  const applyProto = async (period: Period) => {
    writeStoredStatsPeriod(period);
    const { statsForPeriod } = await import('@/desktop/adminCatalog');
    const s = statsForPeriod(period);
    setText('586:2071', s.netSales);
    setText('586:2083', s.yesterdayCut.replace(/^Semana ant\.\s*/i, '').replace(/^Anteayer\s*/i, ''));
    const cutLabel = root.querySelector<HTMLElement>('[data-figma-id="586:2081"]');
    if (cutLabel) {
      cutLabel.textContent =
        period === 'dia'
          ? 'Ayer al corte'
          : period === 'ayer'
            ? 'Anteayer'
            : period === 'semana'
              ? 'Semana anterior'
              : 'Mes anterior';
    }
    setText('733:8181', s.grossProfit);
    setText('733:8183', s.margin);
    setText('586:2043', s.variation);
    const varLabel = root.querySelector<HTMLElement>('[data-figma-id="586:2041"]');
    if (varLabel) {
      varLabel.textContent =
        period === 'dia'
          ? 'Variación neta vs ayer'
          : period === 'ayer'
            ? 'Variación neta vs anteayer'
            : period === 'semana'
              ? 'Variación neta vs sem. ant.'
              : 'Variación neta vs mes ant.';
    }
    setText('733:8202', s.ordersCount.replace('órdenes', 'ordenes'));
    // Ritmo: sin prefijo "Ritmo:" (el pill ya lo etiqueta)
    setText(
      '733:8203',
      s.pace.replace(/^Ritmo:\s*/i, '').trim() || s.pace,
    );
    setText('586:2103', s.minSale);
    setText('733:8193', s.missingMin);
    setText('733:8197', `${s.completedPct}%`);
    const bar = root.querySelector<HTMLElement>('[data-figma-id="586:2105"]');
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, s.completedPct))}%`;
    setText('738:8997', s.topDayNote);
    setText('738:8977', s.topDay);
    setText('738:8979', s.topDaySales);
    const chartTitle = root.querySelector<HTMLElement>('[data-figma-id="738:8904"]');
    if (chartTitle) chartTitle.textContent = s.chartTitle;

    try {
      const api = await import('@/shared/api/adminOpsApi');
      const [r, canal] = await Promise.all([
        api.fetchStatsResumen(period),
        api.fetchStatsCanal(period).catch(() => null),
      ]);
      if (r && typeof r.ventas_netas === 'number') {
        setText('586:2071', money(r.ventas_netas));
        setText('733:8202', `${r.pedidos} ordenes`);
        setText('733:8203', paceFromPedidos(period, r.pedidos || 0));
        if (r.ticket_promedio != null) {
          setText('586:2083', `Ticket prom. ${money(r.ticket_promedio)}`);
        }

        const util =
          canal && typeof canal.total_utilidades === 'number'
            ? canal.total_utilidades
            : null;
        if (util != null) {
          setText('733:8181', money(util));
          const margenPct =
            r.ventas_netas > 0
              ? Math.round((100 * util) / r.ventas_netas)
              : 0;
          setText('733:8183', `${margenPct}% margen`);
        }

        // Variación neta: hoy vs ayer (único par de periodos consecutivos en la API)
        if (period === 'dia') {
          try {
            const prev = await api.fetchStatsResumen('ayer');
            if (prev && typeof prev.ventas_netas === 'number') {
              const delta = r.ventas_netas - prev.ventas_netas;
              const sign = delta > 0 ? '+' : '';
              setText('586:2043', `${sign}${money(delta)}`);
              if (varLabel) varLabel.textContent = 'Variación neta vs ayer';
            }
          } catch {
            /* sin variación */
          }
        } else if (util != null) {
          // Sin periodo anterior comparable: no dejar cifras de prototipo
          setText('586:2043', '—');
          if (varLabel) {
            varLabel.textContent =
              period === 'ayer'
                ? 'Variación neta vs anteayer'
                : period === 'semana'
                  ? 'Variación neta vs sem. ant.'
                  : 'Variación neta vs mes ant.';
          }
        }
      }
    } catch {
      /* prototipo */
    }

    try {
      // Cada cuadro usa su propio toggle Ventas / Utilidades
      await paintStatsMetric(root, period, 'ventas', 'all');
    } catch {
      /* prototipo */
    }
  };

  const selectPeriod = (period: Period) => {
    paintPeriod(period);
    void applyProto(period);
  };

  // Siempre actualizar el ctl del root (closures frescas, sin abortar toques).
  histRoot.__wkStatsPeriodCtl = {
    select: selectPeriod,
    paint: paintPeriod,
  };

  chips.forEach(({ el, period }) => {
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.style.cursor = 'pointer';
    el.style.pointerEvents = 'auto';
    el.style.opacity = '1';
    el.removeAttribute('aria-disabled');
    el.removeAttribute('data-proto-dead');
    el.setAttribute('data-proto-stats-period', period);
    el.setAttribute('data-proto-local-ui', '1');
    el.setAttribute('data-proto-inert', '1');
    markPressable(el);
    if (el.getAttribute('data-proto-period-wired') === '1') return;
    el.setAttribute('data-proto-period-wired', '1');
    // pointerdown directo: no depende de custom events ni de remounts
    el.addEventListener(
      'pointerdown',
      (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const p = (el.getAttribute('data-proto-stats-period') || period) as Period;
        histRoot.__wkStatsPeriodCtl?.select(p);
      },
      { capture: true },
    );
  });

  const stored = readStoredStatsPeriod();
  const initial: Period =
    chipByPeriod.has(stored)
      ? stored
      : chipByPeriod.has('dia')
        ? 'dia'
        : chips[0].period;

  // Solo pintar/cargar la 1ª vez: remounts no deben pisar la selección del usuario.
  if (root.getAttribute('data-proto-stats-period-ready') !== '1') {
    root.setAttribute('data-proto-stats-period-ready', '1');
    paintPeriod(initial);
    void applyProto(initial);
  } else {
    paintPeriod(readStoredStatsPeriod());
  }
}

/** Tabs de categoría Estadísticas: toda la celda navega (no solo el texto). */
function wireStatsCategoryTabs(root: HTMLElement) {
  if (!isAdminApp) return;
  const actionByTab: Record<string, string> = {
    'ventas-hoy': 'ventas hoy',
    'ventas-canal': 'ventas por',
    'platos-insumos': 'platos e',
  };
  root.querySelectorAll<HTMLElement>('[data-stats-tab]').forEach((cell) => {
    const tab = cell.getAttribute('data-stats-tab') || '';
    const action = actionByTab[tab];
    if (!action) return;
    cell.setAttribute('data-proto-action', action);
    cell.setAttribute('aria-label', cell.getAttribute('aria-label') || action);
    markPressable(cell);
    // Evitar que spans/iconos hijos se coman el hit con otro label
    cell.querySelectorAll<HTMLElement>('.proto-pressable').forEach((child) => {
      if (child === cell) return;
      clearPressable(child);
      child.style.pointerEvents = 'none';
    });
  });
}

const INV_LIST_SEL = '[data-figma-id="404:3727"]';
const INV_HEADER_ID = '404:3728';

type InvFilter = 'todos' | 'alerta' | 'proximo' | 'ok';

function inventoryListHost(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>(INV_LIST_SEL);
}

function inventoryProductRows(root: HTMLElement): HTMLElement[] {
  const list = inventoryListHost(root);
  if (!list) return [];
  return Array.from(list.children).filter((el): el is HTMLElement => {
    if (!(el instanceof HTMLElement)) return false;
    if (el.getAttribute('data-figma-id') === INV_HEADER_ID) return false;
    return el.hasAttribute('data-proto-inv-row') || !!el.querySelector('[data-figma-id^="752:1942"]');
  });
}

function invKindFromEstado(estado: string): InvFilter {
  if (estado === 'agotado' || estado === 'bajo') return 'alerta';
  if (estado === 'proximo') return 'proximo';
  return 'ok';
}

function fmtInvQty(n: number, unit: string): string {
  const rounded = Math.round(Number(n) * 1000) / 1000;
  const s = Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded).replace('.', ',');
  const u = (unit || '').trim();
  return u ? `${s} ${u}` : s;
}

function invStatusStyle(estado: string): { bg: string; color: string; label: string } {
  if (estado === 'agotado') {
    return { bg: '#fde7e7', color: '#b91c1c', label: 'Agotado' };
  }
  if (estado === 'bajo') {
    return { bg: '#fde7e7', color: '#991b1b', label: 'Debajo del mínimo' };
  }
  if (estado === 'proximo') {
    return { bg: '#faf0d1', color: '#cc9e15', label: 'Próximo' };
  }
  return { bg: '#ffffff', color: '#111827', label: 'Disponible' };
}

/**
 * Rellena el listado Figma de Inventario con el mismo /api/v1/insumos que usa PC.
 */
function hydrateInventoryLiveStock(root: HTMLElement, force = false): void {
  if (!isAdminApp) return;
  const list = inventoryListHost(root);
  if (!list) return;
  if (list.getAttribute('data-proto-inv-live-pending') === '1') return;
  if (!force && list.getAttribute('data-proto-inv-live') === '1') return;
  list.setAttribute('data-proto-inv-live-pending', '1');

  void (async () => {
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const catalog = await import('@/desktop/adminCatalog');
      const rows = await api.fetchInsumos(false);
      const sorted = rows.slice().sort((a, b) => {
        const byStatus =
          catalog.stockStatusRank(a.estado) - catalog.stockStatusRank(b.estado);
        if (byStatus !== 0) return byStatus;
        return a.nombre.localeCompare(b.nombre, 'es');
      });

      Array.from(list.children).forEach((child) => {
        if (child.getAttribute('data-figma-id') === INV_HEADER_ID) return;
        child.remove();
      });

      const byId = new Map<number, (typeof sorted)[number]>();
      sorted.forEach((item, idx) => {
        byId.set(item.id_insumo, item);
        const style = invStatusStyle(item.estado);
        const kind = invKindFromEstado(item.estado);
        const row = document.createElement('div');
        row.setAttribute('data-proto-inv-row', '1');
        row.setAttribute('data-proto-inv-kind', kind);
        row.setAttribute('data-proto-inv-live-id', String(item.id_insumo));
        row.setAttribute('data-proto-action', 'detalle-carne');
        row.setAttribute('role', 'button');
        row.tabIndex = 0;
        Object.assign(row.style, {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          flexWrap: 'nowrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          width: '100%',
          maxWidth: '100%',
          height: 'max-content',
          flexShrink: '0',
          boxSizing: 'border-box',
          background: style.bg,
          overflow: 'visible',
          padding: '12px 20px',
          cursor: 'pointer',
          boxShadow: idx > 0 ? 'inset 0 1px 0 0 #000000' : 'none',
        });

        const nameCol = document.createElement('div');
        Object.assign(nameCol.style, {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          flex: '1 1 auto',
          width: 'auto',
          minWidth: '0',
          minHeight: '52px',
          gap: '2px',
          overflow: 'visible',
        });

        const nameEl = document.createElement('span');
        // Unidad solo en Stock / Mín.; no repetir «(kg)» en el nombre.
        nameEl.textContent = catalog.displayInsumoName(item.nombre, item.unidad);
        Object.assign(nameEl.style, {
          fontFamily: "'Manrope', system-ui, sans-serif",
          fontSize: '16px',
          fontWeight: '800',
          color: '#111827',
          lineHeight: '20px',
          whiteSpace: 'normal',
        });

        const statusEl = document.createElement('span');
        statusEl.textContent = style.label;
        Object.assign(statusEl.style, {
          fontFamily: "'Manrope', system-ui, sans-serif",
          fontSize: '14px',
          fontWeight: '700',
          color: style.color,
          lineHeight: '18px',
          whiteSpace: 'normal',
        });

        const stockEl = document.createElement('span');
        stockEl.setAttribute('data-proto-inv-stock-val', '1');
        stockEl.textContent = fmtInvQty(item.cantidad_actual, item.unidad);
        Object.assign(stockEl.style, {
          fontFamily: "'Manrope', system-ui, sans-serif",
          fontSize: '16px',
          fontWeight: '700',
          color: '#111827',
          display: 'block',
          flex: '0 0 72px',
          width: '72px',
          maxWidth: '72px',
          minWidth: '72px',
          textAlign: 'center',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        });

        const minEl = document.createElement('span');
        minEl.textContent = fmtInvQty(item.stock_minimo, item.unidad);
        Object.assign(minEl.style, {
          fontFamily: "'Manrope', system-ui, sans-serif",
          fontSize: '16px',
          fontWeight: '600',
          color: '#14306c',
          display: 'block',
          flex: '0 0 72px',
          width: '72px',
          maxWidth: '72px',
          minWidth: '72px',
          textAlign: 'center',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        });

        nameCol.append(nameEl, statusEl);
        row.append(nameCol, stockEl, minEl);
        markPressable(row);
        list.appendChild(row);
      });

      (
        root as HTMLElement & {
          __wkInvById?: Map<number, (typeof sorted)[number]>;
        }
      ).__wkInvById = byId;
      list.setAttribute('data-proto-inv-live', '1');
      mountInventoryStockFilter(root);
      mountInventoryInteractiveRows(root);
      (
        root as HTMLElement & { __wkApplyInvFilter?: () => void }
      ).__wkApplyInvFilter?.();
    } catch {
      /* si falla la API, se deja el mock Figma */
    } finally {
      list.removeAttribute('data-proto-inv-live-pending');
    }
  })();
}

function detailStatusBadge(status: string): { label: string; bg: string; color: string } {
  if (status === 'agotado') {
    return { label: 'Agotado', bg: '#fde7e7', color: '#a50d0d' };
  }
  if (status === 'bajo') {
    return { label: 'Bajo mínimo', bg: '#fde7e7', color: '#a50d0d' };
  }
  if (status === 'proximo') {
    return { label: 'Próximo', bg: '#faf0d1', color: '#cc9e15' };
  }
  return { label: 'Disponible', bg: '#e8f5e9', color: '#166534' };
}

function setTextPreserveLayout(el: HTMLElement | null, text: string) {
  if (!el) return;
  const nested = el.querySelector(':scope > span');
  if (nested instanceof HTMLElement && nested.childElementCount === 0) {
    nested.textContent = text;
    return;
  }
  el.textContent = text;
}

/**
 * Headers admin con botón Cerrar: título a la izquierda, 20px/800,
 * mismo inset (20px) que las cards — el export Figma centra en 200px / a veces 16px.
 */
function normalizeAdminCloseHeaders(root: HTMLElement) {
  if (!isAdminApp) return;

  const rows = new Set<HTMLElement>();
  root.querySelectorAll<HTMLElement>('[data-figma-id="752:2300"]').forEach((el) => {
    rows.add(el);
  });
  root.querySelectorAll<HTMLElement>('[data-figma-id="752:2293"]').forEach((closeBtn) => {
    const row = closeBtn.parentElement;
    if (row instanceof HTMLElement) rows.add(row);
  });

  for (const row of rows) {
    const bar = row.parentElement;
    if (bar instanceof HTMLElement) {
      bar.setAttribute('data-proto-admin-close-header', '1');
      bar.style.setProperty('width', '100%', 'important');
      bar.style.setProperty('max-width', '100%', 'important');
      bar.style.setProperty('align-self', 'stretch', 'important');
      bar.style.setProperty('overflow', 'visible', 'important');
    }

    row.style.setProperty('display', 'flex', 'important');
    row.style.setProperty('align-items', 'center', 'important');
    row.style.setProperty('justify-content', 'space-between', 'important');
    row.style.setProperty('padding-left', '20px', 'important');
    row.style.setProperty('padding-right', '20px', 'important');
    row.style.setProperty('gap', '12px', 'important');
    row.style.setProperty('width', '100%', 'important');
    row.style.setProperty('box-sizing', 'border-box', 'important');
    row.style.setProperty('overflow', 'visible', 'important');

    // Spacers Figma (112px) para centrar título: comen espacio y cortan «Editar pedido»
    Array.from(row.children).forEach((child) => {
      if (!(child instanceof HTMLElement)) return;
      if (child.getAttribute('data-figma-id')) return;
      if (child.getAttribute('aria-hidden') === 'true' || child.hasAttribute('aria-hidden')) {
        child.remove();
      }
    });

    const title =
      row.querySelector<HTMLElement>('[data-figma-id="752:2304"]') ||
      Array.from(row.querySelectorAll<HTMLElement>('span')).find((s) => {
        if (s.closest('[data-figma-id="752:2293"]')) return false;
        const t = (s.textContent || '').trim();
        return t.length > 0 && t.length < 40 && !/^cerrar$/i.test(t);
      });

    if (title) {
      const wrap = title.closest('[data-figma-id="752:2303"], [data-figma-id="752:2352"]') as
        | HTMLElement
        | null;
      const outer =
        (title.closest('[data-figma-id="752:2303"]') as HTMLElement | null) ||
        title.parentElement?.parentElement;
      [wrap, outer, title.parentElement].forEach((node) => {
        if (!(node instanceof HTMLElement) || node === title) return;
        node.style.setProperty('width', 'auto', 'important');
        node.style.setProperty('max-width', 'none', 'important');
        node.style.setProperty('flex', '1 1 auto', 'important');
        node.style.setProperty('min-width', '0', 'important');
        node.style.setProperty('align-items', 'flex-start', 'important');
        node.style.setProperty('overflow', 'visible', 'important');
      });

      title.style.setProperty('display', 'block', 'important');
      title.style.setProperty('justify-content', 'flex-start', 'important');
      title.style.setProperty('align-items', 'center', 'important');
      title.style.setProperty('text-align', 'left', 'important');
      title.style.setProperty('font-size', '20px', 'important');
      title.style.setProperty('font-weight', '800', 'important');
      title.style.setProperty('line-height', '28px', 'important');
      title.style.setProperty('letter-spacing', '-0.2px', 'important');
      title.style.setProperty('color', '#000000', 'important');
      title.style.setProperty('white-space', 'nowrap', 'important');
      title.style.setProperty('overflow', 'visible', 'important');
      title.style.setProperty('text-overflow', 'clip', 'important');
      // «Agregar  producto» del export → un solo espacio
      const raw = (title.textContent || '').replace(/\s+/g, ' ').trim();
      if (raw && title.childElementCount === 0) title.textContent = raw;
    }

    const closeBtn = row.querySelector<HTMLElement>('[data-figma-id="752:2293"]');
    if (closeBtn) {
      closeBtn.style.setProperty('flex', '0 0 auto', 'important');
      closeBtn.style.setProperty('background', '#ffffff', 'important');
      closeBtn.style.setProperty('box-shadow', 'inset 0 0 0 1px #93afeb', 'important');
      closeBtn.style.setProperty('border-radius', '90px', 'important');
    }
  }
}

/**
 * Detalle de insumo (Figma): hidrata stock seleccionado, hace editables
 * mínimo/unidad, guarda alerta y tabs Lotes / Movimientos.
 */
function mountStockDetailPanel(
  root: HTMLElement,
  navigate: (target: NavTarget) => void,
): void {
  if (!isAdminApp) return;
  const host =
    root.querySelector<HTMLElement>('[data-figma-id="404:3580"]') ||
    root.querySelector<HTMLElement>('[data-figma-id="752:2352"]')?.closest('div');
  if (!host && !root.querySelector('[data-figma-id="404:3587"]')) return;
  if (root.getAttribute('data-proto-stock-detail') === '1') return;
  root.setAttribute('data-proto-stock-detail', '1');

  // Marcar controles en sync para que el clic no se pierda / no quede «muerto».
  const addBtnEarly = root.querySelector<HTMLElement>('[data-figma-id="404:914"]');
  addBtnEarly?.setAttribute('data-proto-action', 'agregar');
  addBtnEarly?.setAttribute('role', 'button');
  addBtnEarly?.removeAttribute('data-proto-dead');
  addBtnEarly?.removeAttribute('data-proto-inert');

  const saveBtnEarly = root.querySelector<HTMLElement>('[data-figma-id="404:3591"]');
  saveBtnEarly?.setAttribute('data-proto-stock-save', '1');
  saveBtnEarly?.setAttribute('role', 'button');
  saveBtnEarly?.removeAttribute('data-proto-dead');
  saveBtnEarly?.removeAttribute('data-proto-inert');

  const closeBtnEarly = root.querySelector<HTMLElement>('[data-figma-id="752:2293"]');
  closeBtnEarly?.setAttribute('data-proto-action', 'cerrar');
  closeBtnEarly?.removeAttribute('data-proto-dead');

  const tabLotesEarly = root.querySelector<HTMLElement>('[data-figma-id="404:815"]');
  const tabMovesEarly = root.querySelector<HTMLElement>('[data-figma-id="404:817"]');
  tabLotesEarly?.setAttribute('data-proto-stock-tab-btn', 'lotes');
  tabMovesEarly?.setAttribute('data-proto-stock-tab-btn', 'movimientos');
  tabLotesEarly?.setAttribute('role', 'tab');
  tabMovesEarly?.setAttribute('role', 'tab');
  tabLotesEarly?.removeAttribute('data-proto-dead');
  tabMovesEarly?.removeAttribute('data-proto-dead');
  if (tabLotesEarly) markPressable(tabLotesEarly);
  if (tabMovesEarly) markPressable(tabMovesEarly);
  if (addBtnEarly) markPressable(addBtnEarly);
  if (saveBtnEarly) markPressable(saveBtnEarly);
  if (closeBtnEarly) markPressable(closeBtnEarly);

  void (async () => {
    const catalog = await import('@/desktop/adminCatalog');
    const item = catalog.getSelectedStock();
    const auth = getAuthState().auth;
    const actor =
      (auth?.name || '').trim() ||
      (auth?.email || '').split('@')[0] ||
      item.savedBy ||
      'Usuario';

    const titleEl = root.querySelector<HTMLElement>('[data-figma-id="752:2304"]');
    const titleWraps = [
      root.querySelector<HTMLElement>('[data-figma-id="752:2352"]'),
      root.querySelector<HTMLElement>('[data-figma-id="752:2303"]'),
    ];
    // Título = solo lectura (antes se convertía en select de productos).
    titleWraps.forEach((node) => node?.setAttribute('data-proto-readonly', '1'));
    if (titleEl) {
      if (titleEl.querySelector('select, input, textarea')) {
        demoteToPlainText(titleEl, item.name);
      }
      titleEl.setAttribute('data-proto-readonly', '1');
      setTextPreserveLayout(titleEl, item.name);
      clearPressable(titleEl);
      titleEl.style.cursor = 'default';
      titleEl.removeAttribute('data-proto-action');
      titleEl.style.setProperty('justify-content', 'flex-start', 'important');
      titleEl.style.setProperty('text-align', 'left', 'important');
      titleEl.style.setProperty('font-size', '20px', 'important');
      titleEl.style.setProperty('font-weight', '800', 'important');
    }
    normalizeAdminCloseHeaders(root);

    const stockEl = root.querySelector<HTMLElement>('[data-figma-id="404:911"]');
    const stockRow = root.querySelector<HTMLElement>('[data-figma-id="404:910"]');
    stockRow?.setAttribute('data-proto-readonly', '1');
    if (stockEl) {
      stockEl.setAttribute('data-proto-readonly', '1');
      if (stockEl.querySelector('select, input, textarea')) {
        demoteToPlainText(stockEl, formatStockDisplayValue(item.stockValue));
      }
      setTextPreserveLayout(stockEl, formatStockDisplayValue(item.stockValue));
      expandStockValueLayout(stockEl);
    }

    const unitEl = root.querySelector<HTMLElement>('[data-figma-id="404:912"]');
    if (unitEl) {
      unitEl.setAttribute('data-proto-readonly', '1');
      if (unitEl.querySelector('select, input, textarea')) {
        demoteToPlainText(unitEl, item.unit);
      }
      setTextPreserveLayout(unitEl, item.unit);
    }

    const badgeWrap = root.querySelector<HTMLElement>('[data-figma-id="404:908"]');
    const badgeEl = root.querySelector<HTMLElement>('[data-figma-id="404:909"]');
    const badge = detailStatusBadge(item.status);
    if (badgeWrap) {
      badgeWrap.style.background = badge.bg;
    }
    if (badgeEl) {
      badgeEl.textContent = badge.label;
      badgeEl.style.color = badge.color;
    }

    const gapEl = root.querySelector<HTMLElement>('[data-figma-id="404:913"]');
    const gap = catalog.gapToMinLabel(item);
    if (gapEl) {
      if (gap) {
        gapEl.style.display = '';
        gapEl.textContent = gap;
      } else {
        gapEl.style.display = 'none';
      }
    }

    const auditEl = root.querySelector<HTMLElement>('[data-figma-id="404:3592"]');
    if (auditEl) {
      const stamp = item.lastChange && item.lastChange !== '—' ? item.lastChange : 'sin cambios previos';
      setTextPreserveLayout(
        auditEl,
        `Se guardará con tu usuario: ${actor}. Último cambio:\n${stamp}.`,
      );
    }

    // Stock mínimo → input numérico con valor actual
    const minShell = root.querySelector<HTMLElement>('[data-figma-id="404:3587"]');
    let minInput = minShell?.querySelector<HTMLInputElement>('input');
    if (minShell && !minInput) {
      const span =
        minShell.querySelector<HTMLElement>('[data-figma-id="404:826"]') ||
        minShell.querySelector<HTMLElement>('span');
      if (span) {
        makeEditable(span);
        minInput = minShell.querySelector('input');
      }
    }
    if (minInput) {
      minInput.type = 'number';
      minInput.step = 'any';
      minInput.min = '0';
      minInput.inputMode = 'decimal';
      minInput.value = String(item.minValue).replace(',', '.');
      minInput.placeholder = '0';
      minInput.setAttribute('data-proto-stock-min', '1');
      minInput.setAttribute('aria-label', 'Stock mínimo');
    }

    // Unidad → select
    const unitShell = root.querySelector<HTMLElement>('[data-figma-id="404:3590"]');
    let unitSelect = unitShell?.querySelector<HTMLSelectElement>('select');
    if (unitShell && !unitSelect) {
      const span =
        unitShell.querySelector<HTMLElement>('[data-figma-id="404:822"]') ||
        unitShell.querySelector<HTMLElement>('span');
      if (span) {
        span.textContent = catalog.unitLabelFromCode(item.unit);
        makeEditable(span);
        unitSelect = unitShell.querySelector('select');
      }
    }
    if (unitSelect) {
      unitSelect.setAttribute('data-proto-stock-unit', '1');
      unitSelect.setAttribute('aria-label', 'Unidad');
      unitSelect.classList.add('proto-field', 'proto-field--select');
      // Asegurar flecha CSS (el shorthand background: la tapaba antes).
      unitSelect.style.setProperty('background-color', 'transparent');
      unitSelect.style.removeProperty('background');
      unitSelect.style.setProperty('padding-right', '36px', 'important');
      unitSelect.style.setProperty('overflow', 'visible', 'important');
      unitShell?.style.setProperty('overflow', 'visible', 'important');
      const wanted = catalog.unitLabelFromCode(item.unit);
      Array.from(unitSelect.options).forEach((o) => {
        o.selected = o.value === wanted || o.textContent === wanted;
      });
      if (!Array.from(unitSelect.options).some((o) => o.selected && o.value)) {
        unitSelect.value = wanted;
      }
    }

    // Lot card hydrate
    const lotCode = root.querySelector<HTMLElement>('[data-figma-id="404:917"]');
    setTextPreserveLayout(lotCode, item.lot.code);
    const lotAvail = root.querySelector<HTMLElement>('[data-figma-id="404:922"]');
    setTextPreserveLayout(lotAvail, item.lot.availableReceived);
    const lotDates = root.querySelector<HTMLElement>('[data-figma-id="404:925"]');
    setTextPreserveLayout(lotDates, item.lot.receptionExpires);
    const lotProv = root.querySelector<HTMLElement>('[data-figma-id="404:928"]');
    setTextPreserveLayout(lotProv, item.lot.provider);
    const lotRecv = root.querySelector<HTMLElement>('[data-figma-id="404:931"]');
    setTextPreserveLayout(lotRecv, item.lot.receivedBy);

    const lotBadge = root.querySelector<HTMLElement>('[data-figma-id="404:918"]');
    if (lotBadge) {
      if (item.lot.badge) {
        lotBadge.style.display = '';
        const t = lotBadge.querySelector('span');
        if (t) t.textContent = item.lot.badge;
      } else {
        lotBadge.style.display = 'none';
      }
    }

    // Tabs Lotes / Movimientos
    const tabLotes =
      tabLotesEarly || root.querySelector<HTMLElement>('[data-figma-id="404:815"]');
    const tabMoves =
      tabMovesEarly || root.querySelector<HTMLElement>('[data-figma-id="404:817"]');
    const lotCard = root.querySelector<HTMLElement>('[data-figma-id="404:3594"]');
    const tabsHost = root.querySelector<HTMLElement>('[data-figma-id="752:2084"]');

    let movesPanel = root.querySelector<HTMLElement>('[data-proto-stock-moves-panel]');
    if (!movesPanel && tabsHost && lotCard) {
      movesPanel = document.createElement('div');
      movesPanel.setAttribute('data-proto-stock-moves-panel', '1');
      movesPanel.style.cssText = [
        'display:none',
        'width:362px',
        'max-width:100%',
        'box-sizing:border-box',
        'background:#ffffff',
        'box-shadow:inset 0 0 0 1px #5c6270',
        'border-radius:18px',
        'padding:16px 20px',
        'flex-direction:column',
        'gap:10px',
      ].join(';');
      lotCard.after(movesPanel);
    }

    const paintMoves = (rows: { title: string; when: string }[]) => {
      if (!movesPanel) return;
      movesPanel.innerHTML = '';
      if (rows.length === 0) {
        const empty = document.createElement('p');
        empty.textContent = 'Sin movimientos para este insumo.';
        empty.style.cssText =
          'margin:0;font:500 16px/24px Manrope,system-ui,sans-serif;color:#5c6270';
        movesPanel.appendChild(empty);
        return;
      }
      for (const row of rows) {
        const line = document.createElement('div');
        line.style.cssText =
          'display:flex;flex-direction:column;gap:2px;padding:8px 0;border-bottom:1px solid #e8ecf4';
        const strong = document.createElement('strong');
        strong.textContent = row.title;
        strong.style.cssText =
          'font:800 16px/24px Manrope,system-ui,sans-serif;color:#000';
        const small = document.createElement('small');
        small.textContent = row.when;
        small.style.cssText =
          'font:500 14px/20px Manrope,system-ui,sans-serif;color:#5c6270';
        line.append(strong, small);
        movesPanel.appendChild(line);
      }
    };

    const protoMoves = catalog.MOVEMENTS.filter((m) => m.product === item.name).map(
      (m) => ({
        title: `${m.label} - ${m.qty}`,
        when: m.when,
      }),
    );
    paintMoves(protoMoves);

    const liveId = item.id.startsWith('live-')
      ? Number(item.id.replace(/^live-/, ''))
      : NaN;
    if (Number.isFinite(liveId)) {
      void import('@/shared/api/adminOpsApi')
        .then(async (api) => {
          const [lotes, movs] = await Promise.all([
            api.fetchLotes(liveId).catch(() => []),
            api.fetchMovimientosStock(80).catch(() => []),
          ]);
          if (lotes[0]) {
            const L = lotes[0];
            setTextPreserveLayout(
              lotCode,
              L.num_lote || `L-${L.id_lote}`,
            );
            setTextPreserveLayout(
              lotAvail,
              `${L.cantidad_restante} / ${L.cantidad} ${L.unidad || item.unit}`,
            );
            const recv = L.fecha || '—';
            const exp = L.vencimiento || '—';
            setTextPreserveLayout(lotDates, `${recv} - ${exp}`);
            setTextPreserveLayout(lotProv, L.proveedor || '—');
            setTextPreserveLayout(
              lotRecv,
              L.actor_sub || item.lot.receivedBy || '—',
            );
          }
          const mine = movs
            .filter((m) => m.id_insumo === liveId)
            .slice(0, 12)
            .map((m) => ({
              title: `${m.tipo} - ${m.cantidad} ${m.unidad}`,
              when: m.creado_en
                ? new Date(m.creado_en).toLocaleString('es-CO', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '—',
            }));
          if (mine.length) paintMoves(mine);
        })
        .catch(() => {
          /* mock ok */
        });
    }

    const styleTab = (el: HTMLElement | null, active: boolean) => {
      if (!el) return;
      el.style.background = active ? '#ffffff' : '#dde5f9';
      const label = el.querySelector('span');
      if (label) {
        label.style.color = active ? '#2457c5' : '#5c6270';
        label.style.fontWeight = active ? '600' : '800';
      }
      el.setAttribute('aria-selected', active ? 'true' : 'false');
    };

    const setTab = (tab: 'lotes' | 'movimientos') => {
      root.setAttribute('data-proto-stock-tab', tab);
      styleTab(tabLotes, tab === 'lotes');
      styleTab(tabMoves, tab === 'movimientos');
      if (lotCard) lotCard.style.display = tab === 'lotes' ? '' : 'none';
      if (movesPanel) {
        movesPanel.style.display = tab === 'movimientos' ? 'flex' : 'none';
      }
    };

    setTab('lotes');

    (
      root as HTMLElement & {
        __wkStockDetailSave?: () => Promise<void>;
        __wkStockDetailTab?: (tab: 'lotes' | 'movimientos') => void;
      }
    ).__wkStockDetailTab = setTab;

    (
      root as HTMLElement & {
        __wkStockDetailSave?: () => Promise<void>;
      }
    ).__wkStockDetailSave = async () => {
      const { showAuthToast } = await import('@/shared/auth/uiToast');
      const rawMin =
        root.querySelector<HTMLInputElement>('[data-proto-stock-min]')?.value ??
        minInput?.value ??
        '';
      const minNum = Number.parseFloat(String(rawMin).replace(',', '.'));
      if (!Number.isFinite(minNum) || minNum < 0) {
        showAuthToast('Indica un stock mínimo válido (≥ 0).', 'err');
        return;
      }
      const unitRaw =
        root.querySelector<HTMLSelectElement>('[data-proto-stock-unit]')?.value ||
        unitSelect?.value ||
        item.unitLabel;
      const unitCode = catalog.unitCodeFromLabel(unitRaw);
      const nowLabel = new Date().toLocaleString('es-CO', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });

      if (Number.isFinite(liveId)) {
        try {
          const api = await import('@/shared/api/adminOpsApi');
          const updated = await api.actualizarAlertaInsumo(liveId, {
            stock_minimo: minNum,
            unidad: unitCode,
          });
          catalog.setSelectedLiveStock(
            catalog.applyStockAlertDraft(
              catalog.stockItemFromLive(updated),
              updated.stock_minimo,
              updated.unidad,
              { savedBy: actor, lastChange: `${actor}, ${nowLabel}` },
            ),
          );
          showAuthToast(updated.mensaje || 'Alerta guardada', 'ok');
          navigate('inventario');
          return;
        } catch (ex) {
          const msg = ex instanceof Error ? ex.message : '';
          showAuthToast(
            msg || 'No se pudo guardar la alerta. Revisa la conexión.',
            'err',
          );
          return;
        }
      }

      const drafted = catalog.applyStockAlertDraft(item, minNum, unitCode, {
        savedBy: actor,
        lastChange: `${actor}, ${nowLabel}`,
      });
      catalog.setSelectedLiveStock(drafted);
      showAuthToast('Alerta de stock actualizada', 'ok');
      navigate('inventario');
    };
  })();
}

/**
 * Inventario móvil: Todos / En alerta / Próximos / Disponibles (chips compactos)
 * en una fila tipo Figma + búsqueda. El icono de sliders se oculta (ya no hace falta).
 */
function mountInventoryStockFilter(root: HTMLElement) {
  if (!isAdminApp) return;
  const chipRow = root.querySelector<HTMLElement>('[data-figma-id="138:1575"]');
  const allChip = root.querySelector<HTMLElement>('[data-figma-id="138:1576"]');
  const alertChip = root.querySelector<HTMLElement>('[data-figma-id="138:1578"]');
  const iconBtn = root.querySelector<HTMLElement>('[data-figma-id="138:1580"]');
  if (!allChip || !alertChip || !chipRow) return;

  const rows = inventoryProductRows(root);
  if (!rows.length) return;

  const chipShell = chipRow.parentElement;
  if (chipShell) {
    chipShell.style.setProperty('height', 'auto', 'important');
    chipShell.style.setProperty('max-height', 'none', 'important');
    chipShell.style.setProperty('overflow', 'visible', 'important');
  }

  const stateKey = 'wkInvFilter';
  const host = chipRow as HTMLElement & {
    [stateKey]?: { mode: InvFilter; query: string };
  };
  if (!host[stateKey]) {
    host[stateKey] = { mode: 'todos', query: '' };
  }
  const state = host[stateKey];

  // Limpiar menú viejo del icono, si quedó de un pase anterior.
  root.querySelectorAll<HTMLElement>('[data-proto-inv-more-menu]').forEach((el) => {
    el.remove();
  });

  const rowKind = (el: HTMLElement): InvFilter => {
    const tagged = el.getAttribute('data-proto-inv-kind') as InvFilter | null;
    if (tagged === 'alerta' || tagged === 'proximo' || tagged === 'ok') return tagged;
    const t = (el.textContent || '').toLowerCase();
    if (/agotado|debajo del m[ií]nimo|bajo m[ií]nimo/.test(t)) return 'alerta';
    if (/pr[oó]ximo/.test(t)) return 'proximo';
    return 'ok';
  };

  const styleChipCompact = (el: HTMLElement) => {
    el.style.setProperty('width', 'auto', 'important');
    el.style.setProperty('min-width', '0', 'important');
    el.style.setProperty('max-width', 'none', 'important');
    el.style.setProperty('height', 'max-content', 'important');
    el.style.setProperty('flex', '0 0 auto', 'important');
    el.style.setProperty('padding', '7px 10px', 'important');
    el.style.setProperty('box-sizing', 'border-box', 'important');
    el.style.setProperty('border-radius', '9999px', 'important');
    const span = el.querySelector('span');
    if (span) {
      span.style.fontSize = '13px';
      span.style.lineHeight = '15px';
      span.style.whiteSpace = 'nowrap';
    }
  };

  const ensureExtraChip = (key: InvFilter, label: string): HTMLElement => {
    const existing = chipRow.querySelector<HTMLElement>(
      `[data-proto-inv-filter="${key}"]`,
    );
    if (existing) {
      styleChipCompact(existing);
      return existing;
    }
    const chip = document.createElement('div');
    chip.setAttribute('data-proto-inv-filter', key);
    Object.assign(chip.style, {
      background: '#ffffff',
      boxShadow: 'inset 0 0 0 1px #93afeb',
      borderRadius: '9999px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '7px 10px',
      boxSizing: 'border-box',
      cursor: 'pointer',
      flex: '0 0 auto',
      width: 'auto',
      height: 'max-content',
    });
    const span = document.createElement('span');
    span.textContent = label;
    Object.assign(span.style, {
      fontFamily: "'Manrope', system-ui, sans-serif",
      color: '#111827',
      whiteSpace: 'nowrap',
      fontSize: '13px',
      fontWeight: '600',
      lineHeight: '15px',
    });
    chip.appendChild(span);
    if (iconBtn && iconBtn.parentElement === chipRow) {
      chipRow.insertBefore(chip, iconBtn);
    } else {
      chipRow.appendChild(chip);
    }
    return chip;
  };

  const proxChip = ensureExtraChip('proximo', 'Próximos');
  const okChip = ensureExtraChip('ok', 'Disponibles');
  const chips: { mode: InvFilter; el: HTMLElement }[] = [
    { mode: 'todos', el: allChip },
    { mode: 'alerta', el: alertChip },
    { mode: 'proximo', el: proxChip },
    { mode: 'ok', el: okChip },
  ];

  chips.forEach(({ el }) => styleChipCompact(el));

  const applyRows = () => {
    const mode = state.mode;
    const q = state.query.trim().toLowerCase();
    inventoryProductRows(root).forEach((row) => {
      const kind = rowKind(row);
      const byFilter = mode === 'todos' || mode === kind;
      const byQuery = !q || (row.textContent || '').toLowerCase().includes(q);
      if (byFilter && byQuery) {
        row.removeAttribute('data-proto-inv-hidden');
        row.style.setProperty('display', 'flex', 'important');
      } else {
        row.setAttribute('data-proto-inv-hidden', '1');
        row.style.setProperty('display', 'none', 'important');
      }
    });
  };

  (
    root as HTMLElement & { __wkApplyInvFilter?: () => void }
  ).__wkApplyInvFilter = applyRows;

  const paintChips = () => {
    chips.forEach(({ mode: m, el }) => {
      const on = state.mode === m;
      el.style.background = on ? '#eff1f5' : '#ffffff';
      el.style.boxShadow = on
        ? 'inset 0 0 0 1px #2457c5'
        : 'inset 0 0 0 1px #93afeb';
      const span = el.querySelector('span');
      if (span) {
        span.style.color = on ? '#2457c5' : '#111827';
        span.style.fontWeight = on ? '800' : '600';
      }
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  };

  const setMode = (next: InvFilter) => {
    state.mode = next;
    paintChips();
    applyRows();
  };

  // Fila compacta: 4 chips visibles (como Figma, pero más chicos).
  chipRow.style.setProperty('display', 'flex', 'important');
  chipRow.style.setProperty('flex-wrap', 'nowrap', 'important');
  chipRow.style.setProperty('align-items', 'center', 'important');
  chipRow.style.setProperty('gap', '6px', 'important');
  chipRow.style.setProperty('height', 'max-content', 'important');
  chipRow.style.setProperty('overflow', 'visible', 'important');
  chipRow.setAttribute('data-proto-inv-filters-mounted', '1');

  chips.forEach(({ mode: m, el }) => {
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.style.cursor = 'pointer';
    el.setAttribute('data-proto-local-ui', '1');
    el.removeAttribute('data-proto-inert');
    el.removeAttribute('data-proto-dead');
    el.removeAttribute('data-proto-live-ui');
    el.setAttribute('data-proto-inv-filter', m);
    markPressable(el);
    el.onclick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      setMode(m);
    };
    el.onkeydown = (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      setMode(m);
    };
    if (el.getAttribute('data-proto-inv-filter-wired') !== '1') {
      el.setAttribute('data-proto-inv-filter-wired', '1');
      el.addEventListener('wk-inv-filter', () => {
        const key = (el.getAttribute('data-proto-inv-filter') ||
          'todos') as InvFilter;
        setMode(key);
      });
    }
  });

  // Icono Figma: sobra con los 4 chips; lo ocultamos para no apretar la fila.
  if (iconBtn) {
    iconBtn.style.setProperty('display', 'none', 'important');
    iconBtn.setAttribute('data-proto-dead', '1');
    iconBtn.onclick = null;
  }

  paintChips();
  applyRows();

  // Búsqueda
  const searchShell = root.querySelector<HTMLElement>('[data-figma-id="138:1586"]');
  const searchSpan = root.querySelector<HTMLElement>('[data-figma-id="134:1472"]');
  if (searchShell && searchSpan && searchShell.getAttribute('data-proto-inv-search') !== '1') {
    searchShell.setAttribute('data-proto-inv-search', '1');
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = 'Buscar producto o código';
    input.setAttribute('data-proto-live-ui', '1');
    input.setAttribute('aria-label', 'Buscar producto o código');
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
    searchSpan.style.display = 'none';
    searchShell.appendChild(input);
    input.addEventListener('input', () => {
      state.query = input.value;
      applyRows();
    });
  } else {
    const existing = searchShell?.querySelector<HTMLInputElement>('input[type="search"]');
    if (existing) {
      existing.oninput = () => {
        state.query = existing.value;
        applyRows();
      };
    }
  }
}

/**
 * Inventario móvil: cada fila/celda es interactiva.
 * Filas hidratadas desde API ya vienen listas; aquí solo se ajusta layout mock.
 */
function mountInventoryInteractiveRows(root: HTMLElement) {
  if (!isAdminApp) return;
  const rows = inventoryProductRows(root);
  if (!rows.length) return;

  const parseQty = (raw: string) => {
    const m = (raw || '').replace(/\s+/g, ' ').trim().match(/^([\d.,]+)\s*(.*)$/);
    if (!m) return { n: 0, unit: '' };
    const n = Number.parseFloat(m[1].replace(',', '.'));
    return { n: Number.isFinite(n) ? n : 0, unit: (m[2] || '').trim() };
  };
  rows.forEach((row) => {
    const hidden = row.getAttribute('data-proto-inv-hidden') === '1';
    row.style.setProperty('display', hidden ? 'none' : 'flex', 'important');
    row.style.setProperty('flex-direction', 'row', 'important');
    row.style.setProperty('flex-wrap', 'nowrap', 'important');
    row.style.setProperty('align-items', 'center', 'important');
    row.style.setProperty('justify-content', 'space-between', 'important');
    row.style.setProperty('gap', '8px', 'important');
    row.style.setProperty('width', '100%', 'important');
    row.style.setProperty('max-width', '100%', 'important');
    row.style.setProperty('box-sizing', 'border-box', 'important');

    // Filas vivas desde Neon: no reescribir contenido.
    if (row.hasAttribute('data-proto-inv-live-id')) {
      if (row.getAttribute('data-proto-inv-row') !== '1') {
        row.setAttribute('data-proto-inv-row', '1');
      }
      row.style.cursor = 'pointer';
      markPressable(row);
      return;
    }

    const nameCol =
      row.querySelector<HTMLElement>('[data-figma-id^="752:1941"]') ||
      (row.children[0] as HTMLElement | undefined);
    const stockEl =
      row.querySelector<HTMLElement>('[data-figma-id^="752:1944"]') ||
      (row.children[1] as HTMLElement | undefined);
    const minEl =
      row.querySelector<HTMLElement>('[data-figma-id^="752:1945"]') ||
      (row.children[2] as HTMLElement | undefined);
    const nameEl =
      row.querySelector<HTMLElement>('[data-figma-id^="752:1942"]') ||
      row.querySelector<HTMLElement>('span');

    if (nameCol) {
      nameCol.style.setProperty('display', 'flex', 'important');
      nameCol.style.setProperty('flex-direction', 'column', 'important');
      nameCol.style.setProperty('flex', '1 1 auto', 'important');
      nameCol.style.setProperty('width', 'auto', 'important');
      nameCol.style.setProperty('min-width', '0', 'important');
      nameCol.style.setProperty('max-width', 'none', 'important');
    }

    if (stockEl) {
      const stepped = stockEl.querySelector('[data-proto-inv-stock-val]');
      const keep = (
        stepped?.textContent ||
        stockEl.textContent ||
        ''
      )
        .replace(/\s*[+−\-]\s*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const parsed = parseQty(keep);
      stockEl.replaceChildren();
      stockEl.removeAttribute('data-proto-qty-wired');
      stockEl.textContent = fmtInvQty(parsed.n, parsed.unit) || keep;
      stockEl.style.setProperty('display', 'block', 'important');
      stockEl.style.setProperty('flex', '0 0 72px', 'important');
      stockEl.style.setProperty('width', '72px', 'important');
      stockEl.style.setProperty('max-width', '72px', 'important');
      stockEl.style.setProperty('min-width', '72px', 'important');
      stockEl.style.setProperty('text-align', 'center', 'important');
      stockEl.style.overflow = 'hidden';
      stockEl.style.textOverflow = 'ellipsis';
      stockEl.style.whiteSpace = 'nowrap';
      stockEl.style.fontSize = '16px';
      stockEl.style.fontWeight = '700';
      stockEl.style.fontFamily = "'Manrope', system-ui, sans-serif";
      stockEl.style.color = '#111827';
    }

    if (minEl) {
      minEl.removeAttribute('data-proto-min-wired');
      minEl.removeAttribute('title');
      minEl.style.cursor = '';
      minEl.style.setProperty('display', 'block', 'important');
      minEl.style.setProperty('flex', '0 0 72px', 'important');
      minEl.style.setProperty('width', '72px', 'important');
      minEl.style.setProperty('max-width', '72px', 'important');
      minEl.style.setProperty('min-width', '72px', 'important');
      minEl.style.setProperty('text-align', 'center', 'important');
      minEl.style.fontSize = '16px';
    }

    if (row.getAttribute('data-proto-inv-row') === '1') {
      return;
    }
    row.setAttribute('data-proto-inv-row', '1');
    row.style.cursor = 'pointer';
    row.style.transition = 'transform 0.12s ease, box-shadow 0.12s ease';
    markPressable(row);

    if (nameEl) {
      const label = (nameEl.textContent || '').replace(/\s+/g, ' ').trim();
      const dest = resolveNav('inventario', label);
      if (dest && dest !== 'inventario') {
        row.setAttribute('data-proto-action', label);
      }
    }
  });
}

function isHistorialScreen(screenId: string): boolean {
  return screenId === 'historial-movimientos' || screenId === 'historial-pedidos';
}

/**
 * Historial Figma es denso: un pase global de spans dispara TBT alto en Lighthouse.
 * Solo marcamos chrome/acciones conocidas (tabs, modificar, eliminar, ajustes).
 */
function markHistorialPressablesLight(root: HTMLElement, screenId: string) {
  const markByText = (scope: ParentNode, re: RegExp) => {
    scope.querySelectorAll<HTMLElement>('span, div, button').forEach((el) => {
      if (el.childElementCount > 2) return;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!re.test(t) || t.length > 28) return;
      const hit =
        (el.closest('[data-figma-id]') as HTMLElement | null) ||
        el.parentElement ||
        el;
      if (!hit || hit.closest('[data-proto-dead], [data-proto-status-bar]')) return;
      if (!hit.getAttribute('data-proto-action')) {
        hit.setAttribute('data-proto-action', t);
      }
      markPressable(hit);
    });
  };

  const tabs =
    root.querySelector<HTMLElement>('[data-figma-id="713:1674"]') ||
    root.querySelector<HTMLElement>('[data-figma-id="713:2094"]');
  if (tabs) markByText(tabs, /^(movimientos|pedidos)$/i);

  const actions =
    root.querySelector<HTMLElement>('[data-figma-id="795:3011"]') ||
    root.querySelector<HTMLElement>('[data-figma-id="795:3081"]') ||
    root;
  markByText(actions, /^(modificar|eliminar)$/i);

  // Cerrar / ☰ / cuenta ya suelen llevar data-proto-action; reforzar hits cortos.
  root
    .querySelectorAll<HTMLElement>('[data-proto-action]')
    .forEach((el) => {
      if (el.closest('[data-proto-dead], [data-proto-status-bar]')) return;
      markPressable(el);
    });

  void screenId;
}

/** Historial: cards con margen, Ajustes expandible, botones con feedback. */
function mountAdminHistoryInteractivity(root: HTMLElement) {
  if (!isAdminApp) return;
  const detailCards = root.querySelectorAll<HTMLElement>(
    '[data-figma-id="795:3140"], [data-figma-id="795:3174"]',
  );
  if (!detailCards.length) return;
  if (root.getAttribute('data-proto-hist-ui-polished') === '1') return;
  root.setAttribute('data-proto-hist-ui-polished', '1');

  detailCards.forEach((card) => {
      card.style.setProperty('overflow', 'visible', 'important');
      card.style.setProperty('height', 'auto', 'important');
      card.style.setProperty('max-height', 'none', 'important');
      card.style.setProperty('padding-bottom', '24px', 'important');
      card.style.setProperty('margin-bottom', '10px', 'important');
      card.style.setProperty('box-sizing', 'border-box', 'important');
    });

  // Cabecera de filtros (búsqueda / fecha / chips): no recortar al crecer
  root
    .querySelectorAll<HTMLElement>(
      '[data-figma-id="713:1662"], [data-figma-id="713:2082"]',
    )
    .forEach((el) => {
      el.style.setProperty('height', 'auto', 'important');
      el.style.setProperty('max-height', 'none', 'important');
      el.style.setProperty('overflow', 'visible', 'important');
    });

  // Contenedores Figma con altura fija que cortaban la card al apilar botones
  root
    .querySelectorAll<HTMLElement>(
      '[data-figma-id="713:1660"], [data-figma-id="713:2080"], [data-figma-id="792:3163"], [data-figma-id="792:3253"]',
    )
    .forEach((el) => {
      el.style.setProperty('height', 'auto', 'important');
      el.style.setProperty('min-height', '0', 'important');
      el.style.setProperty('max-height', 'none', 'important');
      el.style.setProperty('overflow', 'visible', 'important');
      if (
        el.getAttribute('data-figma-id') === '792:3163' ||
        el.getAttribute('data-figma-id') === '792:3253'
      ) {
        el.style.setProperty('width', '100%', 'important');
        el.style.setProperty('max-width', '100%', 'important');
        el.style.setProperty('padding-left', '20px', 'important');
        el.style.setProperty('padding-right', '20px', 'important');
        el.style.setProperty('box-sizing', 'border-box', 'important');
      }
    });

  // Modificar / Eliminar: fila como el boceto (lado a lado); Ajustes debajo a ancho completo
  root
    .querySelectorAll<HTMLElement>(
      '[data-figma-id="795:3011"], [data-figma-id="795:3081"]',
    )
    .forEach((row) => {
      row.style.setProperty('display', 'flex', 'important');
      row.style.setProperty('flex-direction', 'row', 'important');
      row.style.setProperty('align-items', 'stretch', 'important');
      row.style.setProperty('justify-content', 'space-between', 'important');
      row.style.setProperty('gap', '8px', 'important');
      row.style.setProperty('height', 'auto', 'important');
      row.style.setProperty('width', '100%', 'important');
      row.style.setProperty('max-width', '100%', 'important');
      row.style.setProperty('overflow', 'visible', 'important');
      row
        .querySelectorAll<HTMLElement>(
          '[data-figma-id="795:2973"], [data-figma-id="795:2974"]',
        )
        .forEach((btn) => {
          btn.style.setProperty('flex', '1 1 0', 'important');
          btn.style.setProperty('width', 'auto', 'important');
          btn.style.setProperty('max-width', 'none', 'important');
          btn.style.setProperty('height', '44px', 'important');
          btn.style.setProperty('min-height', '44px', 'important');
          btn.style.setProperty('max-height', '44px', 'important');
          btn.style.setProperty('box-sizing', 'border-box', 'important');
        });
    });

  // «Ajustes (n)» lo cablea adminHistoryPersist (dato vivo + toast si no hay).
}

/** Periodo activo en chips de estadísticas (móvil). */
function activeStatsPeriod(root: HTMLElement): 'dia' | 'ayer' | 'semana' | 'mes' {
  const raw =
    (
      root.querySelector<HTMLElement>(
        '[data-proto-stats-period][aria-pressed="true"]',
      ) || root.querySelector<HTMLElement>('[data-proto-stats-period]')
    )?.getAttribute('data-proto-stats-period') || readStoredStatsPeriod();
  if (raw === 'ayer' || raw === 'semana' || raw === 'mes') return raw;
  return 'dia';
}

/** Export CSV multi-hoja + PDF + sync Loyverse (paridad con PC). */
function wireStatsDownload(root: HTMLElement) {
  if (!isAdminApp) return;
  const byId =
    root.querySelector<HTMLElement>('[data-figma-id="738:9246"]') ||
    root.querySelector<HTMLElement>('[data-figma-id="586:2503"]');
  // Fallback: el nodo MÁS pequeño que diga «Descargar…» (evitar columna/artboard).
  const byText = (() => {
    const hits = [...root.querySelectorAll<HTMLElement>('div, button, span')].filter(
      (el) => {
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        return /^descargar\s+datos/i.test(t) && t.length < 80;
      },
    );
    hits.sort((a, b) => {
      const area = (el: HTMLElement) =>
        (el.offsetWidth || 1) * (el.offsetHeight || 1);
      return area(a) - area(b);
    });
    const leaf = hits[0];
    if (!leaf) return null;
    // Preferir el contenedor CTA (~48px) si el hit es solo el <span>
    let host: HTMLElement = leaf;
    for (let i = 0; i < 3 && host.parentElement; i++) {
      const p = host.parentElement;
      const h = p.offsetHeight || Number.parseFloat(p.style.height || '') || 0;
      if (h >= 40 && h <= 64) return p;
      host = p;
    }
    return leaf;
  })();
  const btn = byId || byText;
  if (!btn) return;
  const alreadyWired = btn.getAttribute('data-proto-download-wired') === '1';
  if (!alreadyWired) {
    btn.setAttribute('data-proto-download-wired', '1');
    btn.setAttribute('data-proto-local-ui', '1');
    btn.setAttribute('data-proto-inert', '1');
    btn.setAttribute('role', 'button');
    btn.tabIndex = 0;
    markPressable(btn);
  }

  const loadLiveBundles = async (period: 'dia' | 'ayer' | 'semana' | 'mes') => {
    const { STATS_PERIOD_LABEL, statsForPeriod, STATS_CHANNELS } = await import(
      '@/desktop/adminCatalog'
    );
    const proto = statsForPeriod(period);
    let resumen = {
      ventas_netas: proto.netSales,
      pedidos: proto.ordersCount,
      ticket_promedio: '' as string | number,
      alertas_stock: '' as string | number,
      origen: 'prototipo',
    };
    let canal: { canal: string; ventas: string | number; pedidos: string | number }[] = [
      {
        canal: STATS_CHANNELS.delivery.title,
        ventas: STATS_CHANNELS.delivery.sales,
        pedidos: '—',
      },
      {
        canal: STATS_CHANNELS.salon.title,
        ventas: STATS_CHANNELS.salon.sales,
        pedidos: '—',
      },
    ];
    let platoCanal: {
      plato: string;
      canal: string;
      unidades: string | number;
      ventas: string | number;
    }[] = [];
    let margen: {
      nombre: string;
      costo_ficha: string | number | null;
      precio: string | number;
      margen_pct: string | number | null;
    }[] = [];
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const [r, c, p, m] = await Promise.all([
        api.fetchStatsResumen(period).catch(() => null),
        api.fetchStatsCanal(period).catch(() => null),
        api.fetchStatsPlatoCanal(period).catch(() => null),
        api.fetchMargenes(period).catch(() => null),
      ]);
      if (r) {
        resumen = {
          ventas_netas: `$ ${Math.round(r.ventas_netas).toLocaleString('es-CO')}`,
          pedidos: String(r.pedidos),
          ticket_promedio: r.ticket_promedio ?? '',
          alertas_stock: r.alertas_stock ?? '',
          origen: r.origen || 'api',
        };
      }
      if (c?.canales?.length) {
        canal = c.canales.map((x) => ({
          canal: x.canal,
          ventas: x.ventas,
          pedidos: x.pedidos,
        }));
      }
      if (p?.filas?.length) platoCanal = p.filas;
      if (m?.platos?.length) {
        margen = m.platos.map((x) => ({
          nombre: x.nombre,
          costo_ficha: x.costo_ficha ?? null,
          precio: x.precio,
          margen_pct: x.margen_pct ?? null,
        }));
      }
    } catch {
      /* prototipo */
    }
    return { STATS_PERIOD_LABEL, resumen, canal, platoCanal, margen };
  };

  const onCsv = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    void (async () => {
      try {
        const period = activeStatsPeriod(root);
        const { downloadReportCsv } = await import('@/shared/reports/exportReport');
        const { STATS_PERIOD_LABEL, resumen, canal, platoCanal, margen } =
          await loadLiveBundles(period);
        const stamp = new Date().toISOString().slice(0, 10);
        downloadReportCsv(`whopper-king-stats-${period}-${stamp}`, [
          {
            title: `Resumen (${STATS_PERIOD_LABEL[period]})`,
            headers: ['Métrica', 'Valor'],
            rows: [
              ['Ventas netas', resumen.ventas_netas],
              ['Ticket promedio', resumen.ticket_promedio],
              ['Pedidos', resumen.pedidos],
              ['Alertas stock', resumen.alertas_stock],
              ['Origen', resumen.origen],
            ],
          },
          {
            title: 'Ventas por canal',
            headers: ['Canal', 'Ventas', 'Pedidos'],
            rows: canal.map((c) => [c.canal, c.ventas, c.pedidos]),
          },
          {
            title: 'Plato × canal',
            headers: ['Plato', 'Canal', 'Unidades', 'Ventas'],
            rows: platoCanal.map((f) => [f.plato, f.canal, f.unidades, f.ventas]),
          },
          {
            title: 'Márgenes',
            headers: ['Plato', 'Costo ficha', 'Precio', 'Margen %'],
            rows: margen.map((m) => [
              m.nombre,
              m.costo_ficha ?? '',
              m.precio,
              m.margen_pct ?? '',
            ]),
          },
        ]);
        showAuthToast('Descarga lista (CSV)', 'ok');
      } catch (err) {
        showAuthToast(
          err instanceof Error ? err.message : 'No se pudo exportar',
          'err',
        );
      }
    })();
  };
  if (!alreadyWired) {
    btn.onclick = null;
    btn.addEventListener('wk-stats-download', onCsv);
  }

  // Acción extra de export: PDF (la sync va en el FAB ↻, como el «?»).
  {
    const stylePdfBtn = (b: HTMLElement) => {
      Object.assign(b.style, {
        flex: '0 0 auto',
        width: '100%',
        height: '40px',
        minHeight: '40px',
        maxHeight: '40px',
        borderRadius: '9999px',
        border: '1.5px solid #93afeb',
        background: '#ffffff',
        color: '#2457c5',
        fontFamily: "'Manrope', system-ui, sans-serif",
        fontWeight: '800',
        fontSize: '14px',
        lineHeight: '18px',
        cursor: 'pointer',
        padding: '0 14px',
        boxSizing: 'border-box',
        alignSelf: 'stretch',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      });
    };

    const styleExportStack = (el: HTMLElement) => {
      Object.assign(el.style, {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: '8px',
        width: '100%',
        maxWidth: '100%',
        margin: '0',
        padding: '0',
        boxSizing: 'border-box',
        position: 'relative',
        zIndex: '2',
        flexShrink: '0',
        height: 'auto',
      });
    };

    const existing = root.querySelector<HTMLElement>('[data-proto-stats-extra-actions]');
    if (existing?.querySelector('[data-proto-stats-action="pdf"]')) {
      existing.querySelectorAll('[data-proto-stats-action="sync"], [data-proto-stats-sync-hint]').forEach((el) => el.remove());
      const pdf = existing.querySelector<HTMLElement>('[data-proto-stats-action="pdf"]');
      if (pdf) stylePdfBtn(pdf);
      styleExportStack(existing);
      // Si Descargar quedó fuera del stack, meterlo.
      if (btn.parentElement !== existing) {
        existing.insertBefore(btn, existing.firstChild);
      }
      return;
    }

    let host = btn;
    const btnH = btn.offsetHeight || Number.parseFloat(btn.style.height || '') || 0;
    if (btnH > 72 || btn.tagName === 'SPAN') {
      for (let i = 0; i < 3 && host.parentElement; i++) {
        const p = host.parentElement;
        const h = p.offsetHeight || Number.parseFloat(p.style.height || '') || 0;
        if (h >= 40 && h <= 56 && /descargar/i.test(p.textContent || '')) {
          host = p;
          break;
        }
        host = p;
      }
    }
    const anchorParent = host.parentElement;
    if (!anchorParent) return;

    root.querySelectorAll('[data-proto-stats-extra-actions]').forEach((el) => el.remove());

    // Un solo bloque: Descargar + PDF pegados (sin hueco del gap del stack Figma).
    const stack = document.createElement('div');
    stack.setAttribute('data-proto-stats-extra-actions', '1');
    stack.setAttribute('data-proto-live-ui', '1');
    styleExportStack(stack);

    const pdfBtn = document.createElement('button');
    pdfBtn.type = 'button';
    pdfBtn.textContent = 'Exportar PDF';
    pdfBtn.setAttribute('data-proto-stats-action', 'pdf');
    stylePdfBtn(pdfBtn);

    Object.assign(host.style, {
      width: '100%',
      maxWidth: '100%',
      alignSelf: 'stretch',
      margin: '0',
      flexShrink: '0',
    });

    anchorParent.insertBefore(stack, host);
    stack.append(host, pdfBtn);

    pdfBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      void (async () => {
        try {
          const period = activeStatsPeriod(root);
          const { openReportPdfPrint } = await import('@/shared/reports/exportReport');
          const { STATS_PERIOD_LABEL, resumen, canal, platoCanal } =
            await loadLiveBundles(period);
          const meta = `Whopper King Las Cuadras - ${STATS_PERIOD_LABEL[period]} - ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`;
          openReportPdfPrint(
            `Reporte de estadísticas — ${STATS_PERIOD_LABEL[period]}`,
            [
              {
                title: 'Resumen',
                headers: ['Métrica', 'Valor'],
                rows: [
                  ['Ventas netas', resumen.ventas_netas],
                  ['Pedidos', resumen.pedidos],
                  ['Ticket promedio', resumen.ticket_promedio || '—'],
                  ['Origen', resumen.origen],
                ],
              },
              {
                title: 'Ventas por canal',
                headers: ['Canal', 'Ventas', 'Pedidos'],
                rows: canal.map((c) => [c.canal, c.ventas, c.pedidos]),
              },
              {
                title: 'Plato × canal',
                headers: ['Plato', 'Canal', 'Unidades', 'Ventas'],
                rows: platoCanal.map((f) => [f.plato, f.canal, f.unidades, f.ventas]),
              },
            ],
            meta,
          );
          showAuthToast('PDF listo para imprimir', 'ok');
        } catch (err) {
          showAuthToast(
            err instanceof Error ? err.message : 'No se pudo generar el PDF',
            'err',
          );
        }
      })();
    });
  }
}

/**
 * Estadísticas (móvil): chips «Und vendidas / Ventas netas / Utilidades»
 * son pestañas fijas (nunca campos de texto).
 */
type CanalMetric = 'ventas' | 'utilidades';

const moneyCop = (n: number) => `$ ${Math.round(n).toLocaleString('es-CO')}`;

/** Lista «Ventas/Utilidades por día» en Números del negocio. */
async function paintDaysMetric(
  root: HTMLElement,
  period: string,
  metric: CanalMetric,
) {
  if (!isAdminApp) return;
  const listHost = root.querySelector<HTMLElement>('[data-figma-id="738:8940"]');
  if (!listHost) return;

  const { statsDayMetric } = await import('@/desktop/adminCatalog');
  const p =
    period === 'ayer' || period === 'semana' || period === 'mes' ? period : 'dia';
  const view = statsDayMetric(p, metric);
  const money = (n: number) => `$ ${Math.round(n).toLocaleString('es-CO')}`;

  const title = root.querySelector<HTMLElement>('[data-figma-id="738:8904"]');
  if (title) title.textContent = view.title;
  const note = root.querySelector<HTMLElement>('[data-figma-id="738:8997"]');
  if (note) note.textContent = view.note;

  const rowIds = ['738:8941', '738:8948', '738:8955', '738:8973'];
  rowIds.forEach((id, i) => {
    const row = root.querySelector<HTMLElement>(`[data-figma-id="${id}"]`);
    const point = view.rows[i];
    if (!row || !point) return;
    const spans = Array.from(row.querySelectorAll('span')).filter(
      (s) => (s.textContent || '').trim().length > 0,
    );
    const daySpan = spans[0];
    const valSpan = spans[spans.length - 1];
    if (daySpan) daySpan.textContent = point.day;
    if (valSpan) valSpan.textContent = money(point.value);

    const dot =
      row.querySelector<HTMLElement>('[data-figma-id="738:8943"]') ||
      row.querySelector<HTMLElement>('[data-figma-id="738:8975"]') ||
      row.querySelector<HTMLElement>('div[style*="border-radius"]');
    if (point.peak) {
      if (daySpan) {
        daySpan.style.color = '#0037b0';
        daySpan.style.fontWeight = '700';
      }
      if (valSpan) {
        valSpan.style.color = '#1f4fba';
        valSpan.style.fontWeight = '700';
      }
      if (dot) dot.style.background = '#0037b0';
    } else {
      if (daySpan) {
        daySpan.style.color = '#29241f';
        daySpan.style.fontWeight = '500';
      }
      if (valSpan) {
        valSpan.style.color = '#29241f';
        valSpan.style.fontWeight = '600';
      }
      if (dot) dot.style.background = '#c5d4f0';
    }
  });
}

/** Comparativa Histórica (Hoy / Ayer / 7 días) según Ventas o Utilidades. */
async function paintComparativaHistorica(
  root: HTMLElement,
  metric: CanalMetric,
) {
  if (!isAdminApp) return;
  const hoyVal = root.querySelector<HTMLElement>('[data-figma-id="733:8837"]');
  if (!hoyVal) return;

  const setText = (figmaId: string, value: string) => {
    const el = root.querySelector<HTMLElement>(`[data-figma-id="${figmaId}"]`);
    if (el) el.textContent = value;
  };

  const { statsForPeriod, STATS_BY_PERIOD } = await import(
    '@/desktop/adminCatalog'
  );
  const proto = statsForPeriod('dia');
  const protoAyer = statsForPeriod('ayer');
  const weekUtil = STATS_BY_PERIOD.dia.daySeries.reduce(
    (acc, d) => acc + (d.utilidades || 0),
    0,
  );

  if (metric === 'utilidades') {
    setText('733:8837', proto.grossProfit);
    setText('733:8848', protoAyer.grossProfit);
    setText('733:8859', moneyCop(weekUtil));
  } else {
    setText('733:8837', proto.netSales);
    setText(
      '733:8848',
      proto.yesterdayCut
        .replace(/^Semana ant\.\s*/i, '')
        .replace(/^Anteayer\s*/i, '')
        .replace(/^Mes ant\.\s*/i, ''),
    );
    setText('733:8859', proto.weekSales);
  }
  const hoyPedidos = proto.ordersCount.match(/(\d+)/)?.[1];
  setText(
    '733:8834',
    hoyPedidos ? `${hoyPedidos} órdenes completadas` : proto.ordersCount,
  );
  setText('733:8845', proto.closedOrders);
  setText('733:8856', proto.accumulated);

  try {
    const api = await import('@/shared/api/adminOpsApi');
    const [hoyR, ayerR, semR, hoyC, ayerC, semC] = await Promise.all([
      api.fetchStatsResumen('dia'),
      api.fetchStatsResumen('ayer'),
      api.fetchStatsResumen('semana'),
      api.fetchStatsCanal('dia').catch(() => null),
      api.fetchStatsCanal('ayer').catch(() => null),
      api.fetchStatsCanal('semana').catch(() => null),
    ]);

    const pick = (
      r: { ventas_netas?: number; pedidos?: number } | null | undefined,
      c: { total_utilidades?: number } | null | undefined,
    ) => {
      if (metric === 'utilidades') {
        return typeof c?.total_utilidades === 'number' ? c.total_utilidades : null;
      }
      return typeof r?.ventas_netas === 'number' ? r.ventas_netas : null;
    };

    const hoyAmt = pick(hoyR, hoyC);
    const ayerAmt = pick(ayerR, ayerC);
    const semAmt = pick(semR, semC);

    if (hoyAmt != null) setText('733:8837', moneyCop(hoyAmt));
    if (ayerAmt != null) setText('733:8848', moneyCop(ayerAmt));
    if (semAmt != null) setText('733:8859', moneyCop(semAmt));

    if (hoyR && typeof hoyR.pedidos === 'number') {
      setText('733:8834', `${hoyR.pedidos} órdenes completadas`);
    }
    if (ayerR && typeof ayerR.pedidos === 'number') {
      setText('733:8845', `${ayerR.pedidos} pedidos cerrados`);
    }
    if (semR && typeof semR.pedidos === 'number') {
      setText('733:8856', `${semR.pedidos} pedidos acumulados`);
    }
  } catch {
    /* prototipo arriba */
  }
}

type StatsMetricScope = 'comparativa' | 'dias' | 'all';

function readMetricTab(
  root: HTMLElement,
  scope: 'comparativa' | 'dias',
): CanalMetric {
  const active = root.querySelector<HTMLElement>(
    `[data-proto-metric-tab][data-proto-metric-scope="${scope}"][aria-pressed="true"]`,
  );
  const fallback = root.querySelector<HTMLElement>(
    `[data-proto-metric-tab][data-proto-metric-scope="${scope}"]`,
  );
  const raw =
    active?.getAttribute('data-proto-metric') ||
    fallback?.getAttribute('data-proto-metric') ||
    'ventas';
  return raw === 'utilidades' ? 'utilidades' : 'ventas';
}

async function paintStatsMetric(
  root: HTMLElement,
  period: string,
  metric: CanalMetric,
  scope: StatsMetricScope = 'all',
) {
  if (scope === 'comparativa' || scope === 'all') {
    const m = scope === 'all' ? readMetricTab(root, 'comparativa') : metric;
    await paintComparativaHistorica(root, m);
  }
  if (scope === 'dias' || scope === 'all') {
    const m = scope === 'all' ? readMetricTab(root, 'dias') : metric;
    await paintDaysMetric(root, period, m);
    await paintCanalCompare(root, period, m);
  }
  if (scope === 'all' || scope === 'dias') {
    await paintPlatosInsumos(root, period);
  }
}

function showStatsLoading(host: HTMLElement, label: string) {
  host.replaceChildren();
  const wrap = document.createElement('div');
  wrap.setAttribute('data-proto-stats-loading', '1');
  wrap.setAttribute('data-proto-live-ui', '1');
  wrap.className = 'wk-stats-loading';
  wrap.setAttribute('role', 'status');
  wrap.setAttribute('aria-live', 'polite');
  wrap.innerHTML = `<span class="wk-stats-loading__spin" aria-hidden="true"></span><span class="wk-stats-loading__label">${label}</span>`;
  host.appendChild(wrap);
}

/** Evita pintados concurrentes / obsoletos (bucle MutationObserver ↔ fetch). */
let platosInsumosPaintSeq = 0;

/** Platos e insumos (móvil): misma API Neon que PC (margen + consumo). */
async function paintPlatosInsumos(root: HTMLElement, period: string) {
  if (!isAdminApp) return;
  const platesHost = root.querySelector<HTMLElement>('[data-figma-id="586:2265"]');
  if (!platesHost) return;

  const p =
    period === 'ayer' || period === 'semana' || period === 'mes' ? period : 'dia';

  const paintSeq = ++platosInsumosPaintSeq;
  const listEarly =
    root.querySelector<HTMLElement>('[data-proto-insumos-list]') ||
    root.querySelector<HTMLElement>('[data-figma-id="738:9052"]');
  showStatsLoading(platesHost, 'Cargando platos…');
  if (listEarly) showStatsLoading(listEarly, 'Cargando insumos…');
  const totalElBusy = root.querySelector<HTMLElement>('[data-figma-id="586:2264"]');
  if (totalElBusy) totalElBusy.textContent = 'Cargando…';
  const costValBusy = root.querySelector<HTMLElement>('[data-figma-id="586:2356"]');
  if (costValBusy) costValBusy.textContent = '…';

  let platos: {
    id_seleccionable?: number;
    nombre: string;
    unidades: number;
    precio: number;
    utilidad_unitaria?: number;
    tiene_ficha: boolean;
  }[] = [];
  let insumos: { insumo: string; unidad: string; cantidad: number; costo: number }[] =
    [];
  let costoTotal = 0;

  try {
    const api = await import('@/shared/api/adminOpsApi');
    const [m, cons] = await Promise.all([
      api.fetchMargenes(p),
      api.loadStatsConsumo(p).catch(() => null),
    ]);
    platos = (m.platos || [])
      .filter((x) => (x.unidades || 0) > 0)
      .slice(0, 8)
      .map((x) => ({
        id_seleccionable: x.id_seleccionable,
        nombre: x.nombre,
        unidades: x.unidades,
        precio: x.precio,
        utilidad_unitaria: x.utilidad_unitaria,
        tiene_ficha: x.tiene_ficha,
      }));
    if (cons && cons.insumos.length > 0) {
      insumos = cons.insumos.slice(0, 10);
      costoTotal = cons.costo_total || insumos.reduce((s, r) => s + (r.costo || 0), 0);
    }
  } catch {
    return;
  }

  // Otra pintura más nueva ya empezó (p. ej. cambio de periodo).
  if (paintSeq !== platosInsumosPaintSeq) return;

  const totalUnd = platos.reduce((s, x) => s + x.unidades, 0);
  const totalEl = root.querySelector<HTMLElement>('[data-figma-id="586:2264"]');
  if (totalEl) {
    totalEl.textContent =
      totalUnd > 0
        ? `${Math.round(totalUnd)} und vendidas en total`
        : 'Sin ventas en este periodo';
  }

  const matchProduct = (nombre: string) => {
    const n = nombre.toLowerCase();
    const ids = ['whopper-king', 'whopper', 'cow-boy', 'texana', 'bbq', 'hawaiana'];
    for (const id of ids) {
      const prod = resolveProduct(id);
      if (prod && n.includes(prod.name.toLowerCase().slice(0, 6))) return prod;
    }
    return null;
  };

  platesHost.replaceChildren();
  if (platos.length === 0) {
    const empty = document.createElement('p');
    empty.setAttribute('data-proto-live-ui', '1');
    empty.textContent = 'No hay platos vendidos en este periodo.';
    Object.assign(empty.style, {
      margin: '8px 12px',
      color: '#5c6270',
      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      fontSize: '13px',
    });
    platesHost.appendChild(empty);
  } else {
    platos.forEach((plate, index) => {
      const rank = index + 1;
      const ventas = plate.precio * plate.unidades;
      const util =
        plate.tiene_ficha && plate.utilidad_unitaria != null
          ? plate.utilidad_unitaria * plate.unidades
          : null;
      const prod = matchProduct(plate.nombre);
      const card = document.createElement('div');
      card.setAttribute('data-proto-live-ui', '1');
      Object.assign(card.style, {
        background: '#ffffff',
        borderRadius: '12px',
        border: '1px solid #e6e8ea',
        padding: '10px 12px',
        boxSizing: 'border-box',
        width: '100%',
        maxWidth: '330px',
        display: 'flex',
        gap: '10px',
        alignItems: 'flex-start',
      });
      const thumb = document.createElement('div');
      Object.assign(thumb.style, {
        width: '56px',
        height: '56px',
        borderRadius: '12px',
        flexShrink: '0',
        background: prod?.image
          ? `center / cover no-repeat url(${prod.image})`
          : '#eef1f6',
        position: 'relative',
      });
      const badge = document.createElement('span');
      badge.textContent = `#${rank}`;
      Object.assign(badge.style, {
        position: 'absolute',
        left: '4px',
        top: '4px',
        minWidth: '22px',
        height: '22px',
        borderRadius: '9999px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '11px',
        fontWeight: '700',
        background: rank === 1 ? '#0037b0' : '#ffffff',
        color: rank === 1 ? '#ffffff' : '#191c1e',
        boxShadow: rank === 1 ? 'none' : 'inset 0 0 0 1px #d0d5dd',
      });
      thumb.appendChild(badge);

      const body = document.createElement('div');
      Object.assign(body.style, {
        flex: '1 1 auto',
        minWidth: '0',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      });
      const titleRow = document.createElement('div');
      Object.assign(titleRow.style, {
        display: 'flex',
        justifyContent: 'space-between',
        gap: '8px',
        alignItems: 'center',
      });
      const name = document.createElement('strong');
      name.textContent = plate.nombre;
      Object.assign(name.style, {
        fontSize: '15px',
        fontWeight: '700',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      });
      const und = document.createElement('span');
      und.textContent = `${Math.round(plate.unidades)} und`;
      Object.assign(und.style, {
        background: rank === 1 ? '#dce1ff' : '#eceef0',
        borderRadius: '9999px',
        padding: '2px 8px',
        fontSize: '12px',
        fontWeight: '600',
        flexShrink: '0',
      });
      titleRow.append(name, und);

      const salesRow = document.createElement('div');
      Object.assign(salesRow.style, {
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: '13px',
      });
      salesRow.innerHTML = `<span style="color:#5c6270">Ventas netas</span><span>${moneyCop(ventas)}</span>`;

      const utilRow = document.createElement('div');
      Object.assign(utilRow.style, {
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: '13px',
      });
      utilRow.innerHTML = `<span style="color:#5c6270">Utilidades</span><span>${
        util == null ? '—' : moneyCop(util)
      }</span>`;

      body.append(titleRow, salesRow, utilRow);
      card.append(thumb, body);
      platesHost.appendChild(card);
    });
  }

  const titleInsumos = root.querySelector<HTMLElement>('[data-figma-id="586:2341"]');
  if (titleInsumos) {
    titleInsumos.textContent =
      p === 'dia'
        ? 'Insumos utilizados hoy'
        : p === 'ayer'
          ? 'Insumos utilizados ayer'
          : p === 'semana'
            ? 'Insumos utilizados (7 días)'
            : 'Insumos utilizados (mes)';
  }

  const costLabel = root.querySelector<HTMLElement>('[data-figma-id="586:2354"]');
  if (costLabel) {
    costLabel.textContent =
      p === 'dia'
        ? 'Costo total de insumos del día'
        : 'Costo total de insumos del periodo';
  }
  const costVal = root.querySelector<HTMLElement>('[data-figma-id="586:2356"]');
  if (costVal) {
    costVal.textContent = insumos.length ? moneyCop(costoTotal) : '—';
  }

  const list =
    root.querySelector<HTMLElement>('[data-proto-insumos-list]') ||
    root.querySelector<HTMLElement>('[data-figma-id="738:9052"]');
  if (!list) return;

  Object.assign(list.style, {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: '10px',
    width: '100%',
    maxWidth: '100%',
    minWidth: '0',
    boxSizing: 'border-box',
    margin: '0',
    padding: '0',
  });
  list.replaceChildren();

  const panel =
    root.querySelector<HTMLElement>('[data-proto-insumos-panel]') ||
    root.querySelector<HTMLElement>('[data-figma-id="586:2346"]');
  if (panel) {
    Object.assign(panel.style, {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'stretch',
      width: '100%',
      maxWidth: '100%',
      minWidth: '0',
      height: 'auto',
      overflow: 'hidden',
      boxSizing: 'border-box',
    });
  }

  if (insumos.length === 0) {
    const empty = document.createElement('p');
    empty.setAttribute('data-proto-insumo-row', '1');
    empty.setAttribute('data-proto-live-ui', '1');
    empty.textContent = 'Sin consumo estimado en este periodo.';
    Object.assign(empty.style, {
      margin: '0',
      color: '#5c6270',
      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      fontSize: '13px',
    });
    list.appendChild(empty);
  } else {
    insumos.forEach((row) => {
      const card = document.createElement('div');
      card.setAttribute('data-proto-insumo-row', '1');
      card.setAttribute('data-proto-live-ui', '1');
      Object.assign(card.style, {
        margin: '0',
        padding: '10px 12px',
        boxSizing: 'border-box',
        width: '100%',
        maxWidth: '100%',
        alignSelf: 'stretch',
        borderRadius: '12px',
        background: '#f2f4f6',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      });
      const top = document.createElement('div');
      Object.assign(top.style, {
        display: 'flex',
        justifyContent: 'space-between',
        gap: '8px',
        alignItems: 'center',
        minWidth: '0',
        width: '100%',
      });
      const name = document.createElement('span');
      name.textContent = row.insumo.replace(/\s*\([^)]*\)\s*$/, '');
      Object.assign(name.style, {
        fontWeight: '700',
        fontSize: '15px',
        minWidth: '0',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      });
      const qty = document.createElement('span');
      const und = (row.unidad || '').toLowerCase();
      qty.textContent =
        und === 'und' || und === 'unidad' || und === 'unidades'
          ? `${Math.round(row.cantidad)} unidades`
          : `${row.cantidad.toLocaleString('es-CO', { maximumFractionDigits: 1 })} ${
              und === 'kg' ? 'Kg' : row.unidad
            }`;
      Object.assign(qty.style, {
        color: '#2457c5',
        fontWeight: '700',
        fontSize: '14px',
        flexShrink: '0',
        whiteSpace: 'nowrap',
      });
      top.append(name, qty);
      const bottom = document.createElement('div');
      Object.assign(bottom.style, {
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: '13px',
        minWidth: '0',
        width: '100%',
      });
      bottom.innerHTML = `<span style="color:#5c6270">Costo</span><span>${moneyCop(
        row.costo || 0,
      )}</span>`;
      card.append(top, bottom);
      list.appendChild(card);
    });
  }

  const stack = root.querySelector<HTMLElement>('[data-figma-id="586:2220"]');
  if (stack) {
    Object.assign(stack.style, {
      height: 'auto',
      alignItems: 'stretch',
      gap: '16px',
    });
  }
}

async function paintCanalCompare(
  root: HTMLElement,
  period: string,
  metric: CanalMetric,
) {
  if (!isAdminApp) return;
  // Solo tiene efecto en Ventas por canal (barra Comparar canales).
  if (!root.querySelector('[data-figma-id="586:2655"]')) return;

  let comparar: {
    titulo: string;
    ventas: number;
    utilidades: number;
    share_pct: number;
    share_utilidad_pct: number;
  }[] | null = null;

  try {
    const api = await import('@/shared/api/adminOpsApi');
    const data = await api.fetchStatsCanal(period);
    if (data.comparar?.length) {
      comparar = data.comparar;
    } else if (data.canales?.length) {
      // Fallback: domicilio vs resto
      const dom = data.canales.find((c) => c.canal === 'domicilio');
      const salonRows = data.canales.filter((c) => c.canal !== 'domicilio');
      const salonV = salonRows.reduce((s, c) => s + c.ventas, 0);
      const salonU = salonRows.reduce((s, c) => s + (c.utilidades || 0), 0);
      const domV = dom?.ventas || 0;
      const domU = dom?.utilidades || 0;
      const tv = domV + salonV || 1;
      const tu = domU + salonU || 1;
      comparar = [
        {
          titulo: 'Domicilios',
          ventas: domV,
          utilidades: domU,
          share_pct: Math.round((1000 * domV) / tv) / 10,
          share_utilidad_pct: Math.round((1000 * domU) / tu) / 10,
        },
        {
          titulo: 'Salón',
          ventas: salonV,
          utilidades: salonU,
          share_pct: Math.round((1000 * salonV) / tv) / 10,
          share_utilidad_pct: Math.round((1000 * salonU) / tu) / 10,
        },
      ];
    }
  } catch {
    const { STATS_CHANNELS } = await import('@/desktop/adminCatalog');
    const parseMoney = (s: string) =>
      Number(String(s).replace(/[^\d]/g, '')) || 0;
    const dV = parseMoney(STATS_CHANNELS.delivery.sales);
    const dU = parseMoney(STATS_CHANNELS.delivery.profit);
    const sV =
      parseMoney(STATS_CHANNELS.salon.sales) +
      parseMoney(STATS_CHANNELS.takeaway.sales);
    const sU =
      parseMoney(STATS_CHANNELS.salon.profit) +
      parseMoney(STATS_CHANNELS.takeaway.profit);
    const tv = dV + sV || 1;
    const tu = dU + sU || 1;
    comparar = [
      {
        titulo: 'Domicilios',
        ventas: dV,
        utilidades: dU,
        share_pct: Math.round((1000 * dV) / tv) / 10,
        share_utilidad_pct: Math.round((1000 * dU) / tu) / 10,
      },
      {
        titulo: 'Salón',
        ventas: sV,
        utilidades: sU,
        share_pct: Math.round((1000 * sV) / tv) / 10,
        share_utilidad_pct: Math.round((1000 * sU) / tu) / 10,
      },
    ];
  }

  if (!comparar || comparar.length < 2) return;
  const a = comparar[0];
  const b = comparar[1];
  const pctA = metric === 'utilidades' ? a.share_utilidad_pct : a.share_pct;
  const pctB = metric === 'utilidades' ? b.share_utilidad_pct : b.share_pct;
  const valA = metric === 'utilidades' ? a.utilidades : a.ventas;
  const valB = metric === 'utilidades' ? b.utilidades : b.ventas;

  const setText = (figmaId: string, value: string) => {
    const el = root.querySelector<HTMLElement>(`[data-figma-id="${figmaId}"]`);
    if (el) el.textContent = value;
  };

  // Tarjetas Domicilios / Restaurante
  setText('738:9602', moneyCop(a.ventas));
  setText('738:9608', moneyCop(a.utilidades));
  setText('738:9602~2', moneyCop(b.ventas));
  setText('738:9608~2', moneyCop(b.utilidades));
  setText('738:9591', a.titulo);
  setText('738:9591~2', b.titulo === 'Salón' ? 'Restaurante' : b.titulo);

  // Barra + leyenda
  const barA = root.querySelector<HTMLElement>('[data-figma-id="586:2655"]');
  const barB = root.querySelector<HTMLElement>('[data-figma-id="586:2656"]');
  if (barA) {
    barA.style.width = `${Math.max(4, Math.min(96, pctA))}%`;
    barA.style.flex = '0 0 auto';
  }
  if (barB) {
    barB.style.width = `${Math.max(4, Math.min(96, pctB))}%`;
    barB.style.flex = '1 1 auto';
  }
  setText('586:2661', `${a.titulo} ${pctA}%`);
  setText('586:2665', `${b.titulo} ${pctB}%`);
  setText('586:2672', moneyCop(Math.abs(valA - valB)));

  const diffLabel = root.querySelector<HTMLElement>('[data-figma-id="586:2670"]');
  if (diffLabel) {
    diffLabel.textContent =
      metric === 'utilidades'
        ? 'Diferencia de utilidad entre canales'
        : 'Diferencia entre ambos canales';
  }
}

function mountStatsMetricTabs(root: HTMLElement) {
  // En Platos e insumos los chips no reordenan el top (siempre ventas+utilidad): no cablear.
  if (root.querySelector('[data-figma-id="586:2265"], [data-proto-insumos-panel]')) {
    root.querySelectorAll<HTMLElement>('[data-figma-id="738:9025"]').forEach((row) => {
      row.style.display = 'none';
    });
    return;
  }

  const labelForId = (id: string): string => {
    const base = id.replace(/~.*/, '');
    if (base === '738:9000') return 'Ventas';
    if (base === '738:9002') return 'Utilidades brutas';
    if (base === '738:9004') return 'Utilidades';
    return 'Utilidades';
  };

  const metricKey = (label: string): CanalMetric => {
    const t = normalizeLabel(label);
    if (t.includes('utilidad')) return 'utilidades';
    return 'ventas';
  };

  const shellNodes = Array.from(
    root.querySelectorAll<HTMLElement>(
      '[data-figma-id="738:9000"], [data-figma-id="738:9002"], [data-figma-id="738:9004"], [data-figma-id="738:9000~2"], [data-figma-id="738:9002~2"], [data-figma-id="738:9004~2"]',
    ),
  );

  const shells =
    shellNodes.length > 0
      ? shellNodes
      : Array.from(root.querySelectorAll<HTMLElement>('div')).filter((el) => {
          if (!looksLikeMetricChipShell(el)) return false;
          const t = normalizeLabel((el.textContent || '').replace(/\s+/g, ' ').trim());
          return STATS_METRIC_LABELS.has(t);
        });

  if (shells.length === 0) return;

  const scopeForShell = (shell: HTMLElement): 'comparativa' | 'dias' => {
    const id = shell.getAttribute('data-figma-id') || '';
    if (id.includes('~')) return 'dias';
    if (shell.closest('[data-figma-id="738:8900"], [data-figma-id="738:8901"], [data-figma-id="738:9018"]')) {
      return 'dias';
    }
    return 'comparativa';
  };

  const groups = new Map<'comparativa' | 'dias', HTMLElement[]>();
    shells.forEach((shell) => {
    const scope = scopeForShell(shell);
    const list = groups.get(scope) || [];
    list.push(shell);
    groups.set(scope, list);
  });

  const alreadyWired = shells.every(
    (s) => s.getAttribute('data-proto-metric-wired') === '1',
  );

  const activePeriod = () =>
    (
      root.querySelector<HTMLElement>(
        '[data-proto-stats-period][aria-pressed="true"]',
      ) || root.querySelector<HTMLElement>('[data-proto-stats-period]')
    )?.getAttribute('data-proto-stats-period') || 'dia';

  const paintGroup = (scope: 'comparativa' | 'dias', metric: CanalMetric) => {
    void paintStatsMetric(root, activePeriod(), metric, scope);
  };

  const applySelected = (active: HTMLElement) => {
    const scope = scopeForShell(active);
    const peers = groups.get(scope) || [active];
    const m = metricKey(
      active.getAttribute('data-proto-metric') || active.textContent || '',
    );
    peers.forEach((shell) => {
      const shellM = metricKey(
        shell.getAttribute('data-proto-metric') || shell.textContent || '',
      );
      const on = shellM === m;
      shell.style.background = on ? '#eff1f5' : '#ffffff';
      shell.style.boxShadow = on
        ? 'inset 0 0 0 1px #2457c5'
        : 'inset 0 0 0 1px #93afeb';
      const labelEl =
        shell.querySelector<HTMLElement>('span') ||
        (shell.firstElementChild instanceof HTMLElement
          ? shell.firstElementChild
          : null);
      if (labelEl) {
        labelEl.style.color = on ? '#2457c5' : '#111827';
        labelEl.style.fontWeight = on ? '800' : '600';
      }
      shell.setAttribute('aria-pressed', on ? 'true' : 'false');
      shell.setAttribute('data-proto-metric', shellM);
      shell.setAttribute('data-proto-metric-scope', scope);
    });
    paintGroup(scope, m);
  };

  shells.forEach((shell) => {
    const id = shell.getAttribute('data-figma-id') || '';
    const known = labelForId(id);
    const scope = scopeForShell(shell);

    // Quitar <input> si un pase anterior los convirtió en campos
    const input = shell.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      'input, textarea',
    );
    if (input) {
      const host =
        (input.closest(`[${MARK}="field"]`) as HTMLElement | null) ||
        (input.parentElement as HTMLElement | null);
      const fromPh = (input.getAttribute('placeholder') || '').trim();
      const restore =
        fromPh && STATS_METRIC_LABELS.has(normalizeLabel(fromPh)) ? fromPh : known;
      if (host) {
        host.textContent = restore;
        host.removeAttribute(MARK);
        host.style.cursor = '';
      } else {
        input.replaceWith(document.createTextNode(restore));
      }
    }

    let span = shell.querySelector<HTMLElement>('span');
    if (!span) {
      span = document.createElement('span');
      span.textContent = known;
      shell.appendChild(span);
    } else {
      const t = (span.textContent || '').trim();
      if (!STATS_METRIC_LABELS.has(normalizeLabel(t))) {
        span.textContent = known;
      }
    }

    shell.setAttribute('data-proto-metric-tab', '1');
    shell.setAttribute('data-proto-metric', metricKey(known));
    shell.setAttribute('data-proto-metric-scope', scope);
    shell.setAttribute('data-proto-local-ui', '1');
    shell.setAttribute('role', 'button');
    shell.tabIndex = 0;
    shell.style.cursor = 'pointer';
    shell.style.width = 'auto';
    shell.style.maxWidth = '100%';
    shell.style.flex = '0 1 auto';
    shell.style.overflow = 'visible';
    markPressable(shell);
    shell.setAttribute('data-proto-inert', '1');
    shell.removeAttribute('data-proto-action');

    if (shell.getAttribute('data-proto-metric-wired') === '1') return;
    shell.setAttribute('data-proto-metric-wired', '1');
    const onPick = () => {
      applySelected(shell);
    };
    shell.onclick = null;
    shell.addEventListener('wk-metric-tab', onPick);
  });

  if (alreadyWired) return;

  // Inicializar cada cuadro por separado (default: Ventas)
  for (const [, peers] of groups) {
    const initial =
      peers.find((s) => metricKey(s.getAttribute('data-proto-metric') || '') === 'ventas') ||
      peers[0];
    applySelected(initial);
  }
}

/**
 * Shells Figma de formularios admin que SÍ deben ser editables
 * (cantidad, mínimo, unidad, lote, proveedor, fechas…).
 */
const ADMIN_FORM_SHELL_IDS = [
  // Agregar existente
  '752:2530', // Producto (select)
  '404:3533', // Cantidad recibida
  '404:3536', // Unidad
  '404:3539', // Lote
  '404:3542', // Proveedor
  '404:3545', // Recibido por
  '404:3549', // Recibido el
  '404:3552', // Vencimiento
  // Agregar nuevo
  '752:2684', // Nombre del producto
  '752:2593', // Cantidad recibida
  '752:2596', // Unidad
  '752:2599', // Lote
  '752:2602', // Proveedor
  '752:2605', // Recibido por
  '752:2609', // Recibido el
  '752:2612', // Vencimiento
  // Detalle stock
  '404:3587', // Stock mínimo
  '404:3590', // Unidad
  // Editar movimiento - Nuevo valor
  '404:3640',
] as const;

/** Asegura que inputs convertidos reciban toques (ancestros con pe:none por padding). */
function unlockFormFieldHits(root: HTMLElement) {
  // Inputs fantasma (0×0) bloquean re-conversión del shell de contraseña.
  // Nunca destruir campos admin (lote, cantidad, etc.): el flex a veces mide 0
  // en el primer layout y los borraba dejando otra vez el texto Figma.
  root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input.proto-field, textarea.proto-field').forEach((input) => {
    const shell =
      (input.closest('[data-proto-field-shell]') as HTMLElement | null) ||
      (input.closest('[data-figma-id]') as HTMLElement | null);
    const adminShell = shell?.getAttribute('data-figma-id') || '';
    const isAdminFormShell =
      input.hasAttribute('data-proto-admin-field') ||
      (adminShell !== '' &&
        (ADMIN_FORM_SHELL_IDS as readonly string[]).includes(adminShell));

    if (isAdminFormShell) {
      input.style.setProperty('min-width', '48px', 'important');
      input.style.setProperty('min-height', '24px', 'important');
      input.style.setProperty('width', '100%', 'important');
      input.style.setProperty('pointer-events', 'auto', 'important');
      if (shell) {
        shell.style.setProperty('pointer-events', 'auto', 'important');
        shell.style.minHeight = shell.style.minHeight || '44px';
        shell.style.overflow = 'visible';
      }
      return;
    }

    const r = input.getBoundingClientRect();
    if (r.width >= 24 && r.height >= 12) return;
    const field =
      (input.closest(`[${MARK}="field"]`) as HTMLElement | null) ||
      (input.parentElement as HTMLElement | null);
    const isPass = input instanceof HTMLInputElement && input.type === 'password';
    input.remove();
    if (field) {
      field.removeAttribute(MARK);
      field.textContent = isPass ? '--------' : input.placeholder || 'Escribe aquí';
    } else if (shell && !(shell.textContent || '').trim()) {
      const span = document.createElement('span');
      span.textContent = isPass ? '--------' : 'Escribe aquí';
      shell.appendChild(span);
    }
    if (shell && (shell.style.boxShadow || '').includes('inset')) {
      shell.style.height = '44px';
      shell.style.minHeight = '44px';
      shell.style.overflow = 'visible';
      shell.style.setProperty('pointer-events', 'auto', 'important');
    }
  });

  root
    .querySelectorAll<HTMLElement>(
      `[${MARK}="field"], [${MARK}="input"], input.proto-field, textarea.proto-field, select.proto-field`,
    )
    .forEach((el) => {
    el.style.setProperty('pointer-events', 'auto', 'important');
    if (el instanceof HTMLSelectElement || el.getAttribute('data-proto-select') === '1') {
      el.style.setProperty('cursor', 'pointer', 'important');
    }
    let p: HTMLElement | null = el.parentElement;
    for (let i = 0; i < 5 && p; i++) {
      if (p.hasAttribute('data-proto-scroll') || p.classList.contains('phone-frame')) break;
      if (getComputedStyle(p).pointerEvents === 'none') {
        p.style.setProperty('pointer-events', 'auto', 'important');
      }
      // Shells de login colapsados (h=0) tras conversiones previas
      const h = p.offsetHeight || Number.parseFloat(p.style.height) || 0;
      if (h === 0 && (p.style.boxShadow || '').includes('inset')) {
        p.style.height = '44px';
        p.style.minHeight = '44px';
        p.style.overflow = 'visible';
      }
      p = p.parentElement;
    }
  });
}

function readAdminShellValue(root: HTMLElement, id: string): string {
  const shell = root.querySelector<HTMLElement>(`[data-figma-id="${id}"]`);
  if (!shell) return '';
  const control = shell.querySelector<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >('input, textarea, select');
  if (control) return String(control.value || '').trim();
  return (shell.textContent || '').replace(/\s+/g, ' ').trim();
}

function parseAdminDateValue(raw: string): string {
  const t = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return '';
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  let yyyy = m[3];
  if (yyyy.length === 2) yyyy = `20${yyyy}`;
  return `${yyyy}-${mm}-${dd}`;
}

function todayLocalIso(): string {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

/** Vacía el shell Figma y deja un control nativo usable. */
function clearAdminShellForControl(shell: HTMLElement) {
  shell.querySelectorAll('input, textarea, select').forEach((n) => n.remove());
  Array.from(shell.childNodes).forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) n.remove();
  });
  shell.querySelectorAll('span').forEach((s) => {
    if (!s.querySelector('input, select, textarea, svg')) s.remove();
  });
  // Chevron Figma: ocultar; usamos flecha CSS del select / picker nativo de date
  shell.querySelectorAll<HTMLElement>('svg, [data-figma-id]').forEach((node) => {
    if (node.querySelector('input, select, textarea')) return;
    const w = node.offsetWidth || Number.parseFloat(node.style.width) || 0;
    if (w > 0 && w <= 28) node.style.setProperty('display', 'none', 'important');
  });
  shell.setAttribute('data-proto-field-shell', '1');
  shell.style.setProperty('overflow', 'visible', 'important');
  shell.style.setProperty('pointer-events', 'auto', 'important');
  shell.removeAttribute('data-proto-dead');
  shell.removeAttribute('data-proto-inert');
  clearPressable(shell);
}

function styleAdminNativeControl(el: HTMLElement, kind: 'select' | 'date' | 'text' | 'number') {
  el.classList.add('proto-field');
  if (kind === 'select') el.classList.add('proto-field--select');
  el.setAttribute(MARK, 'input');
  el.style.cssText = [
    'display:block',
    'width:100%',
    'min-width:0',
    'max-width:100%',
    'min-height:24px',
    'border:none',
    'outline:none',
    'box-shadow:none',
    'background-color:transparent',
    'font:inherit',
    'font-size:inherit',
    'font-weight:inherit',
    'line-height:inherit',
    'color:inherit',
    'text-align:inherit',
    'padding:0',
    'margin:0',
    'box-sizing:border-box',
    kind === 'select' ? 'padding-right:36px' : '',
    kind === 'select' || kind === 'date' ? 'cursor:pointer' : 'cursor:text',
    'pointer-events:auto',
    'position:relative',
    'z-index:2',
  ]
    .filter(Boolean)
    .join(';');
  el.addEventListener('click', (e) => e.stopPropagation());
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
}

function ensureAdminShellSelect(
  shell: HTMLElement | null,
  options: { value: string; label: string }[],
  opts?: { selected?: string; placeholder?: string; ariaLabel?: string },
): HTMLSelectElement | null {
  if (!shell) return null;
  clearAdminShellForControl(shell);
  const select = document.createElement('select');
  styleAdminNativeControl(select, 'select');
  select.setAttribute('data-proto-select', '1');
  if (opts?.ariaLabel) select.setAttribute('aria-label', opts.ariaLabel);

  if (opts?.placeholder) {
    const ph = document.createElement('option');
    ph.value = '';
    ph.textContent = opts.placeholder;
    ph.disabled = true;
    ph.selected = !opts.selected;
    select.appendChild(ph);
  }
  for (const opt of options) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    if (opts?.selected && opts.selected === opt.value) o.selected = true;
    select.appendChild(o);
  }
  if (opts?.selected) select.value = opts.selected;
  shell.appendChild(select);
  return select;
}

function ensureAdminShellDate(
  shell: HTMLElement | null,
  iso: string,
  ariaLabel: string,
): HTMLInputElement | null {
  if (!shell) return null;
  clearAdminShellForControl(shell);
  const input = document.createElement('input');
  input.type = 'date';
  input.value = iso;
  input.required = true;
  input.setAttribute('aria-label', ariaLabel);
  // Solo calendario: bloquear escritura libre (p. ej. «eeee»).
  input.setAttribute('inputmode', 'none');
  styleAdminNativeControl(input, 'date');
  input.addEventListener('keydown', (e) => {
    const allow = [
      'Tab',
      'Escape',
      'Enter',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Backspace',
      'Delete',
      'Home',
      'End',
    ];
    if (allow.includes(e.key) || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
  });
  input.addEventListener('beforeinput', (e) => {
    if (e.inputType?.startsWith('insert')) e.preventDefault();
  });
  input.addEventListener('click', () => {
    try {
      (
        input as HTMLInputElement & { showPicker?: () => void }
      ).showPicker?.();
    } catch {
      /* algunos navegadores no permiten showPicker sin gesto */
    }
  });
  shell.appendChild(input);
  return input;
}

function ensureAdminShellText(
  shell: HTMLElement | null,
  opts: {
    value?: string;
    placeholder?: string;
    type?: 'text' | 'number';
    ariaLabel?: string;
  },
): HTMLInputElement | null {
  if (!shell) return null;
  clearAdminShellForControl(shell);
  const input = document.createElement('input');
  input.type = opts.type || 'text';
  if (opts.type === 'number') {
    input.step = 'any';
    input.min = '0';
    input.inputMode = 'decimal';
  }
  input.value = opts.value || '';
  if (opts.placeholder) input.placeholder = opts.placeholder;
  if (opts.ariaLabel) input.setAttribute('aria-label', opts.ariaLabel);
  styleAdminNativeControl(input, opts.type === 'number' ? 'number' : 'text');
  shell.appendChild(input);
  return input;
}

/**
 * Guardar entrada de inventario (móvil Figma) → misma API que PC.
 */
function mountAdminEntradaForm(
  root: HTMLElement,
  screenId: string,
  navigate: (target: NavTarget) => void,
): void {
  if (!isAdminApp) return;
  if (screenId !== 'agregar-existente' && screenId !== 'agregar-nuevo') return;

  const saveBtn =
    root.querySelector<HTMLElement>('[data-figma-id="752:2558"]') ||
    Array.from(root.querySelectorAll<HTMLElement>('div, span')).find((el) => {
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      return /^guardar$/i.test(t) && el.childElementCount <= 1;
    }) ||
    null;
  if (!saveBtn) return;

  saveBtn.setAttribute('data-proto-entrada-save', '1');
  saveBtn.setAttribute('role', 'button');
  saveBtn.removeAttribute('data-proto-dead');
  saveBtn.removeAttribute('data-proto-inert');
  markPressable(saveBtn);

  const isNuevo = screenId === 'agregar-nuevo';
  const today = todayLocalIso();

  // Controles nativos (select / date) — no texto libre en producto ni fechas.
  const qtyId = isNuevo ? '752:2593' : '404:3533';
  const unitId = isNuevo ? '752:2596' : '404:3536';
  const loteId = isNuevo ? '752:2599' : '404:3539';
  const provId = isNuevo ? '752:2602' : '404:3542';
  const recvId = isNuevo ? '752:2605' : '404:3545';
  const fechaId = isNuevo ? '752:2609' : '404:3549';
  const venceId = isNuevo ? '752:2612' : '404:3552';

  ensureAdminShellText(root.querySelector(`[data-figma-id="${qtyId}"]`), {
    type: 'number',
    value: '',
    placeholder: '0',
    ariaLabel: 'Cantidad recibida',
  })?.setAttribute('data-proto-admin-field', 'qty');

  ensureAdminShellSelect(
    root.querySelector(`[data-figma-id="${unitId}"]`),
    [
      { value: 'Kilogramos (kg)', label: 'Kilogramos (kg)' },
      { value: 'Gramos (g)', label: 'Gramos (g)' },
      { value: 'Litros (L)', label: 'Litros (L)' },
      { value: 'Mililitros (ml)', label: 'Mililitros (ml)' },
      { value: 'Unidades (und)', label: 'Unidades (und)' },
    ],
    { selected: 'Kilogramos (kg)', ariaLabel: 'Unidad' },
  )?.setAttribute('data-proto-admin-field', 'unidad');

  ensureAdminShellText(root.querySelector(`[data-figma-id="${loteId}"]`), {
    value: '',
    placeholder: 'AAAAAAA-AAAAAAA-000000',
    ariaLabel: 'Lote',
  })?.setAttribute('data-proto-admin-field', 'lote');

  ensureAdminShellDate(
    root.querySelector(`[data-figma-id="${fechaId}"]`),
    today,
    'Recibido el',
  )?.setAttribute('data-proto-admin-field', 'fecha');

  ensureAdminShellDate(
    root.querySelector(`[data-figma-id="${venceId}"]`),
    today,
    'Vencimiento',
  )?.setAttribute('data-proto-admin-field', 'vencimiento');

  if (isNuevo) {
    ensureAdminShellText(root.querySelector('[data-figma-id="752:2684"]'), {
      value: '',
      placeholder: 'Nombre del producto',
      ariaLabel: 'Nombre del producto',
    })?.setAttribute('data-proto-admin-field', 'nombre');
  }

  // Prefill producto / proveedores / recibido por (como en PC)
  void (async () => {
    try {
      const catalog = await import('@/desktop/adminCatalog');
      const api = await import('@/shared/api/adminOpsApi');
      const selected = catalog.getSelectedStock();

      const recvSelect = ensureAdminShellSelect(
        root.querySelector(`[data-figma-id="${recvId}"]`),
        catalog.RECEIVERS.map((r) => ({ value: r, label: r })),
        {
          selected: catalog.RECEIVERS[0],
          ariaLabel: 'Recibido por',
        },
      );
      recvSelect?.setAttribute('data-proto-admin-field', 'recibido_por');

      let proveedores = [...catalog.PROVIDERS];
      try {
        const prov = await api.fetchProveedores();
        if (prov.length) proveedores = prov.map((p) => p.nombre);
      } catch {
        /* fallback prototipo */
      }
      const provSelect = ensureAdminShellSelect(
        root.querySelector(`[data-figma-id="${provId}"]`),
        proveedores.map((p) => ({ value: p, label: p })),
        {
          selected: '',
          placeholder: 'Seleccionar proveedor',
          ariaLabel: 'Proveedor',
        },
      );
      provSelect?.setAttribute('data-proto-admin-field', 'proveedor');

      const paintSummary = (row?: {
        nombre: string;
        unidad: string;
        cantidad_actual: number;
        stock_minimo: number;
      }) => {
        const summary = root.querySelector<HTMLElement>('[data-figma-id="404:3528"]');
        const catLine = root.querySelector<HTMLElement>('[data-figma-id="404:3527"]');
        if (row) {
          const name = catalog.displayInsumoName(row.nombre, row.unidad);
          if (catLine) {
            catLine.textContent = `Categoría: Insumo - Unidad: ${row.unidad}`;
          }
          if (summary) {
            summary.textContent = `Stock actual: ${fmtInvQty(row.cantidad_actual, row.unidad)} - Mínimo: ${fmtInvQty(row.stock_minimo, row.unidad)}`;
          }
          const unitSel = root.querySelector<HTMLSelectElement>(
            `[data-figma-id="${unitId}"] select`,
          );
          if (unitSel) {
            const wanted = catalog.unitLabelFromCode(row.unidad);
            if ([...unitSel.options].some((o) => o.value === wanted)) {
              unitSel.value = wanted;
            }
          }
          void name;
        } else if (selected) {
          if (catLine) {
            catLine.textContent = `Categoría: ${selected.category} - Unidad: ${selected.unit}`;
          }
          if (summary) {
            summary.textContent = `Stock actual: ${selected.stock} - Mínimo: ${selected.min}`;
          }
        }
      };

      if (!isNuevo) {
        const insumos = await api.fetchInsumos(false).catch(() => []);
        const options =
          insumos.length > 0
            ? insumos.map((i) => ({
                value: String(i.id_insumo),
                label: `${catalog.displayInsumoName(i.nombre, i.unidad)} - ${i.unidad}`,
              }))
            : catalog.STOCK.map((s) => ({
                value: s.name,
                label: s.name,
              }));

        const liveId = selected.id.startsWith('live-')
          ? selected.id.replace(/^live-/, '')
          : '';
        const match =
          (liveId && insumos.find((i) => String(i.id_insumo) === liveId)) ||
          insumos.find(
            (i) =>
              catalog.displayInsumoName(i.nombre, i.unidad).toLowerCase() ===
              selected.name.toLowerCase(),
          ) ||
          insumos[0];
        const selectedVal = match
          ? String(match.id_insumo)
          : options[0]?.value || '';

        const productSelect = ensureAdminShellSelect(
          root.querySelector('[data-figma-id="752:2530"]'),
          options,
          {
            selected: selectedVal,
            ariaLabel: 'Producto',
          },
        );
        productSelect?.setAttribute('data-proto-admin-field', 'producto');
        productSelect?.setAttribute('data-proto-entrada-product', '1');

        const byId = new Map(
          insumos.map((i) => [String(i.id_insumo), i] as const),
        );
        const syncFromProduct = () => {
          const id = productSelect?.value || '';
          paintSummary(byId.get(id));
        };
        productSelect?.addEventListener('change', syncFromProduct);
        syncFromProduct();
      } else {
        paintSummary();
      }
    } catch {
      /* prototipo */
    }
  })();

  if (root.getAttribute('data-proto-entrada-mounted') === '1') {
    // Re-wire de campos ya hecho arriba; no duplicar handler de guardado.
    return;
  }
  root.setAttribute('data-proto-entrada-mounted', '1');

  (
    root as HTMLElement & {
      __wkEntradaSave?: () => Promise<void>;
    }
  ).__wkEntradaSave = async () => {
    const { showAuthToast } = await import('@/shared/auth/uiToast');
    const catalog = await import('@/desktop/adminCatalog');
    const api = await import('@/shared/api/adminOpsApi');

    const qtyRaw = readAdminShellValue(root, isNuevo ? '752:2593' : '404:3533');
    const unitRaw = readAdminShellValue(root, isNuevo ? '752:2596' : '404:3536');
    const loteRaw = readAdminShellValue(root, isNuevo ? '752:2599' : '404:3539');
    const provRaw = readAdminShellValue(root, isNuevo ? '752:2602' : '404:3542');
    const recvRaw = readAdminShellValue(root, isNuevo ? '752:2605' : '404:3545');
    const fechaRaw = readAdminShellValue(root, isNuevo ? '752:2609' : '404:3549');
    const venceRaw = readAdminShellValue(root, isNuevo ? '752:2612' : '404:3552');
    const nombreRaw = isNuevo ? readAdminShellValue(root, '752:2684') : '';

    const cantidad = Number.parseFloat(qtyRaw.replace(',', '.'));
    const fecha = parseAdminDateValue(fechaRaw);
    const vencimiento = parseAdminDateValue(venceRaw) || null;
    const unidad = catalog.unitCodeFromLabel(unitRaw || 'kg');
    const proveedor = /^seleccionar/i.test(provRaw) ? '' : provRaw;
    const numLote = /^a{3,}-/i.test(loteRaw) || !loteRaw ? undefined : loteRaw;
    const recibidoPor =
      /^seleccionar/i.test(recvRaw) || !recvRaw ? '' : recvRaw;

    if (!(cantidad > 0) || !fecha) {
      showAuthToast('Completa cantidad y fecha de recepción.', 'err');
      return;
    }
    if (!proveedor) {
      showAuthToast('Selecciona un proveedor.', 'err');
      return;
    }
    if (!recibidoPor) {
      showAuthToast('Selecciona quién recibió el pedido.', 'err');
      return;
    }

    const saveEl = root.querySelector<HTMLElement>('[data-proto-entrada-save]');
    if (saveEl?.getAttribute('data-proto-busy') === '1') return;
    saveEl?.setAttribute('data-proto-busy', '1');

    try {
      const nota = recibidoPor ? `Recibido por ${recibidoPor}` : undefined;
      // Precio/ubicación no están en el mock Figma móvil → defaults seguros (API exige precio ≥ 0).
      const precio = 0;
      const ubicacion = 'bodega' as const;
      const calidad = 'ok' as const;

      if (isNuevo) {
        const nombre = nombreRaw.trim();
        if (!nombre || /^aceite de girasol$/i.test(nombre)) {
          showAuthToast('Escribe el nombre del producto.', 'err');
          saveEl?.removeAttribute('data-proto-busy');
          return;
        }
        const r = await api.registrarEntradaLote({
          nombre_insumo: nombre,
          unidad,
          stock_minimo: 0,
          cantidad,
          fecha,
          precio,
          ubicacion,
          calidad,
          proveedor,
          num_lote: numLote,
          vencimiento,
          nota,
        });
        showAuthToast(r.mensaje || 'Entrada registrada', 'ok');
      } else {
        const productVal = readAdminShellValue(root, '752:2530');
        let idInsumo = Number.parseInt(productVal, 10);
        if (!Number.isFinite(idInsumo)) {
          const selected = catalog.getSelectedStock();
          const liveId = selected.id.startsWith('live-')
            ? Number(selected.id.replace(/^live-/, ''))
            : NaN;
          if (Number.isFinite(liveId)) {
            idInsumo = liveId;
          } else {
            const insumos = await api.fetchInsumos(false);
            const match = insumos.find(
              (i) =>
                i.nombre.toLowerCase() === productVal.toLowerCase() ||
                i.nombre.toLowerCase() === selected.name.toLowerCase(),
            );
            if (!match) {
              showAuthToast('No se encontró el producto en inventario.', 'err');
              saveEl?.removeAttribute('data-proto-busy');
              return;
            }
            idInsumo = match.id_insumo;
          }
        }
        const r = await api.registrarEntradaLote({
          id_insumo: idInsumo,
          cantidad,
          unidad,
          fecha,
          precio,
          ubicacion,
          calidad,
          proveedor,
          num_lote: numLote,
          vencimiento,
          nota,
        });
        // Actualizar selección para que el detalle muestre el lote nuevo
        try {
          const rows = await api.fetchInsumos(false);
          const row = rows.find((i) => i.id_insumo === idInsumo);
          if (row) {
            catalog.setSelectedLiveStock(catalog.stockItemFromLive(row));
          }
        } catch {
          /* ok */
        }
        showAuthToast(r.mensaje || 'Entrada registrada', 'ok');
      }
      window.setTimeout(() => navigate('inventario'), 700);
    } catch (ex) {
      const m = ex instanceof Error ? ex.message : '';
      showAuthToast(
        m || 'No se pudo registrar la entrada. Revisa la conexión.',
        'err',
      );
      saveEl?.removeAttribute('data-proto-busy');
    }
  };
}

/** Fuerza inputs en shells admin aunque el heurístico de altura falle. */
function forceAdminFormShells(root: HTMLElement, screenId: string) {
  if (!isAdminApp) return;
  if (
    screenId !== 'agregar-existente' &&
    screenId !== 'agregar-nuevo' &&
    screenId !== 'detalle-carne' &&
    screenId !== 'editar-movimiento'
  ) {
    return;
  }

  for (const id of ADMIN_FORM_SHELL_IDS) {
    const shell = root.querySelector<HTMLElement>(`[data-figma-id="${id}"]`);
    if (!shell) continue;
    if (shell.querySelector('input, textarea, select')) continue;
    if (shell.closest('[data-proto-qty]')) continue;

    const span = Array.from(shell.querySelectorAll('span')).find((s) => {
      if (!(s instanceof HTMLElement)) return false;
      if (s.childElementCount > 0) return false;
      if (s.querySelector('input, select, textarea')) return false;
      const t = (s.textContent || '').trim();
      return !!t && t !== '*' && !isQtyStepperToken(t) && !isInsideQtyStepper(s);
    }) as HTMLElement | undefined;
    if (!span) continue;

    const t = (span.textContent || '').trim();
    // Resumen / labels no editables
    if (/^categor[ií]a:|^stock actual:/i.test(t)) continue;
    const forceLote = /^a{3,}-/i.test(t) || id === '404:3539' || id === '752:2599';
    if (
      !forceLote &&
      !isEditableLabel(t, screenId) &&
      !/^\d+([.,]\d+)?$/.test(t)
    ) {
      continue;
    }

    shell.removeAttribute('data-proto-dead');
    shell.removeAttribute('data-proto-inert');
    span.removeAttribute('data-proto-dead');
    span.removeAttribute('data-proto-inert');
    makeEditable(span, {
      password: /^\*{3,}$/.test(t) || /^-+$/.test(t),
      multiline: t.length > 55,
    });
    const wired = shell.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input, textarea, select',
    );
    if (wired) {
      wired.setAttribute('data-proto-admin-field', forceLote ? 'lote' : '1');
      wired.style.setProperty('min-width', '48px', 'important');
      wired.style.setProperty('min-height', '24px', 'important');
      wired.style.setProperty('width', '100%', 'important');
      wired.style.setProperty('pointer-events', 'auto', 'important');
      shell.setAttribute('data-proto-field-shell', '1');
      shell.style.setProperty('pointer-events', 'auto', 'important');
    }
  }

  unlockFormFieldHits(root);
}

/** Convierte placeholders dentro de shells de input en <input> reales. */
function enhanceFormFields(root: HTMLElement, screenId: string) {
  // Pantallas con <input> React: no convertir spans (evita caret en labels / *)
  if (isNativeInputScreen(screenId)) return;

  root.querySelectorAll<HTMLElement>('div').forEach((shell) => {
    if (!looksLikeInputShell(shell)) return;
    if (shell.closest('[data-proto-status-bar], [data-proto-qty]')) return;
    if (isHistorialDateChrome(shell)) return;
    if (shell.getAttribute('data-proto-qty') === '1') return;
    // Shell que ya es un stepper (− 1 +)
    const shellTxt = (shell.textContent || '').replace(/\s+/g, ' ').trim();
    if (/^[−+\-]\s*\d+\s*[−+]$/.test(shellTxt) || /^[−\-]\s*\d+\s*\+$/.test(shellTxt)) {
      return;
    }
    if (shell.querySelector(`input, textarea, [${MARK}="input"]`)) return;

    const spans = Array.from(shell.querySelectorAll('span')).filter((s) => {
      if (!(s instanceof HTMLElement)) return false;
      if (s.childElementCount > 0) return false;
      if (s.closest(`[${MARK}="field"], [${MARK}="input"], [data-proto-qty]`)) return false;
      if (isHistorialDateChrome(s)) return false;
      const t = (s.textContent || '').trim();
      return !!t && t.length <= 120;
    }) as HTMLElement[];

    for (const span of spans) {
      const t = (span.textContent || '').trim();
      // Nunca convertir el stepper − / 1 / + en inputs
      if (isQtyStepperToken(t) || isInsideQtyStepper(span)) continue;
      if (isHistorialDateChrome(span)) continue;
      if (t === '*' || t === '∗') continue;
      if (isButtonish(t)) continue;
      if (resolveNav(screenId, t)) continue;
      // Detalle stock: título y cantidad son solo lectura
      if (isStockDetailReadonly(span) || isStockDetailReadonly(shell)) continue;
      // Chips de métrica en Estadísticas: tabs, no inputs
      if (STATS_METRIC_LABELS.has(normalizeLabel(t))) continue;
      if (shell.getAttribute('data-proto-metric-tab') === '1') continue;
      if (looksLikeMetricChipShell(shell)) continue;
      // Tarjeta «Registra / Fecha y hora»: no convertir el nombre fijo
      if (
        span.closest(
          '[data-figma-id="404:832"], [data-figma-id="404:833"], [data-figma-id="404:836"]',
        )
      ) {
        continue;
      }
      // Resumen de stock (Categoría / Stock actual / Mínimo): solo lectura
      if (
        span.closest('[data-figma-id="404:3526"], [data-figma-id="404:3527"], [data-figma-id="404:3528"]')
      ) {
        continue;
      }
      // Solo placeholders / campos de formulario reales
      if (!isEditableLabel(t, screenId)) continue;
      makeEditable(span, {
        password: /^\*{3,}$/.test(t) || /^-+$/.test(t),
        multiline: t.length > 55 || /ind[ií]canos|detalle/i.test(t),
      });
    }
  });

  unlockFormFieldHits(root);
  forceAdminFormShells(root, screenId);

  // Restaurar flecha CSS si algún inline `background:` la había anulado.
  root.querySelectorAll<HTMLSelectElement>('select.proto-field, select.proto-field--select').forEach((sel) => {
    sel.style.removeProperty('background');
    sel.style.setProperty('background-color', 'transparent');
    sel.style.setProperty('padding-right', '36px', 'important');
    sel.style.setProperty('overflow', 'visible', 'important');
    const shell = sel.closest('[data-proto-field-shell], [data-figma-id]') as HTMLElement | null;
    shell?.style.setProperty('overflow', 'visible', 'important');
  });

  // OTP / cajas «X» sueltas
  root.querySelectorAll('span').forEach((el) => {
    if (!(el instanceof HTMLElement)) return;
    if (el.getAttribute(MARK) === 'field' || el.querySelector('input')) return;
    if (el.closest('[data-proto-qty]')) return;
    const t = (el.textContent || '').trim();
    if (t !== 'X' && t !== 'x') return;
    const box = el.parentElement as HTMLElement | null;
    if (!box) return;
    const w = box.offsetWidth || Number.parseFloat(box.style.width) || 0;
    const h = box.offsetHeight || Number.parseFloat(box.style.height) || 0;
    if ((w > 0 && w < 28) || (w > 0 && w > 48)) return;
    if ((h > 0 && h < 28) || (h > 0 && h > 56)) return;
    makeEditable(el);
  });
}

/** IDs Figma de la tab bar admin (Inventario / Historial / Estadísticas). */
const ADMIN_TABBAR_FIGMA_IDS = [
  '752:1849', // Inventario
  '713:1679', // Historial movimientos
  '713:2097', // Historial pedidos
  '713:2366', // Historial registro eliminado
  '404:3979', // Inventario (variante / no implementada)
  '725:2165', // Estadísticas - números
  '725:2191', // Estadísticas - platos
  '725:2243', // Estadísticas - canal
];

/** Encuentra la barra Inventario / Historial / Estadísticas. */
function findAdminTabBar(root: HTMLElement): HTMLElement | null {
  const idSel = ADMIN_TABBAR_FIGMA_IDS.map((id) => `[data-figma-id="${id}"]`).join(', ');
  const byId = root.querySelector<HTMLElement>(idSel);
  if (byId && !byId.closest('[data-proto-tabbar-clone]')) return byId;

  const scope =
    root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
  const candidates = Array.from(scope.querySelectorAll<HTMLElement>('div')).filter(
    (el) => {
      if (el.closest('[data-proto-tabbar-clone], [data-proto-injected-tabbar]')) {
        return false;
      }
      const raw = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!/\bInventario\b/i.test(raw) || !/\bHistorial\b/i.test(raw)) return false;
      if (!/Estad[ií]sticas/i.test(raw)) return false;
      // Solo la barra (no un contenedor gigante con esas labels)
      if (raw.length > 60) return false;
      const h = el.offsetHeight || Number.parseFloat(el.style.height) || 0;
      const w = el.offsetWidth || Number.parseFloat(el.style.width) || 0;
      return (h === 0 || (h >= 50 && h <= 120)) && (w === 0 || w >= 280);
    },
  );
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const score = (el: HTMLElement) =>
      (el.offsetHeight || 64) + (el.children.length >= 1 ? 20 : 0);
    return score(b) - score(a);
  });
  return candidates[0];
}

/**
 * Clona la tab bar admin al borde inferior del phone-frame.
 * Sin esto, `tightenArtboardBottom` deja height:auto y la barra absolute/sticky
 * queda a media pantalla (tapa Modificar/Eliminar) y el scroll parece muerto.
 */
function pinAdminTabBar(root: HTMLElement) {
  const tab = findAdminTabBar(root);
  const host = phoneHost(root);
  if (!tab) {
    // Pantallas React (PQRS/Fichas/Conteo/Cocina): quitar clon Figma de Inventario
    // para que se vean las 3 pestañas del portal `data-wk-admin-mobile-tabs`.
    if (root.querySelector('[data-proto-admin-mobile], [data-wk-admin-mobile-tabs]')) {
      host.querySelectorAll(':scope > [data-proto-tabbar-clone]').forEach((el) => {
        el.remove();
      });
      return;
    }
    if (!root.querySelector('[data-proto-tabbar-source]')) {
      host.querySelectorAll(':scope > [data-proto-tabbar-clone]').forEach((el) => {
        if (el.getAttribute('data-proto-admin-tabbar') === '1') el.remove();
      });
    }
    return;
  }

  if (
    root.getAttribute('data-breakpoint') === 'desktop' ||
    host.getAttribute('data-desktop-nav') === '1'
  ) {
    tab.setAttribute('data-proto-tabbar-source', '1');
    tab.style.setProperty('visibility', 'hidden', 'important');
    tab.style.setProperty('pointer-events', 'none', 'important');
    tab.style.setProperty('height', '0', 'important');
    tab.style.setProperty('overflow', 'hidden', 'important');
    host.querySelectorAll(':scope > [data-proto-tabbar-clone]').forEach((el) => el.remove());
    return;
  }

  const scroll = root.querySelector<HTMLElement>('[data-proto-scroll]');

  tab.setAttribute('data-proto-tabbar-source', '1');
  tab.style.setProperty('visibility', 'hidden', 'important');
  tab.style.setProperty('pointer-events', 'none', 'important');
  tab.style.setProperty('position', 'absolute', 'important');
  tab.style.setProperty('height', '0', 'important');
  tab.style.setProperty('max-height', '0', 'important');
  tab.style.setProperty('overflow', 'hidden', 'important');
  tab.style.setProperty('bottom', '0', 'important');
  // sticky del export de Estadísticas no debe pelear con el clon
  tab.style.setProperty('position', 'absolute', 'important');

  let clone = host.querySelector<HTMLElement>(
    ':scope > [data-proto-tabbar-clone][data-proto-admin-tabbar]',
  );
  if (!clone) {
    // Quitar clon cliente residual si lo hubiera
    host.querySelectorAll(':scope > [data-proto-tabbar-clone]').forEach((el) => el.remove());
    clone = tab.cloneNode(true) as HTMLElement;
    clone.removeAttribute('data-proto-tabbar-source');
    clone.setAttribute('data-proto-tabbar-clone', '1');
    clone.setAttribute('data-proto-fixed-tabbar', '1');
    clone.setAttribute('data-proto-admin-tabbar', '1');
    host.appendChild(clone);
  } else {
    clone.innerHTML = tab.innerHTML;
  }

  clone.querySelectorAll<HTMLElement>('[data-proto-home-indicator]').forEach((el) => {
    el.style.setProperty('display', 'none', 'important');
  });
  clone.removeAttribute('data-proto-action');
  clone.classList.remove('proto-pressable');

  const barH = 64;
  clone.style.setProperty('visibility', 'visible', 'important');
  clone.style.setProperty('pointer-events', 'auto', 'important');
  clone.style.setProperty('position', 'absolute', 'important');
  clone.style.setProperty('left', '0', 'important');
  clone.style.setProperty('right', '0', 'important');
  clone.style.setProperty('bottom', '0', 'important');
  clone.style.setProperty('top', 'auto', 'important');
  clone.style.setProperty('width', '100%', 'important');
  clone.style.setProperty('max-width', '100%', 'important');
  clone.style.setProperty('height', `${barH}px`, 'important');
  clone.style.setProperty('max-height', `${barH}px`, 'important');
  clone.style.setProperty('min-height', `${barH}px`, 'important');
  clone.style.setProperty('z-index', '60', 'important');
  clone.style.setProperty('overflow', 'visible', 'important');
  clone.style.setProperty('display', 'flex', 'important');
  clone.style.setProperty('flex-direction', 'column', 'important');
  clone.style.setProperty('justify-content', 'center', 'important');
  clone.style.setProperty('background', 'rgba(255, 255, 255, 0.96)', 'important');

  wireAdminTabBarActions(clone);

  if (scroll) {
    // Solo tab (+4px). Padding alto dejaba hueco muerto bajo Actualizar ventas / cards.
    scroll.style.paddingBottom = `${barH + 4}px`;
    scroll.setAttribute('data-proto-has-tabbar', '1');
    const artboard = Array.from(scroll.children).find(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        el.tagName === 'DIV' &&
        !!el.getAttribute('data-figma-id'),
    );
    if (artboard) {
      artboard.style.removeProperty('padding-bottom');
    }
  }

  wireAdminGuideAnchors(root);
}

/** Marca Inventario / Historial / Estadísticas en el clon (el source queda oculto). */
function wireAdminTabBarActions(bar: HTMLElement) {
  const hits: { re: RegExp; action: string }[] = [
    { re: /^Inventario$/i, action: 'inventario' },
    { re: /^Historial$/i, action: 'historial' },
    { re: /^Estad[ií]sticas$/i, action: 'estadisticas' },
  ];
  const seen = new Set<string>();
  bar.querySelectorAll<HTMLElement>('span, div, button').forEach((el) => {
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 24) return;
    const hit = hits.find((h) => h.re.test(t));
    if (!hit || seen.has(hit.action)) return;
    // Subir hasta la celda que tiene ícono + label (no solo el span).
    let target = el;
    let node: HTMLElement | null = el;
    while (node && node !== bar) {
      const label = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (
        hit.re.test(label) &&
        label.length <= 28 &&
        (node.querySelector('svg, img') || node.querySelector('[data-figma-id] svg'))
      ) {
        target = node;
      }
      node = node.parentElement;
    }
    seen.add(hit.action);
    target.setAttribute('data-proto-action', hit.action);
    markPressable(target);
    normalizeAdminTabCell(target);
  });
}

/** Ícono arriba + label abajo, sin solapar (bug Estadísticas). */
function normalizeAdminTabCell(cell: HTMLElement) {
  const action = (cell.getAttribute('data-proto-action') || '').toLowerCase();
  const isStats = action === 'estadisticas';
  const iconPx = 18;
  const gapPx = 4;

  cell.style.setProperty('display', 'flex', 'important');
  cell.style.setProperty('flex-direction', 'column', 'important');
  cell.style.setProperty('align-items', 'center', 'important');
  cell.style.setProperty('justify-content', 'center', 'important');
  cell.style.setProperty('gap', `${gapPx}px`, 'important');
  cell.style.setProperty('height', '52px', 'important');
  cell.style.setProperty('min-height', '52px', 'important');
  cell.style.setProperty('overflow', 'visible', 'important');
  cell.style.setProperty('box-sizing', 'border-box', 'important');
  cell.style.setProperty('padding', '2px 4px', 'important');

  cell.querySelectorAll<HTMLElement>('div').forEach((wrap) => {
    if (wrap === cell) return;
    if (wrap.querySelector('svg, img') && !/Inventario|Historial|Estad/i.test(wrap.textContent || '')) {
      wrap.style.setProperty('height', `${iconPx}px`, 'important');
      wrap.style.setProperty('width', 'auto', 'important');
      wrap.style.setProperty('overflow', 'hidden', 'important');
      wrap.style.setProperty('flex-shrink', '0', 'important');
      wrap.style.setProperty('display', 'flex', 'important');
      wrap.style.setProperty('align-items', 'center', 'important');
      wrap.style.setProperty('justify-content', 'center', 'important');
      wrap.style.setProperty('margin', '0', 'important');
      wrap.style.setProperty('padding', '0', 'important');
    }
    if (/^(Inventario|Historial|Estad[ií]sticas)$/i.test((wrap.textContent || '').trim())) {
      wrap.style.setProperty('height', 'auto', 'important');
      wrap.style.setProperty('min-height', '0', 'important');
      wrap.style.setProperty('margin', '0', 'important');
      wrap.style.setProperty('padding', '0', 'important');
      wrap.style.setProperty('overflow', 'visible', 'important');
    }
  });

  cell.querySelectorAll<SVGElement>('svg').forEach((svg) => {
    svg.style.setProperty('width', `${iconPx}px`, 'important');
    svg.style.setProperty('height', `${iconPx}px`, 'important');
    svg.style.setProperty('max-width', `${iconPx}px`, 'important');
    svg.style.setProperty('max-height', `${iconPx}px`, 'important');
    svg.style.setProperty('display', 'block', 'important');
    svg.style.setProperty('flex-shrink', '0', 'important');
    svg.style.setProperty('overflow', 'hidden', 'important');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    // Mismo tamaño que Inventario/Historial; barras a escala completa (16×16).
    if (isStats) {
      const fill =
        svg.querySelector('use')?.getAttribute('fill') ||
        svg.querySelector('rect')?.getAttribute('fill') ||
        '#434655';
      svg.setAttribute('viewBox', '0 0 16 16');
      svg.setAttribute('aria-hidden', 'true');
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      const ns = 'http://www.w3.org/2000/svg';
      // Path Figma original (barras 4u de ancho, hueco 2u).
      const bars: Array<[number, number, number, number]> = [
        [0, 5, 4, 11],
        [6, 0, 4, 16],
        [12, 9, 4, 7],
      ];
      for (const [x, y, w, h] of bars) {
        const rect = document.createElementNS(ns, 'rect');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', String(w));
        rect.setAttribute('height', String(h));
        rect.setAttribute('fill', fill);
        svg.appendChild(rect);
      }
    }
  });

  cell.querySelectorAll<HTMLElement>('span').forEach((span) => {
    const t = (span.textContent || '').trim();
    if (!/^(Inventario|Historial|Estad[ií]sticas)$/i.test(t)) return;
    span.style.setProperty('font-size', '11px', 'important');
    span.style.setProperty('line-height', '13px', 'important');
    span.style.setProperty('display', 'block', 'important');
    span.style.setProperty('position', 'relative', 'important');
    span.style.setProperty('white-space', 'nowrap', 'important');
    span.style.setProperty('margin', '0', 'important');
    span.style.setProperty('padding', '0', 'important');
  });
}

/** Encuentra la barra Inicio / Buscar / Carrito / Mi cuenta. */
function findClientTabBar(root: HTMLElement): HTMLElement | null {
  // Incluye barras fijas fuera de [data-proto-scroll] (p. ej. Mi cuenta Figma)
  const byId = root.querySelector<HTMLElement>(
    '[data-figma-id="505:1853"], [data-figma-id="342:2208"], [data-figma-id="823:3706"], [data-figma-id="822:3630"], [data-proto-fixed-tabbar]:not([data-proto-tabbar-clone]):not([data-proto-injected-tabbar]):not([data-proto-admin-tabbar])',
  );
  if (byId) return byId;

  const scope =
    root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
  const candidates = Array.from(
    scope.querySelectorAll<HTMLElement>('div'),
  ).filter((el) => {
    if (el.closest('[data-proto-tabbar-clone]')) return false;
    const raw = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!/\bInicio\b/.test(raw) || !/Mi cuenta/i.test(raw)) return false;
    if (!/\bCarrito\b/i.test(raw) && !/\bBuscar\b/i.test(raw)) return false;
    if (raw.length > 80) return false;
    const h = el.offsetHeight || Number.parseFloat(el.style.height) || 0;
    const w = el.offsetWidth || Number.parseFloat(el.style.width) || 0;
    return (h === 0 || (h >= 55 && h <= 120)) && (w === 0 || w >= 280);
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const score = (el: HTMLElement) =>
      (el.offsetHeight || 70) + (el.children.length >= 3 ? 40 : 0);
    return score(b) - score(a);
  });

  let tab = candidates[0];
  const parent = tab.parentElement;
  if (
    parent &&
    parent !== root &&
    !parent.hasAttribute('data-proto-scroll') &&
    (parent.offsetHeight === 0 || (parent.offsetHeight >= 70 && parent.offsetHeight <= 120)) &&
    /Inicio/i.test(parent.textContent || '') &&
    /Mi cuenta/i.test(parent.textContent || '')
  ) {
    tab = parent;
  }
  return tab;
}

/** ¿Fondo coral del CTA de carrito? Acepta hex y rgb (React normaliza a rgb). */
function isCategoryCartCoral(bg: string): boolean {
  const s = (bg || '').toLowerCase();
  return (
    s.includes('#b83d2c') ||
    s.includes('#ed6047') ||
    s.includes('ed6047') ||
    s.includes('237, 96, 71') ||
    s.includes('184, 61, 44') || // #b83d2c
    s.includes('184,61,44')
  );
}

function hasCategoryCartCoral(node: HTMLElement): boolean {
  if (isCategoryCartCoral(node.style.background || node.style.backgroundColor || '')) {
    return true;
  }
  return Array.from(node.querySelectorAll<HTMLElement>('*')).some((el) =>
    isCategoryCartCoral(el.style.background || el.style.backgroundColor || ''),
  );
}

/** Localiza la barra naranja «Tu carrito…» de menús de categoría. */
function findCategoryCartBar(root: HTMLElement): HTMLElement | null {
  // Tras el primer pin el original queda height:0; seguir encontrándolo
  const pinned = root.querySelector<HTMLElement>('[data-proto-cart-source]');
  if (pinned && !pinned.hasAttribute('data-proto-cart-clone')) return pinned;

  const scroll = root.querySelector<HTMLElement>('[data-proto-scroll]');
  const scope = scroll || root;
  const leaves = Array.from(scope.querySelectorAll<HTMLElement>('span, div, p')).filter(
    (el) => el.childElementCount === 0,
  );

  for (const el of leaves) {
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (
      t !== 'tu carrito está vacío' &&
      t !== 'tu carrito esta vacio' &&
      !/^\d+\s+productos? en tu carrito$/.test(t)
    ) {
      continue;
    }

    let node: HTMLElement | null = el.parentElement;
    while (node && node !== root && node !== scroll) {
      if (node.hasAttribute('data-proto-cart-clone')) break;
      const h = node.offsetHeight || Number.parseFloat(node.style.height) || 0;
      const hasCoral = hasCategoryCartCoral(node);
      const bg = (node.style.background || node.style.backgroundColor || '').toLowerCase();
      const isCoralSelf = isCategoryCartCoral(bg);
      // Wrapper blanco (~98px) o el botón coral (~54px)
      if (hasCoral && h >= 50 && h <= 140) {
        // Preferir el wrapper con home indicator si existe
        const parent = node.parentElement;
        if (
          parent &&
          parent !== root &&
          parent !== scroll &&
          (parent.offsetHeight || Number.parseFloat(parent.style.height) || 0) >= 70 &&
          (parent.offsetHeight || 0) <= 140 &&
          hasCategoryCartCoral(parent)
        ) {
          return parent;
        }
        return node;
      }
      if (isCoralSelf && h >= 48 && h <= 80) {
        const wrap = node.parentElement;
        if (wrap && wrap !== root && wrap !== scroll) return wrap;
        return node;
      }
      node = node.parentElement;
    }
  }
  return null;
}

/** Contenedor visual del frame (ancestro `.phone-frame`, no un hijo). */
function phoneHost(root: HTMLElement): HTMLElement {
  return (
    root.closest<HTMLElement>('.phone-frame') ||
    root.querySelector<HTMLElement>('.phone-frame') ||
    root
  );
}

function isPhoneChrome(el: HTMLElement): boolean {
  return (
    el.classList.contains('phone-frame') ||
    el.classList.contains('phone-scroll') ||
    el.classList.contains('app-main') ||
    el.classList.contains('app-shell__scaler') ||
    el.classList.contains('app-shell__stage') ||
    el.classList.contains('app-shell') ||
    el.hasAttribute('data-proto-scroll') ||
    el.tagName === 'MAIN'
  );
}

/** Host del panel ☰: el phone-frame real (no el artboard scrolleable). */
function adminChromeHost(root: HTMLElement): HTMLElement {
  return (
    root.closest<HTMLElement>('.phone-frame') ||
    document.querySelector<HTMLElement>('.app-shell--admin .phone-frame') ||
    phoneHost(root)
  );
}

/**
 * Ancla la barra de carrito de categoría al borde inferior del phone-frame
 * (fuera del scroll), para que quede siempre visible aunque haya pocos platos.
 */
function pinCategoryCartBar(root: HTMLElement) {
  const bar = findCategoryCartBar(root);
  const host = phoneHost(root);
  if (!bar || bar.hasAttribute('data-proto-cart-clone')) {
    // Pantallas sin barra de carrito: no dejar un clon blanco tapando contenido
    // (p. ej. Mi cuenta tras venir del menú). Solo limpiar si no hay source pinneado.
    if (!root.querySelector('[data-proto-cart-source]')) {
      host.querySelectorAll(':scope > [data-proto-cart-clone]').forEach((el) => el.remove());
    }
    return;
  }

  const scroll = root.querySelector<HTMLElement>('[data-proto-scroll]');

  let clone = host.querySelector<HTMLElement>(':scope > [data-proto-cart-clone]');
  // Si el clon quedó roto (CTA altura 0) o aún no existe, clonar desde el original
  // ANTES de colapsarlo. No refrescar innerHTML desde un source ya height:0.
  const cloneCoralOk = !!clone && Array.from(clone.querySelectorAll<HTMLElement>('div')).some((d) => {
    if (!isCategoryCartCoral(d.style.background || d.style.backgroundColor || '')) return false;
    const h = d.offsetHeight || Number.parseFloat(d.style.height) || 0;
    return h >= 40;
  });
  if (!clone || (!cloneCoralOk && !bar.hasAttribute('data-proto-cart-source'))) {
    clone?.remove();
    clone = bar.cloneNode(true) as HTMLElement;
    clone.removeAttribute('data-proto-cart-source');
    clone.setAttribute('data-proto-cart-clone', '1');
    clone.setAttribute('data-proto-sticky-cart', '1');
    host.appendChild(clone);
  }

  // Quitar home-indicator del clone (24px de hueco bajo el CTA coral)
  clone.querySelectorAll<HTMLElement>('[data-proto-home-indicator]').forEach((el) => {
    el.style.setProperty('display', 'none', 'important');
  });
  Array.from(clone.children).forEach((child, idx) => {
    if (idx === 0) return;
    const el = child as HTMLElement;
    const h = el.offsetHeight || Number.parseFloat(el.style.height) || 0;
    if (h > 0 && h <= 28) {
      el.setAttribute('data-proto-home-indicator', '1');
      el.style.setProperty('display', 'none', 'important');
    }
  });

  // Solo botón coral + padding, sin la fila del home indicator
  const barH = 78;

  clone.style.setProperty('visibility', 'visible', 'important');
  clone.style.setProperty('pointer-events', 'auto', 'important');
  clone.style.setProperty('position', 'absolute', 'important');
  clone.style.setProperty('left', '0', 'important');
  clone.style.setProperty('right', '0', 'important');
  clone.style.setProperty('bottom', '0', 'important');
  clone.style.setProperty('top', 'auto', 'important');
  clone.style.setProperty('width', '100%', 'important');
  clone.style.setProperty('max-width', '100%', 'important');
  clone.style.setProperty('height', `${barH}px`, 'important');
  clone.style.setProperty('z-index', '55', 'important');
  clone.style.setProperty('margin', '0', 'important');
  clone.style.setProperty('flex-shrink', '0', 'important');
  clone.style.setProperty('overflow', 'hidden', 'important');
  clone.style.setProperty('padding', '12px 20px', 'important');
  clone.style.setProperty('box-sizing', 'border-box', 'important');
  clone.style.setProperty('gap', '0', 'important');
  clone.style.setProperty('background', '#ffffff', 'important');
  clone.style.setProperty('display', 'flex', 'important');
  clone.style.setProperty('flex-direction', 'column', 'important');
  clone.style.setProperty('justify-content', 'center', 'important');

  // Clic → carrito aunque el texto diga «N productos…»
  clone.setAttribute('data-proto-action', 'carrito');
  markPressable(clone);
  const coralBtn = Array.from(clone.querySelectorAll<HTMLElement>('div')).find((d) =>
    isCategoryCartCoral(d.style.background || d.style.backgroundColor || ''),
  );
  if (coralBtn) {
    coralBtn.setAttribute('data-proto-action', 'carrito');
    markPressable(coralBtn);
    coralBtn.style.setProperty('height', '54px', 'important');
    coralBtn.style.setProperty('min-height', '54px', 'important');
    coralBtn.style.setProperty('flex-shrink', '0', 'important');
    coralBtn.style.setProperty('display', 'flex', 'important');
    coralBtn.style.setProperty('align-items', 'center', 'important');
    coralBtn.style.setProperty('visibility', 'visible', 'important');
  }

  // Original en el flujo: colapsado (React lo sigue montando)
  bar.setAttribute('data-proto-cart-source', '1');
  bar.setAttribute('aria-hidden', 'true');
  bar.style.setProperty('visibility', 'hidden', 'important');
  bar.style.setProperty('pointer-events', 'none', 'important');
  bar.style.setProperty('height', '0', 'important');
  bar.style.setProperty('min-height', '0', 'important');
  bar.style.setProperty('overflow', 'hidden', 'important');
  bar.style.setProperty('padding', '0', 'important');
  bar.style.setProperty('margin', '0', 'important');
  bar.style.setProperty('border', 'none', 'important');
  bar.style.setProperty('box-shadow', 'none', 'important');
  bar.style.setProperty('position', 'static', 'important');
  bar.removeAttribute('role');
  bar.removeAttribute('tabindex');
  bar.classList.remove('proto-pressable');

  if (scroll) {
    // Solo hueco para el clon del carrito (sin sumar tab bar: en menú no hay ambas)
    scroll.style.paddingBottom = `${barH}px`;
  }
}

/**
 * Clona la tab bar como hija directa del phone-frame (fuera del scroll).
 * El original se oculta para no pelear con React.
 */
function pinClientTabBar(root: HTMLElement, screenId?: string) {
  const tab = findClientTabBar(root);
  if (!tab) return;

  const host = phoneHost(root);
  // En desktop la sidebar reemplaza la tab bar
  if (root.getAttribute('data-breakpoint') === 'desktop' || host.getAttribute('data-desktop-nav') === '1') {
    tab.setAttribute('data-proto-tabbar-source', '1');
    tab.style.setProperty('visibility', 'hidden', 'important');
    tab.style.setProperty('pointer-events', 'none', 'important');
    tab.style.setProperty('height', '0', 'important');
    tab.style.setProperty('overflow', 'hidden', 'important');
    host.querySelectorAll(':scope > [data-proto-tabbar-clone]').forEach((el) => el.remove());
    return;
  }

  const scroll = root.querySelector<HTMLElement>('[data-proto-scroll]');

  // Ocultar original (sigue en el árbol de React)
  tab.setAttribute('data-proto-tabbar-source', '1');
  tab.style.setProperty('visibility', 'hidden', 'important');
  tab.style.setProperty('pointer-events', 'none', 'important');
  // Sacarlo del flujo para no dejar hueco vacío bajo el contenido
  tab.style.setProperty('position', 'absolute', 'important');
  tab.style.setProperty('height', '0', 'important');
  tab.style.setProperty('overflow', 'hidden', 'important');
  tab.style.setProperty('bottom', '0', 'important');

  let clone = host.querySelector<HTMLElement>(':scope > [data-proto-tabbar-clone]');
  if (!clone) {
    clone = tab.cloneNode(true) as HTMLElement;
    clone.removeAttribute('data-proto-tabbar-source');
    clone.setAttribute('data-proto-tabbar-clone', '1');
    clone.setAttribute('data-proto-fixed-tabbar', '1');
    host.appendChild(clone);
  } else {
    // Refrescar contenido (p. ej. ícono activo) sin recrear el nodo
    clone.innerHTML = tab.innerHTML;
  }

  // Quitar home-indicator / espacio muerto bajo los tabs del clone
  clone.querySelectorAll<HTMLElement>('[data-proto-home-indicator]').forEach((el) => {
    el.style.setProperty('display', 'none', 'important');
  });
  Array.from(clone.children).forEach((child, idx) => {
    if (idx === 0) return;
    const el = child as HTMLElement;
    const h = el.offsetHeight || Number.parseFloat(el.style.height) || 0;
    if (h > 0 && h <= 28) {
      el.style.setProperty('display', 'none', 'important');
    }
  });
  clone.removeAttribute('data-proto-action');
  clone.classList.remove('proto-pressable');

  clone.style.setProperty('visibility', 'visible', 'important');
  clone.style.setProperty('pointer-events', 'auto', 'important');
  clone.style.setProperty('position', 'absolute', 'important');
  clone.style.setProperty('left', '0', 'important');
  clone.style.setProperty('right', '0', 'important');
  clone.style.setProperty('bottom', '0', 'important');
  clone.style.setProperty('width', '100%', 'important');
  clone.style.setProperty('max-width', '100%', 'important');
  clone.style.setProperty('top', 'auto', 'important');
  clone.style.setProperty('z-index', '60', 'important');
  clone.style.setProperty('overflow', 'visible', 'important');

  restyleClientTabBarWithoutSearch(clone);

  // Altura fija sin home-indicator (espacio muerto)
  const barH = 56;
  clone.style.setProperty('height', `${barH}px`, 'important');

  if (scroll) {
    // Solo la altura de la tab: menos padding = menos “espacio muerto” bajo el pie
    scroll.style.paddingBottom = `${barH}px`;
  }
}

/** Quita «Buscar» de barras Figma y centra Inicio - Carrito - Mi cuenta. */
function restyleClientTabBarWithoutSearch(bar: HTMLElement) {
  const nodes = Array.from(bar.querySelectorAll<HTMLElement>('div, span, button, a'));
  for (const el of nodes) {
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!/^Buscar$/i.test(t) && !/^Buscar\s*$/i.test(t)) continue;
    // Subir al hit del tab (icono + label)
    let hit: HTMLElement | null = el;
    for (let i = 0; i < 5 && hit; i++) {
      const parent = hit.parentElement;
      if (!parent || parent === bar) break;
      const kids = parent.children.length;
      const pt = (parent.textContent || '').replace(/\s+/g, ' ').trim();
      if (kids <= 3 && /^Buscar$/i.test(pt)) {
        hit = parent;
        continue;
      }
      break;
    }
    if (!hit) continue;
    hit.style.setProperty('display', 'none', 'important');
    hit.setAttribute('data-proto-dead', '1');
  }

  // Quitar FAB coral si quedó de una sesión anterior
  bar.querySelectorAll<HTMLElement>('[data-proto-cart-fab="1"]').forEach((fab) => {
    const parent = fab.parentElement;
    while (fab.firstChild) parent?.insertBefore(fab.firstChild, fab);
    fab.remove();
  });

  bar.style.setProperty('overflow', 'hidden', 'important');
  bar.style.setProperty('height', '56px', 'important');

  // Ocultar fila home-indicator (segunda fila del export Figma)
  Array.from(bar.children).forEach((child, idx) => {
    if (idx === 0) return;
    const el = child as HTMLElement;
    el.setAttribute('data-proto-home-indicator', '1');
    el.style.setProperty('display', 'none', 'important');
  });

  // Redistribuir tabs visibles (3 ítems: Inicio - Carrito - Mi cuenta)
  const row =
    (bar.firstElementChild as HTMLElement | null) ||
    bar.querySelector<HTMLElement>(':scope > div');
  if (row) {
    row.style.setProperty('display', 'flex', 'important');
    row.style.setProperty('justify-content', 'space-around', 'important');
    row.style.setProperty('align-items', 'center', 'important');
    row.style.setProperty('padding', '6px 16px', 'important');
    row.style.setProperty('height', '56px', 'important');
    Array.from(row.children).forEach((child) => {
      const el = child as HTMLElement;
      if (el.getAttribute('data-proto-dead') === '1' || el.style.display === 'none') return;
      el.style.setProperty('flex', '1 1 0', 'important');
      el.style.setProperty('min-width', '0', 'important');
      el.style.setProperty('display', 'flex', 'important');
      el.style.setProperty('flex-direction', 'column', 'important');
      el.style.setProperty('align-items', 'center', 'important');
      el.style.setProperty('justify-content', 'center', 'important');
      el.style.setProperty('transform', 'none', 'important');
      el.style.setProperty('top', '0', 'important');
      el.querySelectorAll('span').forEach((span) => {
        const txt = (span.textContent || '').replace(/\s+/g, ' ').trim();
        if (!/^(Inicio|Carrito|Mi cuenta)$/i.test(txt)) return;
        span.style.setProperty('font-size', '10px', 'important');
        span.style.setProperty('line-height', '12px', 'important');
        span.style.setProperty('top', '0', 'important');
      });
    });
  }
}

/** Pantallas cuyo artboard es casi todo `position:absolute` (height:auto → 0px). */
const ABSOLUTE_LAYOUT_SCREENS = new Set(['escaneo-qr']);

/**
 * Quita minHeight/height fijos de artboard Figma y el home-indicator de mockup
 * (espacio muerto bajo el último contenido real).
 */
function tightenArtboardBottom(root: HTMLElement, screenId?: string) {
  const scroll = root.querySelector<HTMLElement>('[data-proto-scroll]');
  const scope = scroll || root;

  // Raíz del artboard Figma: height fijo (p. ej. 940) deja hueco bajo el carrito
  // (el primer hijo de scroll suele ser el <svg> de defs — saltarlo)
  const artboard = Array.from(scope.children).find(
    (el): el is HTMLElement =>
      el instanceof HTMLElement &&
      el.tagName === 'DIV' &&
      !!el.getAttribute('data-figma-id'),
  );

  // Escaneo QR (y similares): el layout depende de altura fija + absolute.
  if (
    artboard &&
    screenId &&
    ABSOLUTE_LAYOUT_SCREENS.has(screenId) &&
    !artboard.closest('[data-proto-live-ui], [data-proto-cart-clone], [data-proto-tabbar-clone]')
  ) {
    artboard.style.setProperty('height', '100%', 'important');
    artboard.style.setProperty('min-height', '100%', 'important');
    artboard.style.setProperty('max-height', 'none', 'important');
    return;
  }

  if (artboard && !artboard.closest('[data-proto-live-ui], [data-proto-cart-clone], [data-proto-tabbar-clone]')) {
    const h = Number.parseFloat(artboard.style.height || '');
    const isAjusteDetail =
      screenId === 'ajuste-mov-184' ||
      screenId === 'ajuste-ped-1048' ||
      artboard.getAttribute('data-figma-id') === '713:2263' ||
      artboard.getAttribute('data-figma-id') === '713:2306';
    // Detalle del ajuste (~510px) también recortaba contenido bajo la tab bar.
    if (isAjusteDetail || (!Number.isNaN(h) && h >= 480)) {
      artboard.style.setProperty('height', 'auto', 'important');
      artboard.style.setProperty('min-height', '0', 'important');
      artboard.style.setProperty('max-height', 'none', 'important');
      artboard.style.setProperty('overflow', 'visible', 'important');
    }
    if (isAjusteDetail) {
      const sheetScroll = root.querySelector<HTMLElement>('[data-proto-sheet-scroll]');
      if (sheetScroll) {
        sheetScroll.style.setProperty('overflow-y', 'auto', 'important');
        sheetScroll.style.setProperty('overflow-x', 'hidden', 'important');
        sheetScroll.style.setProperty('-webkit-overflow-scrolling', 'touch', 'important');
        sheetScroll.style.setProperty('max-height', '100%', 'important');
      }
    }
  }

  root.querySelectorAll<HTMLElement>('div').forEach((el) => {
    if (el.closest('[data-proto-live-ui], [data-proto-cart-clone], [data-proto-tabbar-clone]')) {
      return;
    }
    const mh = Number.parseFloat(el.style.minHeight || '');
    if (!Number.isNaN(mh) && mh >= 780) {
      el.style.minHeight = '0';
    }
    const fixedH = Number.parseFloat(el.style.height || '');
    // Contenedores anchos del frame (no cards de producto ~160)
    if (
      !Number.isNaN(fixedH) &&
      fixedH >= 780 &&
      (el.offsetWidth || 0) >= 300 &&
      el !== artboard
    ) {
      el.style.setProperty('height', 'auto', 'important');
      el.style.setProperty('min-height', '0', 'important');
    }
  });

  // Píldora negra centrada (home indicator iOS del export; Figma usa #29241f)
  root.querySelectorAll<HTMLElement>('div').forEach((el) => {
    if (el.getAttribute('data-proto-home-indicator') === '1') {
      el.style.setProperty('display', 'none', 'important');
      return;
    }
    const kids = el.children;
    if (kids.length !== 1) return;
    const pill = kids[0] as HTMLElement;
    const w = pill.offsetWidth || Number.parseFloat(pill.style.width) || 0;
    const h = pill.offsetHeight || Number.parseFloat(pill.style.height) || 0;
    const bg = (pill.style.background || '').toLowerCase();
    const radius = pill.style.borderRadius || '';
    const darkPill =
      bg.includes('#1a1a1a') ||
      bg.includes('#29241f') ||
      bg.includes('#000') ||
      bg === 'black' ||
      /rgb\(\s*0\s*,\s*0\s*,\s*0/.test(bg) ||
      /rgb\(\s*41\s*,\s*36\s*,\s*31/.test(bg);
    if (
      w >= 100 &&
      w <= 180 &&
      h >= 3 &&
      h <= 8 &&
      darkPill &&
      (/9999|999px|full/i.test(radius) || /^4(px)?$/i.test(radius.trim()))
    ) {
      el.setAttribute('data-proto-home-indicator', '1');
      el.style.setProperty('display', 'none', 'important');
    }
  });
}

/** Oculta la barra de estado del mockup (hora 9:41 + iconos de señal/batería). */
function hideStatusBars(root: HTMLElement) {
  const scope =
    root.querySelector<HTMLElement>('[data-proto-scroll]') || root;

  // Reparar falsos positivos (contraseña / filtros de historial admin)
  scope.querySelectorAll<HTMLElement>('[data-proto-status-bar="1"]').forEach((el) => {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const figmaId = el.getAttribute('data-figma-id') || '';
    const looksHistorialChrome =
      el.hasAttribute('data-proto-mov-chrome') ||
      el.hasAttribute('data-proto-hist-chrome') ||
      el.hasAttribute('data-proto-mov-date') ||
      el.hasAttribute('data-proto-ped-date') ||
      el.hasAttribute('data-proto-mov-filter-btn') ||
      !!el.closest('[data-proto-mov-chrome], [data-proto-hist-chrome]') ||
      figmaId === '713:1664' ||
      figmaId === '713:1665' ||
      figmaId === '713:1671' ||
      figmaId === '713:2084' ||
      figmaId === '713:2085' ||
      figmaId === '713:2091';
    const looksForm =
      /^\*{3,}$/.test(text) ||
      (el.style.boxShadow || '').includes('inset') ||
      !!el.querySelector('input, textarea, [data-proto="field"]') ||
      /contrase|password|correo@/i.test(text);
    if (!looksForm && !looksHistorialChrome) return;
    el.removeAttribute('data-proto-status-bar');
    el.removeAttribute('aria-hidden');
    el.style.removeProperty('display');
    el.style.removeProperty('height');
    el.style.removeProperty('max-height');
    el.style.removeProperty('overflow');
    el.style.removeProperty('pointer-events');
    el.style.removeProperty('visibility');
    el.style.removeProperty('opacity');
    if (
      looksHistorialChrome &&
      (figmaId === '713:1664' ||
        figmaId === '713:2084' ||
        el.hasAttribute('data-proto-mov-chrome'))
    ) {
      el.style.setProperty('display', 'flex', 'important');
    }
  });

  const hideBar = (node: HTMLElement) => {
    if (node.getAttribute('data-proto-status-bar') === '1') return;
    // Nunca ocultar campos de formulario ni chrome de filtros del historial
    if (
      node.closest(
        '[data-proto-field-shell], [data-proto="field"], [data-proto-live-ui="login-extras"], [data-proto-mov-chrome], [data-proto-hist-chrome], [data-proto-mov-date], [data-proto-ped-date], [data-proto-mov-filter-btn], [data-proto-mov-filters], [data-proto-ped-filters]',
      ) ||
      node.hasAttribute('data-proto-mov-chrome') ||
      node.hasAttribute('data-proto-hist-chrome') ||
      node.hasAttribute('data-proto-mov-date') ||
      node.hasAttribute('data-proto-ped-date') ||
      node.hasAttribute('data-proto-mov-filter-btn') ||
      ['713:1664', '713:1665', '713:1671', '713:2084', '713:2085', '713:2091'].includes(
        node.getAttribute('data-figma-id') || '',
      ) ||
      node.querySelector('input, textarea, [data-proto="field"], [data-proto="input"]') ||
      /^\*{3,}$/.test((node.textContent || '').replace(/\s+/g, ' ').trim()) ||
      (node.style.boxShadow || '').includes('inset')
    ) {
      return;
    }
    // No ocultar el header de navegación real (título + flecha circular grande)
    if (node.querySelector('[data-proto-top-chrome], [data-proto-action="volver"]')) {
      const realBack = Array.from(
        node.querySelectorAll<HTMLElement>('[data-proto-action="volver"]'),
      ).some((b) => {
        const w = b.offsetWidth || Number.parseFloat(b.style.width) || 0;
        return w >= 28;
      });
      // Si el único «volver» es el icono chico mal exportado dentro del status, sí ocultar
      if (realBack && (node.offsetHeight || 0) > 56) return;
    }

    node.setAttribute('data-proto-status-bar', '1');
    node.setAttribute('aria-hidden', 'true');
    node.style.setProperty('display', 'none', 'important');

    const parent = node.parentElement;
    if (!parent) return;
    Array.from(parent.children).forEach((sib) => {
      if (!(sib instanceof HTMLElement) || sib === node) return;
      const sibTop = Number.parseFloat(sib.style.top || '');
      if (!Number.isNaN(sibTop) && sibTop >= 20 && sibTop <= 72) {
        sib.style.top = '8px';
      }
    });
  };

  // IDs Figma conocidos de la fila status (login / inicio / carrito…)
  [
    '585:2320',
    '342:1115',
    '679:1726',
    '650:2710',
    '650:2510',
    '650:2913',
  ].forEach((id) => {
    const el = root.querySelector<HTMLElement>(`[data-figma-id="${id}"]`);
    if (el) hideBar(el);
  });

  // Filas con iconos señal/wifi/batería del mockup (relative u absolute; reloj vacío o no)
  const isStatusIconSvg = (svg: SVGElement) => {
    const vb = (svg.getAttribute('viewBox') || '').replace(/,/g, ' ');
    return (
      /^0\s+0\s+19\.2\s+12/.test(vb) ||
      /^0\s+0\s+17\.142\s+12/.test(vb) ||
      /^0\s+0\s+27\.328\s+13/.test(vb) ||
      /^0\s+0\s+19\s+12$/.test(vb) ||
      /^0\s+0\s+27\s+13$/.test(vb)
    );
  };

  scope.querySelectorAll('svg').forEach((svg) => {
    if (!(svg instanceof SVGElement) || !isStatusIconSvg(svg)) return;
    let best: HTMLElement | null = null;
    let node: HTMLElement | null = svg.parentElement;
    for (let i = 0; i < 8 && node && node !== root && node !== scope; i++) {
      const h =
        node.offsetHeight || Number.parseFloat(node.style.height) || 0;
      const iconSvgs = Array.from(node.querySelectorAll('svg')).filter((s) =>
        isStatusIconSvg(s),
      ).length;
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      const shortText = text.length <= 8 || /^\d{1,2}:\d{2}$/.test(text);
      if (iconSvgs >= 2 && (h === 0 || h <= 56) && shortText) {
        best = node;
        if (h >= 40 || iconSvgs >= 3) break;
      }
      node = node.parentElement;
    }
    if (best) hideBar(best);
  });

  // Filas absolute/relative cortas arriba con ≥2 svg (fallback)
  scope.querySelectorAll<HTMLElement>('div').forEach((el) => {
    if (el.getAttribute('data-proto-status-bar') === '1') return;
    const top = el.style.top;
    const atTop =
      top === '0px' ||
      top === '0' ||
      Number.parseFloat(top || 'NaN') <= 4;
    const h = el.offsetHeight || Number.parseFloat(el.style.height) || 0;
    const svgCount = el.querySelectorAll(':scope > div svg, :scope > svg').length;
    const abs = el.style.position === 'absolute';
    const relativeRow =
      (el.style.position === 'relative' || !el.style.position) &&
      h >= 40 &&
      h <= 52 &&
      (el.style.alignSelf === 'stretch' ||
        (el.style.padding || '').includes('26px'));
    if (((atTop || abs) && h > 0 && h <= 56 && svgCount >= 2) || (relativeRow && svgCount >= 2)) {
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      // Contraseña «********» / campos inset: no son status bar
      if (/^\*{3,}$/.test(text) || (el.style.boxShadow || '').includes('inset')) return;
      if (el.querySelector('input, textarea, [data-proto="field"]')) return;
      // No confundir con headers reales (títulos largos)
      if (text.length > 8 && !/^\d{1,2}:\d{2}/.test(text)) return;
      hideBar(el);
    }
  });

  // Cualquier texto exactamente «9:41» / «09:41»: ocultar la fila completa
  scope.querySelectorAll('span, p, div').forEach((el) => {
    if (!(el instanceof HTMLElement)) return;
    if (el.childElementCount > 0) return;
    const t = (el.textContent || '').trim();
    if (!/^\d{1,2}:\d{2}$/.test(t)) return;

    let best: HTMLElement | null = el;
    let node: HTMLElement | null = el.parentElement;
    for (let i = 0; i < 8 && node && node !== root && node !== scope; i++) {
      const h =
        node.offsetHeight || Number.parseFloat(node.style.height) || 0;
      const top = node.style.top;
      const svgCount = node.querySelectorAll('svg').length;
      const atTop =
        top === '0px' ||
        top === '0' ||
        node.style.position === 'absolute' ||
        Number.parseFloat(top || 'NaN') <= 4;
      const shortEnough = h === 0 || h <= 56;
      const stretchRow =
        node.style.alignSelf === 'stretch' ||
        (node.style.justifyContent || '').includes('space') ||
        (node.offsetWidth || Number.parseFloat(node.style.width) || 0) >= 280;

      if (shortEnough && (svgCount >= 1 || stretchRow || atTop || i >= 0)) {
        best = node;
        if (stretchRow || svgCount >= 2 || (shortEnough && h >= 40)) break;
      }
      node = node.parentElement;
    }
    if (best) hideBar(best);
  });
}

/**
 * Controles sin destino aún: siguen siendo clickables/tabbables (para Tab del profe),
 * pero no navegan. Logo/copyright siguen no interactivos.
 */
function activateInertAndDeadControls(root: HTMLElement) {
  const markDead = (el: HTMLElement | null) => {
    if (!el) return;
    el.setAttribute('data-proto-dead', '1');
    el.classList.remove('proto-pressable');
    el.removeAttribute('role');
    el.removeAttribute('tabindex');
    el.style.cursor = 'default';
    el.style.pointerEvents = 'auto';
  };

  // Guía (?) en Inicio → manual in-app (RNF-06 / RNF-36)
  const guideBtn =
    root.querySelector<HTMLElement>('[data-figma-id="342:1130"]') ||
    root.querySelector<HTMLElement>('[data-figma-id="342:1131"]') ||
    root.querySelector<HTMLElement>('[data-proto-action="guia"]');
  if (guideBtn) {
    guideBtn.removeAttribute('data-proto-inert');
    guideBtn.removeAttribute('data-proto-dead');
    guideBtn.setAttribute('data-proto-action', 'guia');
    guideBtn.setAttribute('aria-label', 'Guía de la app');
    guideBtn.setAttribute('title', 'Guía');
    markPressable(guideBtn);
  }

  // Logo de marca «Whopper King» (no es la tarjeta de producto)
  markDead(root.querySelector<HTMLElement>('[data-figma-id="342:1127"]'));
  // Título de categoría en header (p. ej. «Whoppers»): solo la flecha atrás es interactiva
  markDead(root.querySelector<HTMLElement>('[data-figma-id="711:1310"]'));
  root.querySelectorAll('span').forEach((el) => {
    if (el.childElementCount > 0) return;
    if (el.closest('[data-proto-action="volver"]')) return;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const norm = normalizeLabel(t);
    // Título grande junto a la flecha (no tabs «Hamburguesas» / «Los Favoritos»)
    if (
      (norm === 'whoppers' ||
        norm === 'almuerzo' ||
        norm === 'pollo' ||
        norm === 'carne' ||
        norm === 'pescado' ||
        norm === 'bebidas') &&
      (Number.parseFloat(el.style.fontSize) || 0) >= 24
    ) {
      markDead(el);
      const wrap = el.parentElement as HTMLElement | null;
      if (wrap && !wrap.querySelector('[data-proto-action="volver"]')) markDead(wrap);
    }
  });
  // Footer copyright
  root.querySelectorAll('span').forEach((el) => {
    if (el.childElementCount > 0) return;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (t.includes('©') || /^©/.test(t) || t.includes('pasto, nariño')) {
      markDead(el);
    }
  });

  // Título de sección: no es botón
  root.querySelectorAll('span').forEach((el) => {
    if (el.childElementCount > 0) return;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (t === 'contáctanos por acá' || t === 'contactanos por aca') {
      markDead(el);
      const row = el.parentElement as HTMLElement | null;
      if (row) markDead(row);
    }
  });

  wireContactChannels(root);

  // Mapa + CTA: abren el punto del local (sin ruta)
  const bindMapsPlace = (el: HTMLElement | null) => {
    if (!el) return;
    el.style.pointerEvents = 'auto';
    el.style.cursor = 'pointer';
    el.setAttribute('data-proto-href', CONTACT_LINKS.maps);
    if (el instanceof HTMLAnchorElement) {
      el.href = CONTACT_LINKS.maps;
      el.target = '_blank';
      el.rel = 'noreferrer';
    }
    el.querySelectorAll('iframe').forEach((frame) => {
      (frame as HTMLElement).style.pointerEvents = 'none';
    });
  };
  bindMapsPlace(
    root.querySelector<HTMLElement>('[data-proto-live-map="1"], [data-figma-id="464:1875"]'),
  );
  bindMapsPlace(
    root.querySelector<HTMLElement>('a[data-figma-id="464:1919"], [data-figma-id="464:1919"]'),
  );

}

/** Tabs de categoría (2 ítems): mismo ancho e indicador inferior uniforme. */
function equalizeSegmentTabs(root: HTMLElement) {
  const TAB_LABELS = new Set([
    'almuerzo',
    'menu',
    'menú',
    'los favoritos',
    'favoritos',
    'hamburguesas',
  ]);

  const isTabLabel = (el: HTMLElement) => {
    const t = normalizeLabel((el.textContent || '').replace(/\s+/g, ' ').trim());
    return TAB_LABELS.has(t);
  };

  // Buscar filas que contengan exactamente 2 tabs conocidos
  root.querySelectorAll<HTMLElement>('div').forEach((row) => {
    if (row.closest('[data-proto-qty], [data-proto-scroll] [data-proto-fixed-tabbar]')) return;
    const h = row.offsetHeight || Number.parseFloat(row.style.height) || 0;
    if (h > 0 && (h < 36 || h > 56)) return;

    const labeled = Array.from(row.querySelectorAll('span')).filter((s) => {
      if (!(s instanceof HTMLElement) || s.childElementCount > 0) return false;
      return isTabLabel(s);
    }) as HTMLElement[];
    if (labeled.length < 2) return;

    // Contenedores de tab: ancestro directo bajo la fila o con underline
    const tabs = new Set<HTMLElement>();
    for (const span of labeled) {
      let node: HTMLElement | null = span;
      let hit: HTMLElement | null = null;
      while (node && node !== row) {
        const shadow = node.style.boxShadow || '';
        const border = node.style.borderBottom || '';
        if (shadow.includes('inset 0 -3px') || border.includes('3px')) {
          hit = node;
          break;
        }
        if (node.parentElement === row) {
          hit = node;
          break;
        }
        node = node.parentElement;
      }
      if (hit) tabs.add(hit);
    }
    if (tabs.size < 2 || tabs.size > 4) return;

    row.setAttribute('data-proto-seg-tabs', '1');
    row.style.display = 'flex';
    row.style.flexDirection = 'row';
    row.style.alignItems = 'stretch';
    row.style.width = '100%';
    row.style.maxWidth = '100%';
    row.style.boxSizing = 'border-box';
    row.style.gap = '0';
    row.style.paddingLeft = row.style.paddingLeft || '20px';
    row.style.paddingRight = row.style.paddingRight || '20px';

    const list = Array.from(tabs);
    list.forEach((tab) => {
      tab.setAttribute('data-proto-seg-tab', '1');
      tab.style.position = 'relative';
      tab.style.left = 'auto';
      tab.style.right = 'auto';
      tab.style.top = 'auto';
      tab.style.flex = `1 1 ${100 / list.length}%`;
      tab.style.width = 'auto';
      tab.style.minWidth = '0';
      tab.style.maxWidth = 'none';
      tab.style.height = '45px';
      tab.style.display = 'flex';
      tab.style.alignItems = 'center';
      tab.style.justifyContent = 'center';
      tab.style.boxSizing = 'border-box';
    });
  });
}

const MENU_PRODUCT_SCREENS = new Set([
  'whopper-inicio',
    'menu',
    'menu-almuerzo',
    'menu-pollo',
    'menu-carne',
    'menu-pescado',
    'menu-bebidas',
  'menu-burgers',
  'menu-burgers-00',
  'menu-hamburguesas',
  'menu-favoritos',
]);

/** Unifica tipografía de precios en cards de menú Figma (evita 14/16/20 mezclados). */
function normalizeMenuCardPrices(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('span, p, div').forEach((el) => {
    if (el.childElementCount > 0) return;
    if (el.closest('[data-proto-status-bar], [data-proto-cart-clone], [data-proto-fixed-tabbar]')) {
      return;
    }
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!/^\$\s*[\d.]+$/.test(t) && !/^\$\s*[\d.]+(\s*COP)?$/i.test(t)) return;
    // Solo precios cortos de tarjeta (no totales del carrito sticky)
    if (t.length > 14) return;
    el.style.setProperty('font-size', '16px', 'important');
    el.style.setProperty('font-weight', '800', 'important');
    el.style.setProperty('line-height', '1.2', 'important');
    el.setAttribute('data-proto-menu-price', '1');
  });
}

/** Anclas data-guide en admin móvil (mismas ids que el panel desktop). */
function wireAdminGuideAnchors(root: HTMLElement) {
  if (!isAdminApp) return;
  const mark = (el: HTMLElement | null, id: string) => {
    if (!el) return;
    el.setAttribute('data-guide', id);
  };

  // CTA «Agregar al Inventario»
  mark(root.querySelector('[data-figma-id="404:3724"]'), 'admin-entrada');
  root.querySelectorAll<HTMLElement>('[data-proto-action]').forEach((el) => {
    const a = (el.getAttribute('data-proto-action') || '').toLowerCase();
    if (/agregar|entrada|nuevo producto/.test(a) && !el.closest('[data-proto-tabbar-clone]')) {
      mark(el, 'admin-entrada');
    }
  });

  // Tabs clonadas
  const host = phoneHost(root);
  host
    .querySelectorAll<HTMLElement>('[data-proto-tabbar-clone] [data-proto-action], [data-proto-tabbar-clone] .proto-pressable')
    .forEach((el) => {
      const a = (el.getAttribute('data-proto-action') || el.textContent || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '');
      if (/inventario/.test(a)) mark(el, 'admin-inventario');
      if (/historial/.test(a)) mark(el, 'admin-pedidos');
      if (/estadistic|numeros/.test(a)) mark(el, 'admin-stats');
    });
  mark(
    host.querySelector('[data-proto-tabbar-clone][data-proto-admin-tabbar]'),
    'admin-inventario',
  );
}

const ADMIN_MORE_LINES_SVG =
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<path d="M4 7h16M4 12h16M4 17h16" stroke="#2457c5" stroke-width="2.2" stroke-linecap="round"/>' +
  '</svg>';

function closeAdminMoreDrawer(host: HTMLElement) {
  const drawer = host.querySelector<HTMLElement>('[data-proto-admin-more-drawer]');
  const scrim = host.querySelector<HTMLElement>('[data-proto-admin-more-scrim]');
  if (drawer) {
    drawer.setAttribute('data-open', '0');
    drawer.setAttribute('aria-hidden', 'true');
  }
  if (scrim) {
    scrim.setAttribute('data-open', '0');
    scrim.setAttribute('aria-hidden', 'true');
  }
}

function ensureAdminMoreDrawer(
  host: HTMLElement,
  navigate: (target: NavTarget) => void,
): { drawer: HTMLElement; scrim: HTMLElement } {
  let scrim = host.querySelector<HTMLElement>('[data-proto-admin-more-scrim]');
  let drawer = host.querySelector<HTMLElement>('[data-proto-admin-more-drawer]');
  if (scrim && drawer) return { drawer, scrim };

  host.querySelectorAll('[data-proto-admin-more-scrim], [data-proto-admin-more-drawer]').forEach((el) =>
    el.remove(),
  );

  const scrimBtn = document.createElement('button');
  scrimBtn.type = 'button';
  scrim = scrimBtn;
  scrim.setAttribute('data-proto-admin-more-scrim', '1');
  scrim.setAttribute('data-open', '0');
  scrim.setAttribute('aria-label', 'Cerrar menú');
  scrim.setAttribute('aria-hidden', 'true');
  scrim.className = 'wk-admin-more-scrim';

  drawer = document.createElement('div');
  drawer.setAttribute('data-proto-admin-more-drawer', '1');
  drawer.setAttribute('data-guide', 'admin-mas');
  drawer.setAttribute('data-open', '0');
  drawer.setAttribute('aria-hidden', 'true');
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-label', 'Más del panel');
  drawer.className = 'wk-admin-more-drawer';

  const title = document.createElement('p');
  title.className = 'wk-admin-more-drawer__title';
  title.textContent = 'Más';
  drawer.appendChild(title);

  const items: { label: string; hint: string; go: () => void }[] = [
    {
      label: 'Atención PQRS',
      hint: 'Radicados y respuestas',
      go: () => navigate('atencion-pqrs'),
    },
    {
      label: 'Fichas técnicas',
      hint: 'Insumos por plato',
      go: () => navigate('fichas-tecnicas'),
    },
    {
      label: 'Conteo semanal',
      hint: 'Inventario físico',
      go: () => navigate('conteo-semana'),
    },
    {
      label: 'Cocina',
      hint: 'Producción y merma',
      go: () => navigate('cocina'),
    },
    {
      label: 'Guía del panel',
      hint: 'Tips y recorrido',
      go: () => {
        void import('@/shared/guide/guideContent').then((m) => m.openAppGuide('admin'));
      },
    },
    {
      label: 'Cerrar sesión',
      hint: 'Salir del panel',
      go: () => {
        performLogout();
        navigate('login');
      },
    },
  ];

  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wk-admin-more-drawer__item';
    if (item.label === 'Cerrar sesión') {
      btn.classList.add('wk-admin-more-drawer__item--danger');
      btn.setAttribute('data-proto-action', 'cerrar sesion');
    }
    btn.innerHTML = `<strong>${item.label}</strong><small>${item.hint}</small>`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeAdminMoreDrawer(host);
      item.go();
    });
    drawer.appendChild(btn);
  }

  scrim.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeAdminMoreDrawer(host);
  });

  host.appendChild(scrim);
  host.appendChild(drawer);
  return { drawer, scrim };
}

function openAdminMoreDrawer(root: HTMLElement, navigate: (target: NavTarget) => void) {
  const host = adminChromeHost(root);
  const { drawer, scrim } = ensureAdminMoreDrawer(host, navigate);
  drawer.setAttribute('data-open', '1');
  drawer.setAttribute('aria-hidden', 'false');
  scrim.setAttribute('data-open', '1');
  scrim.setAttribute('aria-hidden', 'false');
}

/** Ícono ☰ admin → panel «Más» (PQRS, fichas, conteo, cocina, cerrar sesión). */
function wireAdminMoreMenu(root: HTMLElement, navigate: (target: NavTarget) => void) {
  if (!isAdminApp) return;
  const host = adminChromeHost(root);
  ensureAdminMoreDrawer(host, navigate);

  root
    .querySelectorAll<HTMLElement>(
      '[data-figma-id="404:2117"], [data-figma-id="404:2118"]',
    )
    .forEach((el) => {
      el.setAttribute('data-proto-action', 'admin mas');
      el.setAttribute('data-proto-admin-more', '1');
      el.setAttribute('data-guide', 'admin-mas');
      el.setAttribute('aria-label', 'Más opciones del panel');
      el.setAttribute('aria-haspopup', 'dialog');
      el.style.cursor = 'pointer';
      el.removeAttribute('data-proto-dead');
      el.removeAttribute('data-proto-inert');
      // Caja fija centrada; anula absolute/padding del export Figma
      el.style.setProperty('position', 'relative', 'important');
      el.style.setProperty('display', 'flex', 'important');
      el.style.setProperty('align-items', 'center', 'important');
      el.style.setProperty('justify-content', 'center', 'important');
      el.style.setProperty('width', '44px', 'important');
      el.style.setProperty('height', '44px', 'important');
      el.style.setProperty('min-width', '44px', 'important');
      el.style.setProperty('min-height', '44px', 'important');
      el.style.setProperty('padding', '0', 'important');
      el.style.setProperty('margin', '0', 'important');
      el.style.setProperty('overflow', 'hidden', 'important');
      el.style.setProperty('box-sizing', 'border-box', 'important');
      el.style.setProperty('background', '#eef3fb', 'important');
      el.style.setProperty('border-radius', '12px', 'important');
      el.style.setProperty('flex', '0 0 44px', 'important');
      Array.from(el.children).forEach((child) => {
        const c = child as HTMLElement;
        if (c.hasAttribute('data-proto-admin-more-icon')) return;
        c.style.setProperty('display', 'none', 'important');
      });
      let icon = el.querySelector<HTMLElement>('[data-proto-admin-more-icon]');
      if (!icon) {
        icon = document.createElement('span');
        icon.setAttribute('data-proto-admin-more-icon', '1');
        icon.innerHTML = ADMIN_MORE_LINES_SVG;
        el.appendChild(icon);
      }
      icon.style.cssText =
        'position:absolute!important;inset:0!important;display:flex!important;' +
        'align-items:center!important;justify-content:center!important;' +
        'margin:0!important;padding:0!important;width:auto!important;height:auto!important;' +
        'left:0!important;top:0!important;right:0!important;bottom:0!important;' +
        'transform:none!important;pointer-events:none!important;';
      markPressable(el);
    });
}

/** Avatar del header admin → iniciales + Mi cuenta (editar datos). */
function wireAdminAccountAvatar(root: HTMLElement) {
  if (!isAdminApp) return;
  const avatars = root.querySelectorAll<HTMLElement>(
    '[data-figma-id="404:2121"], [data-figma-id="404:2122"]',
  );
  if (!avatars.length) return;
  const hasSession = hasAdminSession();
  const initials = accountInitials('?');

  avatars.forEach((el) => {
    if (!hasSession) {
      el.style.display = 'none';
      el.setAttribute('data-proto-dead', '1');
      return;
    }
    el.style.display = '';
    el.removeAttribute('data-proto-dead');
    el.setAttribute('data-proto-action', 'mi cuenta');
    el.setAttribute('aria-label', 'Mi cuenta');
    el.style.cursor = 'pointer';
    el.style.setProperty('display', 'flex', 'important');
    el.style.setProperty('align-items', 'center', 'important');
    el.style.setProperty('justify-content', 'center', 'important');
    markPressable(el);

    const label =
      el.querySelector<HTMLElement>('[data-figma-id="404:785"]') ||
      el.querySelector<HTMLElement>('span');
    if (label) {
      label.textContent = initials;
      label.setAttribute('data-proto-avatar-initials', '1');
      label.style.setProperty('display', 'flex', 'important');
      label.style.setProperty('align-items', 'center', 'important');
      label.style.setProperty('justify-content', 'center', 'important');
      label.style.setProperty('width', '100%', 'important');
      label.style.setProperty('height', '100%', 'important');
      label.style.setProperty('margin', '0', 'important');
      label.style.setProperty('padding', '0', 'important');
      label.style.setProperty('line-height', '1', 'important');
      label.style.setProperty('text-align', 'center', 'important');
    }
  });
}

function hasAdminSession(): boolean {
  try {
    return !!getAuthState().auth?.email;
  } catch {
    return false;
  }
}

/** Canales de contacto (mismos destinos que desktop). */
const CONTACT_LINKS = {
  get whatsapp() {
    // HU-002: el chat incluye el enlace al menú de la app
    return whatsappMenuShareUrl();
  },
  phone: VENUE.phoneTel,
  instagram: VENUE.instagram,
  facebook: VENUE.facebook,
  maps: VENUE.mapsPlace,
};

const MENU_TAB_ONLY = new Set([
    'pollo',
    'carne',
    'pescado',
    'almuerzo',
    'menu',
    'menú',
    'bebidas',
  'hamburguesas',
  'los favoritos',
  'favoritos',
  'whoppers',
]);

function cardHeight(el: HTMLElement): number {
  return (
    el.offsetHeight ||
    Number.parseFloat(el.style.height) ||
    el.getBoundingClientRect().height ||
    0
  );
}

/** Chrome real (header/tabs), no el scroll completo mal etiquetado. */
function isRealPageChrome(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.hasAttribute('data-proto-scroll') || el.tagName === 'MAIN') return false;
  const h = cardHeight(el);
  // Barras de header / tabs / carrito fijo: bajas; el scroll entero no
  if (h <= 0 || h > 160) return false;
  return (
    el.hasAttribute('data-proto-seg-tabs') ||
    el.hasAttribute('data-proto-top-chrome') ||
    el.hasAttribute('data-proto-fixed-tabbar') ||
    el.hasAttribute('data-proto-cart-clone')
  );
}

function isInsideRealPageChrome(el: Element): boolean {
  let n: HTMLElement | null = el as HTMLElement;
  while (n) {
    if (isRealPageChrome(n)) return true;
    if (n.hasAttribute('data-proto-scroll') || n.tagName === 'MAIN') return false;
    n = n.parentElement;
  }
  return false;
}

function findProductCardFromTitle(titleEl: HTMLElement, root: HTMLElement): HTMLElement | null {
  if (isInsideRealPageChrome(titleEl)) return null;
  let node: HTMLElement | null = titleEl.parentElement;
  let best: HTMLElement | null = null;
  while (node && node !== root) {
    if (isRealPageChrome(node)) return null;
    const h = cardHeight(node);
    const radius = node.style.borderRadius || '';
    const shadow = node.style.boxShadow || '';
    const rounded =
      /10px|12px|14px|16px|18px|20px|9999|1rem/.test(radius) || shadow.includes('inset');
    const pos = node.style.position || '';
    // Tarjetas Figma de menú (~176×241) o filas de lista
    if (h >= 120 && h <= 340 && (rounded || pos === 'absolute')) {
      best = node;
      if (rounded && h >= 200) break;
    }
    node = node.parentElement;
  }
  return best;
}

function markProductCard(card: HTMLElement, productId: string) {
  card.setAttribute('data-proto-product', productId);
  card.setAttribute('data-proto-action', 'open-product');
  card.removeAttribute('data-proto-inert');
  card.removeAttribute('data-proto-dead');
  card.style.cursor = 'pointer';
  card.style.setProperty('pointer-events', 'auto', 'important');
  card.style.setProperty('z-index', '6', 'important');
  if (!card.style.position || card.style.position === 'static') {
    card.style.position = 'relative';
  }
  markPressable(card);
  const product = resolveProduct(productId);
  const label = product?.name || productId.replace(/-/g, ' ');
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', label);
  if (!card.hasAttribute('tabindex')) card.tabIndex = 0;
}

function hasFigmaPhotoBg(el: HTMLElement): boolean {
  const bg =
    el.style.backgroundImage ||
    el.style.background ||
    el.getAttribute('data-proto-lazy-bg') ||
    '';
  return /figma-assets\//i.test(bg) || /url\(/i.test(bg);
}

function looksLikeMenuPhotoLayer(el: HTMLElement): boolean {
  const h =
    el.offsetHeight || Number.parseFloat(el.style.height || '') || 0;
  const w = el.offsetWidth || Number.parseFloat(el.style.width || '') || 0;
  if (w < 80 || w > 220 || h < 80 || h > 220) return false;
  if (hasFigmaPhotoBg(el)) return true;
  // Contenedor de foto: hijo con imagen de plato
  return Array.from(el.children).some(
    (c) => c instanceof HTMLElement && hasFigmaPhotoBg(c),
  );
}

function hideGhostLayer(el: HTMLElement) {
  if (el.getAttribute('data-proto-ghost-photo') === '1') return;
  el.setAttribute('data-proto-ghost-photo', '1');
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('display', 'none', 'important');
  el.style.setProperty('pointer-events', 'none', 'important');
  // Evita que lazy-bg descargue la imagen fantasma
  el.style.backgroundImage = 'none';
  el.style.background = 'none';
  el.removeAttribute('data-proto-lazy-bg');
  el.removeAttribute('data-proto-lazy-bg-full');
  el.querySelectorAll<HTMLElement>('[data-proto-lazy-bg], [style*="figma-assets"]').forEach(
    (child) => {
      child.style.backgroundImage = 'none';
      child.style.background = 'none';
      child.removeAttribute('data-proto-lazy-bg');
      child.removeAttribute('data-proto-lazy-bg-full');
    },
  );
}

/**
 * Capas fantasma del export Figma (foto duplicada detrás/encima del plato).
 * Las ocultamos del todo (no solo pointer-events) para limpiar UI y no
 * descargar imágenes de más.
 */
function unlockMenuProductHits(root: HTMLElement) {
  const cards = Array.from(
    root.querySelectorAll<HTMLElement>('[data-proto-product][data-proto-action="open-product"]'),
  );
  if (!cards.length) return;

  const cardSet = new Set(cards);
  const overlaps = (a: DOMRect, b: DOMRect) => {
    const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const inter = ix * iy;
    if (inter <= 0) return false;
    const smaller = Math.min(a.width * a.height, b.width * b.height) || 1;
    return inter / smaller >= 0.35;
  };

  cards.forEach((card) => {
    card.style.setProperty('z-index', '6', 'important');
    card.style.setProperty('pointer-events', 'auto', 'important');

    // Dentro de la tarjeta: una sola foto (export a veces apila 2 backgrounds)
    const photoLayers = Array.from(card.querySelectorAll<HTMLElement>('*')).filter(
      (el) => hasFigmaPhotoBg(el) && looksLikeMenuPhotoLayer(el),
    );
    if (photoLayers.length > 1) {
      // Conservar la primera visible; ocultar el resto
      photoLayers.slice(1).forEach((el) => hideGhostLayer(el));
    }

    card.querySelectorAll<HTMLElement>('*').forEach((child) => {
      if (child.style.pointerEvents === 'none' && !child.hasAttribute('data-proto-ghost-photo')) {
        child.style.pointerEvents = 'auto';
      }
    });
  });

  const cardRects = cards.map((c) => ({ el: c, r: c.getBoundingClientRect() }));

  root.querySelectorAll<HTMLElement>('[data-figma-id]').forEach((el) => {
    if (cardSet.has(el) || el.closest('[data-proto-product]')) return;
    if (el.closest('[data-proto-ghost-photo]')) return;
    if (isInsideRealPageChrome(el)) return;
    if (el.hasAttribute('data-proto-seg-tabs') || el.hasAttribute('data-proto-seg-tab')) return;
    if (el.hasAttribute('data-proto-end-cart') || el.hasAttribute('data-proto-cart-clone')) return;
    if (el.hasAttribute('data-proto-action') && el.getAttribute('data-proto-action') !== 'open-product') {
      return;
    }

    const r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 24 || r.width > 380) return;
    // Solo capas del tamaño de foto/tarjeta de plato
    if (r.height < 80 || r.height > 280) return;

    const coversCard = cardRects.some(({ r: cr }) => overlaps(r, cr));
    if (!coversCard) return;

    // Fantasma con foto o contenedor de foto → ocultar (deja de pintar y de cargar)
    if (looksLikeMenuPhotoLayer(el) || hasFigmaPhotoBg(el)) {
      hideGhostLayer(el);
      return;
    }

    el.style.setProperty('pointer-events', 'none', 'important');
    el.setAttribute('data-proto-hit-bypass', '1');
  });

  // Stacks absolute viejos (mismo tamaño de foto, fuera de cards cableadas)
  root.querySelectorAll<HTMLElement>('[data-figma-id]').forEach((el) => {
    if (el.closest('[data-proto-product], [data-proto-ghost-photo]')) return;
    if (isInsideRealPageChrome(el)) return;
    if (!looksLikeMenuPhotoLayer(el)) return;
    const pos = (el.style.position || '').toLowerCase();
    const parentPos = (el.parentElement?.style.position || '').toLowerCase();
    if (pos !== 'absolute' && parentPos !== 'absolute') return;
    const r = el.getBoundingClientRect();
    const nearCard = cardRects.some(({ r: cr }) => {
      const dx = Math.abs(r.left - cr.left);
      const dy = Math.abs(r.top - cr.top);
      return dx < 40 && dy < 40;
    });
    if (nearCard) hideGhostLayer(el);
  });
}

/**
 * WhatsApp / teléfono / Instagram / maps — mismos destinos que desktop.
 */
function wireContactChannels(root: HTMLElement) {
  const bind = (el: HTMLElement | null, href: string, label: string) => {
    if (!el) return;
    let hit: HTMLElement = el;
    // Preferir el círculo 40×40 contenedor
    let p: HTMLElement | null = el;
    for (let i = 0; i < 4 && p; i++) {
      const w = p.offsetWidth || Number.parseFloat(p.style.width) || 0;
      const h = p.offsetHeight || Number.parseFloat(p.style.height) || 0;
      if (w >= 36 && w <= 56 && h >= 36 && h <= 56) {
        hit = p;
        break;
      }
      p = p.parentElement;
    }
    hit.removeAttribute('data-proto-inert');
    hit.removeAttribute('data-proto-dead');
    hit.setAttribute('data-proto-href', href);
    hit.setAttribute('aria-label', label);
    hit.style.cursor = 'pointer';
    hit.style.pointerEvents = 'auto';
    markPressable(hit);
  };

  // Inicio - Contáctanos por acá (solo círculos 40×40; no el row 596:2760)
  const contactRow = root.querySelector<HTMLElement>('[data-figma-id="596:2760"]');
  if (contactRow) {
    contactRow.removeAttribute('data-proto-href');
    contactRow.removeAttribute('aria-label');
  }
  bind(root.querySelector('[data-figma-id="596:2761"]'), CONTACT_LINKS.whatsapp, 'WhatsApp');
  bind(root.querySelector('[data-figma-id="720:2626"]'), CONTACT_LINKS.phone, 'Llamar');
  bind(root.querySelector('[data-figma-id="720:2630"]'), CONTACT_LINKS.instagram, 'Instagram');
  bind(root.querySelector('[data-figma-id="720:2634"]'), CONTACT_LINKS.maps, 'Ubicación');

  // Sobre nosotros - canales (WhatsApp → IG → Facebook)
  bind(root.querySelector('[data-figma-id="464:1929"]'), CONTACT_LINKS.whatsapp, 'WhatsApp');
  bind(root.querySelector('[data-figma-id="464:1930"]'), CONTACT_LINKS.whatsapp, 'WhatsApp');
  bind(root.querySelector('[data-figma-id="464:1943"]'), CONTACT_LINKS.instagram, 'Instagram');
  bind(root.querySelector('[data-figma-id="464:1944"]'), CONTACT_LINKS.instagram, 'Instagram');
  bind(root.querySelector('[data-figma-id="464:1945"]'), CONTACT_LINKS.instagram, 'Instagram');
  bind(root.querySelector('[data-figma-id="464:1958"]'), CONTACT_LINKS.facebook, 'Facebook');
  bind(root.querySelector('[data-figma-id="464:1959"]'), CONTACT_LINKS.facebook, 'Facebook');
  bind(root.querySelector('[data-figma-id="464:1960"]'), CONTACT_LINKS.facebook, 'Facebook');

  // Contactos - filas WhatsApp / llamadas
  bind(root.querySelector('[data-figma-id="585:2504"]'), CONTACT_LINKS.whatsapp, 'WhatsApp');
  bind(root.querySelector('[data-figma-id="342:2013"]'), CONTACT_LINKS.whatsapp, 'WhatsApp');
  bind(root.querySelector('[data-figma-id="342:2028"]'), CONTACT_LINKS.phone, 'Llamar al restaurante');
  bind(root.querySelector('[data-figma-id="342:2042"]'), CONTACT_LINKS.phone, 'Llamar al celular');

  // Sustituir placeholders de teléfono por el número real del local
  root.querySelectorAll('span').forEach((el) => {
    const t = (el.textContent || '').trim();
    if (/000\s*0000|602\)\s*000/.test(t) || t === '+57 300 000 0000') {
      el.textContent = VENUE.phoneDisplay;
    }
  });
}

/**
 * Tarjetas de plato en menús → ficha viva del producto correcto.
 * Toda la caja (imagen, +, texto) debe abrir el plato.
 */
function wireMenuProductCards(root: HTMLElement, screenId: string) {
  if (!MENU_PRODUCT_SCREENS.has(screenId)) return;

  // Corregir scroll/main mal marcados como chrome (bloqueaba todos los platos)
  root.querySelectorAll<HTMLElement>('[data-proto-top-chrome]').forEach((el) => {
    if (el.hasAttribute('data-proto-scroll') || el.tagName === 'MAIN' || cardHeight(el) > 160) {
      el.removeAttribute('data-proto-top-chrome');
    }
  });

  // Favorito del inicio: tarjeta grande «Whopper King»
  if (screenId === 'whopper-inicio') {
    const featured = root.querySelector<HTMLElement>('[data-figma-id="342:1172"]');
    if (featured) {
      markProductCard(featured, 'whopper-king');
      featured.querySelectorAll<HTMLElement>('[data-proto-action]').forEach((el) => {
        if (el !== featured) el.removeAttribute('data-proto-action');
      });
    }
  }

  const wired = new Set<HTMLElement>();

  root.querySelectorAll<HTMLElement>('span').forEach((span) => {
    if (span.childElementCount > 0) return;
    if (isInsideRealPageChrome(span)) return;
    const titleText = (span.textContent || '').replace(/\s+/g, ' ').trim();
    if (titleText.length < 3 || titleText.length > 56 || /^\$/.test(titleText)) return;
    const norm = normalizeLabel(titleText);
    if (MENU_TAB_ONLY.has(norm)) return;

    const product = resolveProduct(titleText);
    if (!product) return;

    const card = findProductCardFromTitle(span, root);
    if (!card || wired.has(card)) return;
    // Logo «Whopper King» del header: no es tarjeta de producto
    if (norm === 'whopper king' && cardHeight(card) < 180) return;
    // En inicio, la tarjeta favorita ya quedó cableada arriba
    if (screenId === 'whopper-inicio' && card.getAttribute('data-figma-id') === '342:1172') {
      wired.add(card);
      return;
    }
    wired.add(card);

    markProductCard(card, product.id);

    // Limpiar acciones hijas que mandaban a categorías / Whopper
    // (sin forzar pointer-events en todos los descendientes: eso rompe el stacking)
    card.querySelectorAll<HTMLElement>('[data-proto-action], [data-proto-inert], [data-proto-dead]').forEach((el) => {
      if (el === card) return;
      el.removeAttribute('data-proto-inert');
      el.removeAttribute('data-proto-dead');
      const a = normalizeLabel(el.getAttribute('data-proto-action') || '');
      if (
        a &&
        (MENU_TAB_ONLY.has(a) ||
          a.includes('pollo') ||
          a.includes('carne') ||
          a.includes('pescado') ||
          a.includes('almuerzo') ||
          a === 'whopper' ||
          a === 'open-product' ||
          resolveNav(screenId, a) === 'producto-ficha' ||
          !!resolveProduct(a))
      ) {
        el.removeAttribute('data-proto-action');
      }
    });
  });

  unlockMenuProductHits(root);
}

function rememberProductFromTarget(target: HTMLElement, hint?: string) {
  const fromAttr = target.closest('[data-proto-product]') as HTMLElement | null;
  const attrId = fromAttr?.getAttribute('data-proto-product');
  if (attrId) {
    storeProductId(attrId);
    window.dispatchEvent(new Event('wk-product-change'));
    return;
  }
  const labels = [
    hint,
    ...ownShortLabels(target.closest(`[${MARK}="btn"], .proto-pressable`) || target),
    leafText(target),
  ].filter(Boolean) as string[];
  for (const label of labels) {
    const hit = resolveProduct(label);
    if (hit) {
      storeProductId(hit.id);
      window.dispatchEvent(new Event('wk-product-change'));
      return;
    }
  }
}

/** Naranja cliente → azul panel (`#2457c5`) en app admin (mismo portal Figma). */
const ADMIN_BRAND = '#2457c5';

function swapClientBrandToAdmin(css: string): string {
  return css
    .replace(/#b83d2c|#f06449|#ed6047/gi, ADMIN_BRAND)
    // Browser serializa #b83d2c → rgb(184, 61, 44) en cssText
    .replace(/rgb\(\s*184\s*,\s*61\s*,\s*44\s*\)/gi, 'rgb(36, 87, 197)')
    .replace(/rgba\(\s*184\s*,\s*61\s*,\s*44/gi, 'rgba(36, 87, 197')
    .replace(/rgb\(\s*237\s*,\s*96\s*,\s*71\s*\)/gi, 'rgb(36, 87, 197)')
    .replace(/rgba\(\s*237\s*,\s*96\s*,\s*71/gi, 'rgba(36, 87, 197')
    .replace(/rgb\(\s*231\s*,\s*83\s*,\s*56\s*\)/gi, 'rgb(36, 87, 197)')
    .replace(/rgba\(\s*231\s*,\s*83\s*,\s*56/gi, 'rgba(36, 87, 197')
    // Borde suave de inputs Figma (melocotón → azul claro)
    .replace(/#e0bfb9/gi, '#c5d4f0')
    .replace(/rgb\(\s*224\s*,\s*191\s*,\s*185\s*\)/gi, 'rgb(197, 212, 240)')
    // Fondo crema cliente → gris panel
    .replace(/#fffcf8/gi, '#f7f9fb')
    .replace(/rgb\(\s*255\s*,\s*252\s*,\s*248\s*\)/gi, 'rgb(247, 249, 251)');
}

function tintAdminClientBrand(root: HTMLElement) {
  if (!isAdminApp) return;
  root.querySelectorAll<HTMLElement>('*').forEach((el) => {
    if (el.style?.length) {
      const next = swapClientBrandToAdmin(el.style.cssText);
      if (next !== el.style.cssText) el.style.cssText = next;
    }
    for (const attr of ['fill', 'stroke', 'color'] as const) {
      const v = el.getAttribute(attr);
      if (!v) continue;
      const next = swapClientBrandToAdmin(v);
      if (next !== v) el.setAttribute(attr, next);
    }
  });
}

/**
 * Login: en app cliente se oculta el toggle admin (hay URL aparte).
 * En app admin la fila se quita; el login va al home admin.
 */
function mountLoginAdminToggle(root: HTMLElement): () => void {
  const row = root.querySelector<HTMLElement>('[data-figma-id="585:2364"]');
  if (!row) return () => {};

  // Apps separadas: no hay modo admin dentro del cliente
  row.style.display = 'none';
  row.setAttribute('data-proto-admin-selected', '0');
  // Liberar el hueco absoluto del toggle (rompe el formulario si queda en flujo)
  row.style.position = 'absolute';
  row.style.visibility = 'hidden';
  row.style.pointerEvents = 'none';
  row.style.height = '0';
  row.style.overflow = 'hidden';

  if (!isClientApp) return () => {};

  const formBlock =
    root.querySelector<HTMLElement>('[data-figma-id="585:2354"]') ||
    row.parentElement;
  const host = formBlock?.parentElement;
  if (!host || !formBlock) return () => {};

  // Sin «Continuar sin cuenta» ni extras: el pedido como invitado va desde Inicio/menú.
  return () => {};
}

/**
 * Tarjetas Figma con altura fija (p. ej. modalidad de pedido, opciones de pago):
 * dejan respirar el subtítulo en vez de pegarlo al borde inferior.
 */
function relaxFixedOptionCards(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('div, button, label').forEach((el) => {
    if (el.closest('[data-proto-status-bar], [data-proto-dead], [data-proto-live-ui]')) return;
    if (el.getAttribute('data-proto-fit-card') === '1') return;
    if (el.hasAttribute('data-proto-fulfillment')) return;

    const h = Number.parseFloat(el.style.height || '');
    if (Number.isNaN(h) || h < 88 || h > 140) return;

    const radius = (el.style.borderRadius || '').trim();
    if (!/^(12|14|16)px$/.test(radius)) return;

    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (text.length < 8 || text.length > 180) return;
    // Solo mosaicos de opción (2+ líneas cortas), no paneles grandes
    const spans = el.querySelectorAll('span');
    if (spans.length < 2) return;

    el.setAttribute('data-proto-fit-card', '1');
    el.style.height = 'auto';
    el.style.minHeight = `${Math.max(h, 112)}px`;
    el.style.overflow = 'visible';
    if (!el.style.paddingBottom || Number.parseFloat(el.style.paddingBottom) < 12) {
      const pt = el.style.paddingTop || el.style.padding || '';
      if (!/\d/.test(pt)) {
        el.style.padding = '12px 12px 14px';
    } else {
        el.style.paddingBottom = '14px';
      }
    }

    // Hijos con altura fija de una línea: liberar para wrap
    el.querySelectorAll<HTMLElement>('div, span').forEach((child) => {
      const ch = Number.parseFloat(child.style.height || '');
      if (!Number.isNaN(ch) && ch > 0 && ch <= 40) {
        child.style.height = 'auto';
        child.style.minHeight = '0';
        child.style.overflow = 'visible';
      }
    });
  });
}

/**
 * Flechas atrás: hit area + z-index alto.
 * En carrito/pago el contenido en flujo tapa el header absolute y se come el clic.
 */
function pinBackButtons(root: HTMLElement) {
  const markBack = (hit: HTMLElement) => {
    // UI React viva ya trae su propio botón; no duplicar «Volver» en a11y
    if (hit.closest('[data-proto-live-ui]')) {
      if (hit.tagName === 'BUTTON' || hit.getAttribute('aria-label') === 'Volver') return;
    }
    hit.setAttribute('data-proto-action', 'volver');
    hit.style.setProperty('z-index', '50', 'important');
    hit.style.setProperty('pointer-events', 'auto', 'important');
    if (!hit.style.position || hit.style.position === 'static') {
      hit.style.position = 'relative';
    }
    markPressable(hit);

    // Subir el header absolute completo para que quede sobre el contenido.
    // Nunca etiquetar el scroll/main (position:absolute; inset:0) — eso bloqueaba los platos.
    let header: HTMLElement | null = hit.parentElement;
    for (let i = 0; i < 4 && header && header !== root; i++) {
      if (header.hasAttribute('data-proto-scroll') || header.tagName === 'MAIN') break;
      const pos = header.style.position;
      const top = header.style.top;
      const h = cardHeight(header);
      if (h > 140) {
        header = header.parentElement;
        continue;
      }
      if (
        (pos === 'absolute' || pos === 'fixed') &&
        (top === '0px' ||
          top === '0' ||
          (!!top && Number.parseFloat(top) >= 0 && Number.parseFloat(top) <= 80))
      ) {
        header.setAttribute('data-proto-top-chrome', '1');
        header.style.setProperty('z-index', '45', 'important');
        header.style.setProperty('pointer-events', 'auto', 'important');
        break;
      }
      header = header.parentElement;
    }
  };

  const nearClock = (el: Element) => {
    let n: Element | null = el;
    for (let i = 0; i < 5 && n; i++) {
      const text = (n.textContent || '').replace(/\s+/g, ' ');
      if (/\b\d{1,2}:\d{2}\b/.test(text) && n.querySelectorAll('svg').length >= 1) {
        // Fila tipo status bar (hora + iconos), no es la flecha real
        const h =
          (n as HTMLElement).offsetHeight ||
          Number.parseFloat((n as HTMLElement).style.height) ||
          0;
        if (h === 0 || h <= 56) return true;
      }
      n = n.parentElement;
    }
    return false;
  };

  root.querySelectorAll<HTMLElement>('[data-proto-action="volver"]').forEach((el) => {
    if (nearClock(el)) return; // chevron fantasma dentro del status bar
    let btn: HTMLElement | null = el.parentElement;
    let found: HTMLElement | null = null;
    while (btn && btn !== root) {
      const w = btn.offsetWidth || Number.parseFloat(btn.style.width) || 0;
      const h = btn.offsetHeight || Number.parseFloat(btn.style.height) || 0;
      if (w >= 32 && w <= 56 && h >= 32 && h <= 56) {
        found = btn;
        break;
      }
      btn = btn.parentElement;
    }
    markBack(found || (el.closest('[data-figma-id]') as HTMLElement) || el);
  });

  root.querySelectorAll<HTMLElement>('[data-figma-id]').forEach((el) => {
    const id = el.getAttribute('data-figma-id');
    if (!id) return;
    if (resolveFigmaNav('__any__', id) !== '__back__') return;
    if (nearClock(el)) return;
    markBack(el);
  });
}

/** Oculta ETA mock y, en domicilio, la opción Tarjeta. */
function polishPaymentScreen(root: HTMLElement, screenId: string) {
  root.querySelectorAll('span').forEach((span) => {
    if (span.childElementCount > 0) return;
    const t = normalizeLabel(span.textContent || '');
    if (/^llega en\s*\d/.test(t) || t.includes('llega en 35')) {
      let hide: HTMLElement | null = span.parentElement;
      for (let i = 0; i < 5 && hide && hide !== root; i++) {
        const blob = normalizeLabel(hide.textContent || '');
        if (blob.includes('llega en')) {
          hide.style.setProperty('display', 'none', 'important');
          break;
        }
        hide = hide.parentElement;
      }
    }
  });

  // Título/flecha: aire superior tras quitar la status bar del mockup
  root.querySelectorAll('span').forEach((span) => {
    if (span.childElementCount > 0) return;
    if (!/^elige cómo pagar$/i.test((span.textContent || '').trim())) return;
    if (span.closest('[data-proto-pay-cta-clone]')) return;
    let bar: HTMLElement | null = span.parentElement;
    let chosen: HTMLElement | null = null;
    for (let i = 0; i < 6 && bar && bar !== root; i++) {
      if (isPhoneChrome(bar)) break;
      const h =
        bar.offsetHeight || Number.parseFloat(bar.style.height || '') || 0;
      if (h > 140) break;
      // Fila del título (+ flecha): ~48–80px; no el span suelto de 30px
      if (h >= 44 && h <= 120) chosen = bar;
      bar = bar.parentElement;
    }
    if (chosen) {
      // Solo un respiro corto: la status bar ya no ocupa ~44px
      chosen.style.setProperty('padding-top', '16px', 'important');
      chosen.style.setProperty('box-sizing', 'border-box', 'important');
    }
  });

  // Resumen Mesa/Total: solo texto (no navegar por «pedido en el local» → carrito)
  root.querySelectorAll<HTMLElement>('[data-figma-id], .proto-pressable, [data-proto-action]').forEach((el) => {
    const blob = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (blob.length < 12 || blob.length > 220) return;
    const isSummary =
      (/pedido en el local/i.test(blob) || /pedido a domicilio/i.test(blob)) &&
      (/te lo llevamos/i.test(blob) ||
        /total\s*\$/i.test(blob) ||
        /\d+\s+productos?/i.test(blob));
    if (!isSummary) return;
    // Preferir la tarjeta redondeada (~100–160px), no el artboard
    const h = el.offsetHeight || Number.parseFloat(el.style.height || '') || 0;
    if (h > 220 || h < 70) return;
    el.setAttribute('data-proto-dead', '1');
    el.setAttribute('data-proto-pay-summary', '1');
    el.removeAttribute('data-proto-action');
    el.removeAttribute('data-proto-inert');
    clearPressable(el);
    el.style.cursor = 'default';
    el.querySelectorAll<HTMLElement>('.proto-pressable, [data-proto-action]').forEach((child) => {
      child.removeAttribute('data-proto-action');
      clearPressable(child);
      child.style.cursor = 'default';
    });
  });

  // Quitar padding inferior del artboard (era para el footer Figma absoluto)
  root.querySelectorAll<HTMLElement>('[data-figma-id]').forEach((el) => {
    const id = el.getAttribute('data-figma-id') || '';
    if (!/:(3333|3720|3721)$/.test(id) && !/:(3332)$/.test(id)) return;
    const pb = Number.parseFloat(getComputedStyle(el).paddingBottom || '');
    if (pb > 0) el.style.setProperty('padding-bottom', '0', 'important');
  });

  if (!screenId.startsWith('pago-dom')) return;

  root.querySelectorAll('span').forEach((span) => {
    if (span.childElementCount > 0) return;
    if (normalizeLabel(span.textContent || '') !== 'tarjeta') return;
    let node: HTMLElement | null = span.parentElement;
    let card: HTMLElement | null = null;
    while (node && node !== root) {
      const h =
        node.offsetHeight || Number.parseFloat(node.style.height || '') || 0;
      if (h >= 56 && h <= 120) {
        card = node;
        break;
      }
      if (h > 200) break;
      node = node.parentElement;
    }
    const target = card || (span.parentElement as HTMLElement | null);
    if (!target) return;
    target.style.setProperty('display', 'none', 'important');
    target.setAttribute('aria-hidden', 'true');
    target.setAttribute('data-proto-dead', '1');
  });
}

/**
 * Fija el CTA «Pagar con…» al borde inferior del phone-frame.
 * Construye una barra limpia (no clona el árbol Figma: el fondo cream
 * tapaba el botón coral y el height:0 del source rompía el innerHTML).
 */
function pinPaymentCta(root: HTMLElement) {
  const host = phoneHost(root);
  // Barra compacta: evita franja “gris/cream” grande entre «protegidos» y el botón
  const barH = 72;

  // Reparar daño de un pin previo erróneo sobre el scroll/shell
  host.querySelectorAll<HTMLElement>('[data-proto-pay-cta-source]').forEach((el) => {
    if (!isPhoneChrome(el)) return;
    el.removeAttribute('data-proto-pay-cta-source');
    el.removeAttribute('aria-hidden');
    el.style.removeProperty('visibility');
    el.style.removeProperty('pointer-events');
    el.style.removeProperty('height');
    el.style.removeProperty('min-height');
    el.style.removeProperty('overflow');
    el.style.removeProperty('padding');
    if (el.hasAttribute('data-proto-scroll') || el.classList.contains('phone-scroll')) {
      el.style.position = 'absolute';
      el.style.inset = '0';
      el.style.overflowX = 'hidden';
      el.style.overflowY = 'auto';
    }
  });

  let source: HTMLElement | null = null;
  let coral: HTMLElement | null = null;
  let labelText = 'Pagar con';
  let amountText = '';

  root.querySelectorAll('span').forEach((span) => {
    if (span.childElementCount > 0) return;
    if (!/^pagar con/i.test((span.textContent || '').trim())) return;
    if (span.closest('[data-proto-pay-cta-clone]')) return;
    labelText = (span.textContent || '').trim() || labelText;
    let node: HTMLElement | null = span.parentElement;
    while (node && node !== root) {
      if (isPhoneChrome(node)) break;
      const bg = (
        node.style.background ||
        node.style.backgroundColor ||
        ''
      ).toLowerCase();
      if (isCategoryCartCoral(bg)) {
        coral = node;
        const money = Array.from(node.querySelectorAll('span')).find((s) => {
          if (s.childElementCount > 0) return false;
          return /^\$\s*[\d.]+$/.test((s.textContent || '').trim());
        });
        if (money) amountText = (money.textContent || '').trim();
        let wrap: HTMLElement | null = node.parentElement;
        for (let i = 0; i < 4 && wrap && wrap !== root; i++) {
          if (isPhoneChrome(wrap)) break;
          const h =
            Number.parseFloat(wrap.style.height || '') || wrap.offsetHeight || 0;
          // Footer Figma ~98px; si ya está colapsado, mirar height en style original
          const styleH = Number.parseFloat(wrap.style.height || '');
          if (
            (h >= 72 && h <= 160) ||
            (!wrap.hasAttribute('data-proto-pay-cta-source') &&
              styleH >= 72 &&
              styleH <= 160) ||
            (wrap.getAttribute('data-figma-id') || '').endsWith(':3457') ||
            (wrap.style.boxShadow || '').includes('235, 228, 220')
          ) {
            source = wrap;
            break;
          }
          wrap = wrap.parentElement;
        }
        if (!source || isPhoneChrome(source)) source = node;
        break;
      }
      node = node.parentElement;
    }
  });

  if (!coral || !source || isPhoneChrome(source)) {
    host
      .querySelectorAll(':scope > [data-proto-pay-cta-clone]')
      .forEach((el) => el.remove());
    return;
  }
  const paySource: HTMLElement = source;

  // Barra limpia (no clonar Figma)
  let bar = host.querySelector<HTMLElement>(
    ':scope > [data-proto-pay-cta-clone="1"]',
  );
  if (bar && (isPhoneChrome(bar) || bar.classList.contains('phone-scroll'))) {
    bar.remove();
    bar = null;
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.setAttribute('data-proto-pay-cta-clone', '1');
    host.appendChild(bar);
  }

  const action = normalizeLabel(labelText) || 'pagar con';
  const btnLabel = amountText ? `${labelText}  ${amountText}` : labelText;
  bar.innerHTML = '';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('data-proto-action', action);
  btn.setAttribute('aria-label', btnLabel);
  btn.textContent = btnLabel;
  markPressable(btn);
  bar.appendChild(btn);

  bar.style.cssText = [
    'position:absolute',
    'left:0',
    'right:0',
    'bottom:0',
    'top:auto',
    'width:100%',
    'max-width:100%',
    `height:${barH}px`,
    'z-index:58',
    'margin:0',
    'padding:8px 20px',
    'box-sizing:border-box',
    'background:#ffffff',
    'display:flex',
    'flex-direction:column',
    'justify-content:center',
    'align-items:stretch',
    'box-shadow:none',
    'border-top:1px solid #ebe4dc',
    'border-radius:0',
    'visibility:visible',
    'pointer-events:auto',
    'overflow:hidden',
  ].join(';');

  btn.style.cssText = [
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'gap:8px',
    'width:100%',
    'height:56px',
    'min-height:56px',
    'margin:0',
    'padding:0 16px',
    'border:0',
    'border-radius:16px',
    'background:#b83d2c',
    'color:#fff',
    'font-family:Inter,system-ui,sans-serif',
    'font-weight:700',
    'font-size:16px',
    'line-height:24px',
    'letter-spacing:-0.4px',
    'cursor:pointer',
    'box-shadow:0 1px 2px rgba(0,0,0,0.05)',
  ].join(';');

  paySource.setAttribute('data-proto-pay-cta-source', '1');
  paySource.setAttribute('aria-hidden', 'true');
  paySource.style.setProperty('visibility', 'hidden', 'important');
  paySource.style.setProperty('pointer-events', 'none', 'important');
  paySource.style.setProperty('height', '0', 'important');
  paySource.style.setProperty('min-height', '0', 'important');
  paySource.style.setProperty('max-height', '0', 'important');
  paySource.style.setProperty('overflow', 'hidden', 'important');
  paySource.style.setProperty('padding', '0', 'important');
  paySource.style.setProperty('margin', '0', 'important');

  const scroll =
    root.querySelector<HTMLElement>('[data-proto-scroll]') ||
    host.querySelector<HTMLElement>('[data-proto-scroll]');
  if (scroll && !scroll.hasAttribute('data-proto-pay-cta-source')) {
    // Fondo blanco: el padding vacío no se ve “gris” sobre el stage
    scroll.style.setProperty('background', '#ffffff', 'important');
    scroll.style.setProperty('padding-bottom', `${barH}px`, 'important');
  }
}

/**
 * Pantallas «Elige cómo pagar»: cablea cada tarjeta de método con data-proto-action
 * explícito (Nequi / Bre-B / Tarjeta / Efectivo) para que el clic cambie de pantalla.
 */
function wirePaymentMethodCards(root: HTMLElement, screenId?: string) {
  const methodByTitle: Record<string, string> = {
    nequi: 'nequi',
    'bre-b': 'bre-b',
    breb: 'bre-b',
    tarjeta: 'tarjeta',
    efectivo: 'efectivo',
  };

  const markCard = (card: HTMLElement, method: string) => {
    if (screenId?.startsWith('pago-dom') && method === 'tarjeta') {
      card.style.setProperty('display', 'none', 'important');
      card.setAttribute('aria-hidden', 'true');
      card.setAttribute('data-proto-dead', '1');
      return;
    }
    card.setAttribute('data-proto-action', method);
    card.setAttribute('data-proto-pay-method', method);
    if (method === 'nequi') {
      card.setAttribute('data-guide', 'client-pay-example');
    }
    card.style.cursor = 'pointer';
    card.style.pointerEvents = 'auto';
    card.removeAttribute('data-proto-inert');
    card.removeAttribute('data-proto-dead');
    // Limpiar inert en hijos (radios / íconos) que absorbían el clic
    card.querySelectorAll<HTMLElement>('[data-proto-inert], [data-proto-dead]').forEach((el) => {
      el.removeAttribute('data-proto-inert');
      el.removeAttribute('data-proto-dead');
      el.style.pointerEvents = 'auto';
    });
    markPressable(card);
  };

  // Por título del método → tarjeta redondeada ~76px
  root.querySelectorAll('span').forEach((span) => {
    if (span.childElementCount > 0) return;
    const title = normalizeLabel((span.textContent || '').trim());
    const method = methodByTitle[title];
    if (!method) return;
    let node: HTMLElement | null = span.parentElement;
    let card: HTMLElement | null = null;
    while (node && node !== root) {
      const h =
        node.offsetHeight ||
        Number.parseFloat(node.style.height || '') ||
        0;
      const radius = node.style.borderRadius || '';
      const looksCard =
        (/16px|14px|12px|1rem/.test(radius) ||
          (node.style.boxShadow || '').includes('inset')) &&
        h >= 56 &&
        h <= 120;
      if (looksCard) {
        card = node;
        break;
      }
      if (h > 200) break;
      node = node.parentElement;
    }
    if (!card) {
      // Fallback: contenedor de fila ~88px que envuelve la tarjeta
      let wrap: HTMLElement | null = span.parentElement;
      for (let i = 0; i < 6 && wrap && wrap !== root; i++) {
        const h =
          wrap.offsetHeight || Number.parseFloat(wrap.style.height || '') || 0;
        if (h >= 70 && h <= 100) {
          const inner = Array.from(wrap.children).find((c) => {
            const ch = c as HTMLElement;
            const chH =
              ch.offsetHeight || Number.parseFloat(ch.style.height || '') || 0;
            return chH >= 56 && chH <= 90;
          }) as HTMLElement | undefined;
          card = inner || wrap;
          break;
        }
        wrap = wrap.parentElement;
      }
    }
    if (!card) card = span.parentElement as HTMLElement | null;
    if (!card) return;
    markCard(card, method);
  });
}

/** Expande el hit area a la tarjeta/opción contenedora (pago, combo, producto). */
function expandOptionHitArea(el: HTMLElement, actionLabel: string, root: HTMLElement) {
  // Nunca fusionar tabs de la barra inferior en un solo botón
  if (
    el.closest(
      '[data-proto-fixed-tabbar], [data-proto-injected-tabbar], [data-proto-tabbar-clone]',
    )
  ) {
    return;
  }
  // No expandir − / + / cantidad del footer de personalizar (rompe el layout)
  const label = normalizeLabel(actionLabel);
  if (
    label === '+' ||
    label === '-' ||
    label === '−' ||
    /^\d+$/.test(label) ||
    el.closest('[data-proto-qty]')
  ) {
    return;
  }
  let node: HTMLElement | null = el.parentElement;
  let card: HTMLElement | null = null;
  while (node && node !== root) {
    if (isShellChrome(node)) return;
    if (node.getAttribute('data-proto-qty') === '1') return;
    const h = node.offsetHeight;
    const style = node.style;
    const radius = style.borderRadius || '';
    const shadow = style.boxShadow || '';
    // Incluye 10px (tarjetas de menú) además de 12/14/16
    const looksRounded =
      /10px|14px|16px|12px|9999|1rem/.test(radius) || shadow.includes('inset');
    // Opciones cortas (pago/combo) o tarjetas de producto del menú (~245px).
    // Tope 300px: evita expandir a filas/pantallas enteras.
    if (looksRounded && h >= 48 && h <= 300) {
      card = node;
      break;
    }
    if (h > 360) break;
    // Contenedor de opción un poco más alto (wrapper 88px con card 76px)
    if (h >= 70 && h <= 100 && node.querySelectorAll('span').length >= 1) {
      const inner = Array.from(node.children).find((c) => {
        const ch = c as HTMLElement;
        return ch.offsetHeight >= 48 && ch.offsetHeight <= 90;
      }) as HTMLElement | undefined;
      if (inner) {
        card = inner;
        break;
      }
    }
    node = node.parentElement;
  }
  if (!card) return;
  if (!card.getAttribute('data-proto-action')) {
    card.setAttribute('data-proto-action', actionLabel);
  }
  markPressable(card);
}

export function enhanceFrame(
  root: HTMLElement,
  screenId: string,
  navigate: (target: NavTarget) => void,
): () => void {
  const historialScreen = isHistorialScreen(screenId);
  // Formularios admin aún necesitan escanear shells de texto; el resto del
  // artboard Figma móvil es demasiado denso para un pase global (TBT Lighthouse).
  const adminFormScreen =
    isAdminApp &&
    (screenId === 'agregar-existente' ||
      screenId === 'agregar-nuevo' ||
      screenId === 'detalle-carne' ||
      screenId === 'editar-movimiento' ||
      screenId === 'editar-pedido' ||
      screenId === 'confirmar-correccion' ||
      screenId === 'confirmar-pedido');
  const adminLightScan = isAdminApp && !adminFormScreen;
  // Historial / admin liviano: evitar NodeList gigante (div+span de todo el artboard).
  const candidates =
    historialScreen || adminLightScan
      ? root.querySelectorAll<HTMLElement>(
          '[data-proto-action], [data-figma-id], button, a',
        )
      : root.querySelectorAll<HTMLElement>('div, span, p, button, a, label');

  // Tab bar Inicio / Buscar / Carrito / Mi cuenta → fija al scrollear
  pinClientTabBar(root, screenId);
  // Tab bar Inventario / Historial / Estadísticas (admin móvil)
  pinAdminTabBar(root);
  // ☰ «Más» + avatar: sync (si va en idle se ve el «AT» de Figma un frame)
  if (isAdminApp) {
    wireAdminMoreMenu(root, navigate);
    wireAdminAccountAvatar(root);
  }

  // Overlays de frame: tab bar detrás del scrim
  if (
    screenId === 'no-disponible' ||
    screenId === 'elim-cuenta' ||
    screenId === 'contactos' ||
    screenId === 'confirmar-elim-direccion' ||
    screenId === 'quitar-producto-cliente' ||
    screenId === 'sms-telefono' ||
    screenId === 'correo-cambiar' ||
    screenId === 'recuperar-contrasena'
  ) {
    root.querySelectorAll<HTMLElement>('[data-proto-fixed-tabbar], [data-proto-tabbar-clone]').forEach((el) => {
      el.style.setProperty('pointer-events', 'none', 'important');
    });
  }

  // Flechas atrás primero (para no confundir iconos chicos del status con la flecha real)
  pinBackButtons(root);

  // Quitar status bar (hora / señal / batería) de todas las pantallas
  hideStatusBars(root);

  // Sin minHeight de artboard ni home-indicator (hueco inferior)
  tightenArtboardBottom(root, screenId);

  if (isAdminApp) {
    normalizeAdminCloseHeaders(root);
  }

  // Mediciones de layout (offsetWidth) fuera del primer paint → menos reflow forzado
  const layoutWork = () => {
    pinCategoryCartBar(root);
    equalizeSegmentTabs(root);
    relaxFixedOptionCards(root);
    if (MENU_PRODUCT_SCREENS.has(screenId)) normalizeMenuCardPrices(root);
    if (isAdminApp) normalizeAdminCloseHeaders(root);
    wireAdminMoreMenu(root, navigate);
    wireAdminAccountAvatar(root);
    wireAdminGuideAnchors(root);
  };
  let layoutRaf = 0;
  let layoutIdle = 0;
  if (typeof window.requestIdleCallback === 'function') {
    layoutIdle = window.requestIdleCallback(layoutWork, {
      timeout: isAdminApp ? 600 : 200,
    });
  } else {
    layoutRaf = window.requestAnimationFrame(layoutWork);
  }

  // Contenido con padding-top bajo header absolute: el padding capturaba el clic de la flecha
  // Historial / admin liviano: saltar (costoso; headers sticky se manejan aparte).
  if (!historialScreen && !adminLightScan) {
  root.querySelectorAll<HTMLElement>('[data-proto-scroll] div').forEach((el) => {
    const pt = Number.parseFloat(el.style.paddingTop || '');
    if (Number.isNaN(pt) || pt < 60 || pt > 140) return;
    if (el.style.position === 'absolute' || el.style.position === 'fixed') return;
    el.style.pointerEvents = 'none';
    Array.from(el.children).forEach((child) => {
      (child as HTMLElement).style.pointerEvents = 'auto';
    });
  });
  }

  // data-proto-action: marcar hit area (flechas atrás y opciones de combo)
  root.querySelectorAll<HTMLElement>('[data-proto-action]').forEach((el) => {
    if (el.closest('[data-proto-status-bar], [data-proto-dead]')) return;
    // El contenedor de la tab bar no es un botón; solo lo son Inicio/Carrito/Mi cuenta
    if (
      el.hasAttribute('data-proto-injected-tabbar') ||
      el.hasAttribute('data-proto-tabbar-clone') ||
      (el.hasAttribute('data-proto-fixed-tabbar') &&
        el.querySelector('[data-proto-action="Inicio"], [data-proto-action="Carrito"]'))
    ) {
      el.removeAttribute('data-proto-action');
      el.removeAttribute('role');
      el.removeAttribute('tabindex');
      el.removeAttribute('aria-label');
      el.classList.remove('proto-pressable');
      el.removeAttribute('data-proto');
      return;
    }
    const action = el.getAttribute('data-proto-action');
    if (action === 'volver' || action === 'atras') {
      const hit =
        (el.closest('[data-figma-id]') as HTMLElement | null) ||
        (el.parentElement as HTMLElement | null);
      if (hit && !hit.closest('[data-proto-status-bar]')) {
        hit.setAttribute('data-proto-action', 'volver');
        markPressable(hit);
      }
      markPressable(el);
      return;
    }
    markPressable(el);
  });

  const isLiveProductUi =
    screenId === 'producto-ficha' ||
    screenId === 'buscar' ||
    screenId === 'mis-datos' ||
    screenId === 'mi-cuenta' ||
    !!root.querySelector('[data-proto-live-ui="product"]') ||
    !!root.querySelector('[data-proto-live-ui="buscar"]') ||
    !!root.querySelector('[data-proto-live-ui="mis-datos"]') ||
    !!root.querySelector('[data-proto-live-ui="mi-cuenta"]');

  // Ficha viva React: no marcar +/− como inertes ni reescribir botones
  // Historial / admin liviano: pase sin escanear todos los nodos Figma.
  if (historialScreen) {
    markHistorialPressablesLight(root, screenId);
  } else if (adminLightScan) {
    candidates.forEach((el) => {
      if (el.closest('[data-proto-dead], [data-proto-status-bar], [data-proto-live-ui]')) {
        return;
      }
      const figmaId = el.getAttribute('data-figma-id');
      if (figmaId && resolveFigmaNav(screenId, figmaId)) {
        markPressable(el);
        return;
      }
      if (el.hasAttribute('data-proto-action')) {
        markPressable(el);
      }
    });
  } else if (!isLiveProductUi) {
  candidates.forEach((el) => {
      if (el.closest('[data-proto-dead], [data-proto-status-bar], [data-proto-live-ui]')) {
        return;
      }
    const figmaId = el.getAttribute('data-figma-id');
    if (figmaId && resolveFigmaNav(screenId, figmaId)) {
      markPressable(el);
        // Tarjeta favorita del inicio
      if (figmaId === '342:1172') {
        el.setAttribute('data-proto-action', 'whopper');
      }
      return;
    }

    const childElements = el.querySelectorAll('div, span, p, button');
    const text = leafText(el);
    if (!text) return;
    if (text.length > 70) return;
    if (childElements.length > 6) return;

    const norm = normalizeLabel(text);
    if (norm === 'agregar al pedido' || norm === 'agregar') {
      el.setAttribute('data-proto-action', 'agregar');
      markPressable(el);
      expandOptionHitArea(el, 'agregar', root);
      return;
    }

    if (STATS_METRIC_LABELS.has(norm)) {
      return;
    }

      // − / + / cantidad del stepper: hit local (lockQtySteppers cablea −/+)
      // No aplicar a «5» de Cantidad recibida / Stock mínimo (shells de formulario).
      if (norm === '+' || norm === '-' || norm === '−') {
        markInertPressable(el);
        return;
      }
      if (/^\d+([.,]\d+)?$/.test(norm) && isInsideQtyStepper(el)) {
        return;
      }
      if (
        /^\d+([.,]\d+)?$/.test(norm) &&
        looksLikeInputShell(
          (el.closest('[data-proto-field-shell]') as HTMLElement) ||
            (el.parentElement as HTMLElement) ||
            el,
        )
      ) {
        // Dejar que enhanceFormFields / makeEditable lo conviertan en input
        return;
      }
      if (/^\d+$/.test(norm) && !isEditableLabel(text, screenId)) {
      markInertPressable(el);
      return;
    }

      // Títulos de plato en menú: no expandir a nav de categoría (rompe el clic)
      if (MENU_PRODUCT_SCREENS.has(screenId) && resolveProduct(text)) {
        return;
      }

      // Pago: «Pedido en el local» / «Mesa N - …» es resumen, no atajo al carrito
      if (
        screenId.startsWith('pago-') &&
        (/pedido en el local/.test(norm) ||
          /pedido a domicilio/.test(norm) ||
          /^mesa\s+\d+/.test(norm) ||
          /te lo llevamos/.test(norm))
      ) {
        clearPressable(el);
        el.removeAttribute('data-proto-action');
        el.setAttribute('data-proto-dead', '1');
        el.style.cursor = 'default';
        return;
      }

      const navDest = resolveNav(screenId, text);
      if (navDest || isButtonish(text)) {
        // Contenedor login que mezcla CTA + registro: no marcar como un botón
        if (
          (screenId === 'login' || screenId === 'registro') &&
          /iniciar/.test(norm) &&
          /registra/.test(norm)
        ) {
          return;
        }
      markPressable(el);
        // Login/registro: no fusionar «Iniciar sesión» con «Registra tu cuenta»
        // (expandOptionHitArea subía al contenedor y envenenaba el CTA de Cognito).
        const skipExpand =
          screenId === 'login' ||
          screenId === 'registro' ||
          screenId === 'recuperar-contrasena';
        // No expandir si el destino es la misma pantalla (p. ej. «Almuerzo…» → menu-almuerzo)
        if (
          !skipExpand &&
          navDest &&
          navDest !== screenId &&
        text.length <= 40 &&
        norm !== 'whopper king' &&
        !el.closest('[data-proto-qty]')
      ) {
        expandOptionHitArea(el, text, root);
      }
        // Login admin/cliente: nunca marcar contenedores con inputs (click-anywhere).
        if (
          (screenId === 'login' || screenId === 'registro') &&
          (el.querySelector('input, textarea, select') ||
            el.closest('[data-proto-field-shell]') ||
            el.offsetHeight > 120)
        ) {
          unmarkPressable(el);
          el.removeAttribute('data-proto-action');
          return;
        }
      if (screenId === 'whopper-inicio' && (norm === 'whopper' || norm === 'whopper king')) {
        const card = el.closest(
          '[data-figma-id="342:1172"]',
        ) as HTMLElement | null;
        if (card) {
            markProductCard(card, 'whopper-king');
          } else if (norm === 'whopper king' && cardHeight(el) < 80) {
            // Logo del header, no navegar
          el.setAttribute('data-proto-dead', '1');
          el.classList.remove('proto-pressable');
          el.removeAttribute('tabindex');
          el.removeAttribute('role');
          el.style.cursor = 'default';
        }
        return;
      }
      return;
    }

      if (
        isEditableLabel(text, screenId) &&
        childElements.length <= 1 &&
        !isStockDetailReadonly(el)
      ) {
        makeEditable(el, { password: /^\*{3,}$/.test(text.trim()) });
      }
    });
  } else {
    // Solo flecha atrás / chrome en ficha viva (sin remarcado que duplique a11y)
    root.querySelectorAll<HTMLElement>('[data-proto-action="volver"], [data-proto-action="atras"]').forEach((el) => {
      if (el.tagName === 'BUTTON' && el.getAttribute('aria-label')) return;
      markPressable(el);
    });
  }

  /** Atajos de inicio: «Ver todos» y chips de categoría (por si el pase temprano no los marcó). */
  const wireInicioShortcuts = () => {
    if (screenId !== 'whopper-inicio') return;
    root.querySelectorAll<HTMLElement>('span').forEach((span) => {
      if (span.childElementCount > 0) return;
      const t = normalizeLabel(span.textContent || '');
      if (t !== 'ver todos' && t !== 'whoppers' && t !== 'bebidas' && !t.includes('almuerzo') && !t.includes('pollo')) {
        return;
      }
      if (span.closest('[data-proto-dead], [data-proto-status-bar]')) return;
      let hit: HTMLElement = span;
      let p: HTMLElement | null = span.parentElement;
      for (let i = 0; i < 4 && p; i++) {
        const h = p.offsetHeight || Number.parseFloat(p.style.height) || 0;
        if (h >= 36 && h <= 120) {
          hit = p;
          break;
        }
        p = p.parentElement;
      }
      if (!hit.getAttribute('data-proto-action')) {
        hit.setAttribute('data-proto-action', (span.textContent || '').trim());
      }
      markPressable(hit);
    });
  };
  wireInicioShortcuts();

  // Platos del menú → ficha del producto (después de candidates, pisa acciones erróneas)
  wireMenuProductCards(root, screenId);
  // Suspense/lazy: el grid Figma llega tarde; reintentos + observer
  const wireMenuNow = () => {
    wireMenuProductCards(root, screenId);
    wireInicioShortcuts();
  };
  const wireMenuRetries = MENU_PRODUCT_SCREENS.has(screenId)
    ? [0, 50, 150, 400, 900, 1800].map((ms) => window.setTimeout(wireMenuNow, ms))
    : historialScreen || isAdminApp
      ? []
      : [
          window.setTimeout(wireMenuNow, 50),
          window.setTimeout(wireMenuNow, 250),
        ];
  let wireMenuMo: MutationObserver | null = null;
  let wireMenuTimer = 0;
  if (MENU_PRODUCT_SCREENS.has(screenId)) {
    const scrollEl =
      root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
    wireMenuMo = new MutationObserver(() => {
      if (wireMenuTimer) window.clearTimeout(wireMenuTimer);
      wireMenuTimer = window.setTimeout(wireMenuNow, 0);
    });
    wireMenuMo.observe(scrollEl, { childList: true, subtree: true });
  }

  if (
    screenId === 'producto-ficha' ||
    screenId.startsWith('personaliza-') ||
    screenId === 'desc-texana'
  ) {
    const stored = resolveProduct(
      typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem('wk-product-id')
        : null,
    );
    if (!stored) {
      if (screenId.includes('texana')) storeProductId('texana');
      else storeProductId('whopper');
      window.dispatchEvent(new Event('wk-product-change'));
    }
  }

  // Admin listados (inventario/stats/historial): enhanceFormFields sobre Figma dispara TBT.
  if (!isLiveProductUi && !historialScreen && !adminLightScan) {
    enhanceFormFields(root, screenId);
    // Re-forzar lote/campos admin tras layout (el 1er pass a veces mide 0).
    if (
      screenId === 'agregar-existente' ||
      screenId === 'agregar-nuevo' ||
      screenId === 'detalle-carne' ||
      screenId === 'editar-movimiento'
    ) {
      const refire = () => {
        forceAdminFormShells(root, screenId);
        if (screenId === 'agregar-existente' || screenId === 'agregar-nuevo') {
          mountAdminEntradaForm(root, screenId, navigate);
        }
      };
      refire();
      [40, 120, 320].forEach((ms) => {
        window.setTimeout(refire, ms);
      });
    }
    mountStatsMetricTabs(root);
    mountStatsPeriodTabs(root);
    wireStatsCategoryTabs(root);
    wireStatsDownload(root);
    mountInventoryStockFilter(root);
    mountInventoryInteractiveRows(root);
    if (screenId === 'inventario') {
      const runInv = () => hydrateInventoryLiveStock(root);
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(runInv, { timeout: 900 });
      } else {
        window.setTimeout(runInv, 80);
      }
    }
    if (screenId === 'detalle-carne') {
      mountStockDetailPanel(root, navigate);
    }
    if (screenId === 'ajuste-mov-184' || screenId === 'ajuste-ped-1048') {
      void import('@/shared/admin/adminHistoryPersist').then((m) => {
        m.hydrateAjusteSheet(root, screenId);
        window.setTimeout(() => m.hydrateAjusteSheet(root, screenId), 80);
      });
    }
    if (screenId === 'editar-pedido') {
      void import('@/shared/admin/adminHistoryPersist').then((m) =>
        m.mountEditarPedidoLive(root),
      );
    } else {
      // Evita que un host huérfano quede sobre el título de otra pantalla.
      void import('@/shared/admin/adminHistoryPersist').then((m) => {
        if (root.querySelector('[data-proto-ped-edit-host]')) {
          m.cleanupEditarPedidoLive(root);
        }
      });
    }
    // Reaplicar filtro tras layout de filas (evita que display:flex pise el hide).
    (
      root as HTMLElement & { __wkApplyInvFilter?: () => void }
    ).__wkApplyInvFilter?.();
    mountAdminHistoryInteractivity(root);
  lockQtySteppers(root);
  activateInertAndDeadControls(root);
    // Detalle stock: no dejar muertos Agregar / Guardar / tabs tras inert.
    if (screenId === 'detalle-carne') {
      root
        .querySelectorAll<HTMLElement>(
          '[data-proto-stock-save], [data-proto-stock-tab-btn], [data-proto-action="agregar"], [data-proto-action="cerrar"]',
        )
        .forEach((el) => {
          el.removeAttribute('data-proto-dead');
          el.removeAttribute('data-proto-inert');
          markPressable(el);
        });
    }
  flattenNestedPressables(root);
  } else if (historialScreen) {
    mountAdminHistoryInteractivity(root);
    const runHydrate = () => {
      void import('@/shared/admin/adminHistoryPersist').then((m) => {
        try {
          if (screenId === 'historial-movimientos') {
            m.hydrateHistorialMovimientos(root, navigate);
          } else {
            m.hydrateHistorialPedidos(root, navigate);
          }
        } catch (err) {
          console.warn('historial hydrate', err);
        }
      });
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(runHydrate, { timeout: 350 });
    } else {
      window.setTimeout(runHydrate, 0);
    }
  }

  // Inputs nativos: marcar la caja visible como shell (foco = outline del shell)
  // No tocar checkbox/radio/file/button: appearance:none de .proto-field los deja invisibles.
  const NATIVE_FIELD_SEL =
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"]), textarea, select';
  const markFieldShell = (el: HTMLElement) => {
    if (el instanceof HTMLInputElement) {
      const t = (el.type || 'text').toLowerCase();
      if (['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'image', 'hidden'].includes(t)) {
        return;
      }
    }
    el.classList.add('proto-field');
    if (!el.hasAttribute('tabindex') && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) {
      el.tabIndex = 0;
    }
    if (el.closest('[data-proto-field-shell]')) return;
    let node: HTMLElement | null = el.parentElement;
    for (let i = 0; i < 5 && node; i++) {
      const box = node.style.boxShadow || '';
      const radius = node.style.borderRadius || '';
      if (box.includes('inset') || Number.parseFloat(radius) >= 10) {
        node.setAttribute('data-proto-field-shell', '1');
        return;
      }
      node = node.parentElement;
    }
    // Sin caja envolvente: el propio control es el shell
    el.setAttribute('data-proto-field-shell', '1');
  };

  root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    NATIVE_FIELD_SEL,
  ).forEach((el) => markFieldShell(el));

  // Inputs montados después (p. ej. panel de mesa): observar y marcar
  const fieldObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return;
        if (
          node.matches(NATIVE_FIELD_SEL)
        ) {
          markFieldShell(node);
        }
        node
          .querySelectorAll?.(NATIVE_FIELD_SEL)
          .forEach((child) => markFieldShell(child as HTMLElement));
      });
    }
  });
  fieldObserver.observe(root, { childList: true, subtree: true });

  const goWithCart = (target: HTMLElement, dest: NavTarget) => {
    const addHit = target.closest('[data-proto-action="agregar"]');
    if (
      addHit &&
      typeof dest === 'string' &&
      dest.startsWith('tu-carrito') &&
      (PRODUCT_BY_SCREEN[screenId] || screenId.startsWith('personaliza-') || screenId.startsWith('desc-'))
    ) {
      const limit = addProductFromScreen(screenId);
      if (limit !== 'ok') showAuthToast(cartLimitMessage(limit));
    }

    let next: NavTarget = dest;

    if (
      typeof next === 'string' &&
      (next === 'producto-ficha' ||
        next.startsWith('personaliza-') ||
        next === 'desc-texana')
    ) {
      rememberProductFromTarget(target);
      next = 'producto-ficha';
    }

    // Desde carrito: local → QR/mesa; domicilio → pago directo
    if (
      typeof next === 'string' &&
      (next === 'escaneo-qr' || /^pago-/.test(next)) &&
      (screenId === 'tu-carrito-local' ||
        screenId === 'tu-carrito-domicilio' ||
        screenId === 'carrito-local' ||
        screenId === 'carrito-domicilio')
    ) {
      if (getCart().items.length === 0) {
        showAuthToast(MSG.anadePlato);
        return;
      }
      if (getCart().fulfillment === 'domicilio') {
        // Siempre pedir datos de esta entrega (cuenta o manual); no localStorage
        next = hasValidDeliveryDraft()
          ? payScreenForCart('nequi')
          : 'entrega-domicilio';
      } else {
        next = 'escaneo-qr';
      }
    } else if (typeof next === 'string' && /^pago-(local|dom)-/.test(next)) {
      // Ya en pantalla de pago: permitir cambiar método aunque el carrito
      // llegue vacío (el CTA «Pagar con…» sigue validando ítems).
      const switchingMethod = screenId.startsWith('pago-');
      if (!switchingMethod && getCart().items.length === 0) {
        showAuthToast(MSG.anadePlato);
        return;
      }
      const method = next.replace(/^pago-(local|dom)-/, '') || 'nequi';
      next = payScreenForCart(method); // normaliza bre-b → breb y respeta fulfillment
    }

    // Confirmar pedido: enviar a API con el método de la pantalla de pago, luego snapshot
    if (typeof next === 'string' && next.startsWith('pedido-')) {
      if (getCart().items.length === 0) {
        showAuthToast(MSG.anadePlato);
        return;
      }
      // Solo domicilio: invitado debe haber dejado nombre/celular en entrega
      if (needsGuestOrderContact()) {
        setCheckoutResume(screenId);
        showAuthToast(MSG.faltaNombreTelefono);
        navigate('entrega-domicilio');
        return;
      }
      const successScreen = next;
      const metodo = mapPagoScreenToMetodo(screenId);
      void (async () => {
        const id = await submitCartOrder({ metodoPago: metodo });
        if (id == null) {
          if (needsGuestOrderContact()) {
            setCheckoutResume(screenId);
            navigate('entrega-domicilio');
          }
          return;
        }
      commitOrder();
        navigate(successScreen);
      })();
      return;
    }

    // No abrir la UI Figma de «carrito domicilio»; mismo carrito vivo + modo
    if (typeof next === 'string' && (next === 'tu-carrito-domicilio' || next === 'carrito-domicilio')) {
      setFulfillment('domicilio');
      next = 'tu-carrito-local';
    }
    if (typeof next === 'string' && next === 'tu-carrito-para-llevar') {
      setFulfillment('para_llevar');
      next = 'tu-carrito-local';
    }

    navigate(next);
  };

  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest(`input, textarea, select, [${MARK}="field"], [${MARK}="input"]`)) {
      return;
    }

    // Guía (?) → manual in-app
    const guideHit = target.closest(
      '[data-proto-action="guia"], [data-figma-id="342:1130"]',
    ) as HTMLElement | null;
    if (guideHit && !guideHit.closest('[data-proto-status-bar]')) {
      e.preventDefault();
      e.stopPropagation();
      void import('@/shared/guide/guideContent').then((m) => m.openAppGuide('client'));
      return;
    }

    // Flecha atrás gana siempre
    const backHit = target.closest(
      '[data-proto-action="volver"], [data-proto-action="atras"]',
    ) as HTMLElement | null;
    if (backHit && !backHit.closest('[data-proto-status-bar]')) {
      e.preventDefault();
      e.stopPropagation();
      const mapped = resolveNav(screenId, 'volver');
      navigate(mapped || '__back__');
      return;
    }

    // Canales de contacto → URL externa (WhatsApp / tel / IG / maps)
    const ext = target.closest('[data-proto-href]') as HTMLElement | null;
    if (ext) {
      const href = ext.getAttribute('data-proto-href');
      if (href) {
        e.preventDefault();
        e.stopPropagation();
        window.open(href, href.startsWith('tel:') ? '_self' : '_blank', 'noopener,noreferrer');
        return;
      }
    }

    // Plato del menú / favorito del inicio: imagen / + / cualquier parte de la caja
    let productCard = target.closest(
      '[data-proto-action="open-product"], [data-proto-product]',
    ) as HTMLElement | null;
    // Fallback: capas fantasma Figma + CSS zoom a veces no reportan el card en el target
    if (!productCard && MENU_PRODUCT_SCREENS.has(screenId) && !target.closest('[data-proto-seg-tabs], [data-proto-end-cart], [data-proto-cart-clone], [data-proto-fixed-tabbar], [data-proto-action="volver"]')) {
      const cards = Array.from(
        root.querySelectorAll<HTMLElement>('[data-proto-product][data-proto-action="open-product"]'),
      );
      if (cards.length) {
        const x = e.clientX;
        const y = e.clientY;
        let best: HTMLElement | null = null;
        let bestDist = Infinity;
        for (const card of cards) {
          const r = card.getBoundingClientRect();
          if (r.width < 8 || r.height < 8) continue;
          const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
          if (inside) {
            best = card;
            bestDist = 0;
            break;
          }
          const cx = (r.left + r.right) / 2;
          const cy = (r.top + r.bottom) / 2;
          const dist = (x - cx) ** 2 + (y - cy) ** 2;
          // Solo si el toque está cerca del centro de una tarjeta visible
          if (dist < bestDist && dist < 120 * 120 && y >= r.top - 12 && y <= r.bottom + 12) {
            best = card;
            bestDist = dist;
          }
        }
        productCard = best;
      }
    }
    if (productCard && MENU_PRODUCT_SCREENS.has(screenId)) {
      e.preventDefault();
      e.stopPropagation();
      rememberProductFromTarget(productCard);
      navigate('producto-ficha');
      return;
    }

    // «Continuar sin cuenta» vive en login-extras (live-ui) pero debe navegar
    const guestHit = target.closest(
      '[data-proto-action="continuar sin cuenta"], [data-proto-action="pedido rapido"], [data-proto-action="pedido rápido"]',
    ) as HTMLElement | null;
    if (guestHit) {
      e.preventDefault();
      e.stopPropagation();
      navigate(resolveNav(screenId, 'continuar sin cuenta') || 'whopper-inicio');
      return;
    }

    // Detalle stock: tabs Lotes / Movimientos (antes de live-ui)
    const stockTabBtnEarly = target.closest(
      '[data-proto-stock-tab-btn]',
    ) as HTMLElement | null;
    if (stockTabBtnEarly && isAdminApp && screenId === 'detalle-carne') {
      e.preventDefault();
      e.stopPropagation();
      const tab = stockTabBtnEarly.getAttribute('data-proto-stock-tab-btn');
      (
        root as HTMLElement & {
          __wkStockDetailTab?: (t: 'lotes' | 'movimientos') => void;
        }
      ).__wkStockDetailTab?.(
        tab === 'movimientos' ? 'movimientos' : 'lotes',
      );
      return;
    }

    // Detalle stock: Guardar alerta (antes de live-ui / inert)
    const stockSaveEarly = target.closest(
      '[data-proto-stock-save]',
    ) as HTMLElement | null;
    if (stockSaveEarly && isAdminApp && screenId === 'detalle-carne') {
      e.preventDefault();
      e.stopPropagation();
      const saveFn = (
        root as HTMLElement & {
          __wkStockDetailSave?: () => Promise<void>;
        }
      ).__wkStockDetailSave;
      if (saveFn) void saveFn();
      return;
    }

    // Agregar entrada: Guardar → API (lote, cantidad, proveedor…)
    const entradaSave = target.closest(
      '[data-proto-entrada-save]',
    ) as HTMLElement | null;
    if (
      entradaSave &&
      isAdminApp &&
      (screenId === 'agregar-existente' || screenId === 'agregar-nuevo')
    ) {
      e.preventDefault();
      e.stopPropagation();
      const saveFn = (
        root as HTMLElement & {
          __wkEntradaSave?: () => Promise<void>;
        }
      ).__wkEntradaSave;
      if (saveFn) void saveFn();
      return;
    }

    // Admin historial: corregir / eliminar / confirmar pedido (sin destino nav)
    if (
      isAdminApp &&
      (screenId === 'editar-movimiento' ||
        screenId === 'confirmar-correccion' ||
        screenId === 'confirmar-eliminacion' ||
        screenId === 'eliminacion-mov-184' ||
        screenId === 'editar-pedido' ||
        screenId === 'confirmar-pedido')
    ) {
      const actionNormEarly = normalizeLabel(
        (target.closest('[data-proto-action]') as HTMLElement | null)?.getAttribute(
          'data-proto-action',
        ) ||
          target.textContent ||
          '',
      );
      if (
        /revisar corre|revisar pedido|confirmar|si,\s*eliminar|sí,\s*eliminar|eliminar registro|guardar/i.test(
          actionNormEarly,
        )
      ) {
        e.preventDefault();
        e.stopPropagation();
        void import('@/shared/admin/adminHistoryPersist').then(async (m) => {
          const handled = await m.handleAdminPersistClick(
            root,
            screenId,
            actionNormEarly,
            navigate,
          );
          if (!handled) {
            // Fallback: seguir flujo nav si quedó algún destino
            const dest = resolveFromClick(target, root, screenId);
            if (dest && dest !== screenId) goWithCart(target, dest);
          }
        });
        return;
      }
    }

    // UI React viva (ficha producto / carrito / mesa): no interceptar
    // login-extras solo aporta el botón guest (ya manejado arriba)
    const liveUi = target.closest('[data-proto-live-ui]') as HTMLElement | null;
    const liveKind = liveUi?.getAttribute('data-proto-live-ui') || '';
    if (
      (liveUi && liveKind !== 'login-extras') ||
      target.closest('[data-proto-live-cta]') ||
      target.closest('[data-proto-qty-btn]') ||
      target.closest('[data-live-stepper]') ||
      target.closest('[data-live-stepper-btn]') ||
      target.closest('[data-proto-live-cart="host"]') ||
      target.closest('[data-proto-fulfillment]') ||
      target.closest('[data-proto-table-select]') ||
      target.closest('select')
    ) {
      return;
    }

    // Método de pago: priorizar sobre inert/dead de radios e íconos
    const payMethodHit = target.closest(
      '[data-proto-pay-method]',
    ) as HTMLElement | null;
    if (payMethodHit && screenId.startsWith('pago-')) {
      const method =
        payMethodHit.getAttribute('data-proto-pay-method') || 'nequi';
      e.preventDefault();
      e.stopPropagation();
      goWithCart(payMethodHit, payScreenForCart(method));
      return;
    }

    // Periodo stats (Hoy/Ayer/7d/Mes): select estable en root (no custom events).
    const periodChip = target.closest(
      '[data-proto-stats-period]',
    ) as HTMLElement | null;
    if (periodChip && isAdminApp) {
      e.preventDefault();
      e.stopPropagation();
      const raw = periodChip.getAttribute('data-proto-stats-period') || '';
      if (raw === 'dia' || raw === 'ayer' || raw === 'semana' || raw === 'mes') {
        (
          root as HTMLElement & { __wkStatsPeriodCtl?: StatsPeriodCtl }
        ).__wkStatsPeriodCtl?.select(raw);
      }
      return;
    }

    // Filtro inventario Todos / En alerta / Próximos / Disponibles (+ icono)
    const invFilter = target.closest(
      '[data-proto-inv-filter], [data-figma-id="138:1576"], [data-figma-id="138:1578"], [data-figma-id="138:1580"]',
    ) as HTMLElement | null;
    if (invFilter && isAdminApp) {
      e.preventDefault();
      e.stopPropagation();
      invFilter.dispatchEvent(
        new CustomEvent('wk-inv-filter', { bubbles: false }),
      );
      return;
    }

    // Fila de inventario viva (misma API que PC) → detalle con stock seleccionado
    const invLiveRow = target.closest(
      '[data-proto-inv-live-id]',
    ) as HTMLElement | null;
    if (invLiveRow && isAdminApp && screenId === 'inventario') {
      const id = Number(invLiveRow.getAttribute('data-proto-inv-live-id'));
      const map = (
        root as HTMLElement & {
          __wkInvById?: Map<
            number,
            {
              id_insumo: number;
              nombre: string;
              cantidad_actual: number;
              stock_minimo: number;
              unidad: string;
              estado: string;
            }
          >;
        }
      ).__wkInvById;
      const item = map?.get(id);
      if (item) {
        e.preventDefault();
        e.stopPropagation();
        void import('@/desktop/adminCatalog').then((c) => {
          c.setSelectedLiveStock(c.stockItemFromLive(item));
          navigate('detalle-carne');
        });
        return;
      }
    }

    // Descargar estadísticas
    const dl = target.closest(
      '[data-proto-download-wired="1"]',
    ) as HTMLElement | null;
    if (dl) {
      e.preventDefault();
      e.stopPropagation();
      dl.dispatchEvent(new CustomEvent('wk-stats-download', { bubbles: false }));
      return;
    }

    // Métrica tabs (Ventas / Utilidades)
    const metricTab = target.closest(
      '[data-proto-metric-tab]',
    ) as HTMLElement | null;
    if (metricTab) {
      e.preventDefault();
      e.stopPropagation();
      metricTab.dispatchEvent(
        new CustomEvent('wk-metric-tab', { bubbles: false }),
      );
      return;
    }

    // Ajustes (n): lo maneja adminHistoryPersist (dato del ítem / toast si vacío)
    if (target.closest('[data-proto-ajustes-btn]')) {
      return;
    }
    if (/^ajustes\s*\(\d+\)$/i.test(normalizeLabel(target.textContent || ''))) {
      return;
    }

    // Admin ☰ → panel «Más» (antes de resolveNav: no tiene destino de pantalla)
    const adminMoreHit =
      isAdminApp &&
      !!target.closest(
        '[data-proto-admin-more], [data-proto-action="admin mas"], [data-figma-id="404:2117"], [data-figma-id="404:2118"]',
      );
    if (adminMoreHit) {
      e.preventDefault();
      e.stopPropagation();
      openAdminMoreDrawer(root, navigate);
      return;
    }

    // Muertos / inertes: absorben clic (después de handlers locales)
    if (target.closest('[data-proto-dead], [data-proto-inert]')) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    // Escaneo QR: Continuar lo maneja mountTableSelect (valida código / mesa)
    if (
      screenId === 'escaneo-qr' &&
      root.querySelector('[data-proto-table-select-mounted="1"]') &&
      target.closest('[data-figma-id="646:2402"], [data-proto-action="continuar"]')
    ) {
      return;
    }

    // Login: fila admin solo hace toggle (no navega)
    if (
      screenId === 'login' &&
      target.closest('[data-figma-id="585:2364"], [data-proto-action="toggle-admin"]')
    ) {
      return;
    }

    // Google: no navegar (p. ej. «continuar» → sms). OAuth lo hace mountAuthForms.
    if (
      (screenId === 'login' || screenId === 'registro') &&
      (target.closest('[data-figma-id="585:2340"]') ||
        normalizeLabel(target.textContent || '').includes('continuar con google'))
    ) {
      return;
    }

    let dest = resolveFromClick(target, root, screenId);
    if (!dest) {
      return;
    }
    const actionNorm = normalizeLabel(
        (target.closest('[data-proto-action]') as HTMLElement | null)?.getAttribute(
          'data-proto-action',
        ) ||
          target.textContent ||
          '',
      );

    // Login/registro: no navegar a panel/cuenta por el solo clic del CTA de auth.
    // Cognito lo resuelve mountAuthForms / Google Hosted UI.
    // Sí permitir «Continuar sin cuenta» / pedido rápido.
    if (
      (screenId === 'login' || screenId === 'registro') &&
      (dest === 'mi-cuenta' ||
        dest === 'inventario' ||
        dest === 'whopper-inicio' ||
        dest === POST_AUTH_SCREEN) &&
      !actionNorm.includes('continuar sin cuenta') &&
      !actionNorm.includes('pedido rapido') &&
      !actionNorm.includes('pedido rápido')
    ) {
      return;
    }

    // Cerrar sesión: Cognito + limpiar perfil local
    if (
      actionNorm.includes('cerrar sesion') ||
      (isAdminApp && (dest === 'cliente' || actionNorm === 'cliente')) ||
      (isClientApp &&
        screenId === 'mi-cuenta' &&
        dest === 'login' &&
        actionNorm.includes('cerrar'))
    ) {
      e.preventDefault();
      e.stopPropagation();
      performLogout();
      navigate(isAdminApp ? 'login' : 'whopper-inicio');
      return;
    }

    // Eliminar cuenta: BD + Cognito
    if (
      isClientApp &&
      screenId === 'elim-cuenta' &&
      (actionNorm.includes('si, eliminar') ||
        actionNorm === 'eliminar' ||
        actionNorm === 'confirmar' ||
        dest === 'login')
    ) {
      e.preventDefault();
      e.stopPropagation();
      void performDeleteAccount().then((ok) => {
        if (ok) navigate('whopper-inicio');
      });
      return;
    }

    // Destino = misma pantalla: no es navegación útil (p. ej. título «Tu carrito»)
    if (dest === screenId) return;
    e.preventDefault();
    e.stopPropagation();
    goWithCart(target, dest);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target as HTMLElement | null;
    if (!target || target.getAttribute(MARK) !== 'btn') return;
    if (
      target.closest('[data-proto-live-cart="host"]') ||
      target.closest('[data-proto-live-ui]') ||
      target.closest('[data-proto-qty-btn]') ||
      target.closest('[data-live-stepper-btn]')
    ) {
      return;
    }
    const dest = resolveFromClick(target, root, screenId);
    if (!dest) return;
    e.preventDefault();
    goWithCart(target, dest);
  };

  root.addEventListener('click', onClick, true);
  root.addEventListener('keydown', onKey, true);

  const cleanups: Array<() => void> = [
    () => {
      wireMenuRetries.forEach((id) => window.clearTimeout(id));
      if (wireMenuTimer) window.clearTimeout(wireMenuTimer);
      wireMenuMo?.disconnect();
      if (layoutRaf) window.cancelAnimationFrame(layoutRaf);
      if (layoutIdle && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(layoutIdle);
      }
      fieldObserver.disconnect();
      root.removeEventListener('click', onClick, true);
      root.removeEventListener('keydown', onKey, true);
      const host = adminChromeHost(root);
      closeAdminMoreDrawer(host);
      host
        .querySelectorAll('[data-proto-admin-more-scrim], [data-proto-admin-more-drawer]')
        .forEach((el) => el.remove());
    },
  ];

  // Backgrounds Figma: solo viewport + caché en memoria al reentrar
  cleanups.push(mountLazyFigmaBackgrounds(root));

  // Tras sync Loyverse (↻), refrescar stock móvil con la misma API que PC.
  if (isAdminApp && screenId === 'inventario') {
    const onSynced = () => hydrateInventoryLiveStock(root, true);
    window.addEventListener('wk-admin-sales-synced', onSynced);
    cleanups.push(() => window.removeEventListener('wk-admin-sales-synced', onSynced));
  }

  /**
   * Suspense/lazy: el DOM Figma llega tarde. Reaplicar status bar / home-indicator
   * / tab bar y (en carrito) montar lista viva cuando ya exista «Platos seleccionados».
   */
  {
    let chromeTimer = 0;
    const syncLateChrome = () => {
      hideStatusBars(root);
      tightenArtboardBottom(root, screenId);
      pinClientTabBar(root, screenId);
      pinAdminTabBar(root);
      // Campos login/registro llegan tarde por Suspense (no en Historial / listados admin).
      if (!isLiveProductUi && !historialScreen && !adminLightScan) {
        enhanceFormFields(root, screenId);
      }
      // Admin: filtros/periodo/descarga llegan con el artboard lazy
      if (isAdminApp) {
        normalizeAdminCloseHeaders(root);
        if (!historialScreen) {
          mountStatsMetricTabs(root);
          mountStatsPeriodTabs(root);
          wireStatsCategoryTabs(root);
          wireStatsDownload(root);
          mountInventoryStockFilter(root);
          mountInventoryInteractiveRows(root);
          (
            root as HTMLElement & { __wkApplyInvFilter?: () => void }
          ).__wkApplyInvFilter?.();
        }
        if (screenId === 'inventario') {
          const list = inventoryListHost(root);
          if (list?.getAttribute('data-proto-inv-live') !== '1') {
            hydrateInventoryLiveStock(root);
          }
        }
        if (
          screenId === 'detalle-carne' &&
          !(root as HTMLElement & { __wkStockDetailSave?: unknown }).__wkStockDetailSave
        ) {
          root.removeAttribute('data-proto-stock-detail');
          mountStockDetailPanel(root, navigate);
        }
        if (historialScreen) {
          markHistorialPressablesLight(root, screenId);
          mountAdminHistoryInteractivity(root);
          // Si ya está vivo/hidratando, no reimportar en cada mutación.
          const busy =
            root.getAttribute('data-proto-mov-live') === '1' ||
            root.getAttribute('data-proto-ped-live') === '1' ||
            root.getAttribute('data-proto-mov-hydrating') === '1' ||
            root.getAttribute('data-proto-ped-hydrating') === '1';
          if (!busy) {
            void import('@/shared/admin/adminHistoryPersist').then((m) => {
              if (screenId === 'historial-movimientos') {
                m.hydrateHistorialMovimientos(root, navigate);
              } else {
                m.hydrateHistorialPedidos(root, navigate);
              }
            });
          }
        } else {
          mountAdminHistoryInteractivity(root);
        }
        if (screenId === 'ajuste-mov-184' || screenId === 'ajuste-ped-1048') {
          void import('@/shared/admin/adminHistoryPersist').then((m) =>
            m.hydrateAjusteSheet(root, screenId),
          );
        }
      }
      if (!historialScreen) {
        syncHeaderCartBadge(root);
        syncMenuCartBars(root);
        wireInicioShortcuts();
      }
      // Por si un enhance previo marcó el scaler/phone como botón gigante
      root
        .querySelectorAll<HTMLElement>(
          '.app-shell__scaler, .app-shell__stage, .phone-frame, .phone-scroll, .app-main',
        )
        .forEach((el) => {
          if (el.classList.contains('proto-pressable') || el.getAttribute(MARK) === 'btn') {
            clearPressable(el);
          }
        });
    };
    const scheduleChrome = () => {
      if (chromeTimer) window.clearTimeout(chromeTimer);
      // Admin / Historial: debounce más largo → menos ráfagas de main-thread (móvil).
      const delay = historialScreen ? 140 : isAdminApp ? 180 : 0;
      chromeTimer = window.setTimeout(syncLateChrome, delay);
    };
    const scrollEl =
      root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
    const chromeMo = new MutationObserver((mutations) => {
      // Ignorar mutaciones de UI viva (stats loading / filas) para no re-fetch en bucle.
      const relevant = mutations.some((m) => {
        const nodes = [...m.addedNodes, ...m.removedNodes];
        return nodes.some((n) => {
          if (!(n instanceof HTMLElement)) return true;
          if (
            n.matches?.(
              '[data-proto-live-ui], [data-proto-stats-loading], [data-proto-insumo-row], [data-proto-insumos-list], [data-proto-stats-extra-actions], [data-proto-mov-live-list], [data-proto-ped-live-list], [data-proto-mov-filters], [data-proto-ped-filters], [data-proto-mov-detail-badge], [data-proto-ped-detail-badge], [data-proto-mov-list-host], [data-proto-ped-list-host]',
            ) ||
            n.closest?.(
              '[data-proto-live-ui], [data-proto-stats-loading], [data-proto-insumos-list], [data-proto-stats-extra-actions], [data-proto-mov-live-list], [data-proto-ped-live-list], [data-proto-mov-filters], [data-proto-ped-filters], [data-proto-mov-list-host], [data-proto-ped-list-host]',
            )
          ) {
            return false;
          }
          return true;
        });
      });
      if (relevant) scheduleChrome();
    });
    chromeMo.observe(scrollEl, { childList: true, subtree: true });
    const chromeRetries = (
      isAdminApp
        ? [160, 500]
        : historialScreen
          ? [0, 140, 420]
          : [0, 50, 150, 400, 900]
    ).map((ms) => window.setTimeout(syncLateChrome, ms));
    cleanups.push(() => {
      chromeMo.disconnect();
      if (chromeTimer) window.clearTimeout(chromeTimer);
      chromeRetries.forEach((id) => window.clearTimeout(id));
    });
  }

  if (isClientApp && screenId === 'privacidad') {
    cleanups.push(mountPrivacyRights(root));
  }

  if (isClientApp && (screenId === 'pqrs-radicacion' || screenId === 'pqrs-confirmacion')) {
    try {
      const raw = sessionStorage.getItem('wk_last_pqrs_radicado');
      if (raw) {
        const parsed = JSON.parse(raw) as {
          num_radicado?: string;
          fecha_limite?: string;
        };
        if (parsed.num_radicado) {
          root.querySelectorAll('span, p, strong').forEach((el) => {
            const t = (el.textContent || '').trim();
            if (t.includes('PQRS-2024') || t === '#PQRS-2024-8492') {
              el.textContent = parsed.num_radicado!;
            }
          });
          if (parsed.fecha_limite && !root.querySelector('[data-wk-pqrs-sla]')) {
            const note = document.createElement('p');
            note.setAttribute('data-wk-pqrs-sla', '1');
            note.style.cssText =
              'margin:12px 20px;font:600 13px/1.4 system-ui,sans-serif;color:#635a52;';
            note.textContent = `Plazo de respuesta: 15 días hábiles (límite ${new Date(
              parsed.fecha_limite,
            ).toLocaleDateString('es-CO')}).`;
            const scroll =
              root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
            scroll.appendChild(note);
            cleanups.push(() => note.remove());
          }
        }
      }
    } catch {
      /* ignore */
    }
  }

  if (screenId === 'login' || screenId === 'registro') {
    // Contenedor que envuelve CTA + «¿No tiene cuenta?» no es un solo botón
    root.querySelectorAll<HTMLElement>('[data-figma-id="585:2382"]').forEach((el) => {
      clearPressable(el);
      el.removeAttribute('data-proto-action');
    });
    // CTA azul: sin data-proto-action de navegación (Cognito en mountAuthForms)
    root
      .querySelectorAll<HTMLElement>(
        '[data-figma-id="585:2384"], [data-figma-id="585:2385"], [data-figma-id="585:2386"]',
      )
      .forEach((el) => {
        el.removeAttribute('data-proto-action');
        markPressable(el);
      });
    // Enlace «Registra tu cuenta aquí» → registro (solo esa fila)
    root.querySelectorAll<HTMLElement>('[data-figma-id="585:2383"]').forEach((el) => {
      el.setAttribute('data-proto-action', 'registra tu cuenta');
      markPressable(el);
    });

    let unmountLoginExtras = screenId === 'login' ? mountLoginAdminToggle(root) : () => {};
    cleanups.push(mountAuthForms(root, screenId, navigate));
    // Reintentos: Suspense + mountLoginAdminToggle pueden llegar después del primer wire
    const wireAuthFields = () => {
      unlockFormFieldHits(root);
      enhanceFormFields(root, screenId);
      root.querySelectorAll<HTMLElement>('[data-figma-id="585:2382"]').forEach((el) => {
        clearPressable(el);
        el.removeAttribute('data-proto-action');
      });
      root
        .querySelectorAll<HTMLElement>(
          '[data-figma-id="585:2384"], [data-figma-id="585:2385"], [data-figma-id="585:2386"]',
        )
        .forEach((el) => el.removeAttribute('data-proto-action'));
      if (screenId === 'login' && !root.querySelector('[data-proto-live-ui="login-extras"]')) {
        unmountLoginExtras();
        unmountLoginExtras = mountLoginAdminToggle(root);
      }
    };
    wireAuthFields();
    const authRetries = [0, 80, 200, 500, 1200, 2000].map((ms) =>
      window.setTimeout(wireAuthFields, ms),
    );
    const authMo = new MutationObserver(() => wireAuthFields());
    const scrollEl =
      root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
    authMo.observe(scrollEl, { childList: true, subtree: true });
    cleanups.push(() => {
      authMo.disconnect();
      authRetries.forEach((id) => window.clearTimeout(id));
      unmountLoginExtras();
    });
  }

  // App admin móvil: mismo login Figma, paleta azul del panel (sin registro público)
  if (
    isAdminApp &&
    (screenId === 'login' ||
      screenId === 'registro' ||
      screenId === 'recuperar-contrasena' ||
      screenId === 'sms-telefono' ||
      screenId === 'correo-cambiar')
  ) {
    if (screenId === 'registro') {
      navigate('login');
    }
    const paintAdmin = () => {
      tintAdminClientBrand(root);
      // Flecha atrás del login Figma → inicio cliente: no aplica en panel admin.
  if (screenId === 'login') {
        root
          .querySelectorAll<HTMLElement>(
            '[data-figma-id="585:2333"], [data-figma-id="585:2334"]',
          )
          .forEach((el) => {
            el.style.setProperty('visibility', 'hidden', 'important');
            el.style.setProperty('pointer-events', 'none', 'important');
          });
        // Ocultar CTAs de «Crear cuenta» / registro
        root.querySelectorAll<HTMLElement>('div, span, button, a').forEach((el) => {
          const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
          if (
            /^(Crear cuenta|Registra(rse| tu cuenta).*|¿No tienes cuenta\??)$/i.test(t) ||
            /^Regístrate/i.test(t)
          ) {
            el.style.setProperty('display', 'none', 'important');
            el.setAttribute('data-proto-dead', '1');
          }
        });
      }
    };
    paintAdmin();
    const raf = window.requestAnimationFrame(paintAdmin);
    const t1 = window.setTimeout(paintAdmin, 50);
    const t2 = window.setTimeout(paintAdmin, 200);
    const t3 = window.setTimeout(paintAdmin, 600);
    cleanups.push(() => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    });
  }

  if (screenId === 'tu-carrito-local' || screenId === 'tu-carrito-domicilio') {
    let unmountLive = mountLiveCart(root, (id) => {
        navigate(id);
    });
    let cartTimer = 0;
    const tryMountLive = () => {
      if (root.querySelector('[data-proto-live-cart="host"]')) return;
      unmountLive();
      unmountLive = mountLiveCart(root, (id) => {
        navigate(id);
      });
    };
    const scheduleMount = () => {
      if (cartTimer) window.clearTimeout(cartTimer);
      cartTimer = window.setTimeout(tryMountLive, 0);
    };
    const scrollEl =
      root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
    const cartMo = new MutationObserver(scheduleMount);
    cartMo.observe(scrollEl, { childList: true, subtree: true });
    const cartRetries = [0, 50, 150, 400, 900].map((ms) =>
      window.setTimeout(tryMountLive, ms),
    );
    cleanups.push(() => {
      cartMo.disconnect();
      if (cartTimer) window.clearTimeout(cartTimer);
      cartRetries.forEach((id) => window.clearTimeout(id));
      unmountLive();
    });
  } else if (screenId === 'escaneo-qr') {
    // Lazy: el sheet Figma puede llegar después del primer enhance
    let unmountTable = () => {};
    const tryMountTable = () => {
      if (root.querySelector('[data-proto-table-select-mounted="1"]')) return;
      if (!root.querySelector('[data-figma-id="646:2378"]')) return;
      unmountTable();
      unmountTable = mountTableSelect(root, (id) => navigate(id));
    };
    tryMountTable();
    let tableTimer = 0;
    const scheduleTable = () => {
      if (tableTimer) window.clearTimeout(tableTimer);
      tableTimer = window.setTimeout(tryMountTable, 0);
    };
    const tableMo = new MutationObserver(scheduleTable);
    tableMo.observe(root, { childList: true, subtree: true });
    const tableRetries = [0, 50, 150, 400, 900, 2000].map((ms) =>
      window.setTimeout(tryMountTable, ms),
    );
    cleanups.push(() => {
      tableMo.disconnect();
      if (tableTimer) window.clearTimeout(tableTimer);
      tableRetries.forEach((id) => window.clearTimeout(id));
      unmountTable();
    });
  } else if (screenId.startsWith('pago-')) {
    let unmountPayHeader: (() => void) | null = null;
    const tryMountPay = () => {
      polishPaymentScreen(root, screenId);
      wirePaymentMethodCards(root, screenId);
      pinPaymentCta(root);
      if (unmountPayHeader) return;
      // Lazy: esperar a que existan textos del resumen / métodos
      if (!root.querySelector('span')) return;
      unmountPayHeader = mountPaymentHeader(root);
    };
    tryMountPay();
    // Re-cablear tras layout (íconos / radios del export) + lazy paint
    const payTimers = [0, 80, 250, 600, 1200].map((ms) =>
      window.setTimeout(() => {
        polishPaymentScreen(root, screenId);
        wirePaymentMethodCards(root, screenId);
        pinPaymentCta(root);
        tryMountPay();
      }, ms),
    );
    cleanups.push(() => {
      payTimers.forEach((id) => window.clearTimeout(id));
      unmountPayHeader?.();
      phoneHost(root)
        .querySelectorAll(':scope > [data-proto-pay-cta-clone]')
        .forEach((el) => el.remove());
    });
    // Capture: clics en tarjetas de método no se pierden por capas Figma
    const onPayMethodCapture = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      const hit = t.closest('[data-proto-pay-method]') as HTMLElement | null;
      if (!hit) return;
      const method = hit.getAttribute('data-proto-pay-method') || 'nequi';
      e.preventDefault();
      e.stopPropagation();
      goWithCart(hit, payScreenForCart(method));
    };
    root.addEventListener('click', onPayMethodCapture, true);
    cleanups.push(() =>
      root.removeEventListener('click', onPayMethodCapture, true),
    );
  } else if (
    screenId === 'pedido-exitoso-local' ||
    screenId === 'pedido-enviado-local' ||
    screenId === 'pedido-enviado-domicilio'
  ) {
    // El envío a la API ocurre al confirmar el pago (no al montar: evitaba duplicados / método malo).
    cleanups.push(mountOrderSummary(root));
    cleanups.push(mountOrderReceiptActions(root));
  } else {
    const syncChrome = () => {
      syncMenuCartBars(root);
      syncHeaderCartBadge(root);
    };
    syncChrome();
    cleanups.push(subscribeCart(syncChrome));
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}

export { normalizeLabel };
