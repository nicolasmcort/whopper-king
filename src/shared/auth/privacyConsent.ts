/** Texto corto de autorización (Ley 1581 / Decreto 1377) para registro. */

export const PRIVACY_CONSENT_STORAGE_KEY = 'wk_privacy_consent_v1';

export const PRIVACY_CONSENT_SUMMARY =
  'Autorizo a Whopper King Las Cuadras el tratamiento de mis datos personales (nombre, correo, teléfono y direcciones) para gestionar pedidos, entregas y atención PQRS, conforme a la Ley 1581 de 2012. No se venden ni ceden a terceros con fines comerciales.';

export function hasStoredPrivacyConsent(): boolean {
  try {
    return localStorage.getItem(PRIVACY_CONSENT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function storePrivacyConsent(): void {
  try {
    localStorage.setItem(PRIVACY_CONSENT_STORAGE_KEY, '1');
  } catch {
    /* ignore */
  }
}
