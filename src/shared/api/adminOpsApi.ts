import { apiFetch } from './client';

export type InsumoRow = {
  id_insumo: number;
  nombre: string;
  cantidad_actual: number;
  stock_minimo: number;
  unidad: string;
  costo_unitario: number;
  estado: string;
  en_alerta: boolean;
};

export type PedidoAdminRow = {
  id_pedido: number;
  numero_pedido: string;
  total: number;
  fecha: string;
  lugar: string | null;
  numero_mesa: string | null;
  estado: string;
  metodo_pago: string | null;
  aviso_cliente: boolean;
  cliente_nombre: string;
};

export type StatsResumen = {
  periodo: string;
  ventas_netas: number;
  pedidos: number;
  ticket_promedio: number;
  alertas_stock: number;
};

export type StatsCanalFila = {
  canal: string;
  titulo?: string;
  ventas: number;
  pedidos: number;
  utilidades?: number;
  share_pct: number;
  share_utilidad_pct?: number;
};

export type StatsCanalComparar = {
  clave: string;
  titulo: string;
  ventas: number;
  utilidades: number;
  pedidos: number;
  share_pct: number;
  share_utilidad_pct: number;
};

export type StatsCanal = {
  periodo: string;
  total_ventas: number;
  total_utilidades?: number;
  origen?: string;
  canales: StatsCanalFila[];
  /** Domicilios vs Salón para la barra Comparar canales. */
  comparar?: StatsCanalComparar[];
};

export type MargenPlato = {
  id_seleccionable: number;
  nombre: string;
  precio: number;
  unidades: number;
  tiene_ficha: boolean;
  mensaje?: string;
  costo_ficha?: number;
  margen_pct?: number;
  utilidad_unitaria?: number;
  supuesto?: string;
};

export type PrecioHist = {
  id_historial: number;
  nombre: string;
  precio_anterior: number;
  precio_nuevo: number;
  motivo: string | null;
  registrado_en: string;
};

export type CorreccionRow = {
  id: number;
  numero_pedido: string;
  plato: string;
  insumo: string;
  cantidad: number;
  cantidad_anterior: number | null;
  nota: string | null;
  creado_en: string;
  actor_sub?: string | null;
  id_detalle?: number;
  tipo?: string;
};

export function fetchInsumos(alerta = false) {
  return apiFetch<InsumoRow[]>(`/api/v1/insumos${alerta ? '?alerta=true' : ''}`);
}

