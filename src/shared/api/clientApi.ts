import { MSG } from '@/shared/ui/userMessages';
import { repairUtf8Label } from '@/shared/auth/textEncoding';
import { apiFetch, ApiError } from './client';

export type DireccionApi = {
  id_direccion: number;
  nombre: string;
  direccion: string;
  barrio?: string | null;
  apartamento?: string | null;
  indicacion_adicional?: string | null;
  predeterminado?: boolean;
  id_cliente?: number;
};

export type Cliente = {
  id_cliente: number;
  cognito_sub?: string | null;
  correo: string;
  nombre: string;
  telefono?: string | null;
  direcciones?: DireccionApi[];
  consentimiento_tratamiento?: boolean;
  consentimiento_fecha?: string | null;
  consentimiento_finalidad?: string | null;
};

/** Paquete de consulta del titular (RNF-28 / Ley 1581). */
export type ClienteExportacion = {
  marco_legal: string;
  responsable: string;
  exportado_en: string;
  titular: {
    id_cliente: number;
    nombre: string;
    correo: string;
    telefono?: string | null;
  };
  autorizacion: {
    consentimiento_tratamiento: boolean;
    consentimiento_fecha?: string | null;
    consentimiento_finalidad?: string | null;
  };
  direcciones: DireccionApi[];
  pedidos: Array<Record<string, unknown>>;
  pqrs: Array<Record<string, unknown>>;
};

export type ClienteLookup = {
  nombre: string;
  telefono?: string | null;
  direcciones: DireccionApi[];
};

/** Mensajes HU-001 (qué pasó + qué hacer; RNF-08). */
export const HU001_FALTA = MSG.faltaNombreTelefono;
export const HU001_NO_GUARDO = MSG.noGuardoRegistro;

export type MenuItem = {
  id_seleccionable: number;
  tipo: string;
  nombre: string;
  precio: number;
  descripcion?: string | null;
  categoria?: string | null;
  subcategoria?: string | null;
};

export type Pedido = {
  id_pedido: number;
  numero_pedido: string;
  total: number;
  estado: string;
  lugar?: string | null;
  numero_mesa?: string | null;
};

export async function fetchMenu(categoria?: string): Promise<MenuItem[]> {
  const q = categoria ? `?categoria=${encodeURIComponent(categoria)}` : '';
  return apiFetch<MenuItem[]>(`/api/v1/menu${q}`, { auth: false });
}

export async function ensureClienteProfile(input: {
  nombre: string;
  telefono?: string;
  direccion?: {
    nombre: string;
    direccion: string;
    barrio?: string | null;
    apartamento?: string | null;
    indicacion_adicional?: string | null;
  };
  /** RNF-28: autorización del titular (default true tras checkbox de registro). */
  consentimiento_tratamiento?: boolean;
}): Promise<Cliente> {
  const consent = input.consentimiento_tratamiento !== false;
  try {
    let me = await apiFetch<Cliente>('/api/v1/clientes/me');
    if (consent && !me.consentimiento_tratamiento) {
      try {
        me = await recordClienteConsentimiento();
      } catch {
        /* si falla, seguimos con el perfil; la UI de privacidad puede reintentar */
      }
    }
    const patch: { nombre?: string; telefono?: string } = {};
    const phone = (input.telefono || '').trim();
    if (phone && phone !== (me.telefono || '').trim()) patch.telefono = phone;
    const name = repairUtf8Label(input.nombre || '');
    const meName = repairUtf8Label(me.nombre || '');
    if (name && name !== meName) {
      const looksBroken = /ï¿½|\uFFFD|Ã./.test(me.nombre || '');
      const looksLikeEmailLocal =
        !meName ||
        meName.toLowerCase() === (me.correo || '').split('@')[0]?.toLowerCase();
      // No pisar un nombre bueno de BD con uno peor/mojibake de Google
      const incomingBroken = /ï¿½|\uFFFD|Ã./.test(input.nombre || '');
      if (
        !incomingBroken &&
        (looksBroken || looksLikeEmailLocal || name.length > meName.length)
      ) {
        patch.nombre = name;
      }
    }
    let next = me;
    if (Object.keys(patch).length) {
      next = await updateMyCliente(me.id_cliente, patch);
    }
    if (input.direccion?.direccion?.trim()) {
      await createDireccion({
        ...input.direccion,
        predeterminado: true,
      });
      next = await apiFetch<Cliente>('/api/v1/clientes/me');
    }
    return next;
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404) throw e;
  }
  try {
    return await apiFetch<Cliente>('/api/v1/clientes', {
      method: 'POST',
      body: JSON.stringify({
        nombre: input.nombre,
        telefono: input.telefono || null,
        direccion: input.direccion || null,
        consentimiento_tratamiento: consent,
      }),
    });
  } catch (e) {
    if (e instanceof ApiError && e.status >= 500) {
      throw new Error(HU001_NO_GUARDO);
    }
    throw e;
  }
}

