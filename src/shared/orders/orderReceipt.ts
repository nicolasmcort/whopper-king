/**
 * Comprobante del pedido recién confirmado (solo sesión actual).
 * No es historial: un solo slot en sessionStorage, se sobrescribe en el siguiente pedido.
 * Incluye ítems y totales: no depende del carrito vivo (se vacía al confirmar).
 */

import {
  formatCOP,
  getLastOrder,
  getOrderForSummary,
  type CartItem,
  type Fulfillment,
  type OrderSnapshot,
} from '@/features/cart/state/store';
import { getOrderNotifyState } from '@/shared/orders/orderNotify';

const RECEIPT_KEY = 'wk_order_receipt_v1';

export type OrderReceiptMeta = {
  numero: string;
  pedidoId: number;
  metodoPago: string | null;
  canal: Fulfillment | 'local' | 'domicilio' | 'para_llevar';
  mesa: string | null;
  contactoNombre: string | null;
  contactoTelefono: string | null;
  direccion: string | null;
  barrio: string | null;
  apartamento: string | null;
  createdAt: string;
};

export type OrderReceipt = OrderReceiptMeta & {
  items: OrderSnapshot['items'];
  subtotal: number;
  delivery: number;
  total: number;
};

function isCartItem(v: unknown): v is CartItem {
  if (!v || typeof v !== 'object') return false;
  const i = v as CartItem;
  return (
    typeof i.id === 'string' &&
    typeof i.name === 'string' &&
    typeof i.unitPrice === 'number' &&
    typeof i.qty === 'number'
  );
}

export function saveOrderReceipt(receipt: OrderReceipt) {
  try {
    sessionStorage.setItem(RECEIPT_KEY, JSON.stringify(receipt));
  } catch {
    /* ignore */
  }
}

/** @deprecated Prefer saveOrderReceipt con ítems. Conserva datos previos si ya había líneas. */
export function saveOrderReceiptMeta(meta: OrderReceiptMeta) {
  const prev = readOrderReceipt();
  saveOrderReceipt({
    ...meta,
    items: prev?.items?.length ? prev.items : [],
    subtotal: prev?.subtotal ?? 0,
    delivery: prev?.delivery ?? 0,
    total: prev?.total ?? 0,
  });
}

