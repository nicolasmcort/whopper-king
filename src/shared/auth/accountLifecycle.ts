import { clearAccountProfile, syncProfileFromCliente } from '@/shared/account/profile';
import { clearAddresses } from '@/shared/account/addresses';
import {
  deleteMyCliente,
  ensureClienteProfile,
  type Cliente,
} from '@/shared/api/clientApi';
import { clearGuestProfile } from '@/shared/account/guest';
import { PROFILE_SETUP_SCREEN, isAdminApp } from '@/config/appRole';
import { deleteCurrentUser, type AuthSession } from './cognito';
import { getAuthState, logout, setCliente } from './session';
import { repairUtf8Label } from './textEncoding';
import { showAuthToast } from './uiToast';

function normalizePhone(raw: string | undefined | null): string {
  return (raw || '').replace(/[^\d+]/g, '').trim();
}

/** True si el perfil de cuenta aún no tiene un celular usable. */
export function needsContactPhone(current?: string | null): boolean {
  return normalizePhone(current).replace(/\D/g, '').length < 7;
}

/** Abre la pantalla de nombre/teléfono dentro de la UI (sin prompt del navegador). */
export function openContactDetailsScreen(replace = true) {
  window.dispatchEvent(
    new CustomEvent('wk-navigate', {
      detail: { id: PROFILE_SETUP_SCREEN, replace },
    }),
  );
}

export async function hydrateClienteProfile(
  session: AuthSession,
  opts?: { nombre?: string; telefono?: string },
): Promise<Cliente | null> {
  const nombre =
    repairUtf8Label(opts?.nombre || '') ||
    session.email.split('@')[0] ||
    'Cliente';
  const telefono = normalizePhone(opts?.telefono) || undefined;

  try {
    const cliente = await ensureClienteProfile({ nombre, telefono });
    setCliente(cliente);
    syncProfileFromCliente(cliente);
    try {
      const { pullDireccionesFromApi } = await import(
        '@/shared/account/addressSync'
      );
      await pullDireccionesFromApi();
    } catch {
      /* direcciones opcionales en este paso */
    }
    return cliente;
  } catch (e) {
    console.warn('hydrateClienteProfile', e);
    syncProfileFromCliente({
      correo: session.email,
      nombre,
      telefono: telefono || null,
    });
    return null;
  }
}

export function performLogout(opts?: { toast?: boolean; clearHostedUi?: boolean }) {
  clearAccountProfile();
  clearGuestProfile();
  if (opts?.toast !== false) showAuthToast('Sesión cerrada', 'ok');
  // Limpia Hosted UI en iframe (index.html no monta React dentro del iframe).
  // El siguiente Google usa prompt=select_account para elegir correo.
  logout({
    clearHostedUi: opts?.clearHostedUi !== false,
    afterHash: isAdminApp ? '#/login' : '#/whopper-inicio',
  });
}

/** Borra perfil BD + usuario Cognito y cierra sesión. */
export async function performDeleteAccount(): Promise<boolean> {
  const { auth, cliente } = getAuthState();
  if (!auth) {
    performLogout({ toast: false });
    clearAddresses();
    showAuthToast('No hay sesión activa.');
    return false;
  }

  try {
    if (cliente?.id_cliente) {
      await deleteMyCliente(cliente.id_cliente);
    } else {
      try {
        const me = await ensureClienteProfile({
          nombre: auth.email.split('@')[0] || 'Cliente',
        });
        await deleteMyCliente(me.id_cliente);
      } catch {
        /* puede no existir en BD */
      }
    }
  } catch (e) {
    console.warn('delete BD', e);
    showAuthToast(
      e instanceof Error ? e.message : 'No se pudo borrar el perfil en el servidor.',
    );
    return false;
  }

  try {
    await deleteCurrentUser();
  } catch (e) {
    console.warn('delete Cognito', e);
  }

  clearAddresses();
  clearAccountProfile();
  clearGuestProfile();
  logout();
  showAuthToast('Cuenta eliminada', 'ok');
  return true;
}
