/** Registra Service Worker (vite-plugin-pwa). No-op en SSR / entornos sin SW. */
export async function registerPwa(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const { registerSW } = await import('virtual:pwa-register');
    registerSW({
      immediate: true,
      onRegisteredSW(_url, registration) {
        if (!registration) return;
        // Revisa actualizaciones al volver a la pestaña
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void registration.update();
          }
        });
      },
      onRegisterError(err) {
        console.warn('PWA register', err);
      },
    });
  } catch (e) {
    console.warn('PWA no disponible en este modo', e);
  }
}
