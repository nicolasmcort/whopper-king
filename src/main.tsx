import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { APP_TITLE, isAdminApp } from '@/config/appRole';
import {
  completeGoogleOAuthIfPresent,
  continueGoogleSignInAfterLogout,
  resumeGoogleSignInIfPending,
} from '@/shared/auth/googleOAuth';
import { bootstrapAuth, markAuthReady } from '@/shared/auth/session';
import { preloadHomeScreen } from './screens';

// Check if we should skip animations based on URL parameters
const urlParams = new URLSearchParams(window.location.search);
const shouldSkipAnimations = urlParams.get('shouldSkipAnimations') === 'true';
const mode = urlParams.get('mode');
const isEditableMode = mode === 'editable';

// Evita cargar framer-motion en el bundle inicial (Lighthouse TBT).
if (shouldSkipAnimations || isEditableMode) {
  void import('framer-motion').then(({ MotionGlobalConfig }) => {
    MotionGlobalConfig.skipAnimations = true;
  });
}

// Force light mode by removing dark class and preventing it from being added
document.documentElement.classList.remove('dark');

// Override the system preference detection
const forceLightMode = () => {
  // Always set dark mode to false regardless of localStorage or system preference
  document.documentElement.classList.toggle(
    'dark',
    false, // Force to false instead of checking localStorage or system preference
  );
};
const addBrokenImageHandler = () => {
  document.addEventListener(
    'error',
    function (e) {
      if (!(e.target instanceof HTMLImageElement)) return;
      const img = e.target;
      // No pintar el icono “imagen rota” sobre avatares / UI (ensucia Mi cuenta)
      if (img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = 'true';
      img.removeAttribute('src');
      img.alt = '';
      img.style.display = 'none';
      img.setAttribute('aria-hidden', 'true');
    },
    true,
  );
};

// Run immediately
forceLightMode();
addBrokenImageHandler();

// Also run when the DOM is loaded to ensure it applies
document.addEventListener('DOMContentLoaded', forceLightMode);

// Override system preference changes
const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
mediaQuery.addEventListener('change', forceLightMode);

document.title = APP_TITLE;
document.documentElement.dataset.appRole = isAdminApp ? 'admin' : 'client';

if (isAdminApp) {
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) icon.href = '/favicon-admin.svg';
  const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (theme) theme.content = '#2457c5';
  const desc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (desc) {
    desc.content =
      'Panel de administración Whopper King: inventario, historial y estadísticas del local.';
  }
}

function stripStuckOAuthQuery() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('code') && !url.searchParams.has('error')) return;
    url.search = '';
    window.history.replaceState({}, document.title, url.pathname + url.hash);
  } catch {
    /* ignore */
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

function setBootMessage(text: string) {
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
    admin ? 'background:#f7f9fb' : 'background:#f7f4ef',
  ].join(';');
  el.textContent = text;
}

function hideBootMessage() {
  try {
    // Marca para que el auto-forceEnter del HTML no dispare si ya entramos
    (window as unknown as { __wkBootDone?: boolean }).__wkBootDone = true;
    try {
      sessionStorage.removeItem('wk_force_enter');
    } catch {
      /* ignore */
    }
    document.getElementById('wk-boot')?.remove();
  } catch {
    /* ignore */
  }
}

