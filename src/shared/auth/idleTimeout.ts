/**
 * RNF-27 — cierre de sesión tras 15 min de inactividad en equipos compartidos (admin/caja).
 */
import { isAdminApp } from '@/config/appRole';
import { getAuthState, logout, subscribeAuth } from './session';
import { showAuthToast } from './uiToast';

const IDLE_MS = 15 * 60 * 1000;
const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = [
  'pointerdown',
  'keydown',
  'touchstart',
  'mousemove',
  'scroll',
  'wheel',
];

let timer: number | null = null;
let started = false;
let lastActivity = 0;

function clearTimer() {
  if (timer != null) {
    window.clearTimeout(timer);
    timer = null;
  }
}

function onIdle() {
  const { auth } = getAuthState();
  if (!auth) return;
  logout();
  showAuthToast(
    'Cerramos la sesión por inactividad (15 min). Vuelve a entrar si sigues en el equipo.',
    'ok',
  );
  window.dispatchEvent(
    new CustomEvent('wk-navigate', { detail: { id: 'login', replace: true } }),
  );
}

function bump() {
  lastActivity = Date.now();
  clearTimer();
  const { auth } = getAuthState();
  if (!auth) return;
  timer = window.setTimeout(onIdle, IDLE_MS);
}

/**
 * Activa el vigilante solo en el build admin y solo con sesión de personal.
 * Seguro llamar una vez desde App.
 */
export function startAdminIdleTimeout(): () => void {
  if (!isAdminApp || started) {
    return () => {};
  }
  started = true;

  const onActivity = () => bump();
  for (const ev of ACTIVITY_EVENTS) {
    window.addEventListener(ev, onActivity, { passive: true, capture: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') bump();
  });

  const unsub = subscribeAuth(() => {
    const { auth } = getAuthState();
    if (auth) bump();
    else clearTimer();
  });

  if (getAuthState().auth) bump();

  return () => {
    started = false;
    clearTimer();
    unsub();
    for (const ev of ACTIVITY_EVENTS) {
      window.removeEventListener(ev, onActivity, true);
    }
  };
}

/** Solo tests / depuración. */
export function _idleDebug() {
  return { lastActivity, remainingMs: timer == null ? null : IDLE_MS - (Date.now() - lastActivity) };
}
