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
import { mountPaymentHeader } from '@/shared/components/ui/ClientPaymentHeader';
import { mountTableSelect } from '@/shared/components/ui/ClientTableSelect';
import { mountAuthForms } from '@/shared/auth/mountAuth';
import { mountPrivacyRights } from '@/shared/auth/mountPrivacyRights';
import {
  performDeleteAccount,
  performLogout,
} from '@/shared/auth/accountLifecycle';
import {
  mapPagoScreenToMetodo,
  submitCartOrder,
} from '@/shared/api/submitOrder';
import { hasValidDeliveryDraft } from '@/shared/checkout/deliveryDraft';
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

function isQtyStepperToken(text: string): boolean {
  const t = text.replace(/\s+/g, ' ').trim();
  return t === '+' || t === '-' || t === '−' || /^\d{1,3}$/.test(t);
}

function makeEditable(el: HTMLElement, opts?: { password?: boolean; multiline?: boolean }) {
  if (el.getAttribute(MARK) === 'input' || el.getAttribute(MARK) === 'field') return;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
  if (el.closest('[data-proto-status-bar], [data-proto-qty]')) return;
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
  const input = document.createElement(asMultiline ? 'textarea' : 'input');
  if (!asMultiline) {
    (input as HTMLInputElement).type = asPassword ? 'password' : 'text';
  }
  // El texto Figma es solo guía (placeholder); el valor empieza vacío
  const guide = text.replace(/\n/g, ' ').trim();
  input.value = '';
  input.className = 'proto-field';
  input.setAttribute(MARK, 'input');
  input.setAttribute(
    'placeholder',
    asPassword ? '--------' : guide || 'Escribe aquí',
  );
  if (asMultiline) {
    (input as HTMLTextAreaElement).rows = 3;
  }
  input.style.cssText = [
    'display:block',
    'width:100%',
    'min-width:0',
    'max-width:100%',
    'height:auto',
    asMultiline ? 'min-height:3.5em' : 'min-height:1.25em',
    'border:none',
    'outline:none',
    'box-shadow:none',
    'background:transparent',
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

  // Keep layout: replace text content
  el.textContent = '';
  el.style.minWidth = '0';
  if (!el.closest('[data-proto-qty]')) {
    el.style.flex = el.style.flex || '1 1 0%';
  }
  el.appendChild(input);
  el.style.cursor = 'text';
  el.setAttribute(MARK, 'field');
  el.addEventListener('click', (e) => e.stopPropagation());

  // Anillo de foco en la caja visible (inset/radius), no en el input interno
  let shell: HTMLElement | null = el;
  for (let i = 0; i < 5 && shell; i++) {
    const box = shell.style.boxShadow || '';
    const radius = shell.style.borderRadius || '';
    if (box.includes('inset') || Number.parseFloat(radius) >= 10) {
      shell.setAttribute('data-proto-field-shell', '1');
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
    if (el.getAttribute('data-figma-id') === '585:2376') return 'Mostrar contraseña';
    if (el.querySelector('svg') && /eye|ojo/i.test(el.innerHTML)) return 'Mostrar contraseña';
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
  if (h > 0 && (h < 34 || h > 72)) return false;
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

/**
 * Estadísticas (móvil): chips «Und vendidas / Ventas netas / Utilidades»
 * son pestañas fijas (nunca campos de texto).
 */
function mountStatsMetricTabs(root: HTMLElement) {
  const hasPlatosChip = !!root.querySelector(
    '[data-figma-id="738:9004"], [data-figma-id="738:9004~2"]',
  );

  const labelForId = (id: string): string => {
    const base = id.replace(/~.*/, '');
    if (base === '738:9000') return hasPlatosChip ? 'Und vendidas' : 'Ventas';
    if (base === '738:9002') return hasPlatosChip ? 'Ventas netas' : 'Utilidades brutas';
    if (base === '738:9004') return 'Utilidades';
    return 'Utilidades';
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

  const applySelected = (active: HTMLElement) => {
    shells.forEach((shell) => {
      const on = shell === active;
      shell.style.background = on ? '#eff1f5' : '#ffffff';
      shell.style.boxShadow = on
        ? 'inset 0 0 0 1px #2457c5'
        : 'inset 0 0 0 1px #93afeb';
      const labelEl =
        shell.querySelector<HTMLElement>('span') ||
        (shell.firstElementChild instanceof HTMLElement ? shell.firstElementChild : null);
      if (labelEl) {
        labelEl.style.color = on ? '#2457c5' : '#111827';
        labelEl.style.fontWeight = on ? '800' : '600';
      }
      shell.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  };

  shells.forEach((shell) => {
    const id = shell.getAttribute('data-figma-id') || '';
    const known = labelForId(id);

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
    shell.setAttribute('role', 'button');
    shell.tabIndex = 0;
    shell.style.cursor = 'pointer';
    markPressable(shell);
    shell.setAttribute('data-proto-inert', '1');
    shell.removeAttribute('data-proto-action');

    shell.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      applySelected(shell);
    };
  });

  applySelected(shells[0]);
}

/** Asegura que inputs convertidos reciban toques (ancestros con pe:none por padding). */
function unlockFormFieldHits(root: HTMLElement) {
  // Inputs fantasma (0×0) bloquean re-conversión del shell de contraseña
  root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input.proto-field, textarea.proto-field').forEach((input) => {
    const r = input.getBoundingClientRect();
    if (r.width >= 24 && r.height >= 12) return;
    const field =
      (input.closest(`[${MARK}="field"]`) as HTMLElement | null) ||
      (input.parentElement as HTMLElement | null);
    const shell =
      (input.closest('[data-proto-field-shell]') as HTMLElement | null) ||
      (field?.closest('div') as HTMLElement | null);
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

  root.querySelectorAll<HTMLElement>(`[${MARK}="field"], [${MARK}="input"], input.proto-field, textarea.proto-field`).forEach((el) => {
    el.style.setProperty('pointer-events', 'auto', 'important');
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

/** Convierte placeholders dentro de shells de input en <input> reales. */
function enhanceFormFields(root: HTMLElement, screenId: string) {
  // Pantallas con <input> React: no convertir spans (evita caret en labels / *)
  if (isNativeInputScreen(screenId)) return;

  root.querySelectorAll<HTMLElement>('div').forEach((shell) => {
    if (!looksLikeInputShell(shell)) return;
    if (shell.closest('[data-proto-status-bar], [data-proto-qty]')) return;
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
      const t = (s.textContent || '').trim();
      return !!t && t.length <= 120;
    }) as HTMLElement[];

    for (const span of spans) {
      const t = (span.textContent || '').trim();
      // Nunca convertir el stepper − / 1 / + en inputs
      if (isQtyStepperToken(t)) continue;
      if (t === '*' || t === '∗') continue;
      if (isButtonish(t)) continue;
      if (resolveNav(screenId, t)) continue;
      // Chips de métrica en Estadísticas: tabs, no inputs
      if (STATS_METRIC_LABELS.has(normalizeLabel(t))) continue;
      if (shell.getAttribute('data-proto-metric-tab') === '1') continue;
      if (looksLikeMetricChipShell(shell)) continue;
      // Solo placeholders / campos de formulario reales
      if (!isEditableLabel(t, screenId)) continue;
      makeEditable(span, {
        password: /^\*{3,}$/.test(t) || /^-+$/.test(t),
        multiline: t.length > 55 || /ind[ií]canos|detalle/i.test(t),
      });
    }
  });

  unlockFormFieldHits(root);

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

/** Encuentra la barra Inicio / Buscar / Carrito / Mi cuenta. */
function findClientTabBar(root: HTMLElement): HTMLElement | null {
  // Incluye barras fijas fuera de [data-proto-scroll] (p. ej. Mi cuenta Figma)
  const byId = root.querySelector<HTMLElement>(
    '[data-figma-id="505:1853"], [data-figma-id="342:2208"], [data-figma-id="823:3706"], [data-figma-id="822:3630"], [data-proto-fixed-tabbar]:not([data-proto-tabbar-clone]):not([data-proto-injected-tabbar])',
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

/** Localiza la barra naranja «Tu carrito…» de menús de categoría. */
function findCategoryCartBar(root: HTMLElement): HTMLElement | null {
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
      const hasCoral = !!node.querySelector(
        '[style*="ed6047"], [style*="#b83d2c"], [style*="237, 96, 71"]',
      );
      const bg = (node.style.background || '').toLowerCase();
      const isCoralSelf =
        bg.includes('#b83d2c') ||
        bg.includes('237, 96, 71') ||
        bg.includes('ed6047');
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
          parent.querySelector('[style*="ed6047"], [style*="#b83d2c"]')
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

/** Contenedor visual del frame (puede ser el root o `.phone-frame` dentro del shell). */
function phoneHost(root: HTMLElement): HTMLElement {
  return root.querySelector<HTMLElement>('.phone-frame') || root;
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
    // (p. ej. Mi cuenta tras venir del menú).
    host.querySelectorAll(':scope > [data-proto-cart-clone]').forEach((el) => el.remove());
    return;
  }

  const scroll = root.querySelector<HTMLElement>('[data-proto-scroll]');
  const barH = Math.max(
    bar.offsetHeight || Number.parseFloat(bar.style.height) || 0,
    90,
  );

  let clone = host.querySelector<HTMLElement>(':scope > [data-proto-cart-clone]');
  if (!clone) {
    clone = bar.cloneNode(true) as HTMLElement;
    clone.removeAttribute('data-proto-cart-source');
    clone.setAttribute('data-proto-cart-clone', '1');
    clone.setAttribute('data-proto-sticky-cart', '1');
    host.appendChild(clone);
  } else {
    clone.innerHTML = bar.innerHTML;
  }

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

  // Clic → carrito aunque el texto diga «N productos…»
  clone.setAttribute('data-proto-action', 'carrito');
  markPressable(clone);
  const coralBtn = Array.from(clone.querySelectorAll<HTMLElement>('div')).find((d) => {
    const bg = (d.style.background || '').toLowerCase();
    return bg.includes('#b83d2c') || bg.includes('237, 96, 71');
  });
  if (coralBtn) {
    coralBtn.setAttribute('data-proto-action', 'carrito');
    markPressable(coralBtn);
  }

  // Original en el flujo: colapsado (React lo sigue montando)
  bar.setAttribute('data-proto-cart-source', '1');
  bar.style.setProperty('visibility', 'hidden', 'important');
  bar.style.setProperty('pointer-events', 'none', 'important');
  bar.style.setProperty('height', '0', 'important');
  bar.style.setProperty('min-height', '0', 'important');
  bar.style.setProperty('overflow', 'hidden', 'important');
  bar.style.setProperty('padding', '0', 'important');
  bar.style.setProperty('margin', '0', 'important');
  bar.style.setProperty('border', 'none', 'important');
  bar.style.setProperty('box-shadow', 'none', 'important');

  if (scroll) {
    const tabPad = host.querySelector('[data-proto-tabbar-clone]') ? 79 : 0;
    scroll.style.paddingBottom = `${barH + tabPad + 8}px`;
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

/** Quita «Buscar» de barras Figma y centra Inicio · Carrito · Mi cuenta. */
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

  // Redistribuir tabs visibles (3 ítems: Inicio · Carrito · Mi cuenta)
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

/**
 * Quita minHeight de artboard Figma y el home-indicator de mockup
 * (espacio muerto bajo el último contenido real).
 */
function tightenArtboardBottom(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('div').forEach((el) => {
    if (el.closest('[data-proto-live-ui], [data-proto-cart-clone], [data-proto-tabbar-clone]')) {
      return;
    }
    const mh = Number.parseFloat(el.style.minHeight || '');
    if (!Number.isNaN(mh) && mh >= 780) {
      el.style.minHeight = '0';
    }
  });

  // Píldora negra centrada (home indicator iOS del export)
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
    if (
      w >= 100 &&
      w <= 180 &&
      h >= 3 &&
      h <= 8 &&
      (bg.includes('#1a1a1a') || bg.includes('#000') || bg === 'black') &&
      /9999|999px|full/i.test(radius)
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

  // Reparar falsos positivos (campo contraseña marcado como status bar)
  scope.querySelectorAll<HTMLElement>('[data-proto-status-bar="1"]').forEach((el) => {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const looksForm =
      /^\*{3,}$/.test(text) ||
      (el.style.boxShadow || '').includes('inset') ||
      !!el.querySelector('input, textarea, [data-proto="field"]') ||
      /contrase|password|correo@/i.test(text);
    if (!looksForm) return;
    el.removeAttribute('data-proto-status-bar');
    el.removeAttribute('aria-hidden');
    el.style.removeProperty('display');
    el.style.removeProperty('height');
    el.style.removeProperty('max-height');
    el.style.removeProperty('overflow');
    el.style.removeProperty('pointer-events');
    el.style.removeProperty('visibility');
  });

  const hideBar = (node: HTMLElement) => {
    if (node.getAttribute('data-proto-status-bar') === '1') return;
    // Nunca ocultar campos de formulario (p. ej. contraseña con candado + ojo)
    if (
      node.closest('[data-proto-field-shell], [data-proto="field"], [data-proto-live-ui="login-extras"]') ||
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

  // Ojo de contraseña (login / registro)
  markInertPressable(root.querySelector<HTMLElement>('[data-figma-id="585:2376"]'));
  root.querySelectorAll<HTMLElement>('[data-figma-id]').forEach((el) => {
    if (el.querySelector('svg') && /eye|ojo/i.test(el.getAttribute('aria-label') || '')) {
      markInertPressable(el);
    }
  });
  // Contenedores 44×44 con ClientEyeIcon (sin figma-id propio en registro)
  root.querySelectorAll<HTMLElement>('div').forEach((el) => {
    const w = el.offsetWidth || Number.parseFloat(el.style.width) || 0;
    const h = el.offsetHeight || Number.parseFloat(el.style.height) || 0;
    if (w !== 44 || h !== 44) return;
    if (!el.querySelector('svg')) return;
    // Solo si está al lado de un campo password-like
    const shell = el.parentElement;
    if (!shell) return;
    if (!shell.querySelector(`[${MARK}="field"], input[type="password"], .proto-field`)) return;
    markInertPressable(el);
  });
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
]);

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

/**
 * Capas fantasma del export Figma (imágenes/+ sin tarjeta cableada) se pintan
 * encima de los platos y se comen el toque. Las desactivamos y subimos las cards.
 */
function unlockMenuProductHits(root: HTMLElement) {
  const cards = Array.from(
    root.querySelectorAll<HTMLElement>('[data-proto-product][data-proto-action="open-product"]'),
  );
  if (!cards.length) return;

  const cardSet = new Set(cards);
  const overlaps = (a: DOMRect, b: DOMRect) =>
    !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);

  cards.forEach((card) => {
    card.style.setProperty('z-index', '6', 'important');
    card.style.setProperty('pointer-events', 'auto', 'important');
    card.querySelectorAll<HTMLElement>('*').forEach((child) => {
      if (child.style.pointerEvents === 'none') {
        child.style.pointerEvents = 'auto';
      }
    });
  });

  const cardRects = cards.map((c) => ({ el: c, r: c.getBoundingClientRect() }));

  root.querySelectorAll<HTMLElement>('[data-figma-id]').forEach((el) => {
    if (cardSet.has(el) || el.closest('[data-proto-product]')) return;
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

    el.style.setProperty('pointer-events', 'none', 'important');
    el.setAttribute('data-proto-hit-bypass', '1');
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
    .replace(/#b83d2c|#f06449|#b83d2c/gi, ADMIN_BRAND)
    .replace(/rgb\(\s*237\s*,\s*96\s*,\s*71\s*\)/gi, 'rgb(36, 87, 197)')
    .replace(/rgba\(\s*237\s*,\s*96\s*,\s*71/gi, 'rgba(36, 87, 197')
    .replace(/rgb\(\s*231\s*,\s*83\s*,\s*56\s*\)/gi, 'rgb(36, 87, 197)')
    .replace(/rgba\(\s*231\s*,\s*83\s*,\s*56/gi, 'rgba(36, 87, 197')
    // Borde suave de inputs Figma (melocotón → azul claro)
    .replace(/#e0bfb9/gi, '#c5d4f0')
    .replace(/rgb\(\s*224\s*,\s*191\s*,\s*185\s*\)/gi, 'rgb(197, 212, 240)');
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

  const wrap = document.createElement('div');
  wrap.setAttribute('data-proto-live-ui', 'login-extras');
  wrap.style.cssText =
    'display:flex;flex-direction:column;gap:8px;margin:6px 0 0;padding:0 4px;align-self:stretch;flex-shrink:0';

  const guestBtn = document.createElement('button');
  guestBtn.type = 'button';
  guestBtn.setAttribute('data-proto-action', 'continuar sin cuenta');
  guestBtn.textContent = 'Continuar sin cuenta';
  guestBtn.style.cssText =
    'border:0;background:transparent;color:#b83d2c;font:700 13px/1.3 Manrope,system-ui,sans-serif;cursor:pointer;padding:6px 0';

  wrap.appendChild(guestBtn);

  host.insertBefore(wrap, formBlock.nextSibling);
  return () => wrap.remove();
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

/**
 * Pantallas «Elige cómo pagar»: cablea cada tarjeta de método con data-proto-action
 * explícito (Nequi / Bre-B / Tarjeta / Efectivo) para que el clic cambie de pantalla.
 */
function wirePaymentMethodCards(root: HTMLElement) {
  const methodByTitle: Record<string, string> = {
    nequi: 'nequi',
    'bre-b': 'bre-b',
    breb: 'bre-b',
    tarjeta: 'tarjeta',
    efectivo: 'efectivo',
  };

  const markCard = (card: HTMLElement, method: string) => {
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
  const candidates = root.querySelectorAll<HTMLElement>('div, span, p, button, a, label');

  // Tab bar Inicio / Buscar / Carrito / Mi cuenta → fija al scrollear
  pinClientTabBar(root, screenId);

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
  tightenArtboardBottom(root);

  // Mediciones de layout (offsetWidth) fuera del primer paint → menos reflow forzado
  const layoutWork = () => {
    pinCategoryCartBar(root);
    equalizeSegmentTabs(root);
    relaxFixedOptionCards(root);
  };
  let layoutRaf = 0;
  let layoutIdle = 0;
  if (typeof window.requestIdleCallback === 'function') {
    layoutIdle = window.requestIdleCallback(layoutWork, { timeout: 200 });
  } else {
    layoutRaf = window.requestAnimationFrame(layoutWork);
  }

  // Contenido con padding-top bajo header absolute: el padding capturaba el clic de la flecha
  root.querySelectorAll<HTMLElement>('[data-proto-scroll] div').forEach((el) => {
    const pt = Number.parseFloat(el.style.paddingTop || '');
    if (Number.isNaN(pt) || pt < 60 || pt > 140) return;
    if (el.style.position === 'absolute' || el.style.position === 'fixed') return;
    el.style.pointerEvents = 'none';
    Array.from(el.children).forEach((child) => {
      (child as HTMLElement).style.pointerEvents = 'auto';
    });
  });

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
  if (!isLiveProductUi) {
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

      // − / + / cantidad: hit local (lockQtySteppers cablea −/+)
      if (norm === '+' || norm === '-' || norm === '−' || /^\d+$/.test(norm)) {
        if (el.closest('[data-proto-qty]')) return;
        markInertPressable(el);
        return;
      }

      // Títulos de plato en menú: no expandir a nav de categoría (rompe el clic)
      if (MENU_PRODUCT_SCREENS.has(screenId) && resolveProduct(text)) {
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

      if (isEditableLabel(text, screenId) && childElements.length <= 1) {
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

  if (!isLiveProductUi) {
    enhanceFormFields(root, screenId);
    mountStatsMetricTabs(root);
    lockQtySteppers(root);
    activateInertAndDeadControls(root);
    flattenNestedPressables(root);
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

    // Al confirmar pedido, congelar el carrito para el resumen
    if (typeof next === 'string' && next.startsWith('pedido-')) {
      if (getCart().items.length === 0) {
        showAuthToast(MSG.anadePlato);
        return;
      }
      commitOrder();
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

    // Controles inertes / muertos: absorben clic (después de platos / atrás)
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
      isClientApp &&
      (actionNorm.includes('cerrar sesion') ||
        (screenId === 'mi-cuenta' && dest === 'login' && actionNorm.includes('cerrar')))
    ) {
      e.preventDefault();
      e.stopPropagation();
      performLogout();
      navigate('whopper-inicio');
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
    },
  ];

  // Backgrounds Figma: solo viewport + caché en memoria al reentrar
  cleanups.push(mountLazyFigmaBackgrounds(root));

  /**
   * Suspense/lazy: el DOM Figma llega tarde. Reaplicar status bar / home-indicator
   * / tab bar y (en carrito) montar lista viva cuando ya exista «Platos seleccionados».
   */
  {
    let chromeTimer = 0;
    const syncLateChrome = () => {
      hideStatusBars(root);
      tightenArtboardBottom(root);
      pinClientTabBar(root, screenId);
      // Campos login/registro llegan tarde por Suspense
      if (!isLiveProductUi) {
        enhanceFormFields(root, screenId);
      }
      syncHeaderCartBadge(root);
      syncMenuCartBars(root);
      wireInicioShortcuts();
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
      chromeTimer = window.setTimeout(syncLateChrome, 0);
    };
    const scrollEl =
      root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
    const chromeMo = new MutationObserver(scheduleChrome);
    chromeMo.observe(scrollEl, { childList: true, subtree: true });
    const chromeRetries = [0, 50, 150, 400, 900].map((ms) =>
      window.setTimeout(syncLateChrome, ms),
    );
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

  // App admin móvil: mismo login/registro Figma, paleta azul del panel
  if (
    isAdminApp &&
    (screenId === 'login' ||
      screenId === 'registro' ||
      screenId === 'recuperar-contrasena' ||
      screenId === 'sms-telefono' ||
      screenId === 'correo-cambiar')
  ) {
    const paintAdmin = () => tintAdminClientBrand(root);
    paintAdmin();
    const raf = window.requestAnimationFrame(paintAdmin);
    const t1 = window.setTimeout(paintAdmin, 50);
    const t2 = window.setTimeout(paintAdmin, 200);
    cleanups.push(() => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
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
      wirePaymentMethodCards(root);
      if (unmountPayHeader) return;
      // Lazy: esperar a que existan textos del resumen / métodos
      if (!root.querySelector('span')) return;
      unmountPayHeader = mountPaymentHeader(root);
    };
    tryMountPay();
    // Re-cablear tras layout (íconos / radios del export) + lazy paint
    const payTimers = [0, 80, 250, 600, 1200].map((ms) =>
      window.setTimeout(() => {
        wirePaymentMethodCards(root);
        tryMountPay();
      }, ms),
    );
    cleanups.push(() => {
      payTimers.forEach((id) => window.clearTimeout(id));
      unmountPayHeader?.();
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
    // Si llegan directo (hash), usa carrito vivo; si vinieron de pagar, ya hay snapshot
    cleanups.push(mountOrderSummary(root));
    // La guía (tour) solo muestra la UI: no debe enviar pedidos sola.
    const guideTour =
      typeof document !== 'undefined' &&
      document.documentElement.hasAttribute('data-wk-guide-tour');
    if (!guideTour) {
      void submitCartOrder({
        metodoPago: mapPagoScreenToMetodo(screenId),
      });
    }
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
