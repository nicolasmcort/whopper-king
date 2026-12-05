export type CartItem = {
  id: string;
  name: string;
  variant: string;
  unitPrice: number;
  qty: number;
  image: string;
  /** Nombre exacto en Neon/API (combo o plato). */
  apiName?: string;
};

export type Fulfillment = 'local' | 'domicilio' | 'para_llevar';

export const DELIVERY_FEE = 4000;
export const TABLE_COUNT = 16;
/** Máximo de unidades de un mismo ítem (línea) en el carrito. */
export const MAX_PER_PRODUCT = 20;
/** Máximo de unidades (suma de qty) por pedido. */
export const MAX_CART_UNITS = 80;

export type CartLimitReason = 'ok' | 'order' | 'product';

export function cartLimitMessage(reason: Exclude<CartLimitReason, 'ok'>): string {
  if (reason === 'product') {
    return `Límite: máximo ${MAX_PER_PRODUCT} unidades de este producto. Quite algunas o elija otro plato.`;
  }
  return `Límite: máximo ${MAX_CART_UNITS} unidades por pedido. Quite algunas para continuar.`;
}

/**
 * Códigos cortos de mesa (impresos junto al QR).
 * Formato fijo: WK-01 … WK-16 (solo cambia el número al final).
 */
export const TABLE_PLATE_PREFIX = 'WK-';

export const TABLE_PLATE_CODES: Record<number, string> = Object.fromEntries(
  Array.from({ length: TABLE_COUNT }, (_, i) => {
    const n = i + 1;
    return [n, `${TABLE_PLATE_PREFIX}${String(n).padStart(2, '0')}`];
  }),
) as Record<number, string>;

/** Códigos viejos (compatibilidad con placas anteriores WK-M01-A7K2). */
const LEGACY_TABLE_PLATE_CODES: Record<number, string> = Object.fromEntries(
  Array.from({ length: TABLE_COUNT }, (_, i) => {
    const n = i + 1;
    return [n, `WK-M${String(n).padStart(2, '0')}-A7K2`];
  }),
) as Record<number, string>;

export function normalizePlateCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[_]/g, '-');
}

export function plateCodeForTable(tableNumber: number): string {
  return TABLE_PLATE_CODES[tableNumber] ?? TABLE_PLATE_CODES[1];
}

/** Extrae un código de mesa (WK-01 o legado) desde texto/URL del QR Notion. */
export function extractPlateCode(raw: string): string | null {
  const text = String(raw || '').trim();
  if (!text) return null;

  // Deep-link Notion: https://…/?mesa=WK-01#/escaneo-qr (también table|placa)
  try {
    const asUrl = text.includes('://')
      ? new URL(text)
      : text.startsWith('?') || text.includes('mesa=')
        ? new URL(text, 'https://whopper-king.pages.dev/')
        : null;
    if (asUrl) {
      const q =
        asUrl.searchParams.get('mesa') ||
        asUrl.searchParams.get('table') ||
        asUrl.searchParams.get('placa');
      if (q) {
        const fromQuery = tableNumberFromPlateCodeLoose(q);
        if (fromQuery != null) return plateCodeForTable(fromQuery);
      }
    }
  } catch {
    /* no es URL */
  }

  const legacy = text.match(/\bWK-M(\d{2})-[A-Z0-9]+\b/i);
  if (legacy) {
    const n = Number(legacy[1]);
    if (n >= 1 && n <= TABLE_COUNT) return plateCodeForTable(n);
  }
  const modern = text.match(/\bWK-?0*([1-9]|1[0-6])\b/i);
  if (modern) {
    const n = Number(modern[1]);
    if (n >= 1 && n <= TABLE_COUNT) return plateCodeForTable(n);
  }
  return null;
}

