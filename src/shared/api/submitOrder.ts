import {
  cartTotals,
  getCart,
  getLastOrder,
  getOrderForSummary,
  type CartState,
} from '@/features/cart/state/store';
import {
  clearDeliveryDraft,
  getDeliveryDraft,
  hasValidDeliveryDraft,
} from '@/shared/checkout/deliveryDraft';
import {
  createPedido,
  createPedidoInvitado,
  getMenuCached,
  matchSeleccionableId,
  payPedido,
} from './clientApi';
import { getAuthState } from '@/shared/auth/session';
import { showAuthToast } from '@/shared/auth/uiToast';
import { resolveGuestOrderContact } from '@/shared/checkout/guestOrderContact';
import { MSG } from '@/shared/ui/userMessages';

function buildLineas(
  items: CartState['items'],
  menu: Awaited<ReturnType<typeof getMenuCached>>,
): { id_seleccionable: number; cantidad: number }[] | null {
  const lineas: { id_seleccionable: number; cantidad: number }[] = [];
  for (const it of items) {
    const label = it.apiName || `${it.name} ${it.variant}`.trim();
    const id = matchSeleccionableId(menu, it.name, it.apiName);
    if (!id) {
      showAuthToast(MSG.platoNoEnMenu(label));
      return null;
    }
    lineas.push({ id_seleccionable: id, cantidad: it.qty });
  }
  return lineas;
}

