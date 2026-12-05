/** Datos del panel admin — mismos ítems / detalle del prototipo móvil. */

import { resolveProduct } from './catalog';

export type StockStatus = 'agotado' | 'bajo' | 'proximo' | 'ok';

export type StockLot = {
  code: string;
  badge?: string;
  availableReceived: string;
  receptionExpires: string;
  provider: string;
  receivedBy: string;
};

export type StockItem = {
  id: string;
  name: string;
  category: string;
  /** Valor numérico mostrado (sin unidad). */
  stockValue: string;
  minValue: string;
  stock: string;
  min: string;
  status: StockStatus;
  unit: string;
  unitLabel: string;
  code: string;
  detailScreen: string;
  gapToMin?: string;
  savedBy: string;
  lastChange: string;
  lot: StockLot;
};

export type Movement = {
  id: string;
  label: string;
  product: string;
  /** Cantidad en listado (con signo). */
  qty: string;
  /** Encabezado del detalle, p. ej. «Carne de res  +3 kg». */
  headline: string;
  /** Valor actual editable, p. ej. «3 kg». */
  currentValue: string;
  /** Unidad del campo nuevo valor. */
  unit: string;
  defaultNewValue: string;
  lot: string;
  receivedBy: string;
  originalDate: string;
  when: string;
  type: 'entrada' | 'salida' | 'ajuste';
  badge: string;
};

export type OrderItem = {
  name: string;
  detail: string;
  unitPrice: string;
  lineTotal: string;
  qty: number;
  /** id de producto en catalog.ts para imagen */
  productId: string;
};

export type OrderRow = {
  id: string;
  code: string;
  channel: string;
  total: string;
  when: string;
  utilidad: string;
  headline: string;
  originalTotal: string;
  mesa: string;
  originalDate: string;
  items: OrderItem[];
};

let selectedStockId = 'carne';
let selectedLiveStock: StockItem | null = null;
let selectedMovementId = 'mov-184';
let selectedOrderId = 'ped-1048';

export function setSelectedStock(id: string) {
  selectedStockId = id;
  selectedLiveStock = null;
}

/** Detalle desde insumos vivos de la API (no el catálogo mock). */
export function setSelectedLiveStock(item: StockItem) {
  selectedLiveStock = item;
  selectedStockId = item.id;
}

export function getSelectedStock(): StockItem {
  if (selectedLiveStock && selectedLiveStock.id === selectedStockId) {
    return selectedLiveStock;
  }
  return STOCK.find((s) => s.id === selectedStockId) ?? STOCK[1];
}

export const STOCK_UNIT_OPTIONS = [
  { value: 'kg', label: 'Kilogramos (kg)' },
  { value: 'g', label: 'Gramos (g)' },
  { value: 'L', label: 'Litros (L)' },
  { value: 'ml', label: 'Mililitros (ml)' },
  { value: 'und', label: 'Unidades (und)' },
] as const;

export function unitLabelFromCode(unit: string): string {
  const key = (unit || '').trim();
  const hit = STOCK_UNIT_OPTIONS.find(
    (o) => o.value === key || o.label.toLowerCase() === key.toLowerCase(),
  );
  if (hit) return hit.label;
  const m = key.match(/\(([^)]+)\)/);
  if (m) {
    const byCode = STOCK_UNIT_OPTIONS.find((o) => o.value === m[1]);
    if (byCode) return byCode.label;
  }
  return key || 'Unidades (und)';
}

/**
 * Nombre para listados / título: sin «(kg)» / «(L)» al final.
 * La unidad ya va en las columnas Stock / Mín.
 */
