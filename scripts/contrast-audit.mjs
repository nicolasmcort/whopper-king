/** Auditoría rápida RNF-04 (WCAG 2.1 AA 4.5:1). Uso: node scripts/contrast-audit.mjs */

function lum(hex) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const f = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function ratio(a, b) {
  const [L1, L2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (L1 + 0.05) / (L2 + 0.05);
}

const pairs = [
  ['INK on CREAM', '#29241f', '#fffcf8'],
  ['MUTED #635a52 on CREAM', '#635a52', '#fffcf8'],
  ['MUTED on white', '#635a52', '#ffffff'],
  ['MUTED on coral soft', '#635a52', '#fff1eb'],
  ['MUTED on pill', '#635a52', '#f7ebe7'],
  ['brand #b83d2c on cream', '#b83d2c', '#fffcf8'],
  ['brand on white', '#b83d2c', '#ffffff'],
  ['brand on soft', '#b83d2c', '#fff1eb'],
  ['white on brand', '#ffffff', '#b83d2c'],
  ['admin on admin-bg', '#2457c5', '#f4f6fa'],
];

let fails = 0;
for (const [name, fg, bg] of pairs) {
  const r = ratio(fg, bg);
  const ok = r >= 4.5;
  if (!ok) fails += 1;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${r.toFixed(2)}  ${name}`);
}
process.exit(fails ? 1 : 0);
