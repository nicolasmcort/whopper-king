import { useEffect, useMemo, useState } from 'react';
import { fetchMenu, getMenuCached, type MenuItem } from './clientApi';

type LiveMenuState = {
  items: MenuItem[];
  loading: boolean;
  error: string | null;
  /** Precio API indexado por nombre en minúsculas. */
  priceByName: Map<string, number>;
};

/**
 * Catálogo vivo (Neon vía API). Alinea precios del menú Figma con el servidor.
 */
export function useLiveMenu(): LiveMenuState {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const menu = await getMenuCached().catch(() => fetchMenu());
        if (cancelled) return;
        setItems(menu);
        setError(null);
      } catch (e) {
        if (cancelled) return;
        const { loadMenuOffline } = await import('@/shared/offline/menuCache');
        const offline = await loadMenuOffline();
        if (offline?.length) {
          setItems(offline);
          setError(null);
        } else {
          setError(
            navigator.onLine
              ? e instanceof Error
                ? e.message
                : 'No se pudo cargar el menú'
              : 'Sin internet y aún no hay menú guardado. Conéctate una vez para poder verlo offline.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const priceByName = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of items) {
      m.set(it.nombre.trim().toLowerCase(), it.precio);
    }
    return m;
  }, [items]);

  return { items, loading, error, priceByName };
}

export function livePriceFor(
  priceByName: Map<string, number>,
  catalogName: string,
  fallback: number,
): number {
  const key = catalogName.trim().toLowerCase();
  if (priceByName.has(key)) return priceByName.get(key)!;
  for (const [n, p] of priceByName) {
    if (key.includes(n) || n.includes(key)) return p;
  }
  return fallback;
}