/** Resolución sin recursión (solo códigos cortos / legacy). */
function tableNumberFromPlateCodeLoose(raw: string): number | null {
  const code = normalizePlateCode(raw);
  if (!code) return null;
  for (const [n, plate] of Object.entries(TABLE_PLATE_CODES)) {
    if (normalizePlateCode(plate) === code) return Number(n);
  }
  for (const [n, plate] of Object.entries(LEGACY_TABLE_PLATE_CODES)) {
    if (normalizePlateCode(plate) === code) return Number(n);
  }
  const m = code.match(/^WK-?0*([1-9]|1[0-6])$/i);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= TABLE_COUNT) return n;
  }
  const legacy = code.match(/^WK-M(\d{2})-[A-Z0-9]+$/i);
  if (legacy) {
    const n = Number(legacy[1]);
    if (n >= 1 && n <= TABLE_COUNT) return n;
  }
  return null;
}

/** Resuelve el código de placa → número de mesa, o null si no existe. */
export function tableNumberFromPlateCode(raw: string): number | null {
  const code = normalizePlateCode(raw);
  if (!code) return null;
  for (const [n, plate] of Object.entries(TABLE_PLATE_CODES)) {
    if (normalizePlateCode(plate) === code) return Number(n);
  }
  for (const [n, plate] of Object.entries(LEGACY_TABLE_PLATE_CODES)) {
    if (normalizePlateCode(plate) === code) return Number(n);
  }
  const extracted = extractPlateCode(raw);
  if (!extracted) return null;
  for (const [n, plate] of Object.entries(TABLE_PLATE_CODES)) {
    if (normalizePlateCode(plate) === normalizePlateCode(extracted)) return Number(n);
  }
  return null;
}

export type CartState = {
  items: CartItem[];
  fulfillment: Fulfillment;
  /** Mesa elegida en el flujo local (1–16). 0 = aún no asignada. */
  tableNumber: number;
  /** Código de placa junto al QR (si se ingresó / escaneó). */
  tablePlateCode: string;
};

/** Pedido confirmado (congelado para pantallas de éxito / preparación). */
export type OrderSnapshot = {
  items: CartItem[];
  fulfillment: Fulfillment;
  subtotal: number;
  delivery: number;
  total: number;
  /** Mesa al confirmar (el carrito vivo se limpia después). */
  tableNumber: number;
  tablePlateCode: string;
};

const WHOPPER_IMG =
  '/figma-assets/961948be-e1a8-485b-bc9d-b272387ae3a6.jpg';
const TEXANA_IMG =
  '/figma-assets/787e0899-fa0d-4dd6-9659-85d325bcf7a8.jpg';

/** Catálogo por pantalla de personalización / detalle (apiName = fila en menú Neon). */
export const PRODUCT_BY_SCREEN: Record<
  string,
  Omit<CartItem, 'qty'>
> = {
  'personaliza-whopper': {
    id: 'whopper-sencilla',
    name: 'Whopper',
    variant: 'Sencilla',
    unitPrice: 10400,
    image: WHOPPER_IMG,
    apiName: 'Whopper',
  },
  'personaliza-whopper-mini': {
    id: 'whopper-mini',
    name: 'Whopper',
    variant: 'Mini Combo',
    unitPrice: 24900,
    image: WHOPPER_IMG,
    apiName: 'Mini Combo Whopper',
  },
  'personaliza-whopper-maxi': {
    id: 'whopper-maxi',
    name: 'Whopper',
    variant: 'Maxi Combo',
    unitPrice: 29900,
    image: WHOPPER_IMG,
    apiName: 'Maxi Combo Whopper',
  },
  'desc-texana': {
    id: 'texana-sencilla',
    name: 'Texana Especial',
    variant: 'Sencilla',
    unitPrice: 21900,
    image: TEXANA_IMG,
    apiName: 'Texana Especial',
  },
  'personaliza-texana-mini': {
    id: 'texana-mini',
    name: 'Texana Especial',
    variant: 'Mini Combo',
    unitPrice: 28900,
    image: TEXANA_IMG,
    apiName: 'Mini Combo Texana',
  },
  'personaliza-texana-maxi': {
    id: 'texana-maxi',
    name: 'Texana Especial',
    variant: 'Maxi Combo',
    unitPrice: 33900,
    image: TEXANA_IMG,
    apiName: 'Maxi Combo Texana',
  },
};