export function displayInsumoName(nombre: string, unidad?: string): string {
  let name = String(nombre || '').replace(/\s+/g, ' ').trim();
  if (!name) return name;
  const unit = String(unidad || '').trim();
  if (unit) {
    const reExact = new RegExp(
      `\\s*[\\[(]?\\s*${unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[\\])]?\\s*$`,
      'i',
    );
    name = name.replace(reExact, '').trim();
  }
  // Sufijos de unidad conocidos aunque no venga `unidad`
  name = name
    .replace(/\s*[\[(]\s*(kg|g|l|ml|und|uds?|u)\s*[\])]?\s*$/i, '')
    .replace(/\s+-\s*(kg|g|l|ml|und)\s*$/i, '')
    .trim();
  return name || String(nombre || '').trim();
}

export function unitCodeFromLabel(labelOrCode: string): string {
  const t = (labelOrCode || '').trim();
  const byValue = STOCK_UNIT_OPTIONS.find((o) => o.value === t);
  if (byValue) return byValue.value;
  const byLabel = STOCK_UNIT_OPTIONS.find(
    (o) => o.label.toLowerCase() === t.toLowerCase(),
  );
  if (byLabel) return byLabel.value;
  const m = t.match(/\(([^)]+)\)/);
  return (m?.[1] || t || 'und').trim();
}

export function stockItemFromLive(row: {
  id_insumo: number;
  nombre: string;
  cantidad_actual: number;
  stock_minimo: number;
  unidad: string;
  estado: string;
}): StockItem {
  const status = (['agotado', 'bajo', 'proximo', 'ok'].includes(row.estado)
    ? row.estado
    : 'ok') as StockStatus;
  const unit = row.unidad || 'und';
  return {
    id: `live-${row.id_insumo}`,
    name: displayInsumoName(row.nombre, unit),
    category: 'Insumo',
    stockValue: String(row.cantidad_actual).replace('.', ','),
    stock: `${row.cantidad_actual} ${unit}`,
    minValue: String(row.stock_minimo),
    min: `${row.stock_minimo} ${unit}`,
    unit,
    unitLabel: unitLabelFromCode(unit),
    status,
    code: `INS-${row.id_insumo}`,
    detailScreen: 'detalle-carne',
    savedBy: 'Sistema',
    lastChange: '—',
    lot: {
      code: `L-${row.id_insumo}`,
      availableReceived: `${row.cantidad_actual} / ${row.cantidad_actual} ${unit}`,
      receptionExpires: '—',
      provider: '—',
      receivedBy: '—',
    },
  };
}

/** Recalcula estado / textos de faltante tras editar mínimo o unidad. */
export function applyStockAlertDraft(
  item: StockItem,
  minValue: number,
  unitCode: string,
  meta?: { savedBy?: string; lastChange?: string },
): StockItem {
  const stock = Number.parseFloat(String(item.stockValue).replace(',', '.'));
  const min = Math.max(0, minValue);
  const unit = unitCode || item.unit || 'und';
  let status: StockStatus = 'ok';
  if (!Number.isNaN(stock)) {
    if (stock <= 0) status = 'agotado';
    else if (stock <= min * 0.5) status = 'bajo';
    else if (stock <= min) status = 'proximo';
  }
  const next: StockItem = {
    ...item,
    minValue: String(min),
    min: `${min} ${unit}`,
    unit,
    unitLabel: unitLabelFromCode(unit),
    status,
    stock: Number.isNaN(stock) ? item.stock : `${item.stockValue} ${unit}`,
    savedBy: meta?.savedBy ?? item.savedBy,
    lastChange: meta?.lastChange ?? item.lastChange,
  };
  next.gapToMin = gapToMinLabel(next) ?? undefined;
  return next;
}

export function setSelectedMovement(id: string) {
  selectedMovementId = id;
}

export function getSelectedMovement(): Movement {
  return MOVEMENTS.find((m) => m.id === selectedMovementId) ?? MOVEMENTS[0];
}

export function setSelectedOrder(id: string) {
  selectedOrderId = id;
}

export function getSelectedOrder(): OrderRow {
  return ORDERS.find((o) => o.id === selectedOrderId) ?? ORDERS[0];
}

