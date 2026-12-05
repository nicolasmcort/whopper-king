import {
  CognitoAccessToken,
  CognitoIdToken,
  CognitoRefreshToken,
  CognitoUser,
  CognitoUserPool,
  CognitoUserSession,
} from 'amazon-cognito-identity-js';
import { cognitoConfig, cognitoDomain } from './config';
import {
  buildCognitoLogoutUrl,
  canAccessStaffApp,
  clearCognitoBrowserStorage,
  postAuthStaffScreen,
  type AuthSession,
} from './cognito';
import { POST_AUTH_SCREEN, isAdminApp } from '@/config/appRole';
import { hydrateClienteProfile } from './accountLifecycle';
import { logout, setAuth } from './session';
import { repairUtf8Label } from './textEncoding';
import { showAuthToast } from './uiToast';

const PKCE_KEY = 'wk_pkce_verifier';
const PKCE_REDIRECT_KEY = 'wk_pkce_redirect';
/** Legacy: sesiones viejas que aún hacen logout→resume. */
const GOOGLE_RESUME_KEY = 'wk_google_resume';
/**
 * Tras Cognito /logout a página completa: seguir a authorize con selector de cuenta.
 * El iframe NO limpia la cookie SSO (el navegador la trata como third-party).
 */
const GOOGLE_PICK_KEY = 'wk_google_pick';
/** Hash al que volver cuando el usuario cierra sesión (Cognito /logout). */
const POST_LOGOUT_HASH_KEY = 'wk_post_logout_hash';

const COGNITO_DOMAIN = cognitoDomain.replace(/\/$/, '');

const pool = new CognitoUserPool({
  UserPoolId: cognitoConfig.userPoolId,
  ClientId: cognitoConfig.clientId,
});

function redirectUri(): string {
  // Siempre origen actual con barra final (debe coincidir con Cognito App Client).
  return `${window.location.origin}/`;
}

