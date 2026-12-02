import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserAttribute,
  CognitoUserPool,
  CognitoUserSession,
} from 'amazon-cognito-identity-js';
import { cognitoConfig } from './config';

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

function sessionToAuth(session: CognitoUserSession): AuthSession {
  const id = session.getIdToken();
  const payload = id.decodePayload() as Record<string, unknown>;
  return {
    email: String(payload.email || payload['cognito:username'] || ''),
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
  try {
    sessionStorage.removeItem('wk_pkce_verifier');
  } catch {
    /* ignore */
  }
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
    user.getSession((err: Error | null, session: CognitoUserSession | null) => {
      if (err || !session || !session.isValid()) {
        resolve(null);
        return;
      }
      resolve(sessionToAuth(session));
    });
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
  switch (code) {
    case 'UserNotConfirmedException':
      return 'Confirma tu correo con el código que te enviamos.';
    case 'NotAuthorizedException':
      return 'Correo o contraseña incorrectos.';
    case 'UsernameExistsException':
      return 'Ese correo ya está registrado.';
    case 'InvalidPasswordException':
      return 'La contraseña no cumple la política (mín. 8, mayúscula, minúscula y número).';
    case 'CodeMismatchException':
      return 'Código de verificación incorrecto.';
    case 'UserNotFoundException':
      return 'No hay una cuenta con ese correo.';
    default:
      return e.message || 'Error de autenticación.';
  }
}
