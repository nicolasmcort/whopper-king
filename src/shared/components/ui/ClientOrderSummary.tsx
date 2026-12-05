import { createRoot, type Root } from 'react-dom/client';
import {
  formatCOP,
  getOrderForSummary,
  getOrderTableNumber,
  subscribeCart,
  type OrderSnapshot,
} from '@/features/cart/state/store';
import {
  buildOrderReceipt,
  orderSnapshotFromReceipt,
  readOrderReceipt,
} from '@/shared/orders/orderReceipt';

function resolveSummaryOrder(): OrderSnapshot {
  const live = getOrderForSummary();
  if (live.items.length) return live;
  const receipt = buildOrderReceipt() || readOrderReceipt();
  if (receipt?.items.length) return orderSnapshotFromReceipt(receipt);
  return live;
}

const INK = '#29241f';
const MUTED = '#635a52';
const BORDER = '#ebe4dc';

function OrderSummaryView({ order }: { order: OrderSnapshot }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        width: '100%',
      }}
    >
      <span
        style={{
          fontFamily: "'Manrope', system-ui, sans-serif",
          fontWeight: 800,
          fontSize: 16,
          lineHeight: '24px',
          color: INK,
        }}
      >
        Resumen
      </span>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {order.items.length === 0 ? (
          <span
            style={{
              fontFamily: "'Inter', system-ui, sans-serif",
              fontSize: 16,
              color: MUTED,
            }}
          >
            Sin productos
          </span>
        ) : (
          order.items.map((item) => (
            <div
              key={item.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                width: '100%',
              }}
            >
              <span
                style={{
                  fontFamily: "'Inter', system-ui, sans-serif",
                  fontSize: 16,
                  fontWeight: 500,
                  color: INK,
                  lineHeight: '20px',
                  minWidth: 0,
                }}
              >
                {item.qty} × {item.name} - {item.variant}
              </span>
              <span
                style={{
                  fontFamily: "'Inter', system-ui, sans-serif",
                  fontSize: 20,
                  fontWeight: 600,
                  color: INK,
                  lineHeight: '24px',
                  flexShrink: 0,
                }}
              >
                {formatCOP(item.unitPrice * item.qty)}
              </span>
            </div>
          ))
        )}

        {order.delivery > 0 ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              width: '100%',
            }}
          >
            <span
              style={{
                fontFamily: "'Inter', system-ui, sans-serif",
                fontSize: 16,
                fontWeight: 500,
                color: INK,
                lineHeight: '20px',
              }}
            >
              Domicilio
            </span>
            <span
              style={{
                fontFamily: "'Inter', system-ui, sans-serif",
                fontSize: 20,
                fontWeight: 600,
                color: INK,
                lineHeight: '24px',
              }}
            >
              {formatCOP(order.delivery)}
            </span>
          </div>
        ) : null}

        <div
          style={{
            borderTop: `1px solid ${BORDER}`,
            marginTop: 2,
            paddingTop: 10,
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <span
            style={{
              fontFamily: "'Manrope', system-ui, sans-serif",
              fontWeight: 800,
              fontSize: 20,
              lineHeight: '28px',
              color: INK,
            }}
          >
            Total
          </span>
          <span
            style={{
              fontFamily: "'Manrope', system-ui, sans-serif",
              fontWeight: 800,
              fontSize: 24,
              lineHeight: '32.784px',
              letterSpacing: '-0.6px',
              color: INK,
            }}
          >
            {formatCOP(order.total)}
          </span>
        </div>
      </div>
    </div>
  );
}

const mountAttr = 'data-proto-order-summary';

