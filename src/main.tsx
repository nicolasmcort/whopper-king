import { StrictMode } from 'react';
import { MotionGlobalConfig } from 'framer-motion';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { APP_TITLE, isAdminApp } from '@/config/appRole';
import { completeGoogleOAuthIfPresent } from '@/shared/auth/googleOAuth';
import { bootstrapAuth } from '@/shared/auth/session';
import { preloadHomeScreen } from './screens';

// Check if we should skip animations based on URL parameters
const urlParams = new URLSearchParams(window.location.search);
const shouldSkipAnimations = urlParams.get('shouldSkipAnimations') === 'true';
const mode = urlParams.get('mode');
const isEditableMode = mode === 'editable';

// Disable animations for editable mode or when explicitly requested
if (shouldSkipAnimations || isEditableMode) {
  MotionGlobalConfig.skipAnimations = true;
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

void (async () => {
  preloadHomeScreen(isAdminApp ? 'admin' : 'client');
  try {
    const oauthDone = await Promise.race([
      completeGoogleOAuthIfPresent().then(() => true),
      new Promise<boolean>((resolve) => {
        window.setTimeout(() => resolve(false), 12_000);
      }),
    ]);
    if (!oauthDone) stripStuckOAuthQuery();
  } catch (e) {
    console.warn('oauth bootstrap', e);
    stripStuckOAuthQuery();
  }

  try {
    await Promise.race([
      bootstrapAuth(),
      new Promise<void>((resolve) => {
        window.setTimeout(() => resolve(), 8_000);
      }),
    ]);
  } catch (e) {
    console.warn('auth bootstrap', e);
  }

  const { getAuthState, markAuthReady } = await import('@/shared/auth/session');
  if (!getAuthState().ready) markAuthReady();

  // HU-002: enlace desde WhatsApp → abrir menú (pedido en la app, no en el chat)
  // QR de mesa: ?mesa=WK-01 → asigna mesa y abre escaneo/confirmación
  try {
    const params = new URLSearchParams(window.location.search);
    const mesaParam = params.get('mesa') || params.get('table') || params.get('placa');
    if (mesaParam) {
      const { setTableFromPlateCode, setFulfillment } = await import(
        '@/features/cart/state/store'
      );
      setFulfillment('local');
      if (setTableFromPlateCode(mesaParam)) {
        if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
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
      if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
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

  void import('@/shared/offline/registerPwa').then((m) => m.registerPwa());

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
})();
