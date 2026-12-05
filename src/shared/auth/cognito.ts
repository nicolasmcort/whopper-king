import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserAttribute,
  CognitoUserPool,
  CognitoUserSession,
} from 'amazon-cognito-identity-js';
import { cognitoConfig, cognitoDomain } from './config';
import { repairUtf8Label } from './textEncoding';

const pool = new CognitoUserPool({
  UserPoolId: cognitoConfig.userPoolId,
  ClientId: cognitoConfig.clientId,
});

function userFromEmail(email: string): CognitoUser {
  return new CognitoUser({ Username: email.trim().toLowerCase(), Pool: pool });
}

/** Grupos Cognito de negocio (cliente / personal del local). */
export const COGNITO_GROUP_CLIENTE = 'cliente';
export const COGNITO_GROUP_ADMIN = 'administrador';
export const COGNITO_GROUP_TECNICO = 'tecnico';
export const COGNITO_GROUP_COCINERO = 'cocinero';

export type StaffRole = 'tecnico' | 'administrador' | 'cocinero';
export type StaffPanel = 'admin' | 'cocina';

/**
 * Correos del equipo → rol efectivo `tecnico` (pueden cambiar entre paneles).
 * Comparación case-insensitive.
 */
export const ADMIN_EMAIL_ALLOWLIST = [
  'juamador@unal.edu.co',
  'frgarciaa@unal.edu.co',
  'kolayap@unal.edu.co',
  'durbanos@unal.edu.co',
  'saherrerav@unal.edu.co',
  'evmunoz@unal.edu.co',
] as const;

export const TEAM_EMAIL_ALLOWLIST = ADMIN_EMAIL_ALLOWLIST;

const PANEL_STORAGE_KEY = 'wk_staff_panel';

export type AuthSession = {
  email: string;
  /** Claim `name` / given+family del id token (Google u otros). */
  name?: string;
  sub: string;
  idToken: string;
  accessToken: string;
  /** Claim `cognito:groups` del id token. */
  groups: string[];
};

function groupsFromPayload(payload: Record<string, unknown>): string[] {
  const raw = payload['cognito:groups'];
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string' && raw) return [raw];
  return [];
}

function nameFromPayload(payload: Record<string, unknown>): string {
  const full = repairUtf8Label(String(payload.name || ''));
  if (full) return full;
  const given = repairUtf8Label(String(payload.given_name || ''));
  const family = repairUtf8Label(String(payload.family_name || ''));
  return [given, family].filter(Boolean).join(' ').trim();
}

function sessionToAuth(session: CognitoUserSession): AuthSession {
  const id = session.getIdToken();
  const payload = id.decodePayload() as Record<string, unknown>;
  const name = nameFromPayload(payload);
  return {
    email: String(payload.email || payload['cognito:username'] || ''),
    ...(name ? { name } : {}),
    sub: String(payload.sub),
    idToken: id.getJwtToken(),
    accessToken: session.getAccessToken().getJwtToken(),
    groups: groupsFromPayload(payload),
  };
}

export function isAllowlistedAdminEmail(email: string | null | undefined): boolean {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return false;
  return (TEAM_EMAIL_ALLOWLIST as readonly string[]).includes(normalized);
}

/** Rol efectivo del personal. Prioridad: grupos Cognito > allowlist (= tecnico). */
export function getStaffRole(auth: AuthSession | null | undefined): StaffRole | null {
  if (!auth) return null;
  const g = auth.groups || [];
  if (g.includes(COGNITO_GROUP_TECNICO)) return 'tecnico';
  if (g.includes(COGNITO_GROUP_ADMIN)) return 'administrador';
  if (g.includes(COGNITO_GROUP_COCINERO)) return 'cocinero';
  if (isAllowlistedAdminEmail(auth.email)) return 'tecnico';
  return null;
}

/** Puede entrar al build admin (cualquier rol de personal). */
export function canAccessStaffApp(auth: AuthSession | null | undefined): boolean {
  return getStaffRole(auth) != null;
}

