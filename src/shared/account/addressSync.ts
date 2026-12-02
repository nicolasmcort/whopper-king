import {
  ADDR_SEP,
  clearAddresses,
  getAddresses,
  type SavedAddress,
  upsertAddress,
} from '@/shared/account/addresses';
import {
  createDireccion,
  deleteDireccion,
  listDirecciones,
  updateDireccion,
  type DireccionApi,
} from '@/shared/api/clientApi';
import { getAuthState } from '@/shared/auth/session';

function splitLine(line: string): { direccion: string; barrio: string } {
  const parts = line.split(/\s+-\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { direccion: parts[0], barrio: parts.slice(1).join(ADDR_SEP) };
  }
  return { direccion: line.trim(), barrio: '' };
}

function splitDetail(detail: string): {
  apartamento: string;
  indicacion: string;
} {
  const parts = detail.split(/\s+-\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { apartamento: parts[0], indicacion: parts.slice(1).join(ADDR_SEP) };
  }
  return { apartamento: '', indicacion: detail.trim() };
}

export function direccionApiToSaved(d: DireccionApi): SavedAddress {
  const line = [d.direccion, d.barrio].filter(Boolean).join(ADDR_SEP);
  const detail = [d.apartamento, d.indicacion_adicional]
    .filter(Boolean)
    .join(ADDR_SEP);
  const name = (d.nombre || '').toLowerCase();
  const kind: SavedAddress['kind'] = name.includes('trab')
    ? 'work'
    : name.includes('casa') || name.includes('hogar')
      ? 'home'
      : 'other';
  return {
    id: String(d.id_direccion),
    name: d.nombre,
    line,
    detail,
    kind,
    isDefault: Boolean(d.predeterminado),
  };
}

/** Tras login: traer direcciones del servidor a localStorage. */
export async function pullDireccionesFromApi(): Promise<void> {
  if (!getAuthState().auth) return;
  try {
    const list = await listDirecciones();
    clearAddresses();
    if (!list.length) return;
    list.forEach((d) => upsertAddress(direccionApiToSaved(d)));
  } catch (e) {
    console.warn('pullDireccionesFromApi', e);
  }
}

/** Crear o corregir dirección en API (HU-001) y reflejar id real en local. */
export async function pushSavedAddress(addr: SavedAddress): Promise<SavedAddress> {
  if (!getAuthState().auth) return addr;
  const { direccion, barrio } = splitLine(addr.line);
  const { apartamento, indicacion } = splitDetail(addr.detail || '');
  const body = {
    nombre: addr.name,
    direccion,
    barrio: barrio || null,
    apartamento: apartamento || null,
    indicacion_adicional: indicacion || null,
    predeterminado: addr.isDefault,
  };
  const numericId = Number(addr.id);
  try {
    if (Number.isFinite(numericId) && numericId > 0 && String(numericId) === addr.id) {
      const updated = await updateDireccion(numericId, body);
      const saved = direccionApiToSaved(updated);
      upsertAddress(saved);
      return saved;
    }
    const created = await createDireccion(body);
    const saved = direccionApiToSaved(created);
    // Quitar id temporal si existía
    if (addr.id !== saved.id) {
      const rest = getAddresses().filter((a) => a.id !== addr.id);
      clearAddresses();
      rest.forEach((a) => upsertAddress(a));
    }
    upsertAddress(saved);
    return saved;
  } catch (e) {
    console.warn('pushSavedAddress', e);
    upsertAddress(addr);
    return addr;
  }
}

export async function deleteSavedAddressRemote(id: string): Promise<void> {
  if (!getAuthState().auth) return;
  const numericId = Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0 || String(numericId) !== id) {
    return;
  }
  try {
    await deleteDireccion(numericId);
  } catch (e) {
    console.warn('deleteSavedAddressRemote', e);
  }
}
