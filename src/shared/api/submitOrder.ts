import {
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
import { getAccountContact } from '@/shared/account/profile';
import { readGuestProfile } from '@/shared/account/guest';
import {
  createPedido,
  createPedidoInvitado,
  getMenuCached,
  matchSeleccionableId,
  payPedido,
} from './clientApi';
import { getAuthState } from '@/shared/auth/session';
import { showAuthToast } from '@/shared/auth/uiToast';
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

    // —— Invitado (HU-002) ——
    const contact = getAccountContact();
    const guest = readGuestProfile();
    const nombre =
      draft?.contactoNombre ||
      contact.nombre ||
      guest?.nombre ||
      '';
    const telefono =
      draft?.contactoTelefono ||
      contact.telefono ||
      guest?.telefono ||
      '';

    if (!nombre.trim() || telefono.replace(/\D/g, '').length < 7) {
      showAuthToast(MSG.faltaNombreTelefono);
      return null;
    }

    const pedido = await createPedidoInvitado({
      canal,
      numero_mesa:
        canal === 'local' && cart.tableNumber > 0
          ? String(cart.tableNumber)
          : null,
      lineas,
      nombre: nombre.trim(),
      telefono: telefono.trim(),
      metodo_pago: opts?.metodoPago || null,
      entrega: entregaPayload,
    });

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
