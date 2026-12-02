/**
 * Genera .webp junto a cada PNG/JPG de public/figma-assets.
 * Uso: node scripts/optimize-figma-assets.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'public', 'figma-assets');

const files = (await fs.readdir(dir)).filter((f) =>
  /\.(png|jpe?g)$/i.test(f),
);

let ok = 0;
let skip = 0;
for (const file of files) {
  const src = path.join(dir, file);
  const dest = path.join(dir, file.replace(/\.(png|jpe?g)$/i, '.webp'));
  try {
    const [srcStat, destStat] = await Promise.all([
      fs.stat(src),
      fs.stat(dest).catch(() => null),
    ]);
    if (destStat && destStat.mtimeMs >= srcStat.mtimeMs) {
      skip += 1;
      continue;
    }
    const img = sharp(src);
    const meta = await img.metadata();
    const width = meta.width && meta.width > 1600 ? 1600 : undefined;
    await img
      .rotate()
      .resize(width ? { width, withoutEnlargement: true } : undefined)
      .webp({ quality: 72, effort: 4 })
      .toFile(dest);
    ok += 1;
    const out = await fs.stat(dest);
    console.log(
      `${file} → ${path.basename(dest)} (${Math.round(srcStat.size / 1024)}KB → ${Math.round(out.size / 1024)}KB)`,
    );
  } catch (e) {
    console.error('fail', file, e.message);
  }
}
console.log(`done: converted=${ok} skipped=${skip} total=${files.length}`);
