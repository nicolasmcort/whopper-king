import { useEffect, useState } from 'react';
import {
  ensureBrowserNotifyPermission,
  getOrderNotifyState,
  getUnreadNotifyCount,
  labelForEstado,
  markAllNotifiesRead,
  OPEN_NOTIFY_EVENT,
  startOrderNotifyPolling,
  subscribeOrderNotify,
  type OrderNotifyItem,
} from '@/shared/orders/orderNotify';

const CORAL = '#b83d2c';
const INK = '#29241f';
const MUTED = '#635a52';
const BG = '#fffcf8';
const LINE = '#ebe4dc';

function formatWhen(at: number) {
  try {
    return new Date(at).toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function BellBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      data-proto-notify-badge="1"
      style={{
        position: 'absolute',
        top: -4,
        right: -4,
        minWidth: 18,
        height: 18,
        padding: '0 5px',
        borderRadius: 9999,
        background: CORAL,
        color: '#fff',
        fontFamily: "'Inter', system-ui, sans-serif",
        fontSize: 16,
        fontWeight: 700,
        lineHeight: '18px',
        textAlign: 'center',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: 2,
      }}
    >
      {count > 9 ? '9+' : count}
    </span>
  );
}

function syncBellBadge(count: number) {
  // Nunca en el botón «?» de guía (342:1130): solo campana / notificaciones.
  document
    .querySelectorAll<HTMLElement>(
      '[data-figma-id="342:1130"] [data-proto-notify-badge], [data-proto-action="guia"] [data-proto-notify-badge]',
    )
    .forEach((el) => el.remove());

  const bells = document.querySelectorAll<HTMLElement>(
    '[data-proto-action="notificaciones"], .dk-nav__notify',
  );
  bells.forEach((bell) => {
    const host =
      bell.getAttribute('data-proto-action') === 'notificaciones' ||
      bell.classList.contains('dk-nav__notify')
        ? bell
        : bell.closest<HTMLElement>(
            '[data-proto-action="notificaciones"], .dk-nav__notify',
          );
    if (!host) return;
    if (host.getAttribute('data-proto-action') === 'guia') return;
    if (getComputedStyle(host).position === 'static') {
      host.style.position = 'relative';
    }
    let badge = host.querySelector<HTMLElement>('[data-proto-notify-badge="1"]');
    if (count <= 0) {
      badge?.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.setAttribute('data-proto-notify-badge', '1');
      Object.assign(badge.style, {
        position: 'absolute',
        top: '-4px',
        right: '-4px',
        minWidth: '18px',
        height: '18px',
        padding: '0 5px',
        borderRadius: '9999px',
        background: CORAL,
        color: '#fff',
        fontFamily: "'Inter', system-ui, sans-serif",
        fontSize: '16px',
        fontWeight: '700',
        lineHeight: '18px',
        textAlign: 'center',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: '2',
      } as CSSStyleDeclaration);
      host.appendChild(badge);
    }
    badge.textContent = count > 9 ? '9+' : String(count);
  });
}

function NotifyRow({ item }: { item: OrderNotifyItem }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '12px 14px',
        borderRadius: 12,
        background: item.read ? '#fff' : '#fff6f2',
        boxShadow: `inset 0 0 0 1px ${LINE}`,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 8,
          alignItems: 'baseline',
        }}
      >
        <strong
          style={{
            fontFamily: "'Inter', system-ui, sans-serif",
            fontSize: 16,
            color: INK,
            fontWeight: 700,
          }}
        >
          {item.title}
        </strong>
        <span
          style={{
            fontFamily: "'Inter', system-ui, sans-serif",
            fontSize: 16,
            color: MUTED,
            flexShrink: 0,
          }}
        >
          {formatWhen(item.at)}
        </span>
      </div>
      <p
        style={{
          margin: 0,
          fontFamily: "'Inter', system-ui, sans-serif",
          fontSize: 16,
          lineHeight: '18px',
          color: MUTED,
        }}
      >
        {item.body}
      </p>
    </div>
  );
}