/** Envía el carrito actual (o snapshot) a la API — con sesión o como invitado. */
export async function submitCartOrder(opts?: {
  metodoPago?: string;
}): Promise<number | null> {
  const snap = getLastOrder() || getOrderForSummary();
  const cart: CartState = getCart();
  const items = snap?.items?.length ? snap.items : cart.items;
  if (!items.length) {
    showAuthToast(MSG.carritoVacio);
    return null;
  }

  const fulfillment = snap?.fulfillment || cart.fulfillment;
  const canal =
    fulfillment === 'domicilio'
      ? 'domicilio'
      : fulfillment === 'para_llevar'
        ? 'para_llevar'
        : 'local';

  try {
    const menu = await getMenuCached();
    const lineas = buildLineas(items, menu);
    if (!lineas) return null;

    const { auth } = getAuthState();

    if (canal === 'domicilio' && !hasValidDeliveryDraft()) {
      showAuthToast(MSG.faltaDireccionDomicilio);
      return null;
    }

    const draft = getDeliveryDraft();
    const entregaPayload =
      canal === 'domicilio' && draft
        ? {
            direccion: draft.direccion,
            barrio: draft.barrio.trim() || null,
            apartamento: draft.apartamento || null,
            indicacion_adicional: draft.indicaciones || null,
          }
        : null;

    if (auth) {
      const pedido = await createPedido({
        canal,
        numero_mesa:
          canal === 'local' && cart.tableNumber > 0
            ? String(cart.tableNumber)
            : null,
        lineas,
        entrega: entregaPayload,
        contacto_nombre: draft?.contactoNombre || null,
        contacto_telefono: draft?.contactoTelefono || null,
      });
      if (opts?.metodoPago) {
        await payPedido(pedido.id_pedido, opts.metodoPago);
      }
      try {
        const { saveOrderReceipt } = await import('@/shared/orders/orderReceipt');
        const totals = cartTotals(items, fulfillment);
        saveOrderReceipt({
          numero: pedido.numero_pedido,
          pedidoId: pedido.id_pedido,
          metodoPago: opts?.metodoPago || null,
          canal: fulfillment,
          mesa:
            canal === 'local' && cart.tableNumber > 0
              ? String(cart.tableNumber)
              : null,
          contactoNombre: draft?.contactoNombre || null,
          contactoTelefono: draft?.contactoTelefono || null,
          direccion: draft?.direccion || null,
          barrio: draft?.barrio || null,
          apartamento: draft?.apartamento || null,
          createdAt: new Date().toISOString(),
          items: items.map((i) => ({ ...i })),
          subtotal: totals.subtotal,
          delivery: totals.delivery,
          total: totals.total,
        });
      } catch {
        /* ignore */
      }
      clearDeliveryDraft();
      try {
        sessionStorage.setItem('wk_last_pedido_id', String(pedido.id_pedido));
      } catch {
        /* ignore */
      }
      try {
        const { rememberPedidoId } = await import('@/shared/orders/orderNotify');
        rememberPedidoId(pedido.id_pedido, pedido.numero_pedido);
      } catch {
        /* ignore */
      }
      showAuthToast(`Pedido ${pedido.numero_pedido} registrado`, 'ok');
      return pedido.id_pedido;
    }

    // —— Invitado (HU-002): sin cuenta. Domicilio exige contacto; local no. ——
    const guestContact = resolveGuestOrderContact();
    if (canal === 'domicilio' && !guestContact) {
      showAuthToast(MSG.faltaNombreTelefono);
      return null;
    }

    const mesa =
      canal === 'local' && cart.tableNumber > 0
        ? String(cart.tableNumber)
        : null;
    // Local / para llevar: contacto técnico (mesa) si el invitado no lo dio.
    // Así no pedimos ficha en sala y sigue compatible con la API.
    const anonNombre =
      canal === 'local' && mesa
        ? `Mesa ${mesa}`
        : canal === 'para_llevar'
          ? 'Para llevar'
          : 'Invitado';
    const anonTelefono =
      canal === 'local' && mesa
        ? `300${mesa.padStart(7, '0')}`
        : '3000000000';

    const pedido = await createPedidoInvitado({
      canal,
      numero_mesa: mesa,
      lineas,
      nombre: guestContact?.nombre || (canal === 'domicilio' ? '' : anonNombre),
      telefono:
        guestContact?.telefono || (canal === 'domicilio' ? '' : anonTelefono),
      metodo_pago: opts?.metodoPago || null,
      entrega: entregaPayload,
    });

    try {
      const { saveOrderReceipt } = await import('@/shared/orders/orderReceipt');
      const totals = cartTotals(items, fulfillment);
      saveOrderReceipt({
        numero: pedido.numero_pedido,
        pedidoId: pedido.id_pedido,
        metodoPago: opts?.metodoPago || null,
        canal: fulfillment,
        mesa,
        contactoNombre: guestContact?.nombre || draft?.contactoNombre || null,
        contactoTelefono:
          guestContact?.telefono || draft?.contactoTelefono || null,
        direccion: draft?.direccion || null,
        barrio: draft?.barrio || null,
        apartamento: draft?.apartamento || null,
        createdAt: new Date().toISOString(),
        items: items.map((i) => ({ ...i })),
        subtotal: totals.subtotal,
        delivery: totals.delivery,
        total: totals.total,
      });
    } catch {
      /* ignore */
    }

    clearDeliveryDraft();

    try {
      sessionStorage.setItem('wk_last_pedido_id', String(pedido.id_pedido));
    } catch {
      /* ignore */
    }
    try {
      const { rememberPedidoId } = await import('@/shared/orders/orderNotify');
      rememberPedidoId(pedido.id_pedido, pedido.numero_pedido);
    } catch {
      /* ignore */
    }
    showAuthToast(`Pedido ${pedido.numero_pedido} registrado`, 'ok');
    return pedido.id_pedido;
  } catch (e) {
    const msg = e instanceof Error ? e.message : MSG.noCrearPedido;
    showAuthToast(msg);
    return null;
  }
}

function mapPagoScreenToMetodo(screenId: string): string {
  if (screenId.includes('nequi')) return 'nequi';
  if (screenId.includes('breb')) return 'breb';
  if (screenId.includes('tarjeta')) return 'en_linea';
  if (screenId.includes('efectivo')) return 'efectivo';
  return 'efectivo';
}

export { mapPagoScreenToMetodo };
