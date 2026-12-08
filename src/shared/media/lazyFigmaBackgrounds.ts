import {
  extractCssUrl,
  rewriteBgUrlsToWebp,
  warmImage,
} from './imageCache';
import { preferWebp } from './preferWebp';

const ATTR = 'data-proto-lazy-bg';
const LOADED = 'data-proto-lazy-bg-on';

/**
 * Diferir backgrounds `url(/figma-assets/...)` fuera del viewport.
 * Usa WebP cuando existe; solo descarga lo cercano a la pantalla.
 */
export function mountLazyFigmaBackgrounds(root: HTMLElement): () => void {
  const scrollRoot =
    root.closest<HTMLElement>('[data-proto-scroll]') ||
    root.querySelector<HTMLElement>('[data-proto-scroll]') ||
    null;

  const targets: HTMLElement[] = [];

  // Evitar querySelectorAll('*') (TBT alto en admin móvil Figma).
  root
    .querySelectorAll<HTMLElement>('[style*="figma-assets"], [style*="background-image"]')
    .forEach((el) => {
    if (el.hasAttribute(ATTR) || el.hasAttribute(LOADED)) return;
    const bg = el.style.backgroundImage || '';
    if (!bg || bg === 'none') return;
    const url = extractCssUrl(bg);
    if (!url || !/figma-assets\//i.test(url)) return;

    const fullBg = el.style.background || '';
    el.setAttribute(ATTR, preferWebp(url));
    if (fullBg) {
      el.setAttribute('data-proto-lazy-bg-full', rewriteBgUrlsToWebp(fullBg));
    }
    el.style.backgroundImage = 'none';
    if (!el.style.backgroundColor) el.style.backgroundColor = '#ebe4dc';
    targets.push(el);
  });

  if (!targets.length) return () => {};

  const reveal = (el: HTMLElement) => {
    if (el.hasAttribute(LOADED)) return;
    const url = el.getAttribute(ATTR);
    if (!url) return;
    el.setAttribute(LOADED, '1');
    void warmImage(url).then((resolved) => {
      const full = el.getAttribute('data-proto-lazy-bg-full');
      if (full) {
        el.style.background = rewriteBgUrlsToWebp(full);
      } else {
        el.style.backgroundImage = `url("${resolved}")`;
      }
    });
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        reveal(el);
        io.unobserve(el);
      }
    },
    {
      root: scrollRoot,
      rootMargin: '220px 0px',
      threshold: 0.01,
    },
  );

  // Primeros del DOM = LCP / cards visibles → eager
  targets.forEach((el, i) => {
    if (i < 2) {
      reveal(el);
      return;
    }
    io.observe(el);
  });

  return () => {
    io.disconnect();
  };
}