/** RNF-28 - Registrar autorización con fecha en servidor. */
export async function recordClienteConsentimiento(): Promise<Cliente> {
  return apiFetch<Cliente>('/api/v1/clientes/me/consentimiento', {
    method: 'POST',
    body: JSON.stringify({ consentimiento_tratamiento: true }),
  });
}

/** RNF-28 - Descargar/consultar datos del titular. */
export async function exportMyClienteData(): Promise<ClienteExportacion> {
  return apiFetch<ClienteExportacion>('/api/v1/clientes/me/exportacion');
}

export function downloadClienteExportJson(data: ClienteExportacion): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = (data.exportado_en || new Date().toISOString()).slice(0, 10);
  a.href = url;
  a.download = `whopper-king-mis-datos-${stamp}.json`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** HU-001: si el teléfono ya existe, recuperar nombre y direcciones. */
export async function lookupClienteByTelefono(
  telefono: string,
): Promise<ClienteLookup | null> {
  const phone = telefono.trim();
  if (phone.replace(/\D/g, '').length < 7) return null;
  try {
    return await apiFetch<ClienteLookup>(
      `/api/v1/clientes/lookup?telefono=${encodeURIComponent(phone)}`,
      { auth: false },
    );
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function updateMyCliente(
  id: number,
  patch: { nombre?: string; telefono?: string; correo?: string },
): Promise<Cliente> {
  try {
    return await apiFetch<Cliente>(`/api/v1/clientes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  } catch (e) {
    if (e instanceof ApiError && e.status >= 500) {
      throw new Error(HU001_NO_GUARDO);
    }
    throw e;
  }
}

export async function deleteMyCliente(id: number): Promise<void> {
  await apiFetch<void>(`/api/v1/clientes/${id}`, { method: 'DELETE' });
}

export async function listDirecciones(): Promise<DireccionApi[]> {
  return apiFetch<DireccionApi[]>('/api/v1/direcciones');
}

export async function createDireccion(body: {
  nombre: string;
  direccion: string;
  barrio?: string | null;
  apartamento?: string | null;
  indicacion_adicional?: string | null;
  predeterminado?: boolean;
}): Promise<DireccionApi> {
  return apiFetch<DireccionApi>('/api/v1/direcciones', {
    method: 'POST',
    body: JSON.stringify({
      nombre: body.nombre,
      direccion: body.direccion,
      barrio: body.barrio || null,
      apartamento: body.apartamento || null,
      indicacion_adicional: body.indicacion_adicional || null,
      predeterminado: Boolean(body.predeterminado),
    }),
  });
}

export async function updateDireccion(
  id: number,
  body: {
    nombre: string;
    direccion: string;
    barrio?: string | null;
    apartamento?: string | null;
    indicacion_adicional?: string | null;
    predeterminado?: boolean;
  },
): Promise<DireccionApi> {
  return apiFetch<DireccionApi>(`/api/v1/direcciones/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      nombre: body.nombre,
      direccion: body.direccion,
      barrio: body.barrio || null,
      apartamento: body.apartamento || null,
      indicacion_adicional: body.indicacion_adicional || null,
      predeterminado: Boolean(body.predeterminado),
    }),
  });
}

export async function deleteDireccion(id: number): Promise<void> {
  await apiFetch<void>(`/api/v1/direcciones/${id}`, { method: 'DELETE' });
}

export type EntregaPedido = {
  direccion: string;
  barrio?: string | null;
  apartamento?: string | null;
  indicacion_adicional?: string | null;
};

