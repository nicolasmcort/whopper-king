/** Registra Service Worker (vite-plugin-pwa). No-op en SSR / entornos sin SW. */
export async function registerPwa(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  // Tras Google (?code=): no activar SW todavía — una versión cacheada del
  // bundle dejaba «Completando inicio de sesión…» hasta Ctrl+Shift+R.
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.has('code') || q.has('error') || q.has('wk_boot')) return;
  } catch {
    /* ignore */
  }

  try {
    const { registerSW } = await import('virtual:pwa-register');
    registerSW({
      immediate: true,
      onNeedRefresh() {
        // Nueva versión del app shell: recargar para no mezclar bundles
        try {
          window.location.reload();
        } catch {
          /* ignore */
        }
      },
      onRegisteredSW(_url, registration) {
        if (!registration) return;
        // Revisa actualizaciones al volver a la pestaña
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void registration.update();
          }
        });
        // Pedir update al registrar (dev / deploys recientes)
        void registration.update();
      },
      onRegisterError(err) {
        console.warn('PWA register', err);
      },
    });
  } catch (e) {
    console.warn('PWA no disponible en este modo', e);
  }
}
