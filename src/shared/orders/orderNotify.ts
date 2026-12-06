import { apiFetch } from '@/shared/api/client';

export type OrderNotifyItem = {
  id: string;
  title: string;
  body: string;
  estado: string;
  pedidoId: number | null;
  at: number;
  read: boolean;
};

type OrderTrackState = {
  pedidoId: number | null;
  numero: string | null;
  estado: string | null;
  items: OrderNotifyItem[];
  permission: NotificationPermission | 'unsupported';
};

const STORAGE_KEY = 'wk-order-notify-v1';
const PEDIDO_KEY = 'wk_last_pedido_id';
export const OPEN_NOTIFY_EVENT = 'wk-open-order-notify';
export const NOTIFY_CHANGE_EVENT = 'wk-order-notify-change';

const ESTADO_LABEL: Record<string, string> = {
  recibido: 'Recibido',
  por_cobrar: 'Por cobrar',
  confirmado: 'Confirmado',
  en_cocina: 'En cocina',
  listo: 'Listo',
  en_camino: 'En camino',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

let state: OrderTrackState = loadState();
let pollTimer: number | null = null;
let lastPolledEstado: string | null = state.estado;

function loadState(): OrderTrackState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OrderTrackState>;
      return {
        pedidoId: parsed.pedidoId ?? readPedidoId(),
        numero: parsed.numero ?? null,
        estado: parsed.estado ?? null,
        items: Array.isArray(parsed.items) ? parsed.items.slice(0, 40) : [],
        permission:
          typeof Notification === 'undefined'
            ? 'unsupported'
            : Notification.permission,
      };
    }
  } catch {
    /* ignore */
  }
  return {
    pedidoId: readPedidoId(),
    numero: null,
    estado: null,
    items: [],
    permission:
      typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  };
}

function readPedidoId(): number | null {
  try {
    const n = Number(sessionStorage.getItem(PEDIDO_KEY) || 0);
    return n > 0 ? n : null;
  } catch {
    return null;
  }
}

function persist() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        pedidoId: state.pedidoId,
        numero: state.numero,
        estado: state.estado,
        items: state.items.slice(0, 40),
      }),
    );
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(NOTIFY_CHANGE_EVENT));
}

function emitChange() {
  persist();
}

export function labelForEstado(estado: string | null | undefined): string {
  // «Sin pedido» solo tiene sentido cuando no hay pedido activo;
  // si hay id/número pero aún no llegó el estado del poll, no engañar al cliente.
  if (!estado) return 'Registrado';
  return ESTADO_LABEL[estado] || estado.replace(/_/g, ' ');
}

export function getOrderNotifyState(): OrderTrackState {
  return state;
}

export function getUnreadNotifyCount(): number {
  return state.items.filter((i) => !i.read).length;
}

export function subscribeOrderNotify(fn: () => void): () => void {
  window.addEventListener(NOTIFY_CHANGE_EVENT, fn);
  return () => window.removeEventListener(NOTIFY_CHANGE_EVENT, fn);
}

export function openOrderNotifyPanel() {
  window.dispatchEvent(new Event(OPEN_NOTIFY_EVENT));
}

export async function ensureBrowserNotifyPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof Notification === 'undefined') {
    state.permission = 'unsupported';
    emitChange();
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    state.permission = 'granted';
    emitChange();
    return 'granted';
  }
  if (Notification.permission === 'denied') {
    state.permission = 'denied';
    emitChange();
    return 'denied';
  }
  try {
    const next = await Notification.requestPermission();
    state.permission = next;
    emitChange();
    return next;
  } catch {
    state.permission = Notification.permission;
    emitChange();
    return state.permission;
  }
}

function pushBrowserNotification(title: string, body: string) {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, {
      body,
      icon: '/favicon.svg',
      tag: state.pedidoId ? `wk-pedido-${state.pedidoId}` : 'wk-pedido',
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    /* ignore */
  }
}

export function pushOrderNotify(input: {
  title: string;
  body: string;
  estado: string;
  pedidoId?: number | null;
  browser?: boolean;
}) {
  const item: OrderNotifyItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: input.title,
    body: input.body,
    estado: input.estado,
    pedidoId: input.pedidoId ?? state.pedidoId,
    at: Date.now(),
    read: false,
  };
  state = {
    ...state,
    items: [item, ...state.items].slice(0, 40),
  };
  emitChange();
  if (input.browser !== false) pushBrowserNotification(input.title, input.body);
  // HU-004: aviso en pantalla aunque ya no haya campana
  void import('@/shared/auth/uiToast').then(({ showAuthToast }) => {
    showAuthToast(`${input.title}. ${input.body}`, 'ok');
  });
}

export function markAllNotifiesRead() {
  if (!state.items.some((i) => !i.read)) return;
  state = {
    ...state,
    items: state.items.map((i) => ({ ...i, read: true })),
  };
  emitChange();
}

export function rememberPedidoId(id: number, numero?: string | null) {
  try {
    sessionStorage.setItem(PEDIDO_KEY, String(id));
  } catch {
    /* ignore */
  }
  state = {
    ...state,
    pedidoId: id,
    numero: numero || state.numero,
    // Sembrar estado al instante (antes del poll) para no mostrar vacío en «Seguimiento».
    estado: state.estado || 'recibido',
  };
  lastPolledEstado = state.estado;
  emitChange();
  void refreshOrderStatus({ forceNotify: true, seedIfNew: true });
}

export async function refreshOrderStatus(opts?: {
  forceNotify?: boolean;
  seedIfNew?: boolean;
}): Promise<void> {
  const id = state.pedidoId || readPedidoId();
  if (!id) {
    state = { ...state, pedidoId: null };
    emitChange();
    return;
  }
  state = { ...state, pedidoId: id };

  try {
    const p = await apiFetch<{
      id_pedido?: number;
      numero_pedido?: string;
      estado: string;
      aviso_cliente?: boolean;
    }>(`/api/v1/pedidos/${id}`);

    const prev = lastPolledEstado;
    const next = p.estado;
    state = {
      ...state,
      pedidoId: p.id_pedido || id,
      numero: p.numero_pedido || state.numero,
      estado: next,
    };
    lastPolledEstado = next;
    emitChange();

    const changed = prev && prev !== next;
    const seed = opts?.seedIfNew && !prev;
    if (changed || opts?.forceNotify || seed) {
      const label = labelForEstado(next);
      const num = p.numero_pedido || `#${id}`;
      pushOrderNotify({
        title: `Pedido ${num}`,
        body: changed
          ? `Tu pedido ahora está: ${label}.`
          : `Seguimiento activo - estado: ${label}.`,
        estado: next,
        pedidoId: id,
        browser: Boolean(changed || opts?.forceNotify),
      });
    }
  } catch {
    /* sin sesión / API */
  }
}

export function startOrderNotifyPolling(intervalMs = 8000) {
  if (pollTimer != null) return;
  void refreshOrderStatus();
  pollTimer = window.setInterval(() => {
    void refreshOrderStatus();
  }, intervalMs);
}

export function stopOrderNotifyPolling() {
  if (pollTimer == null) return;
  window.clearInterval(pollTimer);
  pollTimer = null;
}
