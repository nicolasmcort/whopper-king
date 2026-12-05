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
    body: 'La barra inferior salta entre Inventario, Historial y Estadísticas. Arriba, el avatar es tu cuenta y el ícono ☰ abre «Más» (Fichas, Conteo, Atención PQRS, Cocina y cerrar sesión).',
    screen: 'inventario',
    selector:
      '[data-guide="admin-mas"], [data-proto-admin-more], [data-guide="admin-inventario"], [data-proto-tabbar-clone][data-proto-admin-tabbar]',
  },
  {
    id: 'inventario',
    title: 'Inventario y entradas',
    body: 'Filtra por alerta/próximos, busca por nombre y registra entradas con «Agregar al Inventario» (lote + PEPS). El mínimo de cada fila dispara la alerta de reposición. El botón circular ↻ (arriba del ?) trae ventas de la caja y actualiza el stock descontado.',
    screen: 'inventario',
    selector:
      '[data-guide="admin-entrada"], [data-guide="admin-nuevo-producto"], [data-figma-id="404:3724"], .dk-main .dk-btn--primary',
  },
  {
    id: 'sync',
    title: 'Actualizar ventas (↻)',
    body: 'El botón circular ↻ (arriba del ?) sincroniza ventas de Loyverse: refresca Estadísticas y descuenta inventario según las fichas. Úsalo si acabas de cobrar en caja y aún no ves el movimiento aquí.',
    screen: 'inventario',
    selector: '.wk-sync-fab',
  },
  {
    id: 'pedidos',
    title: 'Pedidos y correcciones',
    body: 'En Historial → Pedidos confirmas órdenes del cliente y corriges cantidades sin borrar el original. Cada corrección deja autor y fecha; Estadísticas usa lo corregido.',
    screen: 'historial-movimientos',
    selector:
      '[data-guide="admin-pedidos"], [data-proto-tabbar-clone] [data-proto-action*="historial"]',
  },
  {
    id: 'fichas',
    title: 'Fichas técnicas',
    body: 'Define insumos por plato en fijo o «a ojo». Sin ficha, Loyverse y los pedidos no descuentan bien el stock ni el costo/margen.',
    screen: 'fichas-tecnicas',
    selector: '[data-guide="admin-fichas"]',
  },
  {
    id: 'stats',
    title: 'Estadísticas y cierre',
    body: 'Cambia periodo y Ventas/Utilidades, descarga CSV/PDF y usa «Cerrar día» solo como snapshot (no es el conteo físico). El botón ↻ (arriba del ?) trae ventas de la caja; también corre solo al abrir la pantalla.',
    screen: 'numeros-negocio',
    selector:
      '[data-guide="admin-stats"], [data-proto-tabbar-clone] [data-proto-action*="estadisticas"], [data-proto-tabbar-clone] [data-proto-action*="numeros"]',
  },
  {
    id: 'cocina',
    title: 'Cocina y merma',
    body: 'Anota producción del turno y mermas con motivo y responsable. Si no ves la pestaña, ábrela desde «Más». Los pedidos en cola se confirman aquí para que el cliente vea el estado.',
    screen: 'cocina',
    selector: '[data-guide="admin-cocina"], .dk--cocina',
  },
  {
    id: 'loyverse',
    title: 'Loyverse y herramientas',
    body: 'En «Más»: Traer/Publicar Loyverse, Cocina y utilidades. La caja sigue cobrando en Loyverse; esta app solo lee recibos y publica catálogo.',
    screen: 'inventario',
    selector:
      '[data-guide="admin-mas"], .dk-admin-tools__trigger, .dk-top--admin [aria-haspopup="menu"]',
  },
];

/**
 * Guías por pantalla: tips accionables (qué tocar y para qué).
 * Menú / categorías evidentes no llevan FAB.
 */
