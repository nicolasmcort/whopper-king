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
  onContinue,
  forcedError = '',
  seedCode = '',
  continueLabel = 'Continuar',
}: {
  onResolved: (table: number) => void;
  onContinue: (code: string) => void;
  forcedError?: string;
  seedCode?: string;
  continueLabel?: string;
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
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        width: '100%',
      }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span
        style={{
          fontFamily: "'Inter', system-ui, sans-serif",
          fontSize: 15,
          fontWeight: 600,
          lineHeight: 1.2,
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
          padding: '10px 14px',
          height: 48,
          minHeight: 48,
          maxHeight: 48,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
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
              onContinue(code);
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
            lineHeight: 1.2,
            color: INK,
            textTransform: 'uppercase',
            padding: 0,
            margin: 0,
            height: 24,
          }}
        />
      </div>
      <span
        style={{
          fontFamily: "'Inter', system-ui, sans-serif",
          fontSize: 13,
          color: MUTED,
          lineHeight: 1.3,
          whiteSpace: 'normal',
          display: 'block',
          width: '100%',
        }}
      >
        Está impreso junto al QR en el centro de tu mesa (WK-01…WK-16).
      </span>
      {error ? (
        <span
          style={{
            fontFamily: "'Inter', system-ui, sans-serif",
            fontSize: 14,
            fontWeight: 600,
            color: ERR,
            lineHeight: 1.3,
          }}
        >
          {error}
        </span>
      ) : null}
      <button
        type="button"
        data-proto-action="continuar"
        onClick={() => onContinue(code)}
        style={{
          marginTop: 4,
          width: '100%',
          height: 48,
          minHeight: 48,
          maxHeight: 48,
          boxSizing: 'border-box',
          flexShrink: 0,
          border: 'none',
          borderRadius: 16,
          background: BRAND,
          color: '#fff',
          fontFamily: "'Inter', system-ui, sans-serif",
          fontSize: 16,
          fontWeight: 700,
          lineHeight: 1,
          cursor: 'pointer',
          boxShadow:
            '0px 2px 4px -2px rgba(237, 96, 71, 0.2), 0px 4px 6px -1px rgba(237, 96, 71, 0.2)',
        }}
      >
        {continueLabel}
      </button>
      <button
        type="button"
        style={{
          marginTop: 0,
          border: 'none',
          background: 'transparent',
          padding: '2px 0 0',
          color: BRAND,
          fontFamily: "'Inter', system-ui, sans-serif",
          fontSize: 14,
          fontWeight: 600,
          lineHeight: 1.3,
          textAlign: 'center',
          cursor: 'pointer',
        }}
      >
        ¿Necesitas ayuda? Llama al mesero.
      </button>
    </div>
  );
}

const mountedAttr = 'data-proto-table-select-mounted';
const panelAttr = 'data-proto-table-select';
const QR_SHEET_H_FALLBACK = 220;

/**
 * El export Figma asume artboard 884px. Reanclar stage/sheet al viewport
 * y dejar el sheet con altura por contenido (sin hueco muerto).
 */
