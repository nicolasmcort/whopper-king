import { apiFetch } from './client';
import type { MenuItem } from './clientApi';

export type MenuItemAdminIn = {
  nombre: string;
  precio: number;
  descripcion?: string | null;
  categoria?: string | null;
  subcategoria?: string | null;
  tipo?: string | null;
};

export function listAdminMenu(): Promise<MenuItem[]> {
  return apiFetch<MenuItem[]>('/api/v1/admin/menu');
}

export function createAdminMenuItem(body: MenuItemAdminIn): Promise<MenuItem> {
  return apiFetch<MenuItem>('/api/v1/admin/menu', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateAdminMenuItem(
  id: number,
  body: Partial<MenuItemAdminIn>,
): Promise<MenuItem> {
  return apiFetch<MenuItem>(`/api/v1/admin/menu/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

/** Empuja catálogo Neon → Loyverse (manual). */
export function pushMenuToLoyverse(): Promise<{
  status: string;
  pushed: number;
  total: number;
}> {
  return apiFetch('/sync/loyverse/push', { method: 'POST' });
}

export type LoyversePullResult = {
  status: string;
  upserted?: number;
  items_remote?: number;
  store_name?: string | null;
};

/** Trae catálogo Loyverse → Neon (bajo demanda). */
export function pullMenuFromLoyverse(): Promise<LoyversePullResult> {
  return apiFetch('/sync/loyverse/pull', { method: 'POST' });
}

const PULL_COOLDOWN_MS = 45_000;
let lastPullAt = 0;
let inflight: Promise<LoyversePullResult | null> | null = null;

/**
 * Pull con throttle: útil al cambiar de pestaña admin (inventario/historial/stats…)
 * sin martillar Loyverse/API.
 */
export function pullMenuFromLoyverseThrottled(
  force = false,
): Promise<LoyversePullResult | null> {
  const now = Date.now();
  if (!force && now - lastPullAt < PULL_COOLDOWN_MS) {
    return Promise.resolve(null);
  }
  if (inflight) return inflight;
  inflight = pullMenuFromLoyverse()
    .then((r) => {
      lastPullAt = Date.now();
      return r;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Pantallas admin donde conviene refrescar desde Loyverse. */
export function shouldPullLoyverseOnScreen(screenId: string): boolean {
  if (screenId === 'inventario' || screenId === 'detalle-carne') return true;
  if (screenId === 'agregar-existente' || screenId === 'agregar-nuevo') return true;
  if (
    screenId === 'numeros-negocio' ||
    screenId === 'ventas-canal' ||
    screenId === 'platos-insumos'
  ) {
    return true;
  }
  if (
    screenId.startsWith('historial') ||
    screenId.includes('movimiento') ||
    screenId.includes('ajuste') ||
    screenId.startsWith('editar-') ||
    screenId.startsWith('confirmar-') ||
    screenId.startsWith('pedido-')
  ) {
    return true;
  }
  return false;
}