export const STOCK: StockItem[] = [
  {
    id: 'tocineta',
    name: 'Tocineta',
    category: 'Carne',
    stockValue: '0',
    minValue: '2',
    stock: '0 kg',
    min: '2 kg',
    status: 'agotado',
    unit: 'kg',
    unitLabel: 'Kilogramos (kg)',
    code: 'INS-01',
    detailScreen: 'detalle-carne',
    gapToMin: 'Faltan 2 kg para el mínimo',
    savedBy: 'Ana Torres',
    lastChange: 'Camila Ruiz, 03 nov, 10:15',
    lot: {
      code: 'TOC-0311',
      availableReceived: '0 kg / 4 kg',
      receptionExpires: '03 nov - 10 nov 2026',
      provider: 'Carnes del Sur',
      receivedBy: 'Camila Ruiz\n03 nov, 09:40',
    },
  },
  {
    id: 'carne',
    name: 'Carne de res',
    category: 'Carne',
    stockValue: '2,4',
    minValue: '5',
    stock: '2,4 kg',
    min: '5 kg',
    status: 'bajo',
    unit: 'kg',
    unitLabel: 'Kilogramos (kg)',
    code: 'INS-02',
    detailScreen: 'detalle-carne',
    gapToMin: 'Faltan 2,6 kg para el mínimo',
    savedBy: 'Ana Torres',
    lastChange: 'Camila Ruiz, 04 nov, 16:20',
    lot: {
      code: 'RES-0411',
      badge: 'Usar primero',
      availableReceived: '1,4 kg / 5 kg',
      receptionExpires: '04 nov - 08 nov 2026',
      provider: 'Frigorífico Central',
      receivedBy: 'Camila Ruiz\n04 nov, 08:10',
    },
  },
  {
    id: 'queso',
    name: 'Queso cheddar',
    category: 'Lácteos',
    stockValue: '1',
    minValue: '2',
    stock: '1 kg',
    min: '2 kg',
    status: 'bajo',
    unit: 'kg',
    unitLabel: 'Kilogramos (kg)',
    code: 'INS-03',
    detailScreen: 'detalle-carne',
    gapToMin: 'Falta 1 kg para el mínimo',
    savedBy: 'Ana Torres',
    lastChange: 'Jaramillo, 02 nov, 14:05',
    lot: {
      code: 'QUE-0211',
      badge: 'Usar primero',
      availableReceived: '1 kg / 3 kg',
      receptionExpires: '02 nov - 16 nov 2026',
      provider: 'Lácteos Nariño',
      receivedBy: 'Jaramillo\n02 nov, 13:50',
    },
  },
  {
    id: 'pan',
    name: 'Pan brioche',
    category: 'Panadería',
    stockValue: '24',
    minValue: '20',
    stock: '24 und',
    min: '20 und',
    status: 'proximo',
    unit: 'und',
    unitLabel: 'Unidades (und)',
    code: 'INS-04',
    detailScreen: 'detalle-carne',
    gapToMin: '4 und por encima del mínimo',
    savedBy: 'Ana Torres',
    lastChange: 'Camila Ruiz, 05 nov, 08:00',
    lot: {
      code: 'PAN-0511',
      availableReceived: '24 und / 40 und',
      receptionExpires: '05 nov - 07 nov 2026',
      provider: 'Panadería Central',
      receivedBy: 'Camila Ruiz\n05 nov, 07:45',
    },
  },
  {
    id: 'papa',
    name: 'Papa criolla',
    category: 'Verduras',
    stockValue: '6',
    minValue: '5',
    stock: '6 kg',
    min: '5 kg',
    status: 'proximo',
    unit: 'kg',
    unitLabel: 'Kilogramos (kg)',
    code: 'INS-05',
    detailScreen: 'detalle-carne',
    gapToMin: '1 kg por encima del mínimo',
    savedBy: 'Ana Torres',
    lastChange: 'Alba, 01 nov, 17:30',
    lot: {
      code: 'PAP-0111',
      availableReceived: '6 kg / 10 kg',
      receptionExpires: '01 nov - 12 nov 2026',
      provider: 'Mercado local',
      receivedBy: 'Alba\n01 nov, 17:10',
    },
  },
  {
    id: 'arroz',
    name: 'Arroz blanco',
    category: 'Abarrotes',
    stockValue: '18',
    minValue: '8',
    stock: '18 kg',
    min: '8 kg',
    status: 'ok',
    unit: 'kg',
    unitLabel: 'Kilogramos (kg)',
    code: 'INS-06',
    detailScreen: 'detalle-carne',
    gapToMin: '10 kg por encima del mínimo',
    savedBy: 'Ana Torres',
    lastChange: 'Camila Ruiz, 30 oct, 11:00',
    lot: {
      code: 'ARR-3010',
      availableReceived: '18 kg / 25 kg',
      receptionExpires: '30 oct - 30 dic 2026',
      provider: 'Distribuidora Andina',
      receivedBy: 'Camila Ruiz\n30 oct, 10:40',
    },
  },
];

