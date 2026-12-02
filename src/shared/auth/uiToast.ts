/** Toast mínimo sin dependencias de pantalla Figma. RNF-08 / RNF-09: alert + texto. */
export function showAuthToast(message: string, kind: 'ok' | 'err' = 'err') {
  const existing = document.getElementById('wk-auth-toast');
  existing?.remove();
  const el = document.createElement('div');
  el.id = 'wk-auth-toast';
  el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  el.setAttribute('aria-live', kind === 'err' ? 'assertive' : 'polite');

  const icon = document.createElement('span');
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = kind === 'ok' ? '✓' : '!';
  Object.assign(icon.style, {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '22px',
    height: '22px',
    borderRadius: '999px',
    background: 'rgba(255,255,255,0.22)',
    fontSize: '14px',
    fontWeight: '800',
    flexShrink: '0',
  } as CSSStyleDeclaration);

  const text = document.createElement('span');
  text.textContent = message;

  el.append(icon, text);
  Object.assign(el.style, {
    position: 'fixed',
    left: '50%',
    bottom: '88px',
    transform: 'translateX(-50%)',
    zIndex: '9999',
    maxWidth: 'min(360px, 92vw)',
    padding: '12px 16px',
    borderRadius: '12px',
    background: kind === 'ok' ? '#166534' : '#9f1239',
    color: '#fff',
    fontFamily: "'Manrope', system-ui, sans-serif",
    fontSize: '16px',
    fontWeight: '600',
    lineHeight: '1.35',
    boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
    textAlign: 'left',
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
  } as CSSStyleDeclaration);
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 4800);
}
