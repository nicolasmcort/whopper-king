import { markWebpResult, preferWebp, toWebpUrl } from './preferWebp';

/**
 * Caché en memoria del navegador: una vez pedida, la URL queda warm
 * (HTTP cache + decode) para re-visitas de pantalla.
 */
const warm = new Map<string, Promise<string>>();
const MAX_ENTRIES = 96;

function touch(url: string, promise: Promise<string>) {
  if (warm.has(url)) warm.delete(url);
  warm.set(url, promise);
  while (warm.size > MAX_ENTRIES) {
    const oldest = warm.keys().next().value;
    if (oldest == null) break;
    warm.delete(oldest);
  }
}

function loadOne(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        void img.decode().finally(() => resolve(url));
      } else {
        resolve(url);
      }
    };
    img.onerror = () => reject(new Error(`img fail: ${url}`));
    img.src = url;
  });
}

/** Precarga y memoriza una URL (prueba WebP si aplica). Idempotente. */
export function warmImage(url: string): Promise<string> {
  if (!url || url.startsWith('data:')) return Promise.resolve(url);
  const preferred = preferWebp(url);
  const hit = warm.get(preferred) || warm.get(url);
  if (hit) {
    touch(preferred, hit);
    return hit;
  }
  const pending = (async () => {
    if (preferred !== url) {
      try {
        await loadOne(preferred);
        markWebpResult(preferred, true);
        return preferred;
      } catch {
        markWebpResult(toWebpUrl(url), false);
      }
    }
    await loadOne(url);
    return url;
  })().catch(() => url);
  touch(preferred, pending);
  return pending;
}

export function isImageWarm(url: string): boolean {
  const preferred = preferWebp(url);
  return warm.has(preferred) || warm.has(url);
}

/** Extrae la primera url(...) de un background CSS. */
export function extractCssUrl(bg: string): string | null {
  const m = /url\(\s*["']?([^"')]+)["']?\s*\)/i.exec(bg || '');
  return m?.[1] || null;
}

/** Reescribe urls de figma-assets a .webp dentro de un background CSS. */
export function rewriteBgUrlsToWebp(css: string): string {
  return css.replace(
    /url\(\s*["']?([^"')]+)["']?\s*\)/gi,
    (_full, u: string) => `url("${preferWebp(u)}")`,
  );
}