function layoutEscaneoQr(root: HTMLElement, sheetH?: number) {
  const artboard = root.querySelector(
    '[data-figma-id="646:2336"]',
  ) as HTMLElement | null;
  const stage = root.querySelector(
    '[data-figma-id="646:2338"]',
  ) as HTMLElement | null;
  const sheet = root.querySelector(
    '[data-figma-id="646:2378"]',
  ) as HTMLElement | null;
  const header = root.querySelector(
    '[data-figma-id="646:2372"]',
  ) as HTMLElement | null;
  const title = root.querySelector(
    '[data-figma-id="646:2339"]',
  ) as HTMLElement | null;
  const tip = root.querySelector(
    '[data-figma-id="646:2341"]',
  ) as HTMLElement | null;
  const frameBox = root.querySelector(
    '[data-figma-id="646:2344"]',
  ) as HTMLElement | null;
  const frame = root.querySelector(
    '[data-figma-id="646:2345"]',
  ) as HTMLElement | null;
  const viewfinder = root.querySelector(
    '[data-figma-id="646:2350"]',
  ) as HTMLElement | null;

  if (!artboard || !stage || !sheet) return;

  artboard.style.setProperty('height', '100%', 'important');
  artboard.style.setProperty('min-height', '100%', 'important');
  artboard.style.setProperty('width', '100%', 'important');
  artboard.style.setProperty('max-width', '100%', 'important');
  artboard.style.setProperty('overflow', 'hidden', 'important');
  artboard.style.position = 'relative';

  sheet.style.setProperty('top', 'auto', 'important');
  sheet.style.setProperty('bottom', '0', 'important');
  sheet.style.setProperty('left', '0', 'important');
  sheet.style.setProperty('right', '0', 'important');
  sheet.style.setProperty('height', 'auto', 'important');
  sheet.style.setProperty('overflow', 'hidden', 'important');
  sheet.style.setProperty('display', 'flex', 'important');
  sheet.style.setProperty('flex-direction', 'column', 'important');
  sheet.style.setProperty('box-sizing', 'border-box', 'important');
  sheet.style.setProperty('padding', '14px 20px 12px', 'important');
  sheet.style.gap = '0';
  sheet.style.zIndex = '4';

  const measured =
    sheetH ??
    Math.max(
      QR_SHEET_H_FALLBACK,
      Math.round(sheet.getBoundingClientRect().height) || 0,
    );

  stage.style.setProperty('top', '0', 'important');
  stage.style.setProperty('left', '0', 'important');
  stage.style.setProperty('right', '0', 'important');
  stage.style.setProperty('bottom', `${measured}px`, 'important');
  stage.style.setProperty('height', 'auto', 'important');
  stage.style.zIndex = '1';

  if (header) {
    header.style.zIndex = '6';
    // Flecha más a la izquierda, sin solaparse con el título centrado
    header.style.setProperty('padding', '8px 16px 4px 12px', 'important');
    header.style.setProperty('top', '28px', 'important');
  }

  if (title) {
    // Bajo la fila de la flecha para que no queden pegados
    title.style.setProperty('top', '96px', 'important');
    title.style.setProperty('left', '50%', 'important');
    title.style.setProperty('right', 'auto', 'important');
    title.style.setProperty('transform', 'translateX(-50%)', 'important');
    title.style.setProperty('width', 'min(260px, calc(100% - 96px))', 'important');
    title.style.zIndex = '3';
  }

  if (tip) {
    tip.style.setProperty('left', '50%', 'important');
    tip.style.setProperty('top', 'auto', 'important');
    tip.style.setProperty('bottom', '14px', 'important');
    tip.style.setProperty('transform', 'translateX(-50%)', 'important');
    tip.style.setProperty('width', 'min(300px, calc(100% - 40px))', 'important');
    tip.style.setProperty('height', 'auto', 'important');
    tip.style.zIndex = '3';
    tip.querySelectorAll('span').forEach((s) => {
      const el = s as HTMLElement;
      el.style.whiteSpace = 'normal';
      el.style.textAlign = 'center';
    });
  }

  const stageH = Math.max(
    160,
    stage.clientHeight || artboard.clientHeight - measured,
  );
  const side = Math.min(200, Math.max(132, stageH - 150));
  if (frameBox) {
    frameBox.style.setProperty('left', '50%', 'important');
    frameBox.style.setProperty('top', '52%', 'important');
    frameBox.style.setProperty('transform', 'translate(-50%, -50%)', 'important');
    frameBox.style.setProperty('width', `${side}px`, 'important');
    frameBox.style.setProperty('height', `${side}px`, 'important');
    frameBox.style.padding = '0';
    frameBox.style.zIndex = '2';
    frameBox.style.pointerEvents = 'none';
  }
  if (frame) {
    frame.style.setProperty('width', `${side}px`, 'important');
    frame.style.setProperty('height', `${side}px`, 'important');
    frame.style.position = 'relative';
  }
  if (viewfinder) {
    viewfinder.style.setProperty('width', `${Math.max(80, side - 22)}px`, 'important');
    viewfinder.style.setProperty('height', `${Math.max(80, side - 22)}px`, 'important');
  }
}