function hasOAuthReturnParams(): boolean {
  try {
    const q = new URLSearchParams(window.location.search);
    return q.has('code') || q.has('error');
  } catch {
    return false;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let done = false;
    const timer = window.setTimeout(() => {
      if (done) return;
      done = true;
      resolve(fallback);
    }, ms);
    promise.then(
      (value) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

/**
 * Anti-pantalla-en-blanco / overlay eterno:
 * 1) Montar React YA.
 * 2) Si hay ?code=, completar OAuth SIN correr bootstrapAuth en paralelo
 *    (antes se pisaban: clearCognitoBrowserStorage vs getCurrentSession).
 * 3) Failsafe duro: quitar #wk-boot a los 2.5s pase lo que pase.
 */
preloadHomeScreen(isAdminApp ? 'admin' : 'client');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

const oauthReturn = hasOAuthReturnParams();
if (oauthReturn) {
  setBootMessage(
    new URLSearchParams(window.location.search).has('error')
      ? 'No se pudo iniciar sesión con Google…'
      : 'Completando inicio de sesión con Google…',
  );
}

// Nunca dejar el overlay más de 2.5s (el usuario no debería tener que recargar).
const bootFailsafe = window.setTimeout(() => {
  stripStuckOAuthQuery();
  hideBootMessage();
  try {
    markAuthReady();
  } catch {
    /* ignore */
  }
}, 2500);

void (async () => {
  try {
    // Quitar iframe de logout Cognito si quedó de un cierre de sesión reciente
    document.getElementById('wk-cognito-logout-frame')?.remove();

    // Tras Cognito /logout a página completa → authorize con selector de cuenta
    try {
      const picking = await continueGoogleSignInAfterLogout();
      if (picking) return; // navega fuera
    } catch (e) {
      console.warn('google pick resume', e);
    }

    try {
      const leaving = await withTimeout(resumeGoogleSignInIfPending(), 2000, false);
      if (leaving) {
        setBootMessage('Abriendo Google…');
        await new Promise<void>((r) => window.setTimeout(r, 1500));
        if (
          !window.location.hash ||
          window.location.hash === '#' ||
          window.location.hash === '#/'
        ) {
          window.location.hash = '/login';
        }
      }
    } catch (e) {
      console.warn('google resume', e);
    }

    if (oauthReturn) {
      // Solo OAuth: no lanzar bootstrapAuth a la vez (rompe el exchange del code).
      const ok = await withTimeout(completeGoogleOAuthIfPresent(), 8000, false);
      if (!ok) stripStuckOAuthQuery();
      markAuthReady();
    } else {
      void completeGoogleOAuthIfPresent().catch((e) => console.warn('oauth', e));
      await withTimeout(bootstrapAuth(), 6000, undefined);
      markAuthReady();
    }
  } catch (e) {
    console.warn('auth boot', e);
    stripStuckOAuthQuery();
    markAuthReady();
  } finally {
    window.clearTimeout(bootFailsafe);
    stripStuckOAuthQuery();
    hideBootMessage();
  }

  // HU-002 / QR mesa / WhatsApp
  try {
    const params = new URLSearchParams(window.location.search);
    const mesaParam = params.get('mesa') || params.get('table') || params.get('placa');
    if (mesaParam) {
      const { setTableFromPlateCode, setFulfillment } = await import(
        '@/features/cart/state/store'
      );
      setFulfillment('local');
      if (setTableFromPlateCode(mesaParam)) {
        if (
          !window.location.hash ||
          window.location.hash === '#' ||
          window.location.hash === '#/'
        ) {
          window.location.hash = '/escaneo-qr';
        }
      }
      params.delete('mesa');
      params.delete('table');
      params.delete('placa');
      const q = params.toString();
      window.history.replaceState(
        {},
        document.title,
        `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`,
      );
    }
    if (params.get('from') === 'whatsapp' || params.get('canal') === 'domicilio') {
      const { setFulfillment } = await import('@/features/cart/state/store');
      if (params.get('canal') === 'domicilio' || params.get('from') === 'whatsapp') {
        setFulfillment('domicilio');
      }
      if (
        !window.location.hash ||
        window.location.hash === '#' ||
        window.location.hash === '#/'
      ) {
        window.location.hash = '/menu';
      }
      params.delete('from');
      params.delete('canal');
      const q = params.toString();
      window.history.replaceState(
        {},
        document.title,
        `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`,
      );
    }
  } catch (e) {
    console.warn('deep-link entry', e);
  }

  // No re-registrar SW en el mismo tick del retorno OAuth (caché vieja
  // dejaba el overlay «Completando…» hasta Ctrl+Shift+R).
  if (!oauthReturn) {
    void import('@/shared/offline/registerPwa').then((m) => m.registerPwa());
  } else {
    window.setTimeout(() => {
      void import('@/shared/offline/registerPwa').then((m) => m.registerPwa());
    }, 8000);
  }
})();