export const PROVIDERS = [
  ...new Set(STOCK.map((s) => s.lot.provider)),
];

export const RECEIVERS = ['Ana Torres', 'Camila Ruiz', 'Jaramillo', 'Alba'];

export const MOVEMENTS: Movement[] = [
  {
    id: 'mov-184',
    label: 'MOV-184',
    product: 'Carne de res',
    qty: '+3 kg',
    headline: 'Carne de res  +3 kg',
    currentValue: '3 kg',
    unit: 'kg',
    defaultNewValue: '5',
    lot: 'RES-0511',
    receivedBy: 'Luis Rojas',
    originalDate: '05 nov 2026',
    when: '05 nov 2026',
    type: 'entrada',
    badge: 'Original',
  },
  {
    id: 'mov-183',
    label: 'MOV-183',
    product: 'Pan brioche',
    qty: '+40 und',
    headline: 'Pan brioche  +40 und',
    currentValue: '40 und',
    unit: 'und',
    defaultNewValue: '40',
    lot: 'PAN-0511',
    receivedBy: 'Camila Ruiz',
    originalDate: '05 nov 2026',
    when: 'Hoy - 11:05',
    type: 'entrada',
    badge: 'Original',
  },
  {
    id: 'mov-182',
    label: 'MOV-182',
    product: 'Tocineta',
    qty: '−2 kg',
    headline: 'Tocineta  −2 kg',
    currentValue: '2 kg',
    unit: 'kg',
    defaultNewValue: '2',
    lot: 'TOC-0311',
    receivedBy: 'Camila Ruiz',
    originalDate: '04 nov 2026',
    when: 'Ayer - 18:40',
    type: 'salida',
    badge: 'Original',
  },
  {
    id: 'mov-181',
    label: 'MOV-181',
    product: 'Queso cheddar',
    qty: '+5 kg',
    headline: 'Queso cheddar  +5 kg',
    currentValue: '5 kg',
    unit: 'kg',
    defaultNewValue: '5',
    lot: 'QUE-0211',
    receivedBy: 'Jaramillo',
    originalDate: '04 nov 2026',
    when: 'Ayer - 09:10',
    type: 'entrada',
    badge: 'Original',
  },
];

