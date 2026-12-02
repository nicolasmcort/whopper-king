import {
  CognitoAccessToken,
  CognitoIdToken,
  CognitoRefreshToken,
  CognitoUser,
  CognitoUserPool,
  CognitoUserSession,
} from 'amazon-cognito-identity-js';
import { cognitoConfig } from './config';
import {
  canAccessStaffApp,
  clearCognitoBrowserStorage,
  postAuthStaffScreen,
  type AuthSession,
} from './cognito';
import {
  POST_AUTH_SCREEN,
  PROFILE_SETUP_SCREEN,
  isAdminApp,
} from '@/config/appRole';
import { hydrateClienteProfile, needsContactPhone } from './accountLifecycle';
import { logout, setAuth } from './session';
import { showAuthToast } from './uiToast';

const PKCE_KEY = 'wk_pkce_verifier';
const COGNITO_DOMAIN =
  'https://whopper-king-us-east-2hzxejbf7u.auth.us-east-2.amazoncognito.com';

const pool = new CognitoUserPool({
  UserPoolId: cognitoConfig.userPoolId,
  ClientId: cognitoConfig.clientId,
});

function redirectUri(): string {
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

async function createPkceChallenge(): Promise<string> {
  const random = crypto.getRandomValues(new Uint8Array(32));
  const verifier = base64Url(random);
  sessionStorage.setItem(PKCE_KEY, verifier);
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  );
  return base64Url(digest);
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
  const auth: AuthSession = {
    email: payload.email || payload['cognito:username'] || '',
    sub: payload.sub,
    idToken: tokens.id_token,
    accessToken: tokens.access_token,
    groups,
  };
  const displayName =
    payload.name ||
    [payload.given_name, payload.family_name].filter(Boolean).join(' ').trim() ||
    auth.email.split('@')[0] ||
    'Cliente';
  return { user, session, auth, displayName };
}

/** Redirige a Hosted UI Cognito → Google. */
export async function startGoogleSignIn(): Promise<void> {
  // Quita LastAuthUser / tokens de otro correo antes de abrir Google.
  clearCognitoBrowserStorage();
  const challenge = await createPkceChallenge();
  const params = new URLSearchParams({
    identity_provider: 'Google',
    redirect_uri: redirectUri(),
    response_type: 'code',
    client_id: cognitoConfig.clientId,
    scope: 'openid email profile',
    code_challenge_method: 'S256',
    code_challenge: challenge,
    // Permite elegir otra cuenta si la anterior fue denegada
    prompt: 'select_account',
  });
  window.location.assign(`${COGNITO_DOMAIN}/oauth2/authorize?${params}`);
}

/**
 * Si la URL trae ?code=... (vuelta de Google/Cognito), intercambia tokens
 * y deja la sesión lista. Limpia el query string.
 */
export async function completeGoogleOAuthIfPresent(): Promise<boolean> {
  const url = new URL(window.location.href);
  const err = url.searchParams.get('error');
  const errDesc = url.searchParams.get('error_description');
  if (err) {
    showAuthToast(errDesc || `Google: ${err}`);
    cleanOAuthParams();
    return false;
  }

  const code = url.searchParams.get('code');
  if (!code) return false;

  const verifier = sessionStorage.getItem(PKCE_KEY);
  if (!verifier) {
    showAuthToast('Sesión OAuth incompleta. Intenta de nuevo con Google.');
    cleanOAuthParams();
    return false;
  }

  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: cognitoConfig.clientId,
      code,
      redirect_uri: redirectUri(),
      code_verifier: verifier,
    });
    const res = await fetch(`${COGNITO_DOMAIN}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `Token HTTP ${res.status}`);
    }
    const tokens = (await res.json()) as {
      id_token: string;
      access_token: string;
      refresh_token?: string;
    };
    sessionStorage.removeItem(PKCE_KEY);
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

    // Cliente: completar nombre/teléfono en la UI (nunca window.prompt)
    window.location.hash = `/${PROFILE_SETUP_SCREEN}`;
    void hydrateClienteProfile(auth, { nombre: displayName }).then((cliente) => {
      if (cliente && !needsContactPhone(cliente.telefono)) {
        // Ya tenía celular en BD → ir al menú
        if (!window.location.hash.includes(POST_AUTH_SCREEN)) {
          window.location.hash = `/${POST_AUTH_SCREEN}`;
        }
      }
    });

    return true;
  } catch (e) {
    console.error(e);
    showAuthToast(
      e instanceof Error ? e.message : 'No se pudo completar el login con Google.',
    );
    cleanOAuthParams();
    return false;
  }
}

function cleanOAuthParams(): void {
  const url = new URL(window.location.href);
  if (![...url.searchParams.keys()].length) return;
  url.search = '';
  window.history.replaceState({}, document.title, url.pathname + url.hash);
}