function base64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  arr.forEach((b) => {
    s += String.fromCharCode(b);
  });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function storageGet(key: string): string {
  try {
    return sessionStorage.getItem(key) || localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function storageSet(key: string, value: string) {
  for (const store of [sessionStorage, localStorage]) {
    try {
      store.setItem(key, value);
    } catch {
      /* ignore */
    }
  }
}

function storageRemove(key: string) {
  for (const store of [sessionStorage, localStorage]) {
    try {
      store.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

/** Guarda en session + local: el redirect de Cognito a veces pierde solo sessionStorage. */
function persistPkce(verifier: string, redirect: string) {
  storageSet(PKCE_KEY, verifier);
  storageSet(PKCE_REDIRECT_KEY, redirect);
}

function readPkce(): { verifier: string; redirect: string } | null {
  const verifier = storageGet(PKCE_KEY);
  const redirect = storageGet(PKCE_REDIRECT_KEY);
  if (!verifier) return null;
  return { verifier, redirect: redirect || redirectUri() };
}

function clearPkce() {
  storageRemove(PKCE_KEY);
  storageRemove(PKCE_REDIRECT_KEY);
}

async function sha256Challenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  );
  return base64Url(digest);
}

async function createPkceChallenge(): Promise<string> {
  const random = crypto.getRandomValues(new Uint8Array(32));
  const verifier = base64Url(random);
  persistPkce(verifier, redirectUri());
  return sha256Challenge(verifier);
}

export { buildCognitoLogoutUrl };

function ensureLoginHash() {
  if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
    window.location.hash = '/login';
  }
}

function isAdminBootUi(): boolean {
  try {
    if (document.documentElement.dataset.appRole === 'admin') return true;
    if (location.port === '5174') return true;
    if (/admin/i.test(location.hostname)) return true;
  } catch {
    /* ignore */
  }
  return false;
}

/** URL de authorize → Google. prompt=select_account pide el selector de cuentas. */
async function buildGoogleAuthorizeUrl(): Promise<string> {
  let pkce = readPkce();
  let challenge: string;
  if (pkce) {
    challenge = await sha256Challenge(pkce.verifier);
  } else {
    challenge = await createPkceChallenge();
    pkce = readPkce();
  }
  const params = new URLSearchParams({
    identity_provider: 'Google',
    redirect_uri: pkce?.redirect || redirectUri(),
    response_type: 'code',
    client_id: cognitoConfig.clientId,
    scope: 'openid email profile',
    code_challenge_method: 'S256',
    code_challenge: challenge,
    // Cognito reenvía esto a Google → selector de cuenta
    prompt: 'select_account',
  });
  return `${COGNITO_DOMAIN}/oauth2/authorize?${params}`;
}

/**
 * Continuar tras Cognito /logout a página completa (flag wk_google_pick).
 * @returns true si navega a Google/authorize.
 */
export async function continueGoogleSignInAfterLogout(): Promise<boolean> {
  if (storageGet(GOOGLE_PICK_KEY) !== '1') return false;
  const url = new URL(window.location.href);
  if (url.searchParams.get('code') || url.searchParams.get('error')) {
    storageRemove(GOOGLE_PICK_KEY);
    return false;
  }
  storageRemove(GOOGLE_PICK_KEY);
  setBootHint('Elige la cuenta de Google…');
  // Asegurar PKCE (debió persistirse antes del /logout)
  if (!readPkce()) {
    await createPkceChallenge();
  }
  const authorize = await buildGoogleAuthorizeUrl();
  window.location.assign(authorize);
  return true;
}

/**
 * Login con Google pudiendo cambiar de correo:
 * 1) Logout Cognito a página completa (limpia cookie Hosted UI; el iframe no basta)
 * 2) Al volver, authorize con prompt=select_account
 */
export async function startGoogleSignIn(): Promise<void> {
  clearCognitoBrowserStorage();
  clearPkce();
  storageRemove(GOOGLE_RESUME_KEY);
  // PKCE antes del logout para que sobreviva el round-trip
  await createPkceChallenge();
  storageSet(GOOGLE_PICK_KEY, '1');
  setBootHint('Preparando selector de cuenta…');
  const logoutUri = `${window.location.origin}/`;
  window.location.assign(buildCognitoLogoutUrl(logoutUri));
}

function setBootHint(text: string) {
  const admin = isAdminBootUi();
  let el = document.getElementById('wk-boot');
  if (!el) {
    el = document.createElement('div');
    el.id = 'wk-boot';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:2147483646',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:24px',
    'text-align:center',
    'font:600 16px/1.4 Manrope,system-ui,sans-serif',
    'color:#29241f',
    // Admin: mismo fondo claro del panel (#f7f9fb), no el azul rey del CTA
    admin ? 'background:#f7f9fb' : 'background:#f7f4ef',
  ].join(';');
  el.textContent = text;
}

/**
 * Compat: si quedó el flag viejo de logout→resume, reanuda authorize.
 * @returns true si navega fuera (authorize).
 */
export async function resumeGoogleSignInIfPending(): Promise<boolean> {
  applyPostLogoutHashIfAny();

  if (storageGet(GOOGLE_RESUME_KEY) !== '1') return false;

  const url = new URL(window.location.href);
  if (url.searchParams.get('code') || url.searchParams.get('error')) {
    storageRemove(GOOGLE_RESUME_KEY);
    return false;
  }

  storageRemove(GOOGLE_RESUME_KEY);
  try {
    window.location.assign(await buildGoogleAuthorizeUrl());
    return true;
  } catch (e) {
    console.warn('google resume authorize', e);
    showAuthToast('No se pudo abrir Google. Intenta de nuevo desde Iniciar sesión.');
    ensureLoginHash();
    return false;
  }
}

/** Guarda a dónde volver después de Cognito /logout (p. ej. #/login). */
export function rememberPostLogoutHash(hash: string) {
  const normalized = hash.startsWith('#') ? hash : `#/${hash.replace(/^\//, '')}`;
  storageSet(POST_LOGOUT_HASH_KEY, normalized);
}

function applyPostLogoutHashIfAny() {
  const hash = storageGet(POST_LOGOUT_HASH_KEY);
  if (!hash) return;
  storageRemove(POST_LOGOUT_HASH_KEY);
  if (window.location.hash !== hash) {
    window.location.hash = hash;
  }
}

function sessionFromTokens(tokens: {
  id_token: string;
  access_token: string;
  refresh_token?: string;
}): {
  user: CognitoUser;
  session: CognitoUserSession;
  auth: AuthSession;
  displayName: string;
} {
  const session = new CognitoUserSession({
    IdToken: new CognitoIdToken({ IdToken: tokens.id_token }),
    AccessToken: new CognitoAccessToken({ AccessToken: tokens.access_token }),
    RefreshToken: new CognitoRefreshToken({
      RefreshToken: tokens.refresh_token || '',
    }),
  });
  const payload = session.getIdToken().decodePayload() as Record<string, string>;
  const username = payload['cognito:username'] || payload.sub;
  const user = new CognitoUser({ Username: username, Pool: pool });
  user.setSignInUserSession(session);
  const groupsRaw = payload['cognito:groups'];
  const groups = Array.isArray(groupsRaw)
    ? groupsRaw.map(String)
    : typeof groupsRaw === 'string' && groupsRaw
      ? [groupsRaw]
      : [];
  const displayName = repairUtf8Label(
    payload.name ||
      [payload.given_name, payload.family_name].filter(Boolean).join(' ').trim() ||
      (payload.email || '').split('@')[0] ||
      'Cliente',
  );
  const auth: AuthSession = {
    email: payload.email || payload['cognito:username'] || '',
    name: displayName,
    sub: payload.sub,
    idToken: tokens.id_token,
    accessToken: tokens.access_token,
    groups,
  };
  return { user, session, auth, displayName };
}

/**
 * Si la URL trae ?code=... (vuelta de Google/Cognito), intercambia tokens
 * y deja la sesión lista. Limpia el query string.
 */
export async function completeGoogleOAuthIfPresent(): Promise<boolean> {
  storageRemove(GOOGLE_RESUME_KEY);

  const url = new URL(window.location.href);
  const err = url.searchParams.get('error');
  const errDesc = url.searchParams.get('error_description');
  if (err) {
    showAuthToast(
      decodeURIComponent((errDesc || `Google: ${err}`).replace(/\+/g, ' ')),
    );
    clearPkce();
    cleanOAuthParams();
    ensureLoginHash();
    return false;
  }

  const code = url.searchParams.get('code');
  if (!code) return false;

  const pkce = readPkce();
  if (!pkce) {
    showAuthToast(
      'No se pudo retomar el login con Google en esta pestaña. Vuelve a «Continuar con Google».',
    );
    cleanOAuthParams();
    ensureLoginHash();
    return false;
  }

  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: cognitoConfig.clientId,
      code,
      redirect_uri: pkce.redirect,
      code_verifier: pkce.verifier,
    });
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
    let res: Response;
    try {
      res = await fetch(`${COGNITO_DOMAIN}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timeoutId);
    }
    if (!res.ok) {
      const text = await res.text();
      let detail = text || `Token HTTP ${res.status}`;
      try {
        const j = JSON.parse(text) as { error_description?: string; error?: string };
        detail = j.error_description || j.error || detail;
      } catch {
        /* raw */
      }
      throw new Error(detail);
    }
    const tokens = (await res.json()) as {
      id_token: string;
      access_token: string;
      refresh_token?: string;
    };
    clearPkce();
    // Quita sesión Cognito previa (otro correo) antes de fijar la nueva.
    clearCognitoBrowserStorage();
    const { auth, displayName } = sessionFromTokens(tokens);

    // Limpiar ?code= ya: si la API cuelga, la UI igual puede montar
    cleanOAuthParams();

    if (isAdminApp && !canAccessStaffApp(auth)) {
      logout();
      showAuthToast(
        'Tu cuenta no tiene acceso al panel. Usa el grupo técnico, administrador o cocinero.',
      );
      window.location.hash = '/login';
      return false;
    }

    setAuth(auth);
    showAuthToast('¡Bienvenido con Google!', 'ok');

    if (isAdminApp) {
      window.location.hash = `/${postAuthStaffScreen(auth)}`;
      return true;
    }

    // Cliente: siempre al home. No forzar «datos-cliente» tras Google —
    // si la cuenta ya existía, interrumpir con ese form era confuso; el celular
    // se pide en domicilio / Mi cuenta cuando haga falta.
    window.location.hash = `/${POST_AUTH_SCREEN}`;
    void hydrateClienteProfile(auth, { nombre: displayName });

    return true;
  } catch (e) {
    console.error(e);
    clearPkce();
    const aborted =
      e instanceof DOMException && e.name === 'AbortError'
        ? 'Tiempo de espera agotado al validar Google. Intenta de nuevo.'
        : null;
    showAuthToast(
      aborted ||
        (e instanceof Error ? e.message : 'No se pudo completar el login con Google.'),
    );
    cleanOAuthParams();
    ensureLoginHash();
    return false;
  }
}

function cleanOAuthParams(): void {
  const url = new URL(window.location.href);
  if (![...url.searchParams.keys()].length) return;
  url.search = '';
  window.history.replaceState({}, document.title, url.pathname + url.hash);
}