/**
 * Escaneo QR móvil: cámara + código de placa WK-01…WK-16
 * (payload Notion: ?mesa=WK-NN#/escaneo-qr).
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
  const homeBar = root.querySelector(
    '[data-figma-id="646:2394"]',
  ) as HTMLElement | null;
  const fieldArrow = root.querySelector(
    '[data-figma-id="646:2384"]',
  ) as HTMLElement | null;

  if (!sheet || !field) {
    return () => {};
  }

  if (sheet.getAttribute(mountedAttr) === '1') return () => {};
  sheet.setAttribute(mountedAttr, '1');

  const syncSheetLayout = () => {
    const h =
      Math.round(sheet.getBoundingClientRect().height) || QR_SHEET_H_FALLBACK;
    layoutEscaneoQr(root, h);
  };
  layoutEscaneoQr(root);
  const onResize = () => syncSheetLayout();
  window.addEventListener('resize', onResize);

  // Sustituir chrome Figma (campo / CTA / ayuda) por el panel React compacto
  const figmaChrome = [
    toggleRow,
    labelRow,
    field,
    hintRow,
    homeBar,
    fieldArrow,
    cta,
    help,
  ];
  figmaChrome.forEach(hideEl);

  const panelHost = document.createElement('div');
  panelHost.setAttribute(panelAttr, 'panel');
  panelHost.style.cssText = [
    'display:block',
    'position:relative',
    'width:100%',
    'flex:0 0 auto',
    'z-index:6',
    'background:#fffcf8',
  ].join(';');
  sheet.appendChild(panelHost);

  const layoutRaf = window.requestAnimationFrame(() => {
    syncSheetLayout();
    window.requestAnimationFrame(syncSheetLayout);
  });

  let forcedError = '';
  let seedCode = '';
  const reactRoot: Root = createRoot(panelHost);
  const currentTable = () => (hasTableAssigned() ? getTableNumber() : 0);
  const continueLabel = () =>
    currentTable() >= 1 ? `Continuar con la mesa ${currentTable()}` : 'Continuar';

  const goPay = () => {
    if (getCart().items.length === 0) {
      showAuthToast(MSG.anadePlato);
      return;
    }
    navigate?.(payScreenForCart('nequi'));
  };

  const handleContinue = (rawCode: string) => {
    const raw = rawCode.trim();
    if (raw) {
      if (!setTableFromPlateCode(raw)) {
        forcedError = 'Código no válido. Usa WK-01…WK-16 (impreso junto al QR).';
        render();
        panelHost.querySelector('input')?.focus();
        return;
      }
      forcedError = '';
      render();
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

  const render = () => {
    figmaChrome.forEach(hideEl);
    reactRoot.render(
      <PlateCodePanel
        forcedError={forcedError}
        seedCode={seedCode}
        continueLabel={continueLabel()}
        onResolved={() => {
          forcedError = '';
          seedCode = '';
          render();
          syncSheetLayout();
        }}
        onContinue={handleContinue}
      />,
    );
    syncSheetLayout();
  };

  // Cámara: al leer un QR válido (URL ?mesa=WK-NN o texto WK-NN), avanza a pago
  const unmountCamera = mountQrCamera(root, (code) => {
    seedCode = code;
    forcedError = '';
    render();
    if (getCart().items.length === 0) {
      showAuthToast(MSG.anadePlato);
      return;
    }
    window.setTimeout(() => goPay(), 350);
  });

  render();
  const unsub = subscribeCart(() => {
    render();
    syncSheetLayout();
  });
  const keepHidden = window.setInterval(() => {
    figmaChrome.forEach(hideEl);
  }, 400);

  const backWrap = root.querySelector(
    '[data-figma-id="646:2373"]',
  ) as HTMLElement | null;
  if (backWrap) {
    backWrap.setAttribute('data-proto-action', 'volver');
    backWrap.style.cursor = 'pointer';
  }

  return () => {
    window.cancelAnimationFrame(layoutRaf);
    window.removeEventListener('resize', onResize);
    window.clearInterval(keepHidden);
    unsub();
    unmountCamera();
    reactRoot.unmount();
    panelHost.remove();
    sheet.removeAttribute(mountedAttr);
    figmaChrome.forEach((el) => {
      if (!el) return;
      el.style.removeProperty('display');
      el.style.removeProperty('visibility');
      el.style.removeProperty('pointer-events');
      el.removeAttribute('aria-hidden');
    });
  };
}