const CLIENT_PAGE_GUIDES: Record<string, PageGuide> = {
  'tu-carrito-local': {
    title: 'Guía del carrito',
    tips: [
      {
        id: 'fulfill',
        title: 'Cómo vas a recibir el pedido',
        body: 'Arriba elige En el local, Para llevar o Domicilio. En local te pedirán mesa al pagar. En domicilio hace falta dirección antes de confirmar.',
        selector: '[data-guide="client-fulfill-example"], [data-proto-fulfillment="1"]',
      },
      {
        id: 'lineas',
        title: 'Cambiar cantidades o quitar',
        body: 'Usa +/− en cada línea. Quitar saca el producto del total. El carrito se guarda mientras sigues mirando el menú.',
      },
      {
        id: 'envio',
        title: 'Ver total y pasar a pagar',
        body: 'El total solo suma domicilio si elegiste esa opción. El botón principal te lleva a elegir método de pago o dejar el pedido por cobrar en caja.',
        selector: '[data-proto-action*="total"], [data-proto-action*="pagar"], .dk-btn--primary',
      },
      {
        id: 'seguir',
        title: 'Seguir agregando platos',
        body: 'Puedes volver al menú sin perder lo que ya armaste. El carrito (barra inferior) vuelve a esta lista cuando quieras.',
      },
    ],
  },
  'tu-carrito-domicilio': {
    title: 'Guía del carrito (domicilio)',
    tips: [
      {
        id: 'fulfill',
        title: 'Dirección de entrega',
        body: 'Sin cuenta, la dirección vale solo para este envío. Con cuenta puedes elegir una guardada en Mis direcciones.',
        selector: '[data-guide="client-fulfill-example"], [data-proto-fulfillment="1"]',
      },
      {
        id: 'costo',
        title: 'Costo de envío',
        body: 'El domicilio se suma al total antes de pagar. Si cambias a local o para llevar, ese costo desaparece del cálculo.',
      },
      {
        id: 'pago',
        title: 'Ir a pagar',
        body: 'Revisa el total con envío y pulsa el botón principal para elegir Nequi, Bre-B, tarjeta, efectivo o dejar por cobrar.',
      },
    ],
  },
  'pago-local-nequi': {
    title: 'Guía de pago',
    tips: [
      {
        id: 'metodo',
        title: 'Elegir cómo pagas',
        body: 'Toca Nequi, Bre-B, tarjeta o efectivo para marcar la forma. En el prototipo también puedes enviar el pedido y liquidar en caja.',
        selector: '[data-guide="client-pay-example"], [data-proto-pay-method="nequi"]',
      },
      {
        id: 'confirmar',
        title: 'Confirmar el pedido',
        body: 'Al confirmar, cocina y caja lo reciben. Si tienes cuenta, el estado queda en Mis pedidos; no cierres a medias o no verás el seguimiento.',
      },
      {
        id: 'mesa',
        title: 'Mesa en el local',
        body: 'Si pediste en el local, indica o confirma la mesa. Así el personal sabe a dónde llevar el pedido.',
      },
    ],
  },
  'pedido-enviado-local': {
    title: 'Guía del pedido recibido',
    tips: [
      {
        id: 'comprobante',
        title: 'Descargar comprobante',
        body: 'Puedes bajar el resumen en PDF o imagen desde esta pantalla. No se guarda un historial de pedidos en la app.',
      },
      {
        id: 'aviso',
        title: 'Cómo te enteras del avance',
        body: 'El estado se actualiza aquí. La preparación empieza cuando se confirma el pago; verás un aviso y, si lo autorizas, una notificación.',
        selector: '[data-guide="client-order-status"], [data-figma-id="369:1722"]',
      },
      {
        id: 'mesa',
        title: 'Pedido en mesa',
        body: 'Con mesa asignada te llevan el pedido ahí. Si aparece «por cobrar», paga en caja; la cocina arranca al confirmarse el pago.',
      },
      {
        id: 'ayuda',
        title: 'Si tarda o hay un error',
        body: 'Habla con el personal en el local o abre una PQR desde Mi cuenta (queda con radicado, no es el chat del pedido).',
      },
    ],
  },
  'pedido-enviado-domicilio': {
    title: 'Guía del pedido a domicilio',
    tips: [
      {
        id: 'comprobante',
        title: 'Descargar comprobante',
        body: 'Baja el resumen en PDF o imagen aquí. No hay historial de pedidos guardado en la app.',
      },
      {
        id: 'aviso',
        title: 'Cuando llega el domiciliario',
        body: 'No avisamos por WhatsApp. Estate atento al celular. El domiciliario te llama al llegar.',
        selector: '[data-guide="client-order-status"]',
      },
      {
        id: 'contacto',
        title: 'Si algo falla en la entrega',
        body: 'Usa WhatsApp del local o una PQR en Mi cuenta. La PQR genera radicado y plazo de respuesta formal.',
      },
      {
        id: 'pago',
        title: 'Pago al recibir',
        body: 'El domicilio se cobra cuando llega el domiciliario (efectivo, Nequi o Bre-B). Ten el medio listo.',
      },
    ],
  },
  'mi-cuenta': {
    title: 'Guía de Mi cuenta',
    tips: [
      {
        id: 'datos',
        title: 'Editar nombre y teléfono',
        body: 'Entra a Mis datos. El correo viene del login (Google o correo) y no se inventa como dato del negocio.',
      },
      {
        id: 'direcciones',
        title: 'Direcciones guardadas',
        body: 'En Mis direcciones agregas o editas casas/oficinas para domicilio. Sin cuenta solo vale la dirección del pedido actual.',
      },
      {
        id: 'pqr',
        title: 'PQR con radicado',
        body: 'Una PQR no es el chat del pedido: genera radicado y plazo de respuesta del restaurante.',
      },
      {
        id: 'borrar',
        title: 'Borrar cuenta (Ley 1581)',
        body: 'Puedes pedir eliminar la cuenta. Es irreversible: pierdes historial y direcciones de ese correo.',
      },
    ],
  },
};

