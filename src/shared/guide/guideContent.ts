/** RNF-06 / RNF-36: guía in-app (manual vivo sobre la UI). */

export type GuideAudience = 'client' | 'admin';

export type GuideTopic = {
  id: string;
  title: string;
  body: string;
  /** Pantalla a la que navegar antes de resaltar (hash id). */
  screen?: string;
  /**
   * Selectores CSS (coma = alternativas). Se usa el primer elemento visible.
   * Si hay varios del mismo tipo, el primero sirve de ejemplo.
   */
  selector: string;
};

export type PageTip = {
  id: string;
  title: string;
  body: string;
  selector?: string;
};

export type PageGuide = {
  title: string;
  tips: PageTip[];
};

export const OPEN_GUIDE_EVENT = 'wk-open-guide';
export const GUIDE_TOUR_ATTR = 'data-wk-guide-tour';

export type OpenGuideDetail = {
  audience?: GuideAudience;
  /** Si viene, abre la guía contextual de esa pantalla (no el catálogo general). */
  page?: string;
};

export function setGuideTourActive(on: boolean) {
  if (typeof document === 'undefined') return;
  if (on) document.documentElement.setAttribute(GUIDE_TOUR_ATTR, '1');
  else document.documentElement.removeAttribute(GUIDE_TOUR_ATTR);
}

export function isGuideTourActive(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.hasAttribute(GUIDE_TOUR_ATTR);
}

export function openAppGuide(
  opts?: GuideAudience | OpenGuideDetail,
) {
  const detail: OpenGuideDetail =
    typeof opts === 'string' ? { audience: opts } : opts || {};
  window.dispatchEvent(new CustomEvent(OPEN_GUIDE_EVENT, { detail }));
}

