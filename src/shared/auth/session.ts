import type { AuthSession } from './cognito';
import {
  buildCognitoLogoutUrl,
  canAccessStaffApp,
  getCurrentSession,
  signOut as cognitoSignOut,
} from './cognito';
import type { Cliente } from '@/shared/api/clientApi';
import { isAdminApp, isClientApp } from '@/config/appRole';

const POST_LOGOUT_HASH_KEY = 'wk_post_logout_hash';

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

export function logout(options?: {
  /**
   * También cierra la cookie del Hosted UI (Google).
   * Usar en “Cerrar sesión” del usuario; en limpiezas internas dejar false.
   */
  clearHostedUi?: boolean;
  /** Hash al que quedar tras cerrar sesión (default #/login). */
  afterHash?: string;
}) {
  cognitoSignOut();
  clearLocalAccountCaches();
  state.auth = null;
  state.cliente = null;
  emit();
  if (typeof window === 'undefined') return;

  const hash = options?.afterHash || '#/login';
  const normalized = hash.startsWith('#') ? hash : `#/${hash.replace(/^\//, '')}`;

  // Quedar en la SPA: un assign a Cognito /logout desmontaba React y, al volver,
  // a veces dejaba #root vacío (pantalla en blanco en cliente desktop).
  if (window.location.hash !== normalized) {
    window.location.hash = normalized;
  }

  if (!options?.clearHostedUi) return;

  try {
    sessionStorage.setItem(POST_LOGOUT_HASH_KEY, normalized);
    localStorage.setItem(POST_LOGOUT_HASH_KEY, normalized);
  } catch {
    /* ignore */
  }

  // Soltar cookie SSO en iframe. index.html detecta iframe y NO monta React
  // (antes el iframe cargaba otra SPA completa → cuelgues / SW rotos).
  try {
    const existing = document.getElementById('wk-cognito-logout-frame');
    existing?.remove();
    const iframe = document.createElement('iframe');
    iframe.id = 'wk-cognito-logout-frame';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.style.cssText =
      'position:fixed;width:0;height:0;border:0;visibility:hidden;pointer-events:none';
    iframe.src = buildCognitoLogoutUrl(`${window.location.origin}/`);
    document.body.appendChild(iframe);
    window.setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        /* ignore */
      }
    }, 2500);
  } catch (e) {
    console.warn('cognito hosted logout iframe', e);
  }
}

/** Marca ready si el bootstrap se cortó por timeout (evita gate eterno). */
export function markAuthReady() {
  if (state.ready) return;
  state.ready = true;
  emit();
}
