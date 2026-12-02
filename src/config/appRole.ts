import { isAdminScreen } from '../responsive';

/** Rol de esta build: cliente (menú/pedidos) o admin (inventario/stats). */
export type AppRole = 'client' | 'admin';

export const APP_ROLE: AppRole =
  import.meta.env.VITE_APP_ROLE === 'admin' ? 'admin' : 'client';

export const isClientApp = APP_ROLE === 'client';
export const isAdminApp = APP_ROLE === 'admin';

/**
 * Pantalla inicial.
 * Cliente: menú público (pedido rápido sin cuenta).
 * Admin: login obligatorio.
 */
export const HOME_SCREEN = isAdminApp ? 'login' : 'whopper-inicio';

/** Destino tras autenticación Cognito (perfil completo). */
export const POST_AUTH_SCREEN = isAdminApp ? 'inventario' : 'whopper-inicio';

/** Si falta celular tras login/Google → completar datos en UI. */
export const PROFILE_SETUP_SCREEN = 'datos-cliente';

/** Panel “logueado” (admin); en cliente es el home público. */
export const PANEL_HOME = isAdminApp ? 'inventario' : 'whopper-inicio';

export const APP_TITLE = isAdminApp
  ? 'Whopper King - Administración'
  : 'Whopper King';

const PROD_CLIENT = 'https://whopper-king.pages.dev';
const PROD_ADMIN = 'https://whopper-king-admin.pages.dev';
const DEV_CLIENT = 'http://127.0.0.1:5173';
const DEV_ADMIN = 'http://127.0.0.1:5174';

/**
 * URL del otro front (cliente ↔ admin).
 * - En producción nunca devolvemos loopback (evita que .env.*.local contamine el build).
 * - En dev, pages.dev se reescribe a Vite local.
 */
function resolveSiblingAppUrl(): string {
  const raw = (import.meta.env.VITE_SIBLING_APP_URL || '').replace(/\/$/, '');
  const fallbackProd = isAdminApp ? PROD_CLIENT : PROD_ADMIN;
  const fallbackDev = isAdminApp ? DEV_CLIENT : DEV_ADMIN;

  if (import.meta.env.PROD) {
    if (!raw || /localhost|127\.0\.0\.1/i.test(raw)) return fallbackProd;
    return raw;
  }

  if (!raw) return fallbackDev;
  if (/whopper-king-admin\.pages\.dev/i.test(raw)) return DEV_ADMIN;
  if (/whopper-king\.pages\.dev/i.test(raw)) return DEV_CLIENT;
  return raw;
}

export const SIBLING_APP_URL = resolveSiblingAppUrl();

/** Pantallas de auth compartidas entre ambas apps. */
const SHARED_SCREENS = new Set([
  'login',
  'registro',
  'recuperar-contrasena',
  'sms-telefono',
  'correo-cambiar',
]);

export function isScreenAllowed(id: string): boolean {
  if (SHARED_SCREENS.has(id)) return true;
  const admin = isAdminScreen(id);
  return isAdminApp ? admin : !admin;
}

export function openSiblingApp(): void {
  if (!SIBLING_APP_URL) return;
  window.location.href = SIBLING_APP_URL;
}
