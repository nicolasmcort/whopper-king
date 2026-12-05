import { apiFetch } from './client';

export type PqrsTipo = 'peticion' | 'queja' | 'reclamo' | 'sugerencia';

export type Pqrs = {
  id_pqrs: number;
  tipo: string;
  descripcion: string;
  evidencia?: string | null;
  num_radicado: string;
  id_cliente: number;
  creado_en?: string | null;
  estado?: string;
  fecha_limite?: string | null;
  respuesta?: string | null;
  atendido_en?: string | null;
  vencida?: boolean;
};

export const LAST_PQRS_KEY = 'wk_last_pqrs_radicado';

/** RNF-30 - Radicar PQRS con número de radicado en servidor. */
export async function createPqrs(input: {
  tipo: PqrsTipo;
  descripcion: string;
  evidencia?: string | null;
}): Promise<Pqrs> {
  const out = await apiFetch<Pqrs>('/api/v1/pqrs', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  try {
    sessionStorage.setItem(
      LAST_PQRS_KEY,
      JSON.stringify({
        num_radicado: out.num_radicado,
        fecha_limite: out.fecha_limite,
        creado_en: out.creado_en,
      }),
    );
  } catch {
    /* ignore */
  }
  return out;
}

export async function listMyPqrs(): Promise<Pqrs[]> {
  return apiFetch<Pqrs[]>('/api/v1/pqrs');
}

export type PqrsAdminResumen = {
  abiertas: number;
  vencidas: number;
  por_vencer_3d: number;
  sla_dias_habiles: number;
};

export type PqrsAdminItem = Pqrs & {
  cliente_nombre?: string;
  cliente_correo?: string;
  cliente_telefono?: string | null;
  dias_restantes?: number | null;
};

export function fetchAdminPqrs(opts?: {
  solo_abiertas?: boolean;
  solo_venccidas?: boolean;
}) {
  const q = new URLSearchParams();
  if (opts?.solo_abiertas === false) q.set('solo_abiertas', 'false');
  if (opts?.solo_venccidas) q.set('solo_venccidas', 'true');
  const qs = q.toString();
  return apiFetch<{ resumen: PqrsAdminResumen; items: PqrsAdminItem[] }>(
    `/api/v1/pqrs/admin${qs ? `?${qs}` : ''}`,
    { timeoutMs: 20_000 },
  );
}

export function responderPqrsAdmin(
  id: number,
  body: { respuesta: string; estado?: string },
) {
  return apiFetch<{ mensaje: string; num_radicado: string }>(
    `/api/v1/pqrs/admin/${id}/responder`,
    { method: 'POST', body: JSON.stringify(body) },
  );
}
