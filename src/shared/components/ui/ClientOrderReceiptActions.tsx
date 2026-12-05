import { showAuthToast } from '@/shared/auth/uiToast';
import {
  downloadOrderReceiptImage,
  downloadOrderReceiptPdf,
} from '@/shared/orders/orderReceipt';

const ATTR = 'data-proto-order-receipt';

function styleBtn(el: HTMLButtonElement) {
  Object.assign(el.style, {
    flex: '1 1 0',
    minHeight: '48px',
    borderRadius: '14px',
    border: '1px solid #e0bfb9',
    background: '#ffffff',
    color: '#201d1d',
    fontFamily: "'Manrope', system-ui, sans-serif",
    fontSize: '15px',
    fontWeight: '800',
    cursor: 'pointer',
    padding: '12px 10px',
  } as CSSStyleDeclaration);
}

/**
 * Inserta botones PDF / Imagen encima del CTA «Finalizar».
 * data-proto-live-ui evita que enhanceDom interprete el clic como «Finalizar» → Inicio.
 */
export function mountOrderReceiptActions(root: HTMLElement): () => void {
  if (root.querySelector(`[${ATTR}="1"]`)) return () => {};

  const finalizarSpan = Array.from(root.querySelectorAll('span')).find((s) =>
    /^Finalizar$/i.test((s.textContent || '').trim()),
  );
  const finalizarBtn = finalizarSpan
    ? (finalizarSpan.closest(
        'div[style*="b83d2c"], div[style*="237, 96"]',
      ) as HTMLElement | null) ||
      (finalizarSpan.parentElement as HTMLElement | null)
    : null;

  const host = document.createElement('div');
  host.setAttribute(ATTR, '1');
  host.setAttribute('data-proto-live-ui', 'order-receipt');
  host.style.cssText = [
    'display:flex',
    'gap:10px',
    'width:100%',
    'box-sizing:border-box',
    'padding:0 20px 10px',
    'position:relative',
    'z-index:8',
    'pointer-events:auto',
  ].join(';');

  const onAction = (
    e: Event,
    kind: 'pdf' | 'image',
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if ('stopImmediatePropagation' in e) {
      (e as MouseEvent).stopImmediatePropagation();
    }
    void (async () => {
      try {
        const ok =
          kind === 'pdf'
            ? await downloadOrderReceiptPdf()
            : await downloadOrderReceiptImage();
        showAuthToast(
          ok
            ? kind === 'pdf'
              ? 'PDF del comprobante descargado'
              : 'Imagen del comprobante descargada'
            : 'No hay comprobante para descargar',
          ok ? 'ok' : 'err',
        );
      } catch {
        showAuthToast('No se pudo generar el comprobante');
      }
    })();
  };

  const pdfBtn = document.createElement('button');
  pdfBtn.type = 'button';
  pdfBtn.textContent = 'Descargar PDF';
  pdfBtn.setAttribute('data-proto-receipt-action', 'pdf');
  styleBtn(pdfBtn);
  pdfBtn.addEventListener('click', (e) => onAction(e, 'pdf'), true);

  const imgBtn = document.createElement('button');
  imgBtn.type = 'button';
  imgBtn.textContent = 'Descargar imagen';
  imgBtn.setAttribute('data-proto-receipt-action', 'image');
  styleBtn(imgBtn);
  imgBtn.addEventListener('click', (e) => onAction(e, 'image'), true);

  host.append(pdfBtn, imgBtn);

  if (finalizarBtn?.parentElement) {
    finalizarBtn.parentElement.insertBefore(host, finalizarBtn);
  } else {
    const scroll =
      root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
    scroll.appendChild(host);
  }

  return () => {
    host.remove();
  };
}
