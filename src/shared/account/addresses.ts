/** Direcciones del cliente (localStorage). */

export type SavedAddress = {
  id: string;
  name: string;
  line: string;
  detail: string;
  kind: 'home' | 'work' | 'other';
  isDefault: boolean;
};

/** Separador de partes de dirección (guion común; nunca · ni •). */
export const ADDR_SEP = ' - ';

/** Sustituye separadores legacy (· / •) por guion con espacios. */
export function normalizeAddrText(s: string): string {
  return s
    .replace(/\s*[\u00B7\u2022]\s*/g, ' - ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Parte por " - " (no rompe nomenclatura tipo 25-40). */
export function splitAddrParts(s: string): string[] {
  return normalizeAddrText(s)
    .split(/\s+-\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

const STORAGE_KEY = 'wk-addresses';
const EDIT_KEY = 'wk-address-edit-id';
const DELETE_KEY = 'wk-address-delete-id';

const DEFAULTS: SavedAddress[] = [
  {
    id: 'casa',
    name: 'Casa',
    line: 'Calle 18 # 25-40 - Barrio Las Cuadras',
    detail: 'Apto 302 - Casa esquinera de rejas negras',
    kind: 'home',
    isDefault: true,
  },
  {
    id: 'trabajo',
    name: 'Trabajo',
    line: 'Carrera 27 # 14-30 - Centro',
    detail: 'Oficina 204 - Preguntar en portería',
    kind: 'work',
    isDefault: false,
  },
];

type Listener = () => void;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((l) => l());
}

export function subscribeAddresses(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function sanitizeAddress(a: SavedAddress): SavedAddress {
  return {
    ...a,
    line: normalizeAddrText(a.line || ''),
    detail: normalizeAddrText(a.detail || ''),
    name: normalizeAddrText(a.name || ''),
  };
}

function readRaw(): SavedAddress[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS.map((d) => ({ ...d }));
    const parsed = JSON.parse(raw) as SavedAddress[];
    if (!Array.isArray(parsed)) return DEFAULTS.map((d) => ({ ...d }));
    // Array vacío explícito = usuario sin direcciones (p. ej. tras borrar cuenta)
    if (!parsed.length) return [];
    const next = parsed.map(sanitizeAddress);
    // Migrar · / • → - en disco si hace falta
    if (raw.includes('\u00B7') || raw.includes('\u2022')) write(next);
    return next;
  } catch {
    return DEFAULTS.map((d) => ({ ...d }));
  }
}

/** Vacía direcciones locales (logout / baja de cuenta). */
export function clearAddresses() {
  write([]);
  clearAddressForEdit();
  clearAddressForDelete();
}

function write(list: SavedAddress[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  emit();
}

export function getAddresses(): SavedAddress[] {
  return readRaw();
}

export function getDefaultAddress(): SavedAddress | undefined {
  const list = readRaw();
  return list.find((a) => a.isDefault) || list[0];
}

export function setDefaultAddress(id: string) {
  const next = readRaw().map((a) => ({ ...a, isDefault: a.id === id }));
  write(next);
}

export function deleteAddress(id: string) {
  let next = readRaw().filter((a) => a.id !== id);
  if (next.length && !next.some((a) => a.isDefault)) {
    next = next.map((a, i) => ({ ...a, isDefault: i === 0 }));
  }
  write(next);
}

export function upsertAddress(addr: SavedAddress) {
  const list = readRaw();
  const idx = list.findIndex((a) => a.id === addr.id);
  let next: SavedAddress[];
  if (idx >= 0) {
    next = list.map((a) => (a.id === addr.id ? addr : a));
  } else {
    next = [...list, addr];
  }
  if (addr.isDefault) {
    next = next.map((a) => ({ ...a, isDefault: a.id === addr.id }));
  }
  write(next);
}

export function markAddressForEdit(id: string) {
  try {
    sessionStorage.setItem(EDIT_KEY, id);
  } catch {
    /* ignore */
  }
}

export function clearAddressForEdit() {
  try {
    sessionStorage.removeItem(EDIT_KEY);
  } catch {
    /* ignore */
  }
}

export function takeAddressForEdit(): SavedAddress | null {
  try {
    const id = sessionStorage.getItem(EDIT_KEY);
    sessionStorage.removeItem(EDIT_KEY);
    if (!id) return null;
    return readRaw().find((a) => a.id === id) || null;
  } catch {
    return null;
  }
}

export function markAddressForDelete(id: string) {
  try {
    sessionStorage.setItem(DELETE_KEY, id);
  } catch {
    /* ignore */
  }
}

/** Lee el id pendiente de borrar sin consumirlo (evita pérdida en Strict Mode). */
export function peekAddressForDelete(): string | null {
  try {
    return sessionStorage.getItem(DELETE_KEY);
  } catch {
    return null;
  }
}

export function clearAddressForDelete() {
  try {
    sessionStorage.removeItem(DELETE_KEY);
  } catch {
    /* ignore */
  }
}

/** @deprecated prefer peek + clear */
export function takeAddressForDelete(): string | null {
  const id = peekAddressForDelete();
  clearAddressForDelete();
  return id;
}