const INITIAL: CartState = {
  fulfillment: 'local',
  tableNumber: 0,
  tablePlateCode: '',
  items: [],
};

const STORAGE_KEY = 'wk-cart-v1';

function loadPersistedCart(): CartState | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CartState>;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    const fulfillment: Fulfillment =
      parsed.fulfillment === 'domicilio' || parsed.fulfillment === 'para_llevar'
        ? parsed.fulfillment
        : 'local';
    const tableNumber = Math.max(
      0,
      Math.min(TABLE_COUNT, Number(parsed.tableNumber) || 0),
    );
    const items: CartItem[] = parsed.items
      .filter(
        (i): i is CartItem =>
          !!i &&
          typeof i === 'object' &&
          typeof (i as CartItem).id === 'string' &&
          typeof (i as CartItem).name === 'string' &&
          typeof (i as CartItem).unitPrice === 'number' &&
          typeof (i as CartItem).qty === 'number',
      )
      .map((i) => ({
        id: i.id,
        name: i.name,
        variant: String(i.variant || ''),
        unitPrice: Math.max(0, Number(i.unitPrice) || 0),
        qty: Math.max(1, Math.min(MAX_PER_PRODUCT, Math.round(Number(i.qty) || 1))),
        image: String(i.image || ''),
        ...(i.apiName ? { apiName: String(i.apiName) } : {}),
      }));
    const tablePlateCode =
      typeof parsed.tablePlateCode === 'string' && parsed.tablePlateCode
        ? parsed.tablePlateCode
        : tableNumber >= 1
          ? plateCodeForTable(tableNumber)
          : '';
    return { fulfillment, tableNumber, tablePlateCode, items };
  } catch {
    return null;
  }
}

function persistCart(state: CartState) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* private mode / quota */
  }
}

/** Singleton en globalThis: evita carritos duplicados tras HMR de Vite. */
type CartBag = {
  state: CartState;
  lastOrder: OrderSnapshot | null;
  listeners: Set<() => void>;
};

const CART_KEY = '__wk_cart_bag__';
const bag: CartBag = (() => {
  const g = globalThis as typeof globalThis & { [CART_KEY]?: CartBag };
  if (!g[CART_KEY]) {
    g[CART_KEY] = {
      state: loadPersistedCart() ?? structuredClone(INITIAL),
      lastOrder: null,
      listeners: new Set(),
    };
  }
  return g[CART_KEY]!;
})();

function emit() {
  persistCart(bag.state);
  bag.listeners.forEach((l) => l());
}

export function getCart(): CartState {
  return bag.state;
}

export function getLastOrder(): OrderSnapshot | null {
  return bag.lastOrder;
}

/** Congela el carrito actual como pedido confirmado y vacía el carrito vivo. */
export function commitOrder(): OrderSnapshot {
  const { subtotal, delivery, total } = cartTotals();
  bag.lastOrder = {
    items: bag.state.items.map((i) => ({ ...i })),
    fulfillment: bag.state.fulfillment,
    subtotal,
    delivery,
    total,
    tableNumber: bag.state.tableNumber,
    tablePlateCode: bag.state.tablePlateCode || getTablePlateCode(),
  };
  // El resumen usa lastOrder; el carrito vivo debe quedar vacío (badge → 0).
  bag.state = {
    ...bag.state,
    items: [],
    tableNumber: 0,
    tablePlateCode: '',
  };
  emit();
  // Refuerza el comprobante en sessionStorage (sobrevive si lastOrder se pierde).
  try {
    const snap = bag.lastOrder;
    void import('@/shared/orders/orderReceipt').then((m) => {
      const prev = m.readOrderReceipt();
      if (!snap.items.length) return;
      m.saveOrderReceipt({
        numero: prev?.numero || 'Pedido',
        pedidoId: prev?.pedidoId || 0,
        metodoPago: prev?.metodoPago || null,
        canal: prev?.canal || snap.fulfillment,
        mesa:
          prev?.mesa ||
          (snap.tableNumber >= 1 ? String(snap.tableNumber) : null),
        contactoNombre: prev?.contactoNombre || null,
        contactoTelefono: prev?.contactoTelefono || null,
        direccion: prev?.direccion || null,
        barrio: prev?.barrio || null,
        apartamento: prev?.apartamento || null,
        createdAt: prev?.createdAt || new Date().toISOString(),
        items: snap.items.map((i) => ({ ...i })),
        subtotal: snap.subtotal,
        delivery: snap.delivery,
        total: snap.total,
      });
    });
  } catch {
    /* ignore */
  }
  return bag.lastOrder;
}