export const ORDERS: OrderRow[] = [
  {
    id: 'ped-1048',
    code: 'PED-1048',
    channel: 'Local - Mesa 4',
    total: '$ 62.600',
    when: 'Hoy - 13:48',
    utilidad: '$ 18.200',
    headline: '2 menús del día - Mesa 04',
    originalTotal: '$ 44.000',
    mesa: '04',
    originalDate: '05 nov 2026',
    items: [
      {
        name: 'Whopper',
        detail: 'Sencilla - $ 10.400 c/u',
        unitPrice: '$ 10.400',
        lineTotal: '$ 10.400',
        qty: 1,
        productId: 'whopper',
      },
      {
        name: 'Cow Boy',
        detail: 'Sencilla - $ 26.100 c/u',
        unitPrice: '$ 26.100',
        lineTotal: '$ 52.200',
        qty: 2,
        productId: 'cow-boy',
      },
    ],
  },
  {
    id: 'ped-1047',
    code: 'PED-1047',
    channel: 'Domicilio',
    total: '$ 38.400',
    when: 'Hoy - 12:15',
    utilidad: '$ 12.500',
    headline: 'Domicilio - 3 ítems',
    originalTotal: '$ 38.400',
    mesa: '—',
    originalDate: '06 nov 2026',
    items: [
      {
        name: 'Whopper',
        detail: 'Sencilla - $ 10.400 c/u',
        unitPrice: '$ 10.400',
        lineTotal: '$ 20.800',
        qty: 2,
        productId: 'whopper',
      },
      {
        name: 'Cow Boy',
        detail: 'Sencilla - $ 26.100 c/u',
        unitPrice: '$ 26.100',
        lineTotal: '$ 17.600',
        qty: 1,
        productId: 'cow-boy',
      },
    ],
  },
  {
    id: 'ped-1046',
    code: 'PED-1046',
    channel: 'Para llevar',
    total: '$ 21.400',
    when: 'Hoy - 11:02',
    utilidad: '$ 7.800',
    headline: 'Para llevar - 2 ítems',
    originalTotal: '$ 21.400',
    mesa: '—',
    originalDate: '06 nov 2026',
    items: [
      {
        name: 'Whopper',
        detail: 'Sencilla - $ 10.400 c/u',
        unitPrice: '$ 10.400',
        lineTotal: '$ 10.400',
        qty: 1,
        productId: 'whopper',
      },
      {
        name: 'Cow Boy',
        detail: 'Sencilla - $ 26.100 c/u',
        unitPrice: '$ 26.100',
        lineTotal: '$ 11.000',
        qty: 1,
        productId: 'cow-boy',
      },
    ],
  },
];

/** Periodo del filtro de estadísticas (móvil Hoy/Ayer/7d + PC Día/Semana/Mes). */
export type StatsPeriod = 'dia' | 'ayer' | 'semana' | 'mes';

export const STATS_PERIOD_LABEL: Record<StatsPeriod, string> = {
  dia: 'Hoy',
  ayer: 'Ayer',
  semana: 'Últimos 7 días',
  mes: 'Este mes',
};

/** Chips visibles en PC (mismas claves que la API / móvil). */
export const STATS_PERIOD_PILLS: { id: StatsPeriod; label: string }[] = [
  { id: 'dia', label: 'Hoy' },
  { id: 'ayer', label: 'Ayer' },
  { id: 'semana', label: 'Últimos 7 días' },
  { id: 'mes', label: 'Mes' },
];

export type StatsDayPoint = {
  day: string;
  /** Ventas del día (COP). */
  ventas: number;
  /** Utilidad bruta del día (COP). */
  utilidades: number;
};

type StatsNumbers = {
  period: string;
  netSales: string;
  yesterdayCut: string;
  grossProfit: string;
  margin: string;
  variation: string;
  ordersCount: string;
  pace: string;
  minSale: string;
  missingMin: string;
  completedPct: number;
  closedOrders: string;
  accumulated: string;
  weekSales: string;
  topDay: string;
  topDaySales: string;
  topDayNote: string;
  weekBars: { day: string; pct: number }[];
  chartTitle: string;
  /** Serie para chips Ventas / Utilidades brutas (pico distinto en cada métrica). */
  daySeries: StatsDayPoint[];
};