export function canAccessAdminPanel(auth: AuthSession | null | undefined): boolean {
  const role = getStaffRole(auth);
  return role === 'tecnico' || role === 'administrador';
}

export function canAccessCocinaPanel(auth: AuthSession | null | undefined): boolean {
  const role = getStaffRole(auth);
  return role === 'tecnico' || role === 'cocinero' || role === 'administrador';
}

/** Compat: entrar al build admin = personal del local. */
export function isAdminSession(auth: AuthSession | null | undefined): boolean {
  return canAccessStaffApp(auth);
}

export function getStoredStaffPanel(): StaffPanel | null {
  try {
    const v = sessionStorage.getItem(PANEL_STORAGE_KEY);
    if (v === 'admin' || v === 'cocina') return v;
  } catch {
    /* ignore */
  }
  return null;
}

export function setStoredStaffPanel(panel: StaffPanel): void {
  try {
    sessionStorage.setItem(PANEL_STORAGE_KEY, panel);
  } catch {
    /* ignore */
  }
}

/** Destino tras login en el build admin, según rol y último panel del técnico. */
export function postAuthStaffScreen(auth: AuthSession | null | undefined): string {
  const role = getStaffRole(auth);
  if (role === 'cocinero') {
    setStoredStaffPanel('cocina');
    return 'cocina';
  }
  if (role === 'administrador') {
    setStoredStaffPanel('admin');
    return 'inventario';
  }
  // tecnico
  const last = getStoredStaffPanel();
  if (last === 'cocina') return 'cocina';
  return 'inventario';
}

export function signUp(params: {
  email: string;
  password: string;
  name: string;
}): Promise<{ userConfirmed: boolean; userSub: string }> {
  const { email, password, name } = params;
  // Solo attrs estándar del pool (email + name). Teléfono vive en Neon/BD.
  const attrs = [
    new CognitoUserAttribute({ Name: 'email', Value: email.trim().toLowerCase() }),
    new CognitoUserAttribute({ Name: 'name', Value: name.trim() }),
  ];
  return new Promise((resolve, reject) => {
    pool.signUp(email.trim().toLowerCase(), password, attrs, [], (err, result) => {
      if (err || !result) {
        reject(err ?? new Error('Registro fallido'));
        return;
      }
      resolve({
        userConfirmed: result.userConfirmed,
        userSub: result.userSub,
      });
    });
  });
}

export function confirmSignUp(email: string, code: string): Promise<void> {
  const user = userFromEmail(email);
  return new Promise((resolve, reject) => {
    user.confirmRegistration(code.trim(), true, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

/**
 * Borra todas las claves Cognito del clientId en localStorage/sessionStorage.
 * Evita que un correo denegado (p. ej. personal) deje LastAuthUser y bloquee
 * el siguiente login con una cuenta autorizada.
 */
export function clearCognitoBrowserStorage(): void {
  const clientId = cognitoConfig.clientId;
  const stores: Storage[] = [];
  try {
    stores.push(window.localStorage);
  } catch {
    /* ignore */
  }
  try {
    stores.push(window.sessionStorage);
  } catch {
    /* ignore */
  }
  for (const store of stores) {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k) continue;
      if (
        k.includes('CognitoIdentityServiceProvider') &&
        (k.includes(clientId) || !clientId)
      ) {
        keys.push(k);
      }
    }
    keys.forEach((k) => store.removeItem(k));
  }
  // No borrar wk_pkce_verifier aquí: hace falta al volver de Google/Cognito.
}

export function signIn(email: string, password: string): Promise<AuthSession> {
  // Limpia sesión previa (otro correo) antes de autenticar.
  clearCognitoBrowserStorage();
  const user = userFromEmail(email);
  const details = new AuthenticationDetails({
    Username: email.trim().toLowerCase(),
    Password: password,
  });
  return new Promise((resolve, reject) => {
    user.authenticateUser(details, {
      onSuccess: (session) => resolve(sessionToAuth(session)),
      onFailure: (err) => reject(err),
      newPasswordRequired: () =>
        reject(new Error('Debes definir una contraseña nueva (reto Cognito)')),
    });
  });
}

export function getCurrentSession(): Promise<AuthSession | null> {
  const user = pool.getCurrentUser();
  if (!user) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: AuthSession | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    // Failsafe: getSession a veces no llama el callback tras limpiezas de storage
    const timer = window.setTimeout(() => finish(null), 4000);
    try {
      user.getSession((err: Error | null, session: CognitoUserSession | null) => {
        window.clearTimeout(timer);
        if (err || !session || !session.isValid()) {
          finish(null);
          return;
        }
        try {
          finish(sessionToAuth(session));
        } catch {
          finish(null);
        }
      });
    } catch {
      window.clearTimeout(timer);
      finish(null);
    }
  });
}