/** Resumen a mostrar en pantallas de pedido (snapshot o carrito vivo). */
export function getOrderForSummary(): OrderSnapshot {
  if (bag.lastOrder) return bag.lastOrder;
  const { subtotal, delivery, total } = cartTotals();
  return {
    items: bag.state.items.map((i) => ({ ...i })),
    fulfillment: bag.state.fulfillment,
    subtotal,
    delivery,
    total,
    tableNumber: bag.state.tableNumber,
    tablePlateCode: bag.state.tablePlateCode,
  };
}

/** Mesa a mostrar en éxito: prioriza el pedido congelado (tras vaciar el carrito). */
export function getOrderTableNumber(): number {
  if (bag.lastOrder && bag.lastOrder.tableNumber >= 1) {
    return bag.lastOrder.tableNumber;
  }
  return bag.state.tableNumber;
}

export function subscribeCart(listener: () => void): () => void {
  bag.listeners.add(listener);
  return () => bag.listeners.delete(listener);
}

export function formatCOP(n: number): string {
  return `$ ${n.toLocaleString('es-CO')}`;
}

export function cartTotals(
  items = bag.state.items,
  fulfillment = bag.state.fulfillment,
) {
  const count = items.reduce((s, i) => s + i.qty, 0);
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const delivery = fulfillment === 'domicilio' ? DELIVERY_FEE : 0;
  return { count, subtotal, delivery, total: subtotal + delivery };
}

function invalidateLastOrder() {
  bag.lastOrder = null;
}

export function setFulfillment(fulfillment: Fulfillment) {
  if (bag.state.fulfillment === fulfillment) return;
  invalidateLastOrder();
  bag.state = { ...bag.state, fulfillment };
  emit();
}

export function setTableNumber(tableNumber: number) {
  const n = Math.min(TABLE_COUNT, Math.max(1, Math.round(tableNumber)));
  const plate = plateCodeForTable(n);
  if (bag.state.tableNumber === n && bag.state.tablePlateCode === plate) return;
  bag.state = { ...bag.state, tableNumber: n, tablePlateCode: plate };
  emit();
}

export function getTableNumber(): number {
  return bag.state.tableNumber;
}

/** True cuando ya hay mesa 1–16 asociada (código / selección). */
export function hasTableAssigned(): boolean {
  return bag.state.tableNumber >= 1 && bag.state.tableNumber <= TABLE_COUNT;
}

export function getTablePlateCode(): string {
  if (bag.state.tablePlateCode) return bag.state.tablePlateCode;
  if (hasTableAssigned()) return plateCodeForTable(bag.state.tableNumber);
  return '';
}

/** Asocia pedido a una mesa usando el código de la placa (junto al QR). */
export function setTableFromPlateCode(raw: string): boolean {
  const n = tableNumberFromPlateCode(raw);
  if (n == null) return false;
  const plate = plateCodeForTable(n);
  if (bag.state.tableNumber === n && bag.state.tablePlateCode === plate) return true;
  bag.state = { ...bag.state, tableNumber: n, tablePlateCode: plate };
  emit();
  return true;
}

/** Normaliza id de método → sufijo de ruta (`bre-b` → `breb`). */
export function normalizePayMethod(method = 'nequi'): string {
  const m = method.trim().toLowerCase().replace(/\s+/g, '');
  if (m === 'bre-b' || m === 'breb') return 'breb';
  if (m === 'efectivo') return 'efectivo';
  if (m === 'tarjeta') return 'tarjeta';
  return 'nequi';
}