/** Pico y nota según métrica (ventas ≠ utilidades a propósito). */
export function statsDayMetric(
  period: StatsPeriod,
  metric: 'ventas' | 'utilidades',
): {
  title: string;
  note: string;
  peakDay: string;
  peakValue: number;
  rows: { day: string; value: number; peak: boolean }[];
} {
  const s = STATS_BY_PERIOD[period];
  const series = s.daySeries;
  const key = metric === 'utilidades' ? 'utilidades' : 'ventas';
  let peakIdx = 0;
  series.forEach((d, i) => {
    if (d[key] > series[peakIdx][key]) peakIdx = i;
  });
  const peak = series[peakIdx];
  const money = (n: number) =>
    `$ ${Math.round(n).toLocaleString('es-CO')}`;
  const isMes = period === 'mes';
  return {
    title:
      metric === 'utilidades'
        ? isMes
          ? 'Utilidades por semana del mes'
          : 'Utilidades por día de la semana'
        : s.chartTitle,
    note:
      metric === 'utilidades'
        ? isMes
          ? `La semana pico de utilidad fue ${peak.day} (${money(peak.utilidades)}).`
          : `El día pico de utilidad fue el ${peak.day.toLowerCase()} (${money(peak.utilidades)}).`
        : isMes
          ? `La semana pico de ventas fue ${peak.day} (${money(peak.ventas)}).`
          : `El día pico de la semana fue el ${peak.day.toLowerCase()} (${money(peak.ventas)}).`,
    peakDay: peak.day,
    peakValue: peak[key],
    rows: series.map((d, i) => ({
      day: d.day,
      value: d[key],
      peak: i === peakIdx,
    })),
  };
}

