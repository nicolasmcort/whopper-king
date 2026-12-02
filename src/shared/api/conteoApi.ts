import { apiFetch } from './client';

export type ConteoLinea = {
  id_linea: number;
  id_insumo: number;
  insumo: string;
  unidad: string;
  stock_sistema: number;
  conteo_fisico: number | null;
  diferencia: number | null;
  pct_diferencia: number | null;
  causa: string | null;
  es_fuga: boolean;
  prioridad: boolean;
  cuadra: boolean;
};

export type ConteoSemana = {
  id_conteo: number;
  semana_inicio: string | null;
  abierto_en: string | null;
  cerrado_en: string | null;
  duracion_minutos: number | null;
  pct_diferencia: number | null;
  actor_sub: string | null;
  nota: string | null;
  abierto: boolean;
  lineas: ConteoLinea[];
};

export type LineaConteoInput = {
  id_insumo: number;
  conteo_fisico: number | null;
  causa?: string | null;
  es_fuga?: boolean;
};

export function fetchConteoActivo() {
  return apiFetch<{ conteo: ConteoSemana | null }>('/api/v1/conteo/activo');
}

export function abrirConteo() {
  return apiFetch<{ mensaje: string; conteo: ConteoSemana }>('/api/v1/conteo/abrir', {
    method: 'POST',
    body: '{}',
  });
}

export function guardarConteo(id: number, lineas: LineaConteoInput[], nota?: string) {
  return apiFetch<{ mensaje: string; conteo: ConteoSemana }>(
    `/api/v1/conteo/${id}/guardar`,
    {
      method: 'POST',
      body: JSON.stringify({ lineas, nota }),
    },
  );
}

export function cerrarConteo(
  id: number,
  opts: { lineas?: LineaConteoInput[]; aplicar_stock?: boolean; nota?: string },
) {
  return apiFetch<{ mensaje: string; conteo: ConteoSemana }>(
    `/api/v1/conteo/${id}/cerrar`,
    {
      method: 'POST',
      body: JSON.stringify({
        lineas: opts.lineas ?? [],
        aplicar_stock: !!opts.aplicar_stock,
        nota: opts.nota,
      }),
    },
  );
}

export function listarConteos() {
  return apiFetch<{
    items: {
      id_conteo: number;
      semana_inicio: string | null;
      duracion_minutos: number | null;
      pct_diferencia: number | null;
      abierto: boolean;
    }[];
  }>('/api/v1/conteo');
}
