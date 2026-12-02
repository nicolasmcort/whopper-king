import { getAuthState } from '@/shared/auth/session';
import type { Cliente } from '@/shared/api/clientApi';

export type AccountContact = {
  nombre: string;
  telefono: string;
  correo: string;
};

export type NotifyChannel = 'whatsapp' | 'sms';

const PROFILE_STORAGE_KEY = 'wk-account-profile-v1';

type StoredProfile = AccountContact & {
  notify: NotifyChannel;
};

function readStored(): Partial<StoredProfile> | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<StoredProfile>;
  } catch {
    return null;
  }
}

function writeStored(next: StoredProfile | null) {
  try {
    if (!next) localStorage.removeItem(PROFILE_STORAGE_KEY);
    else localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('wk-profile-change'));
  } catch {
    /* ignore */
  }
}

function emptyContact(correo = ''): AccountContact {
  return { nombre: '', telefono: '', correo };
}

/**
 * Preferencia: perfil local → cliente API → sesión Cognito.
 * Sin datos demo: si no hay sesión, campos vacíos.
 */
export function getAccountContact(): AccountContact {
  const stored = readStored();
  const { cliente, auth } = getAuthState();

  const correo =
    (stored?.correo || '').trim() ||
    (cliente?.correo || '').trim() ||
    (auth?.email || '').trim() ||
    '';

  const nombre =
    (stored?.nombre || '').trim() ||
    (cliente?.nombre || '').trim() ||
    (correo ? correo.split('@')[0] : '') ||
    '';

  const telefono =
    (stored?.telefono || '').trim() ||
    (cliente?.telefono || '').trim() ||
    '';

  if (!auth && !cliente && !stored) return emptyContact();

  return { nombre, telefono, correo };
}

export function getNotifyChannel(): NotifyChannel {
  const stored = readStored();
  return stored?.notify === 'sms' ? 'sms' : 'whatsapp';
}

export function saveAccountProfile(input: {
  nombre: string;
  telefono: string;
  correo: string;
  notify?: NotifyChannel;
}) {
  const prev = readStored();
  const next: StoredProfile = {
    nombre: input.nombre.trim(),
    telefono: input.telefono.trim(),
    correo: input.correo.trim(),
    notify: input.notify === 'sms' || input.notify === 'whatsapp'
      ? input.notify
      : prev?.notify === 'sms'
        ? 'sms'
        : 'whatsapp',
  };
  writeStored(next);
  return next;
}

export function syncProfileFromCliente(cliente: Pick<Cliente, 'nombre' | 'telefono' | 'correo'>) {
  const prev = readStored();
  writeStored({
    nombre: (cliente.nombre || '').trim(),
    telefono: (cliente.telefono || '').trim(),
    correo: (cliente.correo || '').trim(),
    notify: prev?.notify === 'sms' ? 'sms' : 'whatsapp',
  });
}

export function clearAccountProfile() {
  writeStored(null);
}

export function subscribeProfile(fn: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === PROFILE_STORAGE_KEY || e.key === null) fn();
  };
  window.addEventListener('wk-profile-change', fn);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('wk-profile-change', fn);
    window.removeEventListener('storage', onStorage);
  };
}
