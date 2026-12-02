import type { AuthSession } from './cognito';
import { canAccessStaffApp, getCurrentSession, signOut as cognitoSignOut } from './cognito';
import type { Cliente } from '@/shared/api/clientApi';
import { isAdminApp, isClientApp } from '@/config/appRole';

type Listener = () => void;

type Store = {
  auth: AuthSession | null;
  cliente: Cliente | null;
  ready: boolean;
};

const state: Store = { auth: null, cliente: null, ready: false };
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((l) => l());
}

/** Perfil/direcciones locales ligados a la cuenta — no deben sobrevivir a otro correo. */
function clearLocalAccountCaches() {
  try {
    localStorage.removeItem('wk-account-profile-v1');
    localStorage.removeItem('wk-addresses');
    localStorage.removeItem('wk-guest-profile-v1');
    sessionStorage.removeItem('wk-address-edit-id');
    sessionStorage.removeItem('wk-address-delete-id');
    window.dispatchEvent(new Event('wk-profile-change'));
    window.dispatchEvent(new Event('wk-guest-change'));
  } catch {
    /* ignore */
  }
}

function storedProfileEmail(): string {
  try {
    const raw = localStorage.getItem('wk-account-profile-v1');
    if (!raw) return '';
    const p = JSON.parse(raw) as { correo?: string };
    return (p.correo || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

export function subscribeAuth(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getAuthState(): Store {
  return { ...state };
}

export function setAuth(auth: AuthSession | null) {
  if (auth) {
    const prev = storedProfileEmail();
    if (prev && prev !== auth.email.trim().toLowerCase()) {
      clearLocalAccountCaches();
    }
  } else {
    clearLocalAccountCaches();
  }
  state.auth = auth;
  if (!auth) state.cliente = null;
  emit();
}

export function setCliente(cliente: Cliente | null) {
  state.cliente = cliente;
  emit();
}

export async function bootstrapAuth(): Promise<void> {
  try {
    state.auth = await getCurrentSession();
  } catch {
    state.auth = null;
  }

  if (state.auth && isClientApp && !isAdminApp) {
    const prev = storedProfileEmail();
    if (prev && prev !== state.auth.email.trim().toLowerCase()) {
      clearLocalAccountCaches();
    }
    // No await eterno: la API puede colgar y dejaba pantalla en blanco
    void import('./accountLifecycle')
      .then(({ hydrateClienteProfile }) => hydrateClienteProfile(state.auth!))
      .catch((e) => console.warn('bootstrap perfil', e));
  }

  // Admin: sesión de cliente / correo sin permiso no debe quedar pegada
  if (state.auth && isAdminApp && !canAccessStaffApp(state.auth)) {
    cognitoSignOut();
    clearLocalAccountCaches();
    state.auth = null;
    state.cliente = null;
  }

  state.ready = true;
  emit();
}

export function logout() {
  cognitoSignOut();
  clearLocalAccountCaches();
  state.auth = null;
  state.cliente = null;
  emit();
}

/** Marca ready si el bootstrap se cortó por timeout (evita gate eterno). */
export function markAuthReady() {
  if (state.ready) return;
  state.ready = true;
  emit();
}
