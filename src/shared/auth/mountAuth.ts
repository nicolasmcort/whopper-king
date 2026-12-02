import {
  canAccessStaffApp,
  confirmSignUp,
  mapCognitoError,
  postAuthStaffScreen,
  signIn,
  signUp,
} from './cognito';
import {
  isAdminApp,
  isClientApp,
  POST_AUTH_SCREEN,
  PROFILE_SETUP_SCREEN,
} from '@/config/appRole';
import { saveAccountProfile } from '@/shared/account/profile';
import { hydrateClienteProfile, needsContactPhone } from './accountLifecycle';
import { startGoogleSignIn } from './googleOAuth';
import {
  PRIVACY_CONSENT_SUMMARY,
  storePrivacyConsent,
} from './privacyConsent';
import { MSG } from '@/shared/ui/userMessages';
import { logout, setAuth } from './session';
import { showAuthToast } from './uiToast';

function mountPrivacyConsentCheckbox(root: HTMLElement): () => void {
  if (root.querySelector('[data-proto-privacy-consent]')) return () => {};

  const host = document.createElement('label');
  host.setAttribute('data-proto-privacy-consent', '1');
  // flex:none + align-self + height:auto: evita que el shell (flex row stretch)
  // estire el label a toda la altura del viewport.
  host.style.cssText =
    'display:flex;align-items:flex-start;gap:10px;box-sizing:border-box;' +
    'flex:0 0 auto;align-self:stretch;height:auto;max-width:100%;' +
    'margin:8px 0 12px;padding:12px 14px;' +
    'background:#fff;border-radius:12px;box-shadow:inset 0 0 0 1px #e0bfb9;' +
    'font:600 12px/1.45 Manrope,system-ui,sans-serif;color:#5c534c;cursor:pointer;';

  const box = document.createElement('input');
  box.type = 'checkbox';
  box.setAttribute('data-proto-privacy-check', '1');
  box.style.cssText =
    'margin-top:2px;width:16px;height:16px;flex-shrink:0;accent-color:#b83d2c;';

  const text = document.createElement('span');
  text.style.cssText = 'flex:1 1 auto;min-width:0;';
  text.innerHTML = `${PRIVACY_CONSENT_SUMMARY} <button type="button" data-proto-privacy-link="1" style="display:inline;border:0;background:none;padding:0;font:inherit;font-weight:800;color:#b83d2c;text-decoration:underline;cursor:pointer">Ver política</button>`;

  host.append(box, text);

  // Preferir el bloque de campos del registro Figma; nunca el app-shell.
  const formBlock = root.querySelector<HTMLElement>('[data-figma-id="342:1849"]');
  const registerCta = root.querySelector<HTMLElement>(
    '[data-figma-id="342:1846"], [data-proto-action="registrar"]',
  );
  if (formBlock) {
    const spacer = formBlock.querySelector<HTMLElement>('[data-figma-id="342:1895"]');
    if (spacer) formBlock.insertBefore(host, spacer);
    else formBlock.appendChild(host);
  } else if (registerCta?.parentElement) {
    registerCta.parentElement.insertBefore(host, registerCta);
  } else {
    const scroll =
      root.querySelector<HTMLElement>('[data-proto-scroll]') ||
      root.querySelector<HTMLElement>('[data-figma-id="342:1828"]') ||
      root;
    scroll.appendChild(host);
  }

  return () => host.remove();
}

function fieldValues(root: HTMLElement): string[] {
  const all = [
    ...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'input.proto-field, textarea.proto-field, input[data-proto="input"], textarea[data-proto="input"]',
    ),
  ];
  if (all.length) return all.map((i) => i.value.trim());
  return [...root.querySelectorAll<HTMLInputElement>('input')].map((i) =>
    i.value.trim(),
  );
}

function looksLikeEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

async function afterAuth(
  session: Awaited<ReturnType<typeof signIn>>,
  nombre: string,
  telefono?: string,
  navigate?: (id: string) => void,
) {
  if (isAdminApp && !canAccessStaffApp(session)) {
    logout();
    showAuthToast(
      'Tu cuenta no tiene acceso al panel. Usa un correo del equipo o el grupo técnico, administrador o cocinero.',
    );
    return;
  }
  // Si había perfil de otro correo, se limpió en un logout previo; fijar sesión limpia
  setAuth(session);
  if (!isAdminApp) {
    const cliente = await hydrateClienteProfile(session, {
      nombre: nombre || session.email.split('@')[0] || 'Cliente',
      telefono,
    });
    if (!cliente) {
      showAuthToast(
        'Sesión OK, pero no se pudo sincronizar el perfil. Revisa la API.',
        'err',
      );
    } else {
      saveAccountProfile({
        nombre: cliente.nombre,
        telefono: cliente.telefono || telefono || '',
        correo: cliente.correo || session.email,
      });
    }
    showAuthToast('¡Bienvenido!', 'ok');
    const phone = cliente?.telefono || telefono;
    navigate?.(
      needsContactPhone(phone) ? PROFILE_SETUP_SCREEN : POST_AUTH_SCREEN,
    );
    return;
  }
  showAuthToast('¡Bienvenido!', 'ok');
  navigate?.(isAdminApp ? postAuthStaffScreen(session) : POST_AUTH_SCREEN);
}

/**
 * Intercepta login / registro del prototipo Figma y llama a Cognito + API.
 */
