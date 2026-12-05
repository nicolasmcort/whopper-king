import { getAccountContact } from '@/shared/account/profile';
import { isValidGuestPhone, readGuestProfile } from '@/shared/account/guest';
import { getDeliveryDraft } from '@/shared/checkout/deliveryDraft';
import { getAuthState } from '@/shared/auth/session';
import { getCart, type Fulfillment } from '@/features/cart/state/store';

export type GuestOrderContact = {
  nombre: string;
  telefono: string;
};

/** Nombre + celular listos (perfil invitado, cuenta o borrador de entrega). */
export function resolveGuestOrderContact(): GuestOrderContact | null {
  const draft = getDeliveryDraft();
  const contact = getAccountContact();
  const guest = readGuestProfile();
  const nombre = (
    draft?.contactoNombre ||
    contact.nombre ||
    guest?.nombre ||
    ''
  ).trim();
  const telefono = (
    draft?.contactoTelefono ||
    contact.telefono ||
    guest?.telefono ||
    ''
  ).trim();
  if (nombre.length < 2 || !isValidGuestPhone(telefono)) return null;
  return { nombre, telefono };
}

export function hasGuestOrderContact(): boolean {
  return resolveGuestOrderContact() != null;
}

/**
 * Solo domicilio exige nombre/celular del invitado.
 * En local / para llevar basta la mesa (o el canal).
 */
export function needsGuestOrderContact(
  fulfillment?: Fulfillment,
): boolean {
  const { auth } = getAuthState();
  if (auth) return false;
  const canal = fulfillment ?? getCart().fulfillment;
  if (canal !== 'domicilio') return false;
  return !hasGuestOrderContact();
}
