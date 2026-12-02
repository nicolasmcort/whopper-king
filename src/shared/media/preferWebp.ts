/** Si existe el par .webp de un asset Figma, úsalo (Lighthouse / LCP). */
const webpOk = new Map<string, boolean>();

export function toWebpUrl(url: string): string {
  if (!url || url.startsWith('data:') || url.includes('.webp')) return url;
  if (!/figma-assets\//i.test(url)) return url;
  return url.replace(/\.(png|jpe?g)(\?.*)?$/i, '.webp$2');
}

/** Prefiere WebP; si falla la carga, el caller puede volver al original. */
export function preferWebp(url: string): string {
  if (!url) return url;
  const webp = toWebpUrl(url);
  if (webp === url) return url;
  const known = webpOk.get(webp);
  if (known === false) return url;
  return webp;
}

export function markWebpResult(webpUrl: string, ok: boolean) {
  webpOk.set(webpUrl, ok);
}
