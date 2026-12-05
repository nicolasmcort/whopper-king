/**
 * Genera QR imprimibles para mesas WK-01 … WK-16.
 * Salida: docs/mesas-qr/*.png + docs/mesas-qr/imprimir.html
 *
 * Uso: node scripts/generate-table-qrs.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const QRCode = require('qrcode');

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'docs', 'mesas-qr');
mkdirSync(outDir, { recursive: true });

const TABLE_COUNT = 16;
const BRAND = '#b83d2c';
const INK = '#29241f';
const CREAm = '#fcf9f5';

function codeFor(n) {
  return `WK-${String(n).padStart(2, '0')}`;
}

/** Payload del QR: el código corto (también aceptamos URL que lo contenga). */
function payloadFor(n) {
  const code = codeFor(n);
  return `https://whopper-king.pages.dev/?mesa=${encodeURIComponent(code)}#/escaneo-qr`;
}

async function pngWithLabel(n) {
  const code = codeFor(n);
  const qrDataUrl = await QRCode.toDataURL(payloadFor(n), {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 512,
    color: { dark: INK, light: '#ffffff' },
  });

  // Canvas via pure PNG composition without native deps: build SVG then note;
  // For Notion/print we emit SVG cards + PNG QR core.
  const qrPngPath = join(outDir, `mesa-${String(n).padStart(2, '0')}-qr.png`);
  const buf = Buffer.from(qrDataUrl.split(',')[1], 'base64');
  writeFileSync(qrPngPath, buf);

  const cardSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="420" height="560" viewBox="0 0 420 560">
  <rect width="420" height="560" rx="28" fill="${CREAm}"/>
  <rect x="18" y="18" width="384" height="524" rx="22" fill="#fff" stroke="#ebe4dc"/>
  <text x="210" y="70" text-anchor="middle" font-family="Manrope,Segoe UI,sans-serif" font-size="22" font-weight="800" fill="${BRAND}">Whopper King</text>
  <text x="210" y="98" text-anchor="middle" font-family="Manrope,Segoe UI,sans-serif" font-size="14" fill="#635a52">Las Cuadras - Pasto</text>
  <image href="${qrDataUrl}" x="70" y="130" width="280" height="280"/>
  <text x="210" y="450" text-anchor="middle" font-family="Manrope,Segoe UI,sans-serif" font-size="18" font-weight="700" fill="${INK}">Mesa ${n}</text>
  <text x="210" y="490" text-anchor="middle" font-family="Manrope,Segoe UI,sans-serif" font-size="36" font-weight="800" fill="${BRAND}">${code}</text>
  <text x="210" y="522" text-anchor="middle" font-family="Manrope,Segoe UI,sans-serif" font-size="12" fill="#635a52">Escanea el QR o escribe el código</text>
</svg>`;
  writeFileSync(join(outDir, `mesa-${String(n).padStart(2, '0')}.svg`), cardSvg);
  return { n, code, qrPngPath };
}

const cards = [];
for (let n = 1; n <= TABLE_COUNT; n++) {
  cards.push(await pngWithLabel(n));
}

const printHtml = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>QR mesas Whopper King (WK-01…WK-16)</title>
  <style>
    @page { size: A4; margin: 12mm; }
    body { font-family: Manrope, Segoe UI, sans-serif; background: #fcf9f5; color: #29241f; margin: 0; padding: 16px; }
    h1 { color: #b83d2c; margin: 0 0 8px; }
    p { color: #635a52; margin: 0 0 16px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
    .card { background: #fff; border: 1px solid #ebe4dc; border-radius: 20px; padding: 16px; text-align: center; break-inside: avoid; page-break-inside: avoid; }
    .card img { width: 220px; height: 220px; }
    .code { font-size: 28px; font-weight: 800; color: #b83d2c; letter-spacing: 0.04em; }
    .mesa { font-weight: 700; margin-top: 8px; }
    @media print {
      body { background: #fff; }
      .noprint { display: none; }
    }
  </style>
</head>
<body>
  <h1>Whopper King — QR de mesas</h1>
  <p class="noprint">Códigos cortos <strong>WK-01 … WK-16</strong>. Imprime esta hoja, recorta y pega en cada mesa junto al texto del código.</p>
  <div class="grid">
    ${cards
      .map(
        (c) => `<article class="card">
      <img src="./mesa-${String(c.n).padStart(2, '0')}-qr.png" alt="QR ${c.code}" />
      <div class="mesa">Mesa ${c.n}</div>
      <div class="code">${c.code}</div>
    </article>`,
      )
      .join('\n')}
  </div>
</body>
</html>`;

writeFileSync(join(outDir, 'imprimir.html'), printHtml);

const indexMd = `# QR y códigos de mesa (WK-01 … WK-16)

Formato: \`WK-NN\` (solo cambia el número al final).

| Mesa | Código | Archivo QR | Tarjeta SVG |
|---:|---|---|---|
${cards
  .map(
    (c) =>
      `| ${c.n} | \`${c.code}\` | \`mesa-${String(c.n).padStart(2, '0')}-qr.png\` | \`mesa-${String(c.n).padStart(2, '0')}.svg\` |`,
  )
  .join('\n')}

## Payload del QR
\`https://whopper-king.pages.dev/?mesa=WK-NN#/escaneo-qr\`

La cámara también acepta el texto puro \`WK-NN\` y códigos legacy \`WK-MNN-A7K2\`.

## Impresión
Abre \`imprimir.html\` en el navegador → Imprimir (2 columnas, A4).
`;

writeFileSync(join(outDir, 'README.md'), indexMd);
console.log(`OK: ${TABLE_COUNT} QR en ${outDir}`);