/** Host global: polling + panel de la campana + badge + Notification API. */
export function ClientOrderNotifyHost() {
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    startOrderNotifyPolling(8000);
    return subscribeOrderNotify(() => setTick((n) => n + 1));
  }, []);

  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      markAllNotifiesRead();
      void ensureBrowserNotifyPermission();
    };
    window.addEventListener(OPEN_NOTIFY_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_NOTIFY_EVENT, onOpen);
  }, []);

  useEffect(() => {
    syncBellBadge(getUnreadNotifyCount());
  }, [tick, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const snap = getOrderNotifyState();
  const unread = getUnreadNotifyCount();

  return (
    <>
      {/* Badge helper kept in DOM sync; React fragment only for panel */}
      <span style={{ display: 'none' }} aria-hidden>
        {unread}
        <BellBadge count={unread} />
      </span>

      {open ? (
        <div
          data-proto-live-ui="1"
          role="dialog"
          aria-modal="true"
          aria-label="Notificaciones del pedido"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 200,
            background: 'rgba(41, 36, 31, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            boxSizing: 'border-box',
          }}
          onClick={() => setOpen(false)}
        >
          <div
            data-proto-live-ui="1"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 420,
              maxHeight: 'min(78vh, 640px)',
              background: BG,
              borderRadius: 20,
              boxShadow: '0 16px 40px rgba(0,0,0,0.22)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '16px 18px 12px',
                borderBottom: `1px solid ${LINE}`,
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "'Inter', system-ui, sans-serif",
                    fontSize: 18,
                    fontWeight: 700,
                    color: INK,
                  }}
                >
                  Notificaciones
                </div>
                <div
                  style={{
                    fontFamily: "'Inter', system-ui, sans-serif",
                    fontSize: 16,
                    color: MUTED,
                    marginTop: 2,
                  }}
                >
                  {snap.pedidoId
                    ? `Pedido ${snap.numero || `#${snap.pedidoId}`} - ${labelForEstado(snap.estado || 'recibido')}`
                    : 'Seguimiento de tu pedido en la app'}
                </div>
              </div>
              <button
                type="button"
                data-proto-live-ui="1"
                aria-label="Cerrar"
                onClick={() => setOpen(false)}
                style={{
                  appearance: 'none',
                  border: 'none',
                  background: '#f5efe7',
                  width: 44,
                  height: 44,
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 9999,
                  cursor: 'pointer',
                  color: INK,
                  fontSize: 18,
                  lineHeight: '44px',
                }}
              >
                ×
              </button>
            </div>

            <div
              style={{
                padding: '14px 18px 20px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              {snap.pedidoId ? (
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: 14,
                    background: '#fff',
                    boxShadow: `inset 0 0 0 1.5px ${CORAL}`,
                  }}
                >
                  <div
                    style={{
                      fontFamily: "'Inter', system-ui, sans-serif",
                      fontSize: 16,
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      color: CORAL,
                    }}
                  >
                    Seguimiento
                  </div>
                  <div
                    style={{
                      marginTop: 6,
                      fontFamily: "'Inter', system-ui, sans-serif",
                      fontSize: 20,
                      fontWeight: 700,
                      color: INK,
                    }}
                  >
                    {labelForEstado(snap.estado || (snap.pedidoId ? 'recibido' : null))}
                  </div>
                  <p
                    style={{
                      margin: '6px 0 0',
                      fontFamily: "'Inter', system-ui, sans-serif",
                      fontSize: 16,
                      lineHeight: '18px',
                      color: MUTED,
                    }}
                  >
                    Actualizamos este estado cuando el local avanza tu pedido. También te
                    avisamos con una notificación del navegador.
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: 14,
                    background: '#f5efe7',
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontFamily: "'Inter', system-ui, sans-serif",
                      fontSize: 16,
                      lineHeight: '20px',
                      color: MUTED,
                    }}
                  >
                    Cuando envíes un pedido con tu cuenta, aquí verás el seguimiento y los
                    avisos (recibido, en cocina, listo…).
                  </p>
                </div>
              )}

              {snap.permission !== 'granted' && snap.permission !== 'unsupported' ? (
                <button
                  type="button"
                  data-proto-live-ui="1"
                  onClick={() => void ensureBrowserNotifyPermission()}
                  style={{
                    appearance: 'none',
                    border: 'none',
                    borderRadius: 12,
                    background: CORAL,
                    color: '#fff',
                    fontFamily: "'Inter', system-ui, sans-serif",
                    fontSize: 16,
                    fontWeight: 700,
                    padding: '12px 14px',
                    cursor: 'pointer',
                  }}
                >
                  Activar avisos del navegador
                </button>
              ) : null}

              {snap.items.length === 0 ? (
                <p
                  style={{
                    margin: '8px 0 0',
                    fontFamily: "'Inter', system-ui, sans-serif",
                    fontSize: 16,
                    color: MUTED,
                    textAlign: 'center',
                  }}
                >
                  Aún no hay avisos.
                </p>
              ) : (
                snap.items.map((item) => <NotifyRow key={item.id} item={item} />)
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export default ClientOrderNotifyHost;
