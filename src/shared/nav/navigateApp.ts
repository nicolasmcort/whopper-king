/** Navegación al router de App (respeta replace en el historial interno). */
export function navigateApp(id: string, replace = false) {
  window.dispatchEvent(
    new CustomEvent('wk-navigate', { detail: { id, replace } }),
  );
}