export function readOrderReceipt(): OrderReceipt | null {
  try {
    const raw = sessionStorage.getItem(RECEIPT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OrderReceipt>;
    if (!parsed || typeof parsed !== 'object') return null;
    const items = Array.isArray(parsed.items)
      ? parsed.items.filter(isCartItem).map((i) => ({
          id: i.id,
          name: i.name,
          variant: String(i.variant || ''),
          unitPrice: Math.max(0, Number(i.unitPrice) || 0),
          qty: Math.max(0, Number(i.qty) || 0),
          image: String(i.image || ''),
          apiName: i.apiName,
        }))
      : [];
    return {
      numero: String(parsed.numero || 'Pedido'),
      pedidoId: Number(parsed.pedidoId) || 0,
      metodoPago: parsed.metodoPago ?? null,
      canal: (parsed.canal as OrderReceipt['canal']) || 'local',
      mesa: parsed.mesa ?? null,
      contactoNombre: parsed.contactoNombre ?? null,
      contactoTelefono: parsed.contactoTelefono ?? null,
      direccion: parsed.direccion ?? null,
      barrio: parsed.barrio ?? null,
      apartamento: parsed.apartamento ?? null,
      createdAt: parsed.createdAt || new Date().toISOString(),
      items,
      subtotal: Math.max(0, Number(parsed.subtotal) || 0),
      delivery: Math.max(0, Number(parsed.delivery) || 0),
      total: Math.max(0, Number(parsed.total) || 0),
    };
  } catch {
    return null;
  }
}

export function readOrderReceiptMeta(): OrderReceiptMeta | null {
  const r = readOrderReceipt();
  if (!r) return null;
  const { items: _i, subtotal: _s, delivery: _d, total: _t, ...meta } = r;
  return meta;
}

/** Snapshot listo para el resumen en pantallas de éxito. */
export function orderSnapshotFromReceipt(
  r: OrderReceipt,
): OrderSnapshot {
  const fulfillment: Fulfillment =
    r.canal === 'domicilio'
      ? 'domicilio'
      : r.canal === 'para_llevar'
        ? 'para_llevar'
        : 'local';
  const tableNumber = r.mesa ? Number.parseInt(r.mesa, 10) || 0 : 0;
  return {
    items: r.items.map((i) => ({ ...i })),
    fulfillment,
    subtotal: r.subtotal,
    delivery: r.delivery,
    total: r.total,
    tableNumber,
    tablePlateCode: '',
  };
}

function metodoLabel(raw: string | null | undefined): string {
  const m = (raw || '').toLowerCase();
  if (m === 'nequi') return 'Nequi';
  if (m === 'breb' || m === 'bre-b') return 'Bre-B';
  if (m === 'efectivo') return 'Efectivo';
  if (m === 'en_linea' || m === 'tarjeta') return 'Tarjeta';
  if (m === 'datafono' || m === 'datáfono') return 'Datáfono';
  return raw?.trim() || 'Por definir';
}

function canalLabel(canal: string, mesa: string | null): string {
  if (canal === 'domicilio') return 'A domicilio';
  if (canal === 'para_llevar') return 'Para llevar';
  return mesa ? `En el local - Mesa ${mesa}` : 'En el local';
}

export function buildOrderReceipt(): OrderReceipt | null {
  const stored = readOrderReceipt();
  if (stored?.items.length) return stored;

  const order = getLastOrder() || getOrderForSummary();
  if (!order.items.length) return null;

  const meta = stored;
  const notify = getOrderNotifyState();
  const numero =
    meta?.numero ||
    notify.numero ||
    (notify.pedidoId ? `#${notify.pedidoId}` : null) ||
    'Pedido';

  const built: OrderReceipt = {
    numero,
    pedidoId: meta?.pedidoId || notify.pedidoId || 0,
    metodoPago: meta?.metodoPago || null,
    canal: meta?.canal || order.fulfillment,
    mesa:
      meta?.mesa ||
      (order.tableNumber >= 1 ? String(order.tableNumber) : null),
    contactoNombre: meta?.contactoNombre || null,
    contactoTelefono: meta?.contactoTelefono || null,
    direccion: meta?.direccion || null,
    barrio: meta?.barrio || null,
    apartamento: meta?.apartamento || null,
    createdAt: meta?.createdAt || new Date().toISOString(),
    items: order.items.map((i) => ({ ...i })),
    subtotal: order.subtotal,
    delivery: order.delivery,
    total: order.total,
  };
  saveOrderReceipt(built);
  return built;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeFilePart(raw: string): string {
  return raw.replace(/[^\w.-]+/g, '_').slice(0, 48) || 'pedido';
}

type DrawnReceipt = {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
};

const C = {
  ink: '#1a1614',
  muted: '#6b625a',
  soft: '#8a8178',
  line: '#e8e0d6',
  card: '#ffffff',
  page: '#f6f1eb',
  brand: '#b83d2c',
  brandSoft: '#f8ebe8',
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function setFont(
  ctx: CanvasRenderingContext2D,
  weight: string,
  size: number,
) {
  ctx.font = `${weight} ${size}px Manrope, "Segoe UI", system-ui, sans-serif`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const out: string[] = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const trial = `${cur} ${words[i]}`;
    if (ctx.measureText(trial).width <= maxW) cur = trial;
    else {
      out.push(cur);
      cur = words[i];
    }
  }
  out.push(cur);
  return out;
}

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString('es-CO', {
      timeZone: 'America/Bogota',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function paymentLabel(r: OrderReceipt): string {
  if (r.canal === 'domicilio') return 'Pago al recibir';
  return metodoLabel(r.metodoPago);
}

function fillRight(
  ctx: CanvasRenderingContext2D,
  text: string,
  right: number,
  baseline: number,
) {
  ctx.fillText(text, right - ctx.measureText(text).width, baseline);
}

function baselineForCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  boxTop: number,
  boxHeight: number,
): number {
  const m = ctx.measureText(text);
  const ascent = m.actualBoundingBoxAscent || 0;
  const descent = m.actualBoundingBoxDescent || 0;
  return boxTop + (boxHeight + ascent - descent) / 2;
}

function drawReceiptCanvas(r: OrderReceipt): DrawnReceipt | null {
  const W = 800;
  const padX = 36;
  const contentW = W - padX * 2;
  const innerL = padX + 18;
  const innerR = padX + contentW - 18;
  // Columnas de dinero: anchos fijos + alineación a la derecha (aguanta $ 9.999.999)
  const COL_TOTAL_W = 126;
  const COL_UNIT_W = 126;
  const COL_QTY_W = 52;
  const COL_GAP = 14;
  const totalRight = innerR;
  const unitRight = totalRight - COL_TOTAL_W - COL_GAP;
  const qtyRight = unitRight - COL_UNIT_W - COL_GAP;
  const qtyLeft = qtyRight - COL_QTY_W;
  const itemCount = r.items.reduce((s, i) => s + i.qty, 0);

  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) return null;

  const contactRows: Array<[string, string]> = [];
  if (r.contactoNombre) contactRows.push(['Cliente', r.contactoNombre]);
  if (r.contactoTelefono) contactRows.push(['Celular', r.contactoTelefono]);
  const dirParts = [
    r.direccion,
    r.barrio ? `Barrio ${r.barrio}` : null,
    r.apartamento ? `Apto/casa ${r.apartamento}` : null,
  ]
    .filter(Boolean)
    .join(' - ');
  if (dirParts) contactRows.push(['Dirección', dirParts]);
  if (r.mesa && r.canal !== 'domicilio') contactRows.push(['Mesa', r.mesa]);

  let contactH = 0;
  if (contactRows.length) {
    contactH = 36;
    for (const [, val] of contactRows) {
      setFont(measure, '600', 14);
      const lines = wrapText(measure, val, contentW - 36);
      contactH += 18 + lines.length * 17 + 10;
    }
    contactH += 10;
  }

  // Tarjeta ID: número largo a ancho completo + canal/pago debajo
  setFont(measure, '800', 15);
  const numLinesMeasure = wrapText(measure, r.numero, contentW - 44);
  const idCardH =
    28 + numLinesMeasure.length * 20 + (r.pedidoId > 0 ? 18 : 0) + 52 + 16;

  // Cada ítem: nombre + meta + fila de precios en bloque propio
  let itemsBodyH = 16;
  for (const it of r.items) {
    setFont(measure, '700', 15);
    const nameLines = wrapText(measure, it.name, contentW - 36);
    itemsBodyH += nameLines.length * 18;
    if (it.variant) itemsBodyH += 16;
    if (it.apiName && it.apiName !== it.name) itemsBodyH += 14;
    itemsBodyH += 16; // ref
    itemsBodyH += 44; // fila cantidades/precios
    itemsBodyH += 14; // gap
  }
  itemsBodyH += 8;

  const totalsH = r.delivery > 0 ? 118 : 96;
  const height =
    36 +
    78 +
    idCardH +
    18 +
    (contactH ? contactH + 18 : 0) +
    28 +
    itemsBodyH +
    18 +
    totalsH +
    22 +
    56;

  const canvas = document.createElement('canvas');
  canvas.width = W * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(2, 2);

  ctx.fillStyle = C.page;
  ctx.fillRect(0, 0, W, height);
  ctx.fillStyle = C.brand;
  ctx.fillRect(0, 0, W, 8);

  let y = 36;

  setFont(ctx, '800', 12);
  ctx.fillStyle = C.brand;
  ctx.fillText('WHOPPER KING - LAS CUADRAS', padX, y);
  y += 28;
  setFont(ctx, '800', 28);
  ctx.fillStyle = C.ink;
  ctx.fillText('Comprobante de pedido', padX, y);
  y += 22;
  setFont(ctx, '500', 13);
  ctx.fillStyle = C.muted;
  ctx.fillText(formatWhen(r.createdAt), padX, y);
  y += 28;

  // Tarjeta ID (número largo a todo el ancho)
  roundRect(ctx, padX, y, contentW, idCardH, 14);
  ctx.fillStyle = C.card;
  ctx.fill();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, padX, y, 6, idCardH, 14);
  ctx.clip();
  ctx.fillStyle = C.brand;
  ctx.fillRect(padX, y, 6, idCardH);
  ctx.restore();

  setFont(ctx, '600', 11);
  ctx.fillStyle = C.soft;
  ctx.fillText('NÚMERO DE PEDIDO', innerL, y + 24);
  setFont(ctx, '800', 15);
  ctx.fillStyle = C.ink;
  let ny = y + 44;
  for (const ln of wrapText(ctx, r.numero, contentW - 44)) {
    ctx.fillText(ln, innerL, ny);
    ny += 20;
  }
  if (r.pedidoId > 0) {
    setFont(ctx, '500', 12);
    ctx.fillStyle = C.muted;
    ctx.fillText(`ID interno: ${r.pedidoId}`, innerL, ny + 2);
    ny += 18;
  }

  const metaY = ny + 14;
  ctx.strokeStyle = C.line;
  ctx.beginPath();
  ctx.moveTo(innerL, metaY);
  ctx.lineTo(innerR, metaY);
  ctx.stroke();

  const half = (contentW - 44) / 2;
  const pagoColX = innerL + half + 12;
  const infoRowTop = metaY + 8;
  const infoRowH = 34;
  const rowMid = infoRowTop + infoRowH / 2;
  const canalValue = canalLabel(r.canal, r.mesa);
  const pagoValue = paymentLabel(r);
  const canalLine = `CANAL  ${canalValue}`;
  const pagoLine = `PAGO  ${pagoValue}`;
  setFont(ctx, '700', 13);
  ctx.fillStyle = C.ink;
  ctx.textBaseline = 'middle';
  ctx.fillText(canalLine, innerL, rowMid);
  ctx.fillText(pagoLine, pagoColX, rowMid);
  ctx.textBaseline = 'alphabetic';

  y += idCardH + 18;

  if (contactRows.length) {
    roundRect(ctx, padX, y, contentW, contactH, 14);
    ctx.fillStyle = C.card;
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    setFont(ctx, '800', 13);
    ctx.fillStyle = C.ink;
    ctx.fillText('Datos del pedido', innerL, y + 24);

    let cy = y + 46;
    for (const [lab, val] of contactRows) {
      setFont(ctx, '600', 11);
      ctx.fillStyle = C.soft;
      ctx.fillText(lab.toUpperCase(), innerL, cy);
      setFont(ctx, '600', 14);
      ctx.fillStyle = C.ink;
      const wrapped = wrapText(ctx, val, contentW - 36);
      let vy = cy + 16;
      for (const ln of wrapped) {
        ctx.fillText(ln, innerL, vy);
        vy += 17;
      }
      cy = vy + 10;
    }
    y += contactH + 18;
  }

  setFont(ctx, '800', 13);
  ctx.fillStyle = C.ink;
  ctx.fillText(
    `Detalle (${itemCount} ${itemCount === 1 ? 'unidad' : 'unidades'} - ${r.items.length} ${r.items.length === 1 ? 'línea' : 'líneas'})`,
    padX,
    y,
  );
  y += 14;

  const itemsTop = y;
  roundRect(ctx, padX, itemsTop, contentW, itemsBodyH, 14);
  ctx.fillStyle = C.card;
  ctx.fill();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  y = itemsTop + 22;

  r.items.forEach((it, idx) => {
    const lineTotal = it.unitPrice * it.qty;

    setFont(ctx, '700', 15);
    ctx.fillStyle = C.ink;
    let iy = y;
    for (const ln of wrapText(ctx, it.name, contentW - 36)) {
      ctx.fillText(ln, innerL, iy);
      iy += 18;
    }
    if (it.variant) {
      setFont(ctx, '600', 12);
      ctx.fillStyle = C.muted;
      ctx.fillText(`Presentación: ${it.variant}`, innerL, iy);
      iy += 16;
    }
    if (it.apiName && it.apiName !== it.name) {
      setFont(ctx, '500', 11);
      ctx.fillStyle = C.soft;
      ctx.fillText(`Menú: ${it.apiName}`, innerL, iy);
      iy += 14;
    }
    setFont(ctx, '500', 11);
    ctx.fillStyle = C.soft;
    ctx.fillText(`Ref. ${it.id}`, innerL, iy);
    iy += 18;

    // Fila de precios: etiquetas arriba, valores abajo, columnas fijas
    const moneyTop = iy + 4;
    roundRect(ctx, innerL - 4, moneyTop - 4, contentW - 28, 36, 8);
    ctx.fillStyle = '#faf7f3';
    ctx.fill();

    setFont(ctx, '600', 10);
    ctx.fillStyle = C.soft;
    ctx.fillText('CANT.', qtyLeft, moneyTop + 10);
    fillRight(ctx, 'P. UNITARIO', unitRight, moneyTop + 10);
    fillRight(ctx, 'TOTAL LÍNEA', totalRight, moneyTop + 10);

    setFont(ctx, '800', 14);
    ctx.fillStyle = C.ink;
    fillRight(ctx, String(it.qty), qtyRight - 8, moneyTop + 28);
    fillRight(ctx, formatCOP(it.unitPrice), unitRight, moneyTop + 28);
    fillRight(ctx, formatCOP(lineTotal), totalRight, moneyTop + 28);

    const blockBottom = moneyTop + 36;
    if (idx < r.items.length - 1) {
      ctx.strokeStyle = '#efe8e0';
      ctx.beginPath();
      ctx.moveTo(innerL, blockBottom + 8);
      ctx.lineTo(innerR, blockBottom + 8);
      ctx.stroke();
    }
    y = blockBottom + 18;
  });

  y = itemsTop + itemsBodyH + 18;

  roundRect(ctx, padX, y, contentW, totalsH, 14);
  ctx.fillStyle = C.card;
  ctx.fill();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  const drawMoneyRow = (
    label: string,
    amount: string,
    yy: number,
    opts?: { bold?: boolean; brand?: boolean; size?: number; middle?: boolean },
  ) => {
    const size = opts?.size ?? 14;
    const prev = ctx.textBaseline;
    if (opts?.middle) ctx.textBaseline = 'middle';
    setFont(ctx, opts?.bold ? '800' : '600', size);
    ctx.fillStyle = opts?.brand ? C.brand : C.ink;
    ctx.fillText(label, innerL, yy);
    setFont(ctx, opts?.bold ? '800' : '700', size);
    fillRight(ctx, amount, totalRight, yy);
    ctx.textBaseline = prev;
  };

  drawMoneyRow('Subtotal productos', formatCOP(r.subtotal), y + 28);
  if (r.delivery > 0) {
    drawMoneyRow('Domicilio', formatCOP(r.delivery), y + 52);
  }
  const sepY = y + (r.delivery > 0 ? 68 : 46);
  ctx.strokeStyle = C.line;
  ctx.beginPath();
  ctx.moveTo(innerL, sepY);
  ctx.lineTo(innerR, sepY);
  ctx.stroke();

  // Franja total: etiqueta y monto centrados en la misma altura
  const pillH = 44;
  const pillTop = sepY + 10;
  roundRect(ctx, padX + 12, pillTop, contentW - 24, pillH, 10);
  ctx.fillStyle = C.brandSoft;
  ctx.fill();
  const totalLabel = 'TOTAL A PAGAR';
  const totalAmount = formatCOP(r.total);
  setFont(ctx, '800', 17);
  ctx.fillStyle = C.brand;
  const totalBaseline = baselineForCenteredText(ctx, totalLabel, pillTop, pillH);
  ctx.fillText(totalLabel, innerL, totalBaseline);
  fillRight(ctx, totalAmount, totalRight, totalBaseline);

  y += totalsH + 22;

  setFont(ctx, '500', 12);
  ctx.fillStyle = C.muted;
  ctx.fillText(
    'Comprobante informativo - no es factura electrónica.',
    padX,
    y,
  );
  y += 18;
  setFont(ctx, '500', 11);
  ctx.fillStyle = C.soft;
  ctx.fillText(
    'Whopper King - Las Cuadras - Conserva este archivo como respaldo de tu pedido.',
    padX,
    y,
  );

  return { canvas, width: W, height };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), type, quality);
  });
}

