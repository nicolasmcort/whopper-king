/** Pantalla de pago a la que volver tras completar datos de invitado. */

const KEY = 'wk-checkout-resume-v1';

export function setCheckoutResume(screenId: string) {
  try {
    const id = screenId.trim();
    if (!id) return;
    sessionStorage.setItem(KEY, id);
  } catch {
    /* ignore */
  }
}

export function peekCheckoutResume(): string | null {
  try {
    const id = (sessionStorage.getItem(KEY) || '').trim();
    return id || null;
  } catch {
    return null;
  }
}

export function consumeCheckoutResume(): string | null {
  const id = peekCheckoutResume();
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  return id;
}

export function clearCheckoutResume() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
