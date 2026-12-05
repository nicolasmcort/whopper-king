/**
 * Datos de entrega del pedido actual (domicilio).
 * Solo en memoria de la pestaña: no localStorage ni sessionStorage.
 */

export type DeliveryDraft = {
  /** Si true (cuenta), se usan datos del perfil/libreta; si false, los campos de abajo. */
  useAccountInfo: boolean;
  contactoNombre: string;
  contactoTelefono: string;
  direccion: string;
  barrio: string;
  apartamento: string;
  indicaciones: string;
};

let draft: DeliveryDraft | null = null;

export function getDeliveryDraft(): DeliveryDraft | null {
  return draft ? { ...draft } : null;
}

export function setDeliveryDraft(next: DeliveryDraft) {
  draft = { ...next };
}

export function clearDeliveryDraft() {
  draft = null;
}

export function hasValidDeliveryDraft(): boolean {
  if (!draft) return false;
  const phoneOk = draft.contactoTelefono.replace(/\D/g, '').length >= 7;
  const nameOk = draft.contactoNombre.trim().length >= 2;
  const dirOk = draft.direccion.trim().length >= 3;
  // Con o sin cuenta: hace falta nombre, celular y dirección de esta entrega
  return nameOk && phoneOk && dirOk;
}