export function actualizarAlertaInsumo(
  idInsumo: number,
  body: { stock_minimo: number; unidad?: string },
) {
  return apiFetch<
    InsumoRow & {
      mensaje: string;
    }
  >(`/api/v1/insumos/${idInsumo}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export type ProveedorRow = { id_proveedor: number; nombre: string };

export type LoteRow = {
  id_lote: number;
  num_lote: string | null;
  cantidad: number;
  cantidad_restante: number;
  fecha: string | null;
  vencimiento: string | null;
  precio: number;
  ubicacion: string | null;
  calidad: string | null;
  actor_sub: string | null;
  id_insumo: number;
  insumo: string;
  unidad: string;
  proveedor: string;
  alerta_vencimiento?: 'vencido' | 'por_vencer' | 'ok' | null;
  dias_para_vencer?: number | null;
};

export function fetchProveedores() {
  return apiFetch<ProveedorRow[]>('/api/v1/proveedores');
}

export function fetchLotes(
  idInsumo?: number,
  opts?: { por_vencer_dias?: number; solo_con_stock?: boolean },
) {
  const q = new URLSearchParams();
  if (idInsumo != null) q.set('id_insumo', String(idInsumo));
  if (opts?.por_vencer_dias != null) {
    q.set('por_vencer_dias', String(opts.por_vencer_dias));
  }
  if (opts?.solo_con_stock === false) q.set('solo_con_stock', 'false');
  const qs = q.toString();
  return apiFetch<LoteRow[]>(`/api/v1/lotes${qs ? `?${qs}` : ''}`);
}

export type EntradaLoteBody = {
  id_insumo?: number | null;
  nombre_insumo?: string;
  unidad?: string;
  stock_minimo?: number;
  cantidad: number;
  fecha: string;
  precio: number;
  ubicacion: 'cuarto_frio' | 'nevera' | 'bodega';
  calidad?: 'ok' | 'regular' | 'rechazado';
  proveedor: string;
  num_lote?: string;
  vencimiento?: string | null;
  nota?: string;
};

export function registrarEntradaLote(body: EntradaLoteBody) {
  return apiFetch<{
    id_lote: number;
    id_insumo: number;
    insumo: string;
    unidad: string;
    cantidad: number;
    stock_actual: number;
    ubicacion: string;
    mensaje: string;
  }>('/api/v1/lotes/entrada', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function fetchPedidosAdmin(periodo: string, lugar?: string) {
  const q = new URLSearchParams({ periodo });
  if (lugar) q.set('lugar', lugar);
  return apiFetch<PedidoAdminRow[]>(`/api/v1/pedidos?${q}`);
}

export type PedidoDetalleAdmin = {
  id_pedido: number;
  numero_pedido: string;
  total: number;
  fecha: string;
  lugar: string | null;
  estado: string;
  aviso_cliente: boolean;
  stock_descontado: boolean;
  cliente_nombre: string;
  lineas: {
    id_detalle: number;
    id_seleccionable: number;
    nombre: string;
    cantidad: number;
    cantidad_efectiva: number;
    precio_unitario: number;
  }[];
};

export function confirmarPedidoAdmin(id: number) {
  return apiFetch<{
    id_pedido: number;
    estado: string;
    mensaje: string;
    stock_descontado?: boolean;
    salidas_ficha?: unknown[];
  }>(`/api/v1/pedidos/${id}/confirmar`, { method: 'POST' });
}

/** RNF-21 - Anula y revierte inventario si se había descontado. */
export function anularPedidoAdmin(id: number) {
  return apiFetch<{
    id_pedido: number;
    numero_pedido?: string;
    estado: string;
    mensaje: string;
    entradas_ficha?: unknown[];
  }>(`/api/v1/pedidos/${id}/anular`, { method: 'POST' });
}

export type MovimientoStockRow = {
  id_movimiento: number;
  id_insumo: number;
  insumo: string;
  unidad: string;
  tipo: string;
  cantidad: number;
  receipt_number?: string | null;
  item_name?: string | null;
  turno?: string | null;
  creado_en?: string | null;
  actor_sub?: string | null;
  nota?: string | null;
  id_movimiento_origen?: number | null;
  ya_revertido?: boolean;
};

/** RNF-20 - Listado auditado desde Neon. */
export function fetchMovimientosStock(limite = 80) {
  return apiFetch<MovimientoStockRow[]>(`/api/v1/movimientos?limite=${limite}`);
}

export function revertirMovimientoStock(id: number) {
  return apiFetch<{
    id_movimiento_origen: number;
    sentido: string;
    mensaje: string;
  }>(`/api/v1/movimientos/${id}/revertir`, { method: 'POST' });
}

export function fetchPedidoDetalleAdmin(id: number) {
  // /detalle evita el choque con GET /pedidos/{id} del router cliente
  // (que respondía 403 «Pedido de otro cliente» al personal admin).
  return apiFetch<PedidoDetalleAdmin>(`/api/v1/pedidos/${id}/detalle`);
}

export function corregirPedidoAdmin(
  id: number,
  body: { lineas: { id_detalle: number; cantidad_corregida: number }[]; nota?: string },
) {
  return apiFetch<{ ok: boolean; movimientos: unknown[] }>(
    `/api/v1/pedidos/${id}/correcciones`,
    { method: 'POST', body: JSON.stringify(body) },
  );
}

export function fetchStatsResumen(periodo: string) {
  return apiFetch<StatsResumen & { origen?: string }>(
    `/api/v1/estadisticas/resumen?periodo=${periodo}`,
  );
}

export function syncLoyverseVentas(daysBack = 30) {
  return apiFetch<{
    status: string;
    importados?: number;
    omitidos?: number;
    movimientos_stock?: number;
    mensaje?: string;
    avisos_sin_ficha?: string[];
    catalog?: { status?: string; upserted?: number };
  }>(`/api/v1/integraciones/loyverse/sincronizar?days_back=${daysBack}`, {
    method: 'POST',
    body: '{}',
  });
}

export function fetchLoyverseEstado() {
  return apiFetch<{
    token_configured: boolean;
    store_id: string | null;
    ultima_sync_en: string | null;
    ventas_en_neon: number;
    lineas_en_neon: number;
    ultimo_resultado: string | null;
    errores: string | null;
  }>('/api/v1/integraciones/loyverse/estado');
}

export function fetchStatsCanal(periodo: string) {
  return apiFetch<StatsCanal>(`/api/v1/estadisticas/ventas-canal?periodo=${periodo}`);
}

export type PlatoCanalFila = {
  plato: string;
  canal: string;
  unidades: number;
  ventas: number;
};

export function fetchStatsPlatoCanal(periodo: string) {
  return apiFetch<{
    periodo: string;
    filas: PlatoCanalFila[];
    vacio: boolean;
    mensaje: string | null;
  }>(`/api/v1/estadisticas/ventas-plato-canal?periodo=${periodo}`);
}

export type CierreDia = {
  fecha: string;
  origen?: string;
  ventas_netas: number;
  pedidos: number;
  unidades: number;
  canales: { canal: string; ventas: number; pedidos: number }[];
  consumo_insumos: { insumo: string; unidad: string; cantidad: number; costo?: number }[];
  entradas?: { insumo: string; unidad: string; cantidad: number }[];
  correcciones: { movimientos: number; cantidad_ajustada: number };
  movimientos_inventario?: { cantidad: number; total_unidades: number };
  diferencias?: {
    insumo: string;
    unidad: string;
    esperado: number;
    registrado: number;
    diferencia: number;
    cuadra: boolean;
  }[];
  dia_cuadra?: boolean;
  vacio: boolean;
  mensaje: string | null;
  nota: string;
  sesion?: {
    id_cierre: number;
    abierto_en: string | null;
    cerrado_en: string | null;
    duracion_minutos: number | null;
    actor_sub: string | null;
    abierto: boolean;
  } | null;
};

export function fetchCierreDia(fecha?: string) {
  const q = fecha ? `?fecha=${encodeURIComponent(fecha)}` : '';
  return apiFetch<CierreDia>(`/api/v1/estadisticas/cierre-dia${q}`);
}

export function abrirCierreDia(fecha?: string) {
  const q = fecha ? `?fecha=${encodeURIComponent(fecha)}` : '';
  return apiFetch<{ fecha: string; id_cierre: number; abierto_en: string; mensaje: string }>(
    `/api/v1/estadisticas/cierre-dia/abrir${q}`,
    { method: 'POST', body: '{}' },
  );
}

export function cerrarCierreDia(fecha?: string) {
  const q = fecha ? `?fecha=${encodeURIComponent(fecha)}` : '';
  return apiFetch<{
    fecha: string;
    duracion_minutos: number;
    mensaje: string;
    resumen: CierreDia;
  }>(`/api/v1/estadisticas/cierre-dia/cerrar${q}`, { method: 'POST', body: '{}' });
}

export function fetchMargenes(periodo: string) {
  return apiFetch<{ platos: MargenPlato[] }>(
    `/api/v1/estadisticas/margen-plato?periodo=${periodo}`,
  );
}

export type ConsumoInsumoFila = {
  insumo: string;
  unidad: string;
  cantidad: number;
  costo: number;
};

export function fetchStatsConsumo(periodo: string) {
  return apiFetch<{
    periodo: string;
    origen?: string;
    insumos: ConsumoInsumoFila[];
    costo_total: number;
    vacio: boolean;
    mensaje: string | null;
  }>(`/api/v1/estadisticas/consumo-insumos?periodo=${periodo}`);
}

/** Misma fuente PC + móvil: endpoint de consumo o fallback fichas × unidades. */
export async function loadStatsConsumo(periodo: string): Promise<{
  insumos: ConsumoInsumoFila[];
  costo_total: number;
  origen: string;
}> {
  try {
    const c = await fetchStatsConsumo(periodo);
    if (c && !c.vacio && c.insumos.length > 0) {
      let insumos = c.insumos;
      let costo_total = c.costo_total || 0;
      if (costo_total <= 0) {
        const stock = await fetchInsumos().catch(() => [] as InsumoRow[]);
        insumos = c.insumos.map((row) => {
          if (row.costo > 0) return row;
          const hit = stock.find(
            (s) => s.nombre.trim().toLowerCase() === row.insumo.trim().toLowerCase(),
          );
          const costo = Math.round(row.cantidad * (hit?.costo_unitario || 0));
          return { ...row, costo };
        });
        costo_total = Math.round(insumos.reduce((s, x) => s + (x.costo || 0), 0));
      }
      return { insumos, costo_total, origen: c.origen || 'api' };
    }
  } catch {
    /* fallback abajo */
  }

  const [m, productos] = await Promise.all([
    fetchMargenes(periodo),
    fetchProductosFicha(),
  ]);
  const sold = (m.platos || []).filter((x) => (x.unidades || 0) > 0);
  const acc = new Map<string, ConsumoInsumoFila>();
  await Promise.all(
    sold.slice(0, 16).map(async (plate) => {
      const pf =
        productos.find((x) => x.id_seleccionable === plate.id_seleccionable) ||
        productos.find(
          (x) => x.nombre.trim().toLowerCase() === plate.nombre.trim().toLowerCase(),
        );
      if (!pf || pf.n_insumos <= 0) return;
      const receta = await fetchReceta(pf.id_producto).catch(() => null);
      if (!receta?.lineas?.length) return;
      for (const line of receta.lineas) {
        const nombre = line.nombre || `Insumo ${line.id_insumo}`;
        const cant = line.cantidad_receta * plate.unidades;
        const prev = acc.get(nombre) || {
          insumo: nombre,
          unidad: line.unidad || '',
          cantidad: 0,
          costo: 0,
        };
        prev.cantidad += cant;
        prev.costo += cant * (line.costo_unitario || 0);
        acc.set(nombre, prev);
      }
    }),
  );
  const insumos = [...acc.values()]
    .map((x) => ({ ...x, costo: Math.round(x.costo) }))
    .sort((a, b) => b.cantidad - a.cantidad);
  return {
    insumos,
    costo_total: Math.round(insumos.reduce((s, x) => s + (x.costo || 0), 0)),
    origen: 'fichas',
  };
}

export function fetchHistorialPrecios() {
  return apiFetch<PrecioHist[]>('/api/v1/precios/historial');
}

export function fetchCorrecciones() {
  return apiFetch<CorreccionRow[]>('/api/v1/correcciones');
}

export type ProductoFicha = {
  id_producto: number;
  id_seleccionable: number;
  nombre: string;
  tipo: string;
  precio: number;
  n_insumos: number;
};

export type RecetaDetalle = {
  id_producto: number;
  nombre: string;
  lineas: {
    id_insumo: number;
    nombre: string;
    unidad: string;
    cantidad_receta: number;
    costo_unitario: number;
    modo_porcion: 'fijo' | 'a_ojo';
  }[];
  insumos_disponibles: {
    id_insumo: number;
    nombre: string;
    unidad: string;
    costo_unitario: number;
  }[];
};

export type RecetaHistorialRow = {
  id_historial: number;
  id_insumo: number;
  insumo: string;
  unidad: string;
  cantidad_anterior: number | null;
  cantidad_nueva: number | null;
  modo_anterior: string | null;
  modo_nuevo: string | null;
  registrado_en: string | null;
  actor_sub: string | null;
};

export function fetchProductosFicha() {
  return apiFetch<ProductoFicha[]>('/api/v1/productos');
}

export function fetchReceta(idProducto: number) {
  return apiFetch<RecetaDetalle>(`/api/v1/productos/${idProducto}/receta`);
}

export function fetchRecetaHistorial(idProducto: number) {
  return apiFetch<RecetaHistorialRow[]>(
    `/api/v1/productos/${idProducto}/receta/historial`,
  );
}

export function saveReceta(
  idProducto: number,
  lineas: {
    id_insumo: number;
    cantidad_receta: number;
    modo_porcion: 'fijo' | 'a_ojo';
  }[],
) {
  return apiFetch<RecetaDetalle>(`/api/v1/productos/${idProducto}/receta`, {
    method: 'PUT',
    body: JSON.stringify({ lineas }),
  });
}

export function formatMoney(n: number): string {
  return `$ ${Math.round(n).toLocaleString('es-CO')}`;
}

/** Pedido en edición de corrección (pantallas Figma editar/confirmar). */
const CORR_PEDIDO_KEY = 'wk_corr_pedido_id';
const CORR_DRAFT_KEY = 'wk_corr_draft';

export type CorrDraft = {
  id_pedido: number;
  numero_pedido: string;
  cliente_nombre: string;
  nota: string;
  lineas: { id_detalle: number; nombre: string; cantidad_corregida: number }[];
};

export function setCorrPedidoId(id: number) {
  sessionStorage.setItem(CORR_PEDIDO_KEY, String(id));
}

export function getCorrPedidoId(): number | null {
  const v = Number(sessionStorage.getItem(CORR_PEDIDO_KEY) || 0);
  return v > 0 ? v : null;
}

export function setCorrDraft(draft: CorrDraft) {
  sessionStorage.setItem(CORR_DRAFT_KEY, JSON.stringify(draft));
}

export function getCorrDraft(): CorrDraft | null {
  try {
    const raw = sessionStorage.getItem(CORR_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as CorrDraft) : null;
  } catch {
    return null;
  }
}

export function clearCorrDraft() {
  sessionStorage.removeItem(CORR_DRAFT_KEY);
  sessionStorage.removeItem(CORR_PEDIDO_KEY);
}
