/** Perfil de pedido rápido sin cuenta Cognito. */

export type GuestProfile = {
  nombre: string;
  telefono: string;
  /** Dirección opcional para este pedido (no es la libreta de la cuenta). */
  direccion?: string;
  detalle?: string;
};

const STORAGE_KEY = 'wk-guest-profile-v1';

function emit() {
  window.dispatchEvent(new Event('wk-guest-change'));
}

function normalizePhone(raw: string | undefined | null): string {
  return (raw || '').replace(/[^\d+]/g, '').trim();
}

export function normalizeGuestPhone(raw: string | undefined | null): string {
  return normalizePhone(raw);
}

export function isValidGuestPhone(raw: string | undefined | null): boolean {
  return normalizePhone(raw).replace(/\D/g, '').length >= 7;
}

export function readGuestProfile(): GuestProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestProfile>;
    const nombre = (parsed.nombre || '').trim();
    const telefono = normalizePhone(parsed.telefono);
    if (!nombre) return null;
    if (telefono && !isValidGuestPhone(telefono)) return null;
    return {
      nombre,
      telefono,
      direccion: (parsed.direccion || '').trim() || undefined,
      detalle: (parsed.detalle || '').trim() || undefined,
    };
  } catch {
    return null;
  }
}

export function hasGuestProfile(): boolean {
  return !!readGuestProfile();
}

export function saveGuestProfile(input: {
  nombre: string;
  telefono: string;
  direccion?: string;
  detalle?: string;
}): GuestProfile {
  const next: GuestProfile = {
    nombre: input.nombre.trim(),
    telefono: normalizePhone(input.telefono),
    direccion: (input.direccion || '').trim() || undefined,
    detalle: (input.detalle || '').trim() || undefined,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  emit();
  return next;
}

export function clearGuestProfile() {
  localStorage.removeItem(STORAGE_KEY);
  emit();
}

export function subscribeGuest(fn: () => void): () => void {
  window.addEventListener('wk-guest-change', fn);
  return () => window.removeEventListener('wk-guest-change', fn);
}