/** Abre la guía de la pantalla actual (o el catálogo si es inicio). */
export function openGuideForCurrentScreen(audience?: GuideAudience) {
  const hash = (location.hash || '').replace(/^#\/?/, '') || 'whopper-inicio';
  const aud = audience || (document.documentElement.dataset.appRole === 'admin' ? 'admin' : 'client');
  if (aud === 'client' && (hash === 'whopper-inicio' || hash === '' || hash === 'inicio')) {
    openAppGuide({ audience: 'client' });
    return;
  }
  openAppGuide({ audience: aud, page: hash });
}

export function navigateGuideScreen(screenId: string) {
  window.dispatchEvent(
    new CustomEvent('wk-navigate', { detail: { id: screenId, replace: true } }),
  );
}

export const CLIENT_TOPICS: GuideTopic[] = [
  {
    id: 'inicio',
    title: 'Inicio y categorías',
    body: 'Desde Inicio ves el plato destacado y las categorías. Aquí resaltamos «Whoppers» como ejemplo: tócala (o «Ver todos») para abrir el menú.',
    screen: 'whopper-inicio',
    selector:
      '[data-guide="client-cat-example"], [data-figma-id="342:1138"], [data-guide="client-categories"] .dk-cat, .dk-hero',
  },
  {
    id: 'pedir',
    title: 'Armar el pedido',
    body: 'Elige un plato (ejemplo: el destacado), indica cuántas unidades con +/− y pulsa Agregar. El carrito guarda todo hasta que envíes el pedido.',
    screen: 'whopper-inicio',
    selector:
      '[data-guide="client-product-example"], [data-figma-id="342:1172"], .dk-card--featured, .dk-card',
  },
  {
    id: 'donde',
    title: 'Local, para llevar o domicilio',
    body: 'En el carrito elige dónde quieres el pedido. Resaltamos «En el local» como ejemplo; también puedes elegir para llevar o domicilio.',
    screen: 'tu-carrito-local',
    selector:
      '[data-guide="client-fulfill-example"], [data-proto-fulfillment="1"], .dk-pill-row .dk-pill',
  },
  {
    id: 'pago',
    title: 'Pagar o dejar por cobrar',
    body: 'Puedes marcar Nequi (ejemplo), Bre-B, efectivo u otra opción, o enviar el pedido para pagar en caja. No es obligatorio pagar en línea.',
    screen: 'pago-local-nequi',
    selector:
      '[data-guide="client-pay-example"], [data-proto-pay-method="nequi"], .dk-pay-card.is-active, .dk-pay-card',
  },
  {
    id: 'aviso',
    title: 'Cuando confirman tu pedido',
    body: 'Al confirmar el restaurante, la app te avisa con un mensaje en pantalla (abajo) y, si lo permites, una notificación del navegador. El estado también se ve tras enviar el pedido.',
    screen: 'pedido-enviado-local',
    selector:
      '[data-guide="client-order-status"], .dk-order-track, .dk-success-mark, [data-figma-id="369:1722"]',
  },
  {
    id: 'cuenta',
    title: 'Mi cuenta',
    body: 'Desde esta pestaña entras a tus datos, direcciones, privacidad y PQR. También puedes continuar sin cuenta y pedir como invitado.',
    screen: 'whopper-inicio',
    selector:
      '[data-guide="client-account"], [data-proto-action="Mi cuenta"], [aria-label="Mi cuenta"]',
  },
];

export const ADMIN_TOPICS: GuideTopic[] = [
  {
    id: 'nav',
    title: 'Navegación del panel',
    body: 'La barra superior cambia de sección. Resaltamos «Inventario» como ejemplo; también están Historial, Fichas, Conteo y Estadísticas.',
    screen: 'inventario',
    selector: '[data-guide="admin-inventario"], .dk-top--admin .dk-nav__btn',
  },
  {
    id: 'inventario',
    title: 'Inventario y entradas',
    body: 'Aquí revisas stock e alertas. Usa «Registrar entrada» (o el botón de entrada) para anotar cantidad, fecha, precio, ubicación y proveedor.',
    screen: 'inventario',
    selector:
      '[data-guide="admin-entrada"], .dk-btn--admin, .dk-main .dk-btn, .dk-main',
  },
  {
    id: 'pedidos',
    title: 'Pedidos y correcciones',
    body: 'En Historial confirmas pedidos del cliente y puedes corregir cantidades. Resaltamos la sección Historial.',
    screen: 'historial-movimientos',
    selector: '[data-guide="admin-pedidos"], .dk-top--admin .dk-nav__btn.is-active, .dk-main',
  },
  {
    id: 'fichas',
    title: 'Fichas técnicas',
    body: 'Define insumos y cantidades por plato (fijo o a ojo). Esas fichas alimentan costos, margen y el descuento de stock.',
    screen: 'fichas-tecnicas',
    selector: '[data-guide="admin-fichas"], .dk-top--admin .dk-nav__btn.is-active, .dk-main',
  },
  {
    id: 'stats',
    title: 'Estadísticas y cierre',
    body: 'Mira ventas por día/semana/canal, lee Loyverse y abre o cierra el día para dejar el snapshot del cierre.',
    screen: 'numeros-negocio',
    selector: '[data-guide="admin-stats"], .dk-top--admin .dk-nav__btn.is-active, .dk-main',
  },
  {
    id: 'cocina',
    title: 'Cocina y merma',
    body: 'En Cocina anotas producción del turno y mermas. Resaltamos la pestaña Producción como ejemplo.',
    screen: 'cocina',
    selector:
      '[data-guide="admin-cocina"] .dk-nav__btn, [data-guide="admin-cocina"], .dk--cocina .dk-nav__btn, .dk--cocina',
  },
  {
    id: 'loyverse',
    title: 'Loyverse',
    body: '«Traer desde Loyverse» actualiza el menú desde la caja. La caja sigue cobrando en Loyverse; la app lee y publica catálogo.',
    screen: 'inventario',
    selector:
      'button.dk-btn--admin-switch, .dk-top--admin button.dk-btn--ghost',
  },
];

/**
 * Guías por pantalla: solo tips poco obvios.
 * Menú / categorías / login no llevan ? (son evidentes).
 */
const CLIENT_PAGE_GUIDES: Record<string, PageGuide> = {
  'tu-carrito-local': {
    title: 'Guía del carrito',
    tips: [
      {
        id: 'fulfill',
        title: 'Local vs domicilio',
        body: 'Si eliges domicilio y no tienes cuenta, la dirección se pide solo para ese pedido (no se guarda sola). En el local te pedirán la mesa al pagar.',
        selector: '[data-guide="client-fulfill-example"], [data-proto-fulfillment="1"]',
      },
      {
        id: 'envio',
        title: 'Total con envío',
        body: 'El total suma envío solo en domicilio. Puedes seguir sin pagar en línea: el pedido queda por cobrar en caja.',
        selector: '[data-proto-action*="total"], [data-proto-action*="pagar"], .dk-btn--primary',
      },
    ],
  },
  'tu-carrito-domicilio': {
    title: 'Guía del carrito',
    tips: [
      {
        id: 'fulfill',
        title: 'Dirección de este pedido',
        body: 'Sin cuenta, los datos de entrega valen solo para este envío. Con cuenta puedes reutilizar una dirección guardada.',
        selector: '[data-guide="client-fulfill-example"], [data-proto-fulfillment="1"]',
      },
    ],
  },
  'pago-local-nequi': {
    title: 'Guía de pago',
    tips: [
      {
        id: 'metodo',
        title: 'Pagar o dejar por cobrar',
        body: 'Marcar Nequi/Bre-B/etc. no obliga a una pasarela real en el MVP: puedes enviar el pedido y pagar en caja (por cobrar).',
        selector: '[data-guide="client-pay-example"], [data-proto-pay-method="nequi"]',
      },
    ],
  },
  'pedido-enviado-local': {
    title: 'Guía del pedido enviado',
    tips: [
      {
        id: 'aviso',
        title: 'Cómo te enteras del avance',
        body: 'Además del estado en esta pantalla, al confirmar el restaurante aparece un aviso abajo y, si lo autorizas, una notificación del navegador.',
        selector: '[data-guide="client-order-status"], [data-figma-id="369:1722"]',
      },
    ],
  },
  'pedido-enviado-domicilio': {
    title: 'Guía del pedido enviado',
    tips: [
      {
        id: 'aviso',
        title: 'Cómo te enteras del avance',
        body: 'El estado se actualiza aquí; la confirmación del local también llega como aviso en pantalla (y notificación si la permites).',
        selector: '[data-guide="client-order-status"]',
      },
    ],
  },
  'mi-cuenta': {
    title: 'Guía de Mi cuenta',
    tips: [
      {
        id: 'borrar',
        title: 'Borrar o corregir datos',
        body: 'Por Ley 1581 puedes corregir nombre/teléfono/direcciones o pedir borrar la cuenta. El correo existe por el login, no como dato extra del negocio.',
      },
      {
        id: 'pqr',
        title: 'PQR con radicado',
        body: 'Una PQR genera radicado y plazo de respuesta. No es el chat de WhatsApp del pedido.',
      },
    ],
  },
};

/** Alias de pantallas de pago / carrito → misma guía. */
const PAGE_ALIASES: Record<string, string> = {
  'tu-carrito-para-llevar': 'tu-carrito-local',
  'pago-local-bre-b': 'pago-local-nequi',
  'pago-local-breb': 'pago-local-nequi',
  'pago-local-tarjeta': 'pago-local-nequi',
  'pago-local-efectivo': 'pago-local-nequi',
  'pago-domicilio-nequi': 'pago-local-nequi',
  'pago-domicilio-bre-b': 'pago-local-nequi',
  'pago-domicilio-tarjeta': 'pago-local-nequi',
  'pago-domicilio-efectivo': 'pago-local-nequi',
  'pedido-exitoso-local': 'pedido-enviado-local',
  'mis-datos': 'mi-cuenta',
  'mis-direcciones': 'mi-cuenta',
  'privacidad-y-datos': 'mi-cuenta',
  pqr: 'mi-cuenta',
};

const ADMIN_PAGE_GUIDES: Record<string, PageGuide> = {
  inventario: {
    title: 'Guía de inventario',
    tips: [
      {
        id: 'entrada',
        title: 'Entrada y PEPS',
        body: 'Al registrar entrada (cantidad, fecha, precio, ubicación, proveedor) se crea lote. Al salir se usa primero lo más viejo (PEPS).',
        selector: '[data-guide="admin-entrada"]',
      },
    ],
  },
  'historial-movimientos': {
    title: 'Guía de historial',
    tips: [
      {
        id: 'pedidos',
        title: 'Corregir sin borrar',
        body: 'Una corrección es otro movimiento (fecha, quién). La venta original no se elimina; las stats usan lo corregido.',
        selector: '[data-guide="admin-pedidos"]',
      },
    ],
  },
  'fichas-tecnicas': {
    title: 'Guía de fichas',
    tips: [
      {
        id: 'ficha',
        title: 'Fijo vs a ojo',
        body: '«A ojo» (ensalada/arroz) no fuerza un gramo exacto; «fijo» sí. Los cambios quedan en el historial de la ficha.',
      },
    ],
  },
  'numeros-negocio': {
    title: 'Guía de estadísticas',
    tips: [
      {
        id: 'cierre',
        title: 'Cierre del día',
        body: '«Cerrar día» congela un snapshot (ventas, consumo esperado, diferencias). No es el conteo físico semanal.',
      },
      {
        id: 'loyverse',
        title: 'Leer Loyverse',
        body: 'Trae ventas del POS de prueba. La caja cobra en Loyverse; aquí se leen recibos y se descuenta por ficha.',
      },
    ],
  },
  cocina: {
    title: 'Guía de cocina',
    tips: [
      {
        id: 'merma',
        title: 'Merma y quién paga',
        body: 'Además de producción, registra merma con motivo y quién asume el costo; baja stock aparte de las ventas.',
      },
    ],
  },
  'conteo-semana': {
    title: 'Guía de conteo',
    tips: [
      {
        id: 'conteo',
        title: 'Físico vs sistema',
        body: 'El saldo del sistema se congela al abrir. Anota causa/% si hay diferencia; al cerrar puedes ajustar stock.',
      },
    ],
  },
};

export function topicsFor(audience: GuideAudience): GuideTopic[] {
  return audience === 'admin' ? ADMIN_TOPICS : CLIENT_TOPICS;
}

export function pageGuideFor(
  audience: GuideAudience,
  screenId: string,
): PageGuide | null {
  const raw = (screenId || '').replace(/^#\/?/, '');
  const key = PAGE_ALIASES[raw] || raw;
  const map = audience === 'admin' ? ADMIN_PAGE_GUIDES : CLIENT_PAGE_GUIDES;
  return map[key] || null;
}

/** Pantallas donde el ? del header ya abre el catálogo (no hace falta FAB). */
export function screenHasHeaderGuide(screenId: string): boolean {
  const id = (screenId || '').replace(/^#\/?/, '');
  return id === 'whopper-inicio' || id === 'inicio' || id === '';
}