export function getIdToken(): Promise<string | null> {
  return getCurrentSession().then((s) => s?.idToken ?? null);
}

export function signOut(): void {
  try {
    pool.getCurrentUser()?.signOut();
  } catch {
    /* ignore */
  }
  clearCognitoBrowserStorage();
}

/**
 * URL del endpoint /logout del Hosted UI.
 * Necesario para soltar la cookie SSO; si no, Google reusa la cuenta anterior.
 * logout_uri debe coincidir con Allowed sign-out URLs (= callbacks habituales).
 */
export function buildCognitoLogoutUrl(logoutUri?: string): string {
  const uri = logoutUri || `${window.location.origin}/`;
  const params = new URLSearchParams({
    client_id: cognitoConfig.clientId,
    logout_uri: uri.endsWith('/') ? uri : `${uri}/`,
  });
  return `${cognitoDomain.replace(/\/$/, '')}/logout?${params}`;
}

/** Baja del usuario autenticado en Cognito (requiere sesión válida). */
export function deleteCurrentUser(): Promise<void> {
  const user = pool.getCurrentUser();
  if (!user) return Promise.resolve();
  return new Promise((resolve, reject) => {
    user.getSession((err: Error | null, session: CognitoUserSession | null) => {
      if (err || !session || !session.isValid()) {
        reject(err ?? new Error('Sesión Cognito inválida'));
        return;
      }
      user.deleteUser((delErr) => {
        if (delErr) reject(delErr);
        else resolve();
      });
    });
  });
}

export function mapCognitoError(err: unknown): string {
  const e = err as { code?: string; message?: string; name?: string };
  const code = e.code || e.name || '';
  const raw = (e.message || '').toLowerCase();
  switch (code) {
    case 'UserNotConfirmedException':
      return 'Confirma tu correo con el código que te enviamos.';
    case 'NotAuthorizedException':
      return 'Correo o contraseña incorrectos.';
    case 'UsernameExistsException':
      return 'Ese correo ya está registrado. Inicia sesión o recupera la contraseña.';
    case 'InvalidPasswordException':
      return 'La contraseña debe tener mínimo 8 caracteres, con mayúscula, minúscula y número.';
    case 'InvalidParameterException':
      if (raw.includes('password')) {
        return 'La contraseña debe tener mínimo 8 caracteres, con mayúscula, minúscula y número.';
      }
      if (raw.includes('email')) {
        return 'Revisa el correo: debe ser válido (ej. nombre@correo.com).';
      }
      return 'Revisa los datos del formulario e intenta de nuevo.';
    case 'CodeMismatchException':
      return 'Código de verificación incorrecto. Revisa el correo e intenta otra vez.';
    case 'ExpiredCodeException':
      return 'El código expiró. Regístrate de nuevo para recibir uno nuevo.';
    case 'UserNotFoundException':
      return 'No hay una cuenta con ese correo.';
    case 'LimitExceededException':
    case 'TooManyRequestsException':
      return 'Demasiados intentos. Espera un momento e intenta de nuevo.';
    default:
      if (raw.includes('password')) {
        return 'La contraseña debe tener mínimo 8 caracteres, con mayúscula, minúscula y número.';
      }
      return e.message || 'No se pudo completar el registro o el inicio de sesión.';
  }
}
