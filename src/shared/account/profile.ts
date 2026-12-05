import { getAuthState } from '@/shared/auth/session';
import { repairUtf8Label } from '@/shared/auth/textEncoding';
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

  const nombre = repairUtf8Label(
    (stored?.nombre || '').trim() ||
      (cliente?.nombre || '').trim() ||
      (auth?.name || '').trim() ||
      (correo ? correo.split('@')[0] : '') ||
      '',
  );

  const telefono =
    (stored?.telefono || '').trim() ||
    (cliente?.telefono || '').trim() ||
    '';

  if (!auth && !cliente && !stored) return emptyContact();

  return { nombre, telefono, correo };
}

/** Iniciales 1–2 letras para avatar (nombre → local del correo). */
export function accountInitials(fallback = '?'): string {
  const { nombre, correo } = getAccountContact();
  const authEmail = (getAuthState().auth?.email || '').trim();
  const source = (nombre || authEmail || correo || '').trim();
  if (!source) return fallback;

  const letter = (s: string) => {
    const m = s.normalize('NFD').replace(/\p{M}/gu, '').match(/[A-Za-z0-9]/);
    return m ? m[0].toUpperCase() : '';
  };

  if (source.includes('@')) {
    const local = source.split('@')[0] || '';
    const bits = local.split(/[._+\-]+/).filter(Boolean);
    if (bits.length >= 2) {
      const a = letter(bits[0]);
      const b = letter(bits[1]);
      if (a && b) return a + b;
    }
    const compact = bits.join('') || local;
    const a = letter(compact);
    const b = letter(compact.slice(1)) || a;
    return a ? a + (b || a) : fallback;
  }

  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const a = letter(words[0]);
    const b = letter(words[1]);
    if (a && b) return a + b;
  }
  const one = words[0] || source;
  const a = letter(one);
  const b = letter(one.slice(1)) || a;
  return a ? a + (b || a) : fallback;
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
    nombre: repairUtf8Label(input.nombre),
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
    nombre: repairUtf8Label(cliente.nombre || ''),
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