/** Datos de estadísticas alineados con las pantallas móvil (prototipo por periodo). */
export const STATS_BY_PERIOD: Record<StatsPeriod, StatsNumbers> = {
  dia: {
    period: 'Hoy',
    netSales: '$1.420.000',
    yesterdayCut: '$1.310.000',
    grossProfit: '$880.000',
    margin: '62% margen',
    variation: '+$70.000',
    ordersCount: '50 órdenes',
    pace: 'Ritmo: 4,8 / hr',
    minSale: '$1.100.000',
    missingMin: '$500.000',
    completedPct: 30,
    closedOrders: '47 pedidos cerrados',
    accumulated: '322 pedidos acumulados',
    weekSales: '$9.150.000',
    topDay: 'Jueves',
    topDaySales: '$980.000',
    topDayNote: 'Comparativa vs ayer al mismo corte.',
    weekBars: [
      { day: 'Lun', pct: 73 },
      { day: 'Mar', pct: 70 },
      { day: 'Mié', pct: 76 },
      { day: 'Jue', pct: 100 },
      { day: 'Vie', pct: 72 },
      { day: 'Sáb', pct: 88 },
      { day: 'Dom', pct: 63 },
    ],
    chartTitle: 'Ventas por días (últimos 7 días)',
    // Pico ventas = Jueves; pico utilidad = Miércoles (para ver el chip).
    daySeries: [
      { day: 'Lunes', ventas: 720_000, utilidades: 410_000 },
      { day: 'Martes', ventas: 690_000, utilidades: 380_000 },
      { day: 'Miércoles', ventas: 750_000, utilidades: 620_000 },
      { day: 'Jueves', ventas: 980_000, utilidades: 510_000 },
    ],
  },
  ayer: {
    period: 'Ayer',
    netSales: '$1.310.000',
    yesterdayCut: 'Anteayer $1.240.000',
    grossProfit: '$810.000',
    margin: '62% margen',
    variation: '+$70.000',
    ordersCount: '47 órdenes',
    pace: 'Ritmo: 4,5 / hr',
    minSale: '$1.100.000',
    missingMin: '$0 (superado)',
    completedPct: 100,
    closedOrders: '47 pedidos cerrados',
    accumulated: '322 pedidos acumulados',
    weekSales: '$9.150.000',
    topDay: 'Jueves',
    topDaySales: '$980.000',
    topDayNote: 'Cierre completo de ayer (Colombia).',
    weekBars: [
      { day: 'Lun', pct: 73 },
      { day: 'Mar', pct: 70 },
      { day: 'Mié', pct: 76 },
      { day: 'Jue', pct: 100 },
      { day: 'Vie', pct: 72 },
      { day: 'Sáb', pct: 88 },
      { day: 'Dom', pct: 63 },
    ],
    chartTitle: 'Ventas por días (últimos 7 días)',
    daySeries: [
      { day: 'Lunes', ventas: 720_000, utilidades: 410_000 },
      { day: 'Martes', ventas: 690_000, utilidades: 380_000 },
      { day: 'Miércoles', ventas: 750_000, utilidades: 620_000 },
      { day: 'Jueves', ventas: 980_000, utilidades: 510_000 },
    ],
  },
  semana: {
    period: 'Últimos 7 días',
    netSales: '$9.150.000',
    yesterdayCut: 'Semana ant. $8.420.000',
    grossProfit: '$5.670.000',
    margin: '62% margen',
    variation: '+$730.000',
    ordersCount: '312 órdenes',
    pace: 'Ritmo: ~45 / día',
    minSale: '$7.700.000',
    missingMin: '$0 (superado)',
    completedPct: 100,
    closedOrders: '298 pedidos cerrados',
    accumulated: '322 pedidos acumulados',
    weekSales: '$9.150.000',
    topDay: 'Jueves',
    topDaySales: '$980.000',
    topDayNote: 'El día pico de la semana fue el jueves ($980.000).',
    weekBars: [
      { day: 'Lun', pct: 73 },
      { day: 'Mar', pct: 70 },
      { day: 'Mié', pct: 76 },
      { day: 'Jue', pct: 100 },
      { day: 'Vie', pct: 72 },
      { day: 'Sáb', pct: 88 },
      { day: 'Dom', pct: 63 },
    ],
    chartTitle: 'Ventas por día de la semana',
    daySeries: [
      { day: 'Lunes', ventas: 720_000, utilidades: 410_000 },
      { day: 'Martes', ventas: 690_000, utilidades: 380_000 },
      { day: 'Miércoles', ventas: 750_000, utilidades: 620_000 },
      { day: 'Jueves', ventas: 980_000, utilidades: 510_000 },
    ],
  },
  mes: {
    period: 'Este mes',
    netSales: '$38.400.000',
    yesterdayCut: 'Mes ant. $35.100.000',
    grossProfit: '$23.800.000',
    margin: '62% margen',
    variation: '+$3.300.000',
    ordersCount: '1.280 órdenes',
    pace: 'Ritmo: ~43 / día',
    minSale: '$33.000.000',
    missingMin: '$0 (superado)',
    completedPct: 100,
    closedOrders: '1.210 pedidos cerrados',
    accumulated: '1.280 en el mes',
    weekSales: 'Prom. semanal $9.600.000',
    topDay: 'Semana 2',
    topDaySales: '$10.200.000',
    topDayNote: 'La semana 2 del mes concentró más ventas.',
    weekBars: [
      { day: 'S1', pct: 70 },
      { day: 'S2', pct: 100 },
      { day: 'S3', pct: 82 },
      { day: 'S4', pct: 91 },
    ],
    chartTitle: 'Ventas por semana del mes',
    // Pico ventas = Semana 2; pico utilidad = Semana 4.
    daySeries: [
      { day: 'Semana 1', ventas: 7_200_000, utilidades: 4_100_000 },
      { day: 'Semana 2', ventas: 10_200_000, utilidades: 5_400_000 },
      { day: 'Semana 3', ventas: 8_400_000, utilidades: 4_800_000 },
      { day: 'Semana 4', ventas: 9_100_000, utilidades: 6_200_000 },
    ],
  },
};