export async function createPedido(input: {
  canal: 'local' | 'domicilio' | 'para_llevar';
  numero_mesa?: string | null;
  lineas: { id_seleccionable: number; cantidad: number }[];
  entrega?: EntregaPedido | null;
  contacto_nombre?: string | null;
  contacto_telefono?: string | null;
}): Promise<Pedido> {
  return apiFetch<Pedido>('/api/v1/pedidos', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** HU-002 - Pedido sin sesión (invitado). Contacto opcional en local/para llevar. */
export async function createPedidoInvitado(input: {
  canal: 'local' | 'domicilio' | 'para_llevar';
  numero_mesa?: string | null;
  lineas: { id_seleccionable: number; cantidad: number }[];
  nombre?: string;
  telefono?: string;
  metodo_pago?: string | null;
  entrega?: EntregaPedido | null;
}): Promise<Pedido> {
  return apiFetch<Pedido>('/api/v1/pedidos/invitado', {
    method: 'POST',
    auth: false,
    body: JSON.stringify(input),
  });
}

export async function payPedido(
  id: number,
  metodo: string,
): Promise<Pedido> {
  return apiFetch<Pedido>(`/api/v1/pedidos/${id}/pago`, {
    method: 'POST',
    body: JSON.stringify({ metodo }),
  });
}

/** Cache menú en memoria para mapear nombres del carrito → id_seleccionable */
let menuCache: MenuItem[] | null = null;

export async function getMenuCached(): Promise<MenuItem[]> {
  if (menuCache) return menuCache;
  try {
    menuCache = await fetchMenu();
    void import('@/shared/offline/menuCache').then((m) =>
      m.saveMenuOffline(menuCache!),
    );
    return menuCache;
  } catch (onlineErr) {
    const { loadMenuOffline } = await import('@/shared/offline/menuCache');
    const offline = await loadMenuOffline();
    if (offline?.length) {
      menuCache = offline;
      return menuCache;
    }
    throw onlineErr;
  }
}

function foldMenuName(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Alias UI/carta → nombres posibles en Neon (sin acentos, minúsculas). */
const MENU_NAME_ALIASES: Record<string, string[]> = {
  'jugos en agua': ['jugos en agua', 'jugo en agua', 'jugos', 'jugo'],
  'jugo en agua': ['jugos en agua', 'jugo en agua', 'jugos', 'jugo'],
  jugos: ['jugos en agua', 'jugo en agua', 'jugos'],
  'gaseosas 300 c c': [
    'gaseosas 300 c c',
    'gaseosa 300 c c',
    'gaseosa 400ml',
    'gaseosa 400 ml',
    'gaseosas',
    'gaseosa',
  ],
  gaseosas: ['gaseosas 300 c c', 'gaseosa 400ml', 'gaseosa 1 5l', 'gaseosas'],
  'cheese whopper': ['cheese whopper', 'chesse whopper'],
  'trucha arco iris': ['trucha arco iris', 'trucha arcoiris', 'almuerzo trucha'],
  'pollo whopper king': ['pollo whopper king', 'whopper pollo milanesa'],
};

export function matchSeleccionableId(
  menu: MenuItem[],
  productName: string,
  apiName?: string | null,
): number | null {
  const foldedMenu = menu.map((m) => ({
    id: m.id_seleccionable,
    fold: foldMenuName(m.nombre),
    raw: m.nombre,
  }));

  const seeds = [apiName, productName]
    .filter((x): x is string => Boolean(x && String(x).trim()))
    .map((x) => foldMenuName(x));

  const tryExact = (n: string) => foldedMenu.find((m) => m.fold === n)?.id ?? null;

  for (const n of seeds) {
    const hit = tryExact(n);
    if (hit) return hit;
    for (const alias of MENU_NAME_ALIASES[n] || []) {
      const a = tryExact(foldMenuName(alias));
      if (a) return a;
    }
  }

  // Parcial: evita falsos positivos muy cortos («pollo», «res»).
  for (const n of seeds) {
    if (n.length < 4) continue;
    const partial = foldedMenu.find(
      (m) =>
        m.fold.length >= 4 &&
        (n.includes(m.fold) || m.fold.includes(n)),
    );
    if (partial) return partial.id;
  }

  return null;
}

/** Invalida caché en memoria (p. ej. tras sincronizar carta). */
export function clearMenuCache() {
  menuCache = null;
}

/** Precio vivo del menú por nombre API (combo/plato). */
export function livePriceByApiName(
  menu: MenuItem[],
  apiName: string,
  fallback: number,
): number {
  const n = apiName.trim().toLowerCase();
  const hit = menu.find((m) => m.nombre.trim().toLowerCase() === n);
  return hit ? Number(hit.precio) : fallback;
}