/** PDF real (JPEG embebido) descargado en la misma pestaña — sin window.open. */
function buildPdfFromJpeg(
  jpeg: Uint8Array,
  imgW: number,
  imgH: number,
): Uint8Array {
  // Página en puntos: ancho fijo 595 (A4), alto proporcional
  const pageW = 595;
  const pageH = Math.max(200, Math.round((imgH / imgW) * pageW));
  const enc = new TextEncoder();

  const parts: Uint8Array[] = [];
  const offsets: number[] = [0];
  let size = 0;
  const push = (chunk: Uint8Array | string) => {
    const bytes = typeof chunk === 'string' ? enc.encode(chunk) : chunk;
    parts.push(bytes);
    size += bytes.length;
  };

  push('%PDF-1.4\n');
  offsets.push(size);
  push('1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n');
  offsets.push(size);
  push('2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n');
  offsets.push(size);
  push(
    `3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents 4 0 R /Resources<< /XObject<< /Im0 5 0 R >> >> >>endobj\n`,
  );
  const content = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q\n`;
  offsets.push(size);
  push(`4 0 obj<< /Length ${content.length} >>stream\n${content}endstream\nendobj\n`);
  offsets.push(size);
  push(
    `5 0 obj<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>stream\n`,
  );
  push(jpeg);
  push('\nendstream\nendobj\n');

  const xrefStart = size;
  push(`xref\n0 6\n`);
  push('0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const out = new Uint8Array(size);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Descarga PDF en la misma pestaña (archivo .pdf). */
export async function downloadOrderReceiptPdf(): Promise<boolean> {
  const r = buildOrderReceipt();
  if (!r) return false;
  const drawn = drawReceiptCanvas(r);
  if (!drawn) return false;

  const blob = await canvasToBlob(drawn.canvas, 'image/jpeg', 0.92);
  if (!blob) return false;
  const buf = new Uint8Array(await blob.arrayBuffer());
  // Canvas interno es 2×; el JPEG ya viene a esa resolución
  const pdf = buildPdfFromJpeg(buf, drawn.canvas.width, drawn.canvas.height);
  triggerDownload(
    new Blob([pdf], { type: 'application/pdf' }),
    `comprobante-${safeFilePart(r.numero)}.pdf`,
  );
  return true;
}

/** Descarga PNG en la misma pestaña. */
export async function downloadOrderReceiptImage(): Promise<boolean> {
  const r = buildOrderReceipt();
  if (!r) return false;
  const drawn = drawReceiptCanvas(r);
  if (!drawn) return false;
  const blob = await canvasToBlob(drawn.canvas, 'image/png');
  if (!blob) return false;
  triggerDownload(blob, `comprobante-${safeFilePart(r.numero)}.png`);
  return true;
}