/** Alias de pantallas → misma guía. */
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
  'pedido-exitoso-domicilio': 'pedido-enviado-domicilio',
  'mis-datos': 'mi-cuenta',
  'mis-direcciones': 'mi-cuenta',
  'privacidad-y-datos': 'mi-cuenta',
  privacidad: 'mi-cuenta',
  pqr: 'mi-cuenta',
  estadisticas: 'numeros-negocio',
  'ventas-canal': 'numeros-negocio',
  'platos-insumos': 'numeros-negocio',
  historial: 'historial-movimientos',
  'detalle-carne': 'inventario',
  'agregar-existente': 'inventario',
  'agregar-nuevo': 'inventario',
  'editar-movimiento': 'historial-movimientos',
  'editar-pedido': 'historial-pedidos',
  'conteo-fisico': 'conteo-semana',
  'atencion': 'atencion-pqrs',
  pqrs: 'atencion-pqrs',
  'iniciar-sesion': 'login',
  'iniciar-sesion-nueva': 'login',
};

const ADMIN_PAGE_GUIDES: Record<string, PageGuide> = {
  inventario: {
    title: 'Guía de inventario',
    tips: [
      {
        id: 'filtros',
        title: 'Filtrar qué insumos ves',
        body: 'Toca Todos, En alerta, Próximos o Disponibles (chips compactos en una fila). «En alerta» = bajo el mínimo; «Próximos» = cerca de agotarse. La lupa busca por nombre o código.',
        selector:
          '[data-figma-id="138:1575"], [data-proto-inv-filter], [data-figma-id="138:1586"]',
      },
      {
        id: 'stock',
        title: 'Leer una fila de stock',
        body: 'Columnas Producto - Stock - Mín. El color de la fila marca alerta (rojo), próximo (amarillo) o disponible. Toca la fila para ver el detalle del producto.',
        selector: '[data-proto-inv-row="1"], [data-figma-id="752:1956"]',
      },
      {
        id: 'entrada',
        title: 'Registrar una entrada (PEPS)',
        body: '«Agregar al Inventario» pide cantidad, fecha, precio, ubicación y proveedor y crea un lote. Al vender o cocinar se consume primero lo más viejo (PEPS).',
        selector:
          '[data-guide="admin-entrada"], [data-figma-id="404:3724"], [data-proto-action*="Agregar al Inventario"]',
      },
      {
        id: 'sync',
        title: 'Botón ↻ — actualizar desde la caja',
        body: 'El círculo con ↻ (arriba del ?) trae las ventas cobradas en Loyverse y descuenta el stock según las fichas. Tócalo si acabas de vender en caja y el inventario aún no bajó.',
        selector: '.wk-sync-fab',
      },
      {
        id: 'modificar',
        title: 'Abrir detalle del producto',
        body: 'Toca una fila para ver datos del producto (lotes, mínimo, historial). Las entradas nuevas van con «+ Agregar al Inventario»; correcciones de stock quedan en Historial → Movimientos.',
      },
      {
        id: 'nav',
        title: 'Ir a Historial o Estadísticas',
        body: 'Barra inferior: Inventario = stock; Historial = movimientos y pedidos del cliente; Estadísticas = ventas, utilidades y cierre del día.',
        selector:
          '[data-wk-admin-mobile-tabs], [data-proto-tabbar-clone][data-proto-admin-tabbar]',
      },
      {
        id: 'cuenta',
        title: 'Avatar y cerrar sesión',
        body: 'Las iniciales (arriba a la derecha) abren tu cuenta de personal. El ☰ «Más» abre Fichas, Conteo, PQRS, Cocina y cerrar sesión (login azul del panel).',
        selector: '[data-proto-admin-more], [data-guide="admin-mas"]',
      },
    ],
  },
  'historial-movimientos': {
    title: 'Guía de historial',
    tips: [
      {
        id: 'tabs',
        title: 'Pestaña Movimientos vs Pedidos',
        body: 'Movimientos = entradas, salidas y ajustes de stock. Pedidos = órdenes del cliente (mesa/domicilio) para confirmar o corregir. Cambia de pestaña arriba de la lista.',
        selector: '[data-figma-id="713:1674"], [data-figma-id="404:2299"]',
      },
      {
        id: 'card',
        title: 'Qué dice cada tarjeta',
        body: 'Tipo de movimiento, cantidad, lote/fecha y quién lo recibió. El original no se borra: las correcciones se apilan debajo o en «Ajustes».',
        selector: '[data-figma-id="795:3140"], [data-figma-id="795:3174"]',
      },
      {
        id: 'acciones',
        title: 'Modificar, Eliminar y Ajustes',
        body: 'Modificar y Eliminar van lado a lado. «Ajustes (n)» debajo despliega el historial de correcciones de ese registro (sin borrar el original).',
        selector:
          '[data-figma-id="795:3011"], [data-figma-id="795:3081"], [data-figma-id="713:1064"]',
      },
      {
        id: 'pedidos',
        title: 'Corregir un pedido sin borrarlo',
        body: 'Una corrección crea otro movimiento con fecha y autor. La venta original permanece; Estadísticas usa lo ya corregido.',
        selector:
          '[data-guide="admin-pedidos"], [data-proto-tabbar-clone] [data-proto-action*="historial"]',
      },
      {
        id: 'sync',
        title: 'Botón ↻ — actualizar desde la caja',
        body: 'El círculo con ↻ (arriba del ?) trae ventas de Loyverse: refresca el historial de pedidos/movimientos ligados a la caja y el stock. En Estadísticas también corre solo al abrir.',
        selector: '.wk-sync-fab',
      },
    ],
  },
  'historial-pedidos': {
    title: 'Guía de pedidos',
    tips: [
      {
        id: 'lista',
        title: 'Lista de pedidos del cliente',
        body: 'Cada tarjeta muestra número, hora, ítems y mesa o domicilio. Entra para confirmar preparación o corregir cantidades.',
        selector: '[data-figma-id="795:3174"]',
      },
      {
        id: 'acciones',
        title: 'Modificar o anular',
        body: 'Modificar ajusta líneas sin borrar el pedido. Eliminar/anular pide confirmación y deja rastro en el historial de movimientos.',
        selector: '[data-figma-id="795:3081"]',
      },
      {
        id: 'estado',
        title: 'Qué ve el cliente',
        body: 'Al confirmar o marcar en preparación, el cliente recibe aviso en su app (y notificación si la autorizó).',
      },
      {
        id: 'stock',
        title: 'Efecto en inventario',
        body: 'Al confirmar, se descuenta stock según la ficha técnica del plato. Si falta ficha, el descuento queda incompleto.',
      },
    ],
  },
  'fichas-tecnicas': {
    title: 'Guía de fichas',
    tips: [
      {
        id: 'ficha',
        title: 'Cantidad fija vs «a ojo»',
        body: '«Fijo» descuenta gramos/unidades exactos por plato. «A ojo» (ensalada, arroz) no fuerza un peso rígido, pero igual baja stock al vender.',
        selector: '.wk-admin-mobile-body, .dk--admin',
      },
      {
        id: 'costo',
        title: 'Costo y margen del plato',
        body: 'Los insumos de la ficha alimentan costo teórico y margen en Estadísticas. Si cambias cantidades, queda quién y cuándo en el historial de la ficha.',
      },
      {
        id: 'venta',
        title: 'Cómo baja el inventario',
        body: 'Al leer una venta de Loyverse o confirmar un pedido de la app, se descuenta por ficha. Sin ficha completa el stock no cuadra con la caja.',
      },
      {
        id: 'sync',
        title: 'Botón ↻ — actualizar desde la caja',
        body: 'El círculo con ↻ (arriba del ?) trae ventas de Loyverse. Tras sync, el descuento de stock usa estas fichas: si faltan insumos, el inventario no cuadra.',
        selector: '.wk-sync-fab',
      },
      {
        id: 'editar',
        title: 'Editar o crear ficha',
        body: 'Abre un plato, agrega insumos y guarda. No borres insumos a ciegas: afecta costos históricos y el próximo descuento de venta.',
      },
      {
        id: 'nav',
        title: 'Volver a Inventario',
        body: 'La barra inferior (Inventario / Historial / Estadísticas) y el ☰ «Más» te sacan de Fichas sin perder el marco del panel.',
        selector: '[data-wk-admin-mobile-tabs], [data-proto-tabbar-clone][data-proto-admin-tabbar]',
      },
    ],
  },
  'atencion-pqrs': {
    title: 'Guía de Atención PQRS',
    tips: [
      {
        id: 'filtros',
        title: 'Abiertas y vencidas',
        body: '«Abiertas» lista radicados pendientes. «Solo vencidas» filtra las que ya pasaron el plazo de 15 días hábiles.',
        selector: '.dk-admin-head__actions, .dk-pill',
      },
      {
        id: 'responder',
        title: 'Cerrar con respuesta',
        body: 'Lee la descripción, escribe la respuesta al titular y pulsa «Cerrar con respuesta». Queda registrado quién atendió y cuándo.',
        selector: '.dk-panel, .dk-btn--admin',
      },
      {
        id: 'sla',
        title: 'Plazo y alertas',
        body: 'El resumen arriba muestra abiertas, vencidas y por vencer en 3 días. Prioriza las vencidas: el cliente ya espera respuesta.',
        selector: '.dk-stat-grid, .dk-stat-card',
      },
      {
        id: 'sync',
        title: 'Botón ↻',
        body: 'El ↻ (arriba del ?) sincroniza ventas de caja. En PQRS no cambia la lista de radicados; sí deja el inventario al día si vuelves a stock.',
        selector: '.wk-sync-fab',
      },
      {
        id: 'nav',
        title: 'Salir de Atención',
        body: 'Usa la barra inferior o el ☰ «Más» para ir a Inventario, Fichas, Conteo o Cocina. Cerrar sesión también está en «Más».',
        selector: '[data-wk-admin-mobile-tabs], [data-proto-admin-more]',
      },
    ],
  },
  'numeros-negocio': {
    title: 'Guía de estadísticas',
    tips: [
      {
        id: 'que-ver',
        title: '¿Qué estadísticas quiere ver?',
        body: 'Elige el bloque: Ventas hoy (resumen del día), Ventas por canal o Platos e insumos. Cada uno cambia el contenido debajo; no envía pedidos.',
        selector: '[data-figma-id="733:8243"], [data-proto-stats-category]',
      },
      {
        id: 'periodo',
        title: 'Hoy, ayer, semana y mes',
        body: 'Los chips de periodo recalculan ventas y utilidades al mismo corte. Cámbialos antes de comparar días o de descargar CSV/PDF.',
        selector:
          '[data-proto-stats-period], [data-figma-id="586:2004"], [data-figma-id="586:2006"], [data-figma-id="586:2008"]',
      },
      {
        id: 'metricas',
        title: 'Ventas vs utilidades brutas',
        body: 'Estos chips cambian la lista de abajo: Ventas = lo cobrado; Utilidades brutas ≈ venta − costo de ficha. El día pico también cambia (p. ej. Jueves en ventas, Miércoles en utilidad).',
        selector:
          '[data-figma-id="738:9000~2"], [data-figma-id="738:9002~2"], [data-proto-metric-tab]',
      },
      {
        id: 'dias',
        title: 'Lista por días',
        body: 'Muestra los días del periodo con la métrica elegida arriba. El día resaltado en azul es el pico de esa métrica.',
        selector: '[data-figma-id="738:8940"], [data-figma-id="738:8901"]',
      },
      {
        id: 'export',
        title: 'Descargar y PDF',
        body: '«Descargar» arma CSV y «Exportar PDF» un resumen imprimible del periodo elegido.',
        selector:
          '[data-proto-download-wired="1"], [data-proto-stats-extra-actions], [data-proto-stats-action="pdf"], [data-figma-id="738:9246"]',
      },
      {
        id: 'sync',
        title: 'Botón ↻ — actualizar desde la caja',
        body: 'El círculo con ↻ (arriba del ?) sincroniza ventas de Loyverse y refresca los gráficos. Al abrir Estadísticas también lo hace solo; úsalo si acabas de cobrar y aún no ves la venta.',
        selector: '.wk-sync-fab',
      },
      {
        id: 'cierre',
        title: 'Cierre del día',
        body: '«Cerrar día» congela un snapshot (ventas, consumo esperado, diferencias) para ese día. No es el conteo físico semanal: el conteo se hace en Conteo y ajusta stock real.',
      },
      {
        id: 'loyverse',
        title: 'Leer Loyverse',
        body: 'La caja cobra en Loyverse. El botón ↻ (y «Leer Loyverse» en Más) traen recibos del POS de prueba y descuentan inventario por ficha. Si no hay ficha, el descuento queda corto.',
      },
      {
        id: 'nav',
        title: 'Volver a Inventario o Historial',
        body: 'La barra inferior te saca de Estadísticas. Inventario para stock; Historial para movimientos y pedidos del día.',
        selector:
          '[data-wk-admin-mobile-tabs], [data-proto-tabbar-clone][data-proto-admin-tabbar]',
      },
    ],
  },
  cocina: {
    title: 'Guía de cocina',
    tips: [
      {
        id: 'turno',
        title: 'Producción del turno',
        body: 'Anota qué se elaboró (porciones/platos). Eso alimenta el consumo esperado que luego comparas con ventas en el cierre.',
        selector: '[data-guide="admin-cocina"], .dk--cocina, .dk-panel--cocina',
      },
      {
        id: 'merma',
        title: 'Registrar merma',
        body: 'Toda merma lleva motivo y quién asume el costo. Baja stock aparte de las ventas; no la escondas en un «ajuste» genérico.',
        selector: '.dk-nav--cocina-embedded, .dk-nav, .dk-panel--cocina',
      },
      {
        id: 'pedidos',
        title: 'Pestañas Producción / Merma / Hoy',
        body: 'Cambia de pestaña arriba del formulario. «Hoy» resume lo anotado en el turno; el cliente ve el estado de pedidos en su app al confirmarse.',
        selector: '[data-guide="admin-cocina"]',
      },
      {
        id: 'sync',
        title: 'Botón ↻ — actualizar desde la caja',
        body: 'El ↻ (arriba del ?) trae ventas de Loyverse. Úsalo si acabas de cobrar y quieres que el stock/estadísticas reflejen la caja.',
        selector: '.wk-sync-fab',
      },
      {
        id: 'mas',
        title: 'Salir de Cocina',
        body: 'La barra inferior vuelve a Inventario/Historial/Estadísticas. El ☰ «Más» abre Fichas, Conteo, PQRS o cerrar sesión.',
        selector: '[data-wk-admin-mobile-tabs], [data-proto-admin-more]',
      },
    ],
  },
  'conteo-semana': {
    title: 'Guía de conteo',
    tips: [
      {
        id: 'abrir',
        title: 'Abrir el conteo',
        body: 'Al abrir, el sistema congela el saldo teórico. Cuenta físico después; no registres entradas nuevas a mitad del conteo o las diferencias mienten.',
        selector: '.wk-admin-mobile-body, .dk--admin',
      },
      {
        id: 'diferencias',
        title: 'Anotar diferencias',
        body: 'Si físico ≠ sistema, escribe causa y % (merma, error de ficha, pérdida). Eso alimenta el análisis del cierre semanal.',
      },
      {
        id: 'cerrar',
        title: 'Cerrar y ajustar stock',
        body: 'Al cerrar puedes empujar el stock al físico contado. Queda quién cerró y con qué diferencias — distinto del «cerrar día» de Estadísticas.',
      },
      {
        id: 'sync',
        title: 'Botón ↻',
        body: 'El ↻ (arriba del ?) sincroniza ventas de caja antes o después del conteo para no mezclar descuentos viejos con el físico.',
        selector: '.wk-sync-fab',
      },
      {
        id: 'vs-cierre',
        title: 'Conteo ≠ cierre del día',
        body: 'El cierre del día (Estadísticas) es un snapshot de ventas. El conteo físico es la foto real de bodega; úsalos juntos, no los sustituyas.',
      },
      {
        id: 'nav',
        title: 'Volver al panel',
        body: 'Barra inferior o ☰ «Más» para salir del conteo sin perder el marco del panel móvil.',
        selector: '[data-wk-admin-mobile-tabs], [data-proto-admin-more]',
      },
    ],
  },
  'mi-cuenta': {
    title: 'Guía de cuenta (personal)',
    tips: [
      {
        id: 'perfil',
        title: 'Tu perfil de personal',
        body: 'El avatar (iniciales) abre esta cuenta. Aquí o en Mis datos actualizas el nombre visible; el permiso depende del grupo Cognito (técnico, administrador o cocina).',
      },
      {
        id: 'sesion',
        title: 'Cerrar sesión bien',
        body: 'El ☰ «Más» (arriba a la izquierda) incluye Cerrar sesión y vuelve al login azul del panel. No te manda a la app de clientes.',
        selector: '[data-proto-admin-more], [data-guide="admin-mas"]',
      },
      {
        id: 'rol',
        title: 'Qué puedes ver según el rol',
        body: 'Administrador/técnico: inventario, historial, estadísticas, fichas. Cocina: producción y merma. Si falta una sección, pide el grupo correcto en Cognito.',
      },
    ],
  },
  login: {
    title: 'Guía de acceso al panel',
    tips: [
      {
        id: 'staff',
        title: 'Solo personal del local',
        body: 'Entra con correo del equipo (técnico, administrador o cocina). Una cuenta de cliente de la otra app no abre este panel.',
      },
      {
        id: 'google',
        title: 'Google o correo/contraseña',
        body: 'Continúa con Google (Hosted UI) o con correo y contraseña Cognito. Tras entrar caes en Inventario o Cocina según tu rol.',
      },
      {
        id: 'olvidar',
        title: '¿Olvidaste la contraseña?',
        body: 'Usa el enlace bajo el formulario. Te llega el flujo de recuperación de Cognito; no uses el login de la app de clientes.',
      },
    ],
  },
};

export function topicsFor(audience: GuideAudience): GuideTopic[] {
  return audience === 'admin' ? ADMIN_TOPICS : CLIENT_TOPICS;
}

/** Normaliza hash/ruta a la clave canónica de guía (respeta alias). */
export function resolvePageGuideKey(screenId: string): string {
  const raw = (screenId || '').replace(/^#\/?/, '');
  return PAGE_ALIASES[raw] || raw;
}

export function pageGuideFor(
  audience: GuideAudience,
  screenId: string,
): PageGuide | null {
  const key = resolvePageGuideKey(screenId);
  const map = audience === 'admin' ? ADMIN_PAGE_GUIDES : CLIENT_PAGE_GUIDES;
  return map[key] || null;
}

/** Pantallas donde el ? del header ya abre el catálogo (no hace falta FAB). */
export function screenHasHeaderGuide(screenId: string): boolean {
  const id = (screenId || '').replace(/^#\/?/, '');
  return id === 'whopper-inicio' || id === 'inicio' || id === '';
}
