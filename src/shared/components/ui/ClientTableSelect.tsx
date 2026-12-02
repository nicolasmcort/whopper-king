import { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  getCart,
  getTableNumber,
  getTablePlateCode,
  hasTableAssigned,
  payScreenForCart,
  plateCodeForTable,
  setTableFromPlateCode,
  subscribeCart,
} from '@/features/cart/state/store';
import { showAuthToast } from '@/shared/auth/uiToast';
import { mountQrCamera } from '@/shared/components/ui/ClientQrCamera';
import { MSG } from '@/shared/ui/userMessages';

const INK = '#29241f';
const MUTED = '#635a52';
const ERR = '#a50d0d';
const BRAND = '#b83d2c';
const DEMO_CODE = plateCodeForTable(1);

function hideEl(el: HTMLElement | null) {
  if (!el) return;
  el.style.setProperty('display', 'none', 'important');
  el.style.setProperty('visibility', 'hidden', 'important');
  el.style.setProperty('pointer-events', 'none', 'important');
  el.setAttribute('aria-hidden', 'true');
}

function PlateCodePanel({
  onResolved,
  forcedError = '',
  seedCode = '',
}: {
  onResolved: (table: number) => void;
  forcedError?: string;
  seedCode?: string;
}) {
  const plate = useSyncExternalStore(
    subscribeCart,
    getTablePlateCode,
    getTablePlateCode,
  );
  const [code, setCode] = useState(seedCode || plate || '');
  const [error, setError] = useState('');

  useEffect(() => {
    if (forcedError) setError(forcedError);
  }, [forcedError]);

  useEffect(() => {
    if (seedCode) setCode(seedCode);
  }, [seedCode]);

  const tryApply = (raw: string) => {
    const ok = setTableFromPlateCode(raw);
    if (!ok) {
      setError('Código no válido. Revisa el texto junto al QR.');
      return false;
    }
    setError('');
    setCode(getTablePlateCode());
    onResolved(getTableNumber());
    return true;
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span
        style={{
          fontFamily: "'Inter', system-ui, sans-serif",
          fontSize: 16,
          fontWeight: 600,
          color: INK,
        }}
      >
        Código de la placa
      </span>
      <div
        data-proto-field-shell="1"
        style={{
          background: '#fff',
          boxShadow: `inset 0 0 0 1.5px ${error ? ERR : BRAND}`,
          borderRadius: 14,
          padding: '12px 14px',
          minHeight: 48,
          boxSizing: 'border-box',
        }}
      >
        <input
          className="proto-field"
          value={code}
          autoComplete="off"
          spellCheck={false}
          placeholder={`Ej. ${DEMO_CODE}`}
          aria-label="Código de la placa junto al QR"
          onChange={(e) => {
            const next = e.target.value.toUpperCase();
            setCode(next);
            setError('');
            if (setTableFromPlateCode(next)) {
              setError('');
              onResolved(getTableNumber());
            }
          }}
          onBlur={() => {
            if (code.trim()) tryApply(code);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              tryApply(code);
            }
          }}
          style={{
            width: '100%',
            border: 'none',
            outline: 'none',
            boxShadow: 'none',
            background: 'transparent',
            fontFamily: "'Manrope', system-ui, sans-serif",
            fontSize: 16,
            fontWeight: 800,
            letterSpacing: '0.04em',
            color: INK,
            textTransform: 'uppercase',
            padding: 0,
            margin: 0,
          }}
        />
      </div>
      <span
        style={{
          fontFamily: "'Inter', system-ui, sans-serif",
          fontSize: 16,
          color: MUTED,
          lineHeight: 1.35,
        }}
      >
        Está impreso junto al QR en el centro de tu mesa.
      </span>
      {error ? (
        <span
          style={{
            fontFamily: "'Inter', system-ui, sans-serif",
            fontSize: 16,
            fontWeight: 600,
            color: ERR,
          }}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

function patchContinueLabel(root: HTMLElement, table: number) {
  const label = table >= 1 ? `Continuar con la mesa ${table}` : 'Continuar';
  root.querySelectorAll('span').forEach((el) => {
    if (el.childElementCount > 0) return;
    const t = (el.textContent || '').trim();
    if (/^Continuar con la mesa/i.test(t) || /^Continuar$/i.test(t)) {
      el.textContent = label;
    }
  });
  const cta = Array.from(root.querySelectorAll('span')).find((el) => {
    const t = (el.textContent || '').trim();
    return /^Continuar con la mesa/i.test(t) || /^Continuar$/i.test(t);
  });
  if (cta) {
    const btn =
      (cta.closest('[data-figma-id="646:2402"]') as HTMLElement | null) ||
      cta.parentElement;
    if (btn) {
      btn.setAttribute('data-proto-action', 'continuar');
      btn.style.cursor = 'pointer';
    }
  }
}

const mountedAttr = 'data-proto-table-select-mounted';
const panelAttr = 'data-proto-table-select';

/**
 * Escaneo QR móvil: siempre muestra el campo de código de placa
 * (no el «número de mesa» del export Figma).
 */
export function mountTableSelect(
  root: HTMLElement,
  navigate?: (id: string) => void,
): () => void {
  const sheet = root.querySelector(
    '[data-figma-id="646:2378"]',
  ) as HTMLElement | null;
  const toggleRow = root.querySelector(
    '[data-figma-id="646:2396"]',
  ) as HTMLElement | null;
  const labelRow = root.querySelector(
    '[data-figma-id="646:2380"]',
  ) as HTMLElement | null;
  const field = root.querySelector(
    '[data-figma-id="646:2383"]',
  ) as HTMLElement | null;
  const hintRow = root.querySelector(
    '[data-figma-id="646:2391"]',
  ) as HTMLElement | null;
  const cta = root.querySelector(
    '[data-figma-id="646:2402"]',
  ) as HTMLElement | null;
  const help = root.querySelector(
    '[data-figma-id="646:2405"]',
  ) as HTMLElement | null;
  const helpText = root.querySelector(
    '[data-figma-id="646:2407"]',
  ) as HTMLElement | null;
  const homeBar = root.querySelector(
    '[data-figma-id="646:2394"]',
  ) as HTMLElement | null;
  // Flecha residual del export (campo mesa / ícono suelto)
  const fieldArrow = root.querySelector(
    '[data-figma-id="646:2384"]',
  ) as HTMLElement | null;

  if (!sheet || !field) {
    patchContinueLabel(root, hasTableAssigned() ? getTableNumber() : 0);
    return () => {};
  }

  if (sheet.getAttribute(mountedAttr) === '1') return () => {};
  sheet.setAttribute(mountedAttr, '1');

  sheet.style.top = 'auto';
  sheet.style.bottom = '0';
  sheet.style.height = '320px';
  sheet.style.overflow = 'hidden';

  // Ocultar UI Figma de campo/toggle; el panel React la sustituye
  [toggleRow, labelRow, field, hintRow, homeBar, fieldArrow].forEach(hideEl);

  if (helpText) {
    helpText.style.color = BRAND;
    helpText.style.fontWeight = '600';
  }

  const panelHost = document.createElement('div');
  panelHost.setAttribute(panelAttr, 'panel');
  panelHost.style.cssText = [
    'display:block',
    'position:absolute',
    'left:20px',
    'right:20px',
    'top:20px',
    'z-index:6',
    'background:#fffcf8',
  ].join(';');
  sheet.appendChild(panelHost);

  if (cta) {
    cta.style.top = '210px';
    cta.style.zIndex = '5';
    cta.setAttribute('data-proto-action', 'continuar');
    cta.style.cursor = 'pointer';
  }
  if (help) {
    help.style.top = '274px';
    help.style.height = '36px';
    help.style.padding = '6px 0 0';
    help.style.zIndex = '3';
  }

  let forcedError = '';
  let seedCode = '';
  const reactRoot: Root = createRoot(panelHost);
  const currentTable = () => (hasTableAssigned() ? getTableNumber() : 0);

  const goPay = () => {
    if (getCart().items.length === 0) {
      showAuthToast(MSG.anadePlato);
      return;
    }
    navigate?.(payScreenForCart('nequi'));
  };

  const render = () => {
    // Re-ocultar por si enhanceDom reescribe estilos del export
    [toggleRow, labelRow, field, hintRow, homeBar, fieldArrow].forEach(hideEl);
    reactRoot.render(
      <PlateCodePanel
        forcedError={forcedError}
        seedCode={seedCode}
        onResolved={() => {
          forcedError = '';
          seedCode = '';
          patchContinueLabel(root, currentTable());
        }}
      />,
    );
    patchContinueLabel(root, currentTable());
  };

  // Cámara: al leer un QR válido, avanza sola a pago
  const unmountCamera = mountQrCamera(root, (code) => {
    seedCode = code;
    forcedError = '';
    patchContinueLabel(root, currentTable());
    render();
    if (getCart().items.length === 0) {
      showAuthToast(MSG.anadePlato);
      return;
    }
    window.setTimeout(() => goPay(), 350);
  });

  render();
  const unsub = subscribeCart(render);
  const keepHidden = window.setInterval(() => {
    [toggleRow, labelRow, field, hintRow, homeBar, fieldArrow].forEach(hideEl);
  }, 400);

  const backWrap = root.querySelector(
    '[data-figma-id="646:2373"]',
  ) as HTMLElement | null;
  if (backWrap) {
    backWrap.setAttribute('data-proto-action', 'volver');
    backWrap.style.cursor = 'pointer';
  }

  const onContinue = (e: Event) => {
    const t = e.target as HTMLElement | null;
    if (
      !t?.closest('[data-figma-id="646:2402"], [data-proto-action="continuar"]')
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const input = panelHost.querySelector('input');
    const raw = (input?.value || '').trim();
    if (raw) {
      if (!setTableFromPlateCode(raw)) {
        forcedError = 'Código no válido. Revisa el texto junto al QR.';
        render();
        input?.focus();
        return;
      }
      forcedError = '';
      patchContinueLabel(root, currentTable());
      goPay();
      return;
    }

    if (!hasTableAssigned()) {
      forcedError = 'Ingresa el código de la placa junto al QR.';
      seedCode = '';
      render();
      queueMicrotask(() => panelHost.querySelector('input')?.focus());
      return;
    }

    goPay();
  };
  root.addEventListener('click', onContinue, true);

  return () => {
    window.clearInterval(keepHidden);
    root.removeEventListener('click', onContinue, true);
    unsub();
    unmountCamera();
    reactRoot.unmount();
    panelHost.remove();
    sheet.removeAttribute(mountedAttr);
    [toggleRow, labelRow, field, hintRow, homeBar, fieldArrow].forEach((el) => {
      if (!el) return;
      el.style.removeProperty('display');
      el.style.removeProperty('visibility');
      el.style.removeProperty('pointer-events');
      el.removeAttribute('aria-hidden');
    });
  };
}