export function payScreenForCart(method = 'nequi'): string {
  const prefix = bag.state.fulfillment === 'domicilio' ? 'pago-dom' : 'pago-local';
  let m = normalizePayMethod(method);
  // Domicilio: sin tarjeta (solo Nequi, Bre-B y efectivo)
  if (prefix === 'pago-dom' && m === 'tarjeta') m = 'nequi';
  return `${prefix}-${m}`;
}

export function cartUnitCount(items = bag.state.items): number {
  return items.reduce((s, i) => s + i.qty, 0);
}

/** Unidades que aún caben en el pedido (0 = lleno). */
export function cartUnitsRemaining(): number {
  return Math.max(0, MAX_CART_UNITS - cartUnitCount());
}

/** Unidades que aún caben para un ítem concreto (respeta tope por producto y por pedido). */
export function productUnitsRemaining(id: string, items = bag.state.items): number {
  const current = items.find((i) => i.id === id)?.qty ?? 0;
  const perProduct = Math.max(0, MAX_PER_PRODUCT - current);
  return Math.min(perProduct, cartUnitsRemaining());
}

export function addProductFromScreen(screenId: string, qty = 1): CartLimitReason {
  const product = PRODUCT_BY_SCREEN[screenId];
  if (!product) {
    // Fallback: si vienen de menú de burgers sin personalizar, suma Whopper sencilla
    const fallback = PRODUCT_BY_SCREEN['personaliza-whopper'];
    if (!fallback) return 'order';
    return addOrInc({ ...fallback, qty });
  }
  return addOrInc({ ...product, qty });
}

/** Agrega un ítem armado desde ficha de producto + presentación. */
export function addCartProduct(
  item: Omit<CartItem, 'qty'>,
  qty = 1,
): CartLimitReason {
  return addOrInc({ ...item, qty });
}

function addOrInc(item: CartItem): CartLimitReason {
  const wanted = Math.max(1, item.qty);
  const existing = bag.state.items.find((i) => i.id === item.id);
  const currentQty = existing?.qty ?? 0;
  const perProductRoom = Math.max(0, MAX_PER_PRODUCT - currentQty);
  const orderRoom = cartUnitsRemaining();
  if (orderRoom <= 0) return 'order';
  if (perProductRoom <= 0) return 'product';
  const qty = Math.min(wanted, perProductRoom, orderRoom);
  invalidateLastOrder();
  if (existing) {
    bag.state = {
      ...bag.state,
      items: bag.state.items.map((i) =>
        i.id === item.id ? { ...i, qty: i.qty + qty } : i,
      ),
    };
  } else {
    bag.state = { ...bag.state, items: [...bag.state.items, { ...item, qty }] };
  }
  emit();
  if (qty < wanted) {
    return perProductRoom < orderRoom ? 'product' : 'order';
  }
  return 'ok';
}

export function incItem(id: string): CartLimitReason {
  const existing = bag.state.items.find((i) => i.id === id);
  if (!existing) return 'order';
  if (existing.qty >= MAX_PER_PRODUCT) return 'product';
  if (cartUnitsRemaining() <= 0) return 'order';
  invalidateLastOrder();
  bag.state = {
    ...bag.state,
    items: bag.state.items.map((i) => (i.id === id ? { ...i, qty: i.qty + 1 } : i)),
  };
  emit();
  return 'ok';
}

export function decItem(id: string) {
  const target = bag.state.items.find((i) => i.id === id);
  if (!target) return;
  invalidateLastOrder();
  if (target.qty <= 1) {
    bag.state = { ...bag.state, items: bag.state.items.filter((i) => i.id !== id) };
  } else {
    bag.state = {
      ...bag.state,
      items: bag.state.items.map((i) => (i.id === id ? { ...i, qty: i.qty - 1 } : i)),
    };
  }
  emit();
}

export function removeItem(id: string) {
  invalidateLastOrder();
  bag.state = { ...bag.state, items: bag.state.items.filter((i) => i.id !== id) };
  emit();
}
