import { apiFetch } from './client';

export type CocinaTurno = {
  fecha: string;
  turno: string;
  hora_local: string;
};

export type ProduccionHoy = {
  id: number;
  turno: string;
  cantidad_salida: number;
  cantidad_entrada: number | null;
  actor_sub: string | null;
  creado_en: string | null;
  insumo_origen: string;
  unidad_origen: string;
  insumo_preparado: string | null;
  unidad_preparado: string | null;
};

export type MermaHoy = {
  id: number;
  turno: string;
  cantidad: number;
  motivo: string;
  asume_costo: string;
  costo_estimado: number;
  actor_sub: string | null;
  creado_en: string | null;
  insumo: string;
  unidad: string;
};

export type CocinaHoy = {
  fecha: string;
  producciones: ProduccionHoy[];
  mermas: MermaHoy[];
  merma_total_pesos: number;
};

export function fetchCocinaTurno() {
  return apiFetch<CocinaTurno>('/api/v1/cocina/turno');
}

export function fetchCocinaHoy(fecha?: string) {
  const q = fecha ? `?fecha=${encodeURIComponent(fecha)}` : '';
  return apiFetch<CocinaHoy>(`/api/v1/cocina/hoy${q}`);
}

export function registrarProduccion(body: {
  id_insumo_origen: number;
  cantidad_salida: number;
  id_insumo_preparado?: number | null;
  cantidad_entrada?: number | null;
  turno?: string;
  nota?: string;
}) {
  return apiFetch<{
    id_produccion: number;
    mensaje: string;
    turno: string;
    fecha: string;
  }>('/api/v1/cocina/produccion', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function registrarMerma(body: {
  id_insumo: number;
  cantidad: number;
  motivo: 'salsa' | 'corte' | 'otro';
  asume_costo: 'cocinero' | 'administracion';
  turno?: string;
  nota?: string;
}) {
  return apiFetch<{
    id_merma: number;
    mensaje: string;
    costo_estimado: number;
    turno: string;
    fecha: string;
  }>('/api/v1/cocina/mermas', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function fetchMermasPeriodo(periodo: 'dia' | 'semana' | 'mes' = 'dia') {
  return apiFetch<{
    periodo: string;
    items: MermaHoy[];
    total_cantidad: number;
    total_pesos: number;
  }>(`/api/v1/cocina/mermas?periodo=${periodo}`);
}
