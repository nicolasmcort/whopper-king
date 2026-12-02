/**
 * RNF-28 · Derechos del titular en pantalla Privacidad (móvil Figma).
 * Muestra fecha de autorización, exportar JSON y atajo a Mis datos.
 */
import {
  downloadClienteExportJson,
  exportMyClienteData,
  recordClienteConsentimiento,
  type Cliente,
} from '@/shared/api/clientApi';
import { apiFetch, ApiError } from '@/shared/api/client';
import { getAuthState, setCliente } from '@/shared/auth/session';
import { storePrivacyConsent } from '@/shared/auth/privacyConsent';
import { showAuthToast } from '@/shared/auth/uiToast';

function formatConsentDate(iso?: string | null): string {
  if (!iso) return 'Sin registro en servidor';
  try {
    return new Date(iso).toLocaleString('es-CO', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function mountPrivacyRights(root: HTMLElement): () => void {
  if (root.querySelector('[data-wk-privacy-rights]')) return () => {};

  const host = document.createElement('div');
  host.setAttribute('data-wk-privacy-rights', '1');
  host.style.cssText =
    'margin:12px 16px 8px;padding:14px 16px;border-radius:14px;background:#f5efe7;box-sizing:border-box;font:14px/1.45 system-ui,sans-serif;color:#29241f;';

  const title = document.createElement('div');
  title.style.cssText = 'font-weight:800;font-size:15px;margin-bottom:6px;';
  title.textContent = 'Tus derechos (Ley 1581)';

  const meta = document.createElement('p');
  meta.style.cssText = 'margin:0 0 10px;color:#635a52;font-size:13px;';
  meta.textContent = 'Cargando autorización…';

  const row = document.createElement('div');
  row.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

  const mkBtn = (label: string, soft = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = soft
      ? 'border:0;border-radius:12px;padding:12px 14px;font:700 13px/1.2 system-ui,sans-serif;background:#fff;color:#b83d2c;box-shadow:inset 0 0 0 1px #f5d3cb;cursor:pointer;'
      : 'border:0;border-radius:12px;padding:12px 14px;font:700 13px/1.2 system-ui,sans-serif;background:#b83d2c;color:#fff;cursor:pointer;';
    return b;
  };

  const btnExport = mkBtn('Descargar mis datos (JSON)');
  const btnConsent = mkBtn('Registrar / confirmar autorización', true);
  const btnDatos = mkBtn('Ir a Mis datos (consultar / corregir)', true);

  btnExport.addEventListener('click', () => {
    void (async () => {
      try {
        const data = await exportMyClienteData();
        downloadClienteExportJson(data);
        showAuthToast('Descarga lista', 'ok');
      } catch (e) {
        showAuthToast(
          e instanceof ApiError && e.status === 401
            ? 'Inicia sesión para exportar tus datos.'
            : e instanceof Error
              ? e.message
              : 'No se pudo exportar.',
        );
      }
    })();
  });

  btnConsent.addEventListener('click', () => {
    void (async () => {
      try {
        const next = await recordClienteConsentimiento();
        setCliente(next);
        storePrivacyConsent();
        meta.textContent = `Autorización registrada: ${formatConsentDate(next.consentimiento_fecha)}`;
        showAuthToast('Autorización guardada', 'ok');
      } catch (e) {
        showAuthToast(
          e instanceof ApiError && e.status === 401
            ? 'Inicia sesión para registrar la autorización.'
            : e instanceof Error
              ? e.message
              : 'No se pudo guardar.',
        );
      }
    })();
  });

  btnDatos.addEventListener('click', () => {
    window.dispatchEvent(
      new CustomEvent('wk-navigate', { detail: { id: 'mis-datos' } }),
    );
  });

  row.append(btnExport, btnConsent, btnDatos);
  host.append(title, meta, row);

  const insertBefore =
    root.querySelector<HTMLElement>('[data-figma-id="342:1597"]') ||
    root.querySelector<HTMLElement>('[data-proto-action="eliminar cuenta"]')
      ?.parentElement ||
    null;
  if (insertBefore?.parentElement) {
    insertBefore.parentElement.insertBefore(host, insertBefore);
  } else {
    const scroll = root.querySelector<HTMLElement>('[data-proto-scroll]') || root;
    scroll.appendChild(host);
  }

  void (async () => {
    const { auth, cliente } = getAuthState();
    if (!auth) {
      meta.textContent =
        'Inicia sesión para ver la fecha de tu autorización y exportar tus datos.';
      btnExport.disabled = true;
      btnConsent.disabled = true;
      return;
    }
    try {
      let me: Cliente = cliente || (await apiFetch<Cliente>('/api/v1/clientes/me'));
      if (!cliente) setCliente(me);
      if (me.consentimiento_tratamiento && me.consentimiento_fecha) {
        meta.textContent = `Autorización: ${formatConsentDate(me.consentimiento_fecha)}. Finalidad: gestionar pedidos, entregas y PQRS.`;
      } else {
        meta.textContent =
          'Aún no hay autorización con fecha en el servidor. Confírmala aquí (RNF-28).';
      }
    } catch {
      meta.textContent =
        'No se pudo cargar el perfil. Puedes intentar registrar la autorización o exportar cuando la API responda.';
    }
  })();

  return () => host.remove();
}