/** @deprecated Preferir STATS_BY_PERIOD / statsForPeriod */
export const STATS_NUMBERS = STATS_BY_PERIOD.dia;

export function statsForPeriod(period: StatsPeriod): StatsNumbers {
  return STATS_BY_PERIOD[period];
}

/** Insumos en alerta: solo agotado o debajo del mínimo (no «próximo»). */
export function stockAlerts() {
  return STOCK.filter((s) => s.status === 'agotado' || s.status === 'bajo');
}

export const STATS_CHANNELS = {
  delivery: {
    title: 'Domicilios',
    subtitle: 'Envíos recibidos por medios electrónicos',
    // Más ventas (combos + acompañamientos); utilidad relativa menor
    sales: '$200.100',
    profit: '$109.325',
    share: 62,
  },
  salon: {
    title: 'Restaurante (salón)',
    subtitle: 'Pedidos en mesa en Whopper King',
    // Menos ventas, mejor margen (Pollo Whopper King)
    sales: '$107.400',
    profit: '$82.870',
    share: 33,
  },
  takeaway: {
    title: 'Para llevar',
    subtitle: 'Pedidos recogidos en el local sin mesa',
    sales: '$18.900',
    profit: '$12.163',
    share: 5,
  },
  difference: '$92.700',
};

/** Top platos del mock: mismos ids/fotos/nombres que el menú del cliente. */
const STATS_PLATE_DEFS = [
  { productId: 'whopper-king', units: '18 und', sales: '$432.000', profit: '$268.000' },
  { productId: 'whopper', units: '9 und', sales: '$288.000', profit: '$178.000' },
  { productId: 'cow-boy', units: '7 und', sales: '$154.000', profit: '$95.000' },
] as const;

export type StatsPlate = {
  name: string;
  units: string;
  sales: string;
  profit: string;
  productId: string;
  image: string;
};

export const STATS_PLATES: StatsPlate[] = STATS_PLATE_DEFS.map((d) => {
  const product = resolveProduct(d.productId);
  return {
    name: product?.name || d.productId,
    units: d.units,
    sales: d.sales,
    profit: d.profit,
    productId: d.productId,
    image: product?.image || '',
  };
});

export const STATS_INSUMOS_COST = '$899.000';
export const STATS_PLATES_TOTAL_UNITS = '34 und vendidas en total';

export function statusLabel(s: StockStatus): string {
  switch (s) {
    case 'agotado':
      return 'Agotado';
    case 'bajo':
      return 'Debajo del mínimo';
    case 'proximo':
      return 'Próximo';
    default:
      return 'Disponible';
  }
}

/** Orden de listado: Agotado → Debajo del mínimo → Próximo → Disponible. */
export function stockStatusRank(s: StockStatus | string): number {
  switch (s) {
    case 'agotado':
      return 0;
    case 'bajo':
      return 1;
    case 'proximo':
      return 2;
    default:
      return 3;
  }
}

/** Texto único de faltante vs mínimo (sin duplicar la etiqueta de estado). */
export function gapToMinLabel(item: Pick<StockItem, 'stockValue' | 'minValue' | 'unit' | 'status'>): string | null {
  const stock = Number.parseFloat(String(item.stockValue).replace(',', '.'));
  const min = Number.parseFloat(String(item.minValue).replace(',', '.'));
  if (Number.isNaN(stock) || Number.isNaN(min)) return null;
  const diff = Math.round((min - stock) * 1000) / 1000;
  const abs = Math.abs(diff);
  const qty = Number.isInteger(abs) ? String(abs) : String(abs).replace('.', ',');
  if (diff > 0) {
    if (item.status === 'agotado') return `Necesitas ${qty} ${item.unit} para llegar al mínimo`;
    return `Faltan ${qty} ${item.unit} para el mínimo`;
  }
  if (diff < 0) return `${qty} ${item.unit} por encima del mínimo`;
  return 'En el mínimo';
}