/** Sustituye el bloque estático «Resumen» por el pedido real del carrito. */
export function mountOrderSummary(root: HTMLElement): () => void {
  const title = Array.from(root.querySelectorAll('span')).find(
    (el) => (el.textContent || '').trim() === 'Resumen',
  );
  if (!title) return () => {};

  // Contenedor de la tarjeta Resumen (título + filas + total)
  let card: HTMLElement | null = title.parentElement;
  for (let i = 0; i < 6 && card; i++) {
    const text = card.textContent || '';
    if (/Resumen/i.test(text) && /Total/i.test(text) && /\$/.test(text)) break;
    card = card.parentElement;
  }
  if (!card) return () => {};

  if (card.getAttribute(mountAttr) === '1') return () => {};
  card.setAttribute(mountAttr, '1');
  card.style.height = 'auto';
  card.style.minHeight = '0';
  card.style.overflow = 'visible';

  const host = document.createElement('div');
  host.setAttribute(mountAttr, 'host');
  host.style.cssText = 'width:100%;position:relative;';

  Array.from(card.children).forEach((child) => {
    (child as HTMLElement).style.display = 'none';
  });
  card.appendChild(host);

  const hidePrepEta = () => {
    root.querySelectorAll('span, div').forEach((node) => {
      const el = node as HTMLElement;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!/Tiempo estimado/i.test(t)) return;
      if (t.length > 80) return;
      const row =
        (el.closest('[data-figma-id="369:1744"], [data-figma-id="654:4509"], [data-figma-id="369:1821"]') as HTMLElement | null) ||
        (el.parentElement?.parentElement as HTMLElement | null);
      if (row) {
        row.style.setProperty('display', 'none', 'important');
        row.setAttribute('aria-hidden', 'true');
      }
    });
    // Carrito / pago: quitar « - 15–25 min» si quedó en el export
    root.querySelectorAll('span').forEach((el) => {
      if (el.children.length > 0) return;
      const t = (el.textContent || '').trim();
      if (/\b\d+\s*[–-]\s*\d+\s*min\b/i.test(t)) {
        el.textContent = t
          .replace(/\s*[-–]\s*\d+\s*[–-]\s*\d+\s*min\b/i, '')
          .replace(/\s*\d+\s*[–-]\s*\d+\s*min\b/i, '')
          .trim();
      }
    });
    // Quitar CTAs / copy del export viejo
    root.querySelectorAll('span, div, button').forEach((node) => {
      const el = node as HTMLElement;
      if (el.children.length > 2) return;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (
        /^Seguir mirando el men[uú]/i.test(t) ||
        /^Volver al [Ii]nicio$/i.test(t) ||
        /^Ver avisos y seguimiento$/i.test(t)
      ) {
        const hit =
          (el.closest('[data-figma-id]') as HTMLElement | null) || el;
        hit.style.setProperty('display', 'none', 'important');
        hit.setAttribute('aria-hidden', 'true');
        return;
      }
      if (/Avisos\s*\(campana\)/i.test(t) || /verás el estado aquí y en Avisos/i.test(t)) {
        el.textContent = t
          .replace(/\s*y en Avisos\s*\(campana\)\.?/gi, '.')
          .replace(/\s*aquí y en Avisos\s*\(campana\)\.?/gi, '.')
          .replace(/Cuando el local avance tu pedido,\s*/i, '')
          .trim() || 'Tu pedido quedó registrado.';
      }
    });
  };

  const patchMesaLabels = (order: OrderSnapshot) => {
    const table = getOrderTableNumber();
    const isDom = order.fulfillment === 'domicilio';
    const localLabel =
      table >= 1 ? `Mesa ${table} - Pedido en el local` : 'Pedido en el local';
    const registeredCopy = isDom
      ? 'Tu pedido quedó registrado. Lo preparamos y el domiciliario te llama al llegar.'
      : table >= 1
        ? `Tu pedido quedó registrado. Lo preparamos apenas se confirme el pago. Te lo llevamos a la Mesa ${table}.`
        : 'Tu pedido quedó registrado. Lo preparamos apenas se confirme el pago.';
    const whatsappCopy =
      'Estate atento al celular. El domiciliario te llamará cuando llegue a tu dirección.';
    hidePrepEta();
    root.querySelectorAll('span').forEach((el) => {
      if (el.children.length > 0) return;
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (
        /^Mesa\s+\d+\s*-\s*Pedido en el local$/i.test(t) ||
        t === 'Pedido en el local'
      ) {
        el.textContent = localLabel;
      }
      // Título legado del export Figma
      if (/^¡?Pedido en preparación!?$/i.test(t)) {
        el.textContent = '¡Pedido recibido!';
      }
      if (
        /Ya lo estamos preparando/i.test(t) ||
        /Tu pedido quedó registrado/i.test(t) ||
        /Te lo llevamos\s*a la Mesa/i.test(t)
      ) {
        el.textContent = registeredCopy;
        el.style.whiteSpace = 'normal';
        el.style.textAlign = 'center';
        el.style.width = '100%';
        el.style.display = 'block';
        el.style.position = 'relative';
        el.style.left = 'auto';
        el.style.transform = 'none';
      }
      if (isDom && (/^Pagado$/i.test(t) || /^Paga al recibir$/i.test(t))) {
        const badge =
          (el.closest('[data-figma-id="369:1810"]') as HTMLElement | null) ||
          (el.parentElement as HTMLElement | null);
        if (badge) {
          badge.style.setProperty('display', 'none', 'important');
          badge.setAttribute('aria-hidden', 'true');
        } else {
          el.style.setProperty('display', 'none', 'important');
        }
      }
      if (
        isDom &&
        (/WhatsApp/i.test(t) ||
          /avisaremos/i.test(t) ||
          /Estate atento al celular/i.test(t) ||
          /salga del restaurante/i.test(t))
      ) {
        el.textContent = whatsappCopy;
        el.style.whiteSpace = 'normal';
        el.style.position = 'relative';
        el.style.left = 'auto';
        el.style.top = 'auto';
      }
      // Sustituye el #PED-xxxx estático del export Figma por el número real
      if (/^Pedido\s*#/i.test(t) || /^Pedido\s+#?PED-\d+/i.test(t)) {
        const receipt = readOrderReceipt();
        const num = receipt?.numero;
        if (num) {
          el.textContent = `Pedido ${num}`;
          el.style.whiteSpace = 'normal';
          el.style.wordBreak = 'break-word';
        }
      }
    });
  };

  const reactRoot: Root = createRoot(host);
  const render = () => {
    const order = resolveSummaryOrder();
    reactRoot.render(<OrderSummaryView order={order} />);
    patchMesaLabels(order);
  };
  render();
  const unsub = subscribeCart(render);

  return () => {
    unsub();
    reactRoot.unmount();
    host.remove();
    card.removeAttribute(mountAttr);
    Array.from(card.children).forEach((child) => {
      (child as HTMLElement).style.display = '';
    });
  };
}