export function mountAuthForms(
  root: HTMLElement,
  screenId: string,
  navigate: (id: string) => void,
): () => void {
  if (screenId !== 'login' && screenId !== 'registro') return () => {};

  const cleanups: Array<() => void> = [];
  if (isClientApp && screenId === 'registro') {
    // Suspense puede montar el Figma tarde: reintentar anclar el checkbox.
    cleanups.push(mountPrivacyConsentCheckbox(root));
    const retries = [80, 200, 500, 1200].map((ms) =>
      window.setTimeout(() => {
        if (!root.querySelector('[data-proto-privacy-consent]')) {
          cleanups.push(mountPrivacyConsentCheckbox(root));
        }
      }, ms),
    );
    cleanups.push(() => retries.forEach((id) => window.clearTimeout(id)));
  }

  const onClick = async (e: MouseEvent) => {
    const t = e.target as HTMLElement | null;
    if (!t) return;

    if (t.closest('[data-proto-privacy-link]')) {
      e.preventDefault();
      e.stopPropagation();
      navigate('privacidad');
      return;
    }

    // Google → Cognito Hosted UI
    if (screenId === 'login' || screenId === 'registro') {
      const googleBtn = t.closest('[data-figma-id="585:2340"]') as HTMLElement | null;
      const labelBlob = normalize(
        `${t.textContent || ''} ${googleBtn?.textContent || ''} ${(t.closest('[data-proto-action]') as HTMLElement | null)?.getAttribute('data-proto-action') || ''}`,
      );
      if (googleBtn || labelBlob.includes('continuar con google') || labelBlob === 'google') {
        e.preventDefault();
        e.stopPropagation();
        void startGoogleSignIn().catch((err) => {
          showAuthToast(
            err instanceof Error ? err.message : MSG.noAbrioGoogle,
          );
        });
        return;
      }
    }

    const label = normalize(
      (t.closest('[data-proto-action]') as HTMLElement | null)?.getAttribute(
        'data-proto-action',
      ) ||
        t.textContent ||
        '',
    );

    const isLoginSubmit =
      screenId === 'login' &&
      (label.includes('iniciar') ||
        !!t.closest(
          '[data-figma-id="585:2384"], [data-figma-id="585:2385"], [data-figma-id="585:2386"]',
        ));

    const isRegisterSubmit =
      screenId === 'registro' &&
      (label.includes('registrar') || label.includes('crear cuenta'));

    if (!isLoginSubmit && !isRegisterSubmit) return;

    // En la app unificada antigua el toggle admin saltaba Cognito; ya no aplica.
    if (isLoginSubmit && !isAdminApp && root.querySelector('[data-proto-admin-selected="1"]')) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const vals = fieldValues(root);

    try {
      if (isLoginSubmit) {
        const email = vals.find(looksLikeEmail) || vals[0];
        const password =
          vals.find((v, i) => i > 0 && v.length >= 8 && !looksLikeEmail(v)) ||
          vals[1];
        if (!email || !looksLikeEmail(email) || !password) {
          showAuthToast(MSG.correoClave);
          return;
        }
        const session = await signIn(email, password);
        await afterAuth(session, email.split('@')[0], undefined, navigate);
        return;
      }

      if (isClientApp) {
        const checked = root.querySelector<HTMLInputElement>(
          '[data-proto-privacy-check]',
        )?.checked;
        if (!checked) {
          showAuthToast(MSG.autorizarDatos);
          return;
        }
      }

      // registro: nombre, correo, teléfono, contraseña
      const email = vals.find(looksLikeEmail);
      const password =
        vals.find((v) => v.length >= 8 && !looksLikeEmail(v) && !/\s/.test(v)) ||
        '';
      const name =
        vals.find(
          (v) =>
            v !== email &&
            v !== password &&
            /[a-zA-ZÁÉÍÓÚáéíóúÑñ]/.test(v) &&
            !/^\+?\d[\d\s-]{6,}$/.test(v),
        ) || '';
      const phoneRaw = vals.find((v) => {
        const digits = v.replace(/\D/g, '');
        return digits.length >= 7 && digits.length <= 15 && !looksLikeEmail(v);
      });
      const phone = phoneRaw ? phoneRaw.replace(/[^\d+]/g, '') : undefined;

      if (!name || !phone || phone.replace(/\D/g, '').length < 7) {
        showAuthToast(MSG.faltaNombreTelefono);
        return;
      }
      if (!email || !password) {
        showAuthToast(MSG.correoClave);
        return;
      }

      const result = await signUp({
        email,
        password,
        name,
      });

      if (!result.userConfirmed) {
        const code = window.prompt(
          'Te enviamos un código a tu correo. Pégalo aquí para confirmar la cuenta:',
        );
        if (!code) {
          showAuthToast('Registro pendiente de confirmación por correo.');
          return;
        }
        await confirmSignUp(email, code);
      }

      const session = await signIn(email, password);
      storePrivacyConsent();
      try {
        await afterAuth(session, name, phone, navigate);
      } catch {
        showAuthToast(MSG.noGuardoRegistro);
      }
    } catch (err) {
      showAuthToast(mapCognitoError(err));
    }
  };

  root.addEventListener('click', onClick, true);
  cleanups.push(() => root.removeEventListener('click', onClick, true));
  return () => cleanups.forEach((fn) => fn());
}

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
