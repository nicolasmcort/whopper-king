import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isAdminApp } from '@/config/appRole';
import { showAuthToast } from '@/shared/auth/uiToast';
import '@/shared/guide/app-guide.css';

/** Pantallas admin donde conviene sincronizar ventas de caja (↻ encima del ?). */
const SYNC_SCREENS = new Set([
  'inventario',
  'numeros-negocio',
  'ventas-canal',
  'platos-insumos',
  'historial-movimientos',
  'historial-pedidos',
  'fichas-tecnicas',
  'conteo-semana',
  'atencion-pqrs',
  'cocina',
  'detalle-carne',
]);

const AUTO_SYNC_SCREENS = new Set([
  'numeros-negocio',
  'ventas-canal',
  'platos-insumos',
]);

function currentScreenId(): string {
  return (location.hash || '').replace(/^#\/?/, '') || 'inventario';
}

function fabHost(): HTMLElement {
  const frame = document.querySelector<HTMLElement>(
    '.app-shell--admin .phone-frame',
  );
  if (frame) return frame;
  return document.body;
}

function refreshStatsIfPresent() {
  const root =
    document.querySelector<HTMLElement>('.app-shell--admin [data-proto-scroll]') ||
    document.querySelector<HTMLElement>('.app-shell--admin .app-main') ||
    document.body;
  const ctl = (
    root as HTMLElement & {
      __wkStatsPeriodCtl?: { select: (p: string) => void };
    }
  ).__wkStatsPeriodCtl;
  const active = document.querySelector<HTMLElement>(
    '[data-proto-stats-period][aria-pressed="true"]',
  );
  const period = active?.getAttribute('data-proto-stats-period') || 'dia';
  if (ctl && (period === 'dia' || period === 'ayer' || period === 'semana' || period === 'mes')) {
    ctl.select(period);
  }
  window.dispatchEvent(new CustomEvent('wk-admin-sales-synced'));
}

/**
 * FAB circular ↻ (mismo lenguaje que el «?» de guía).
 * Presente en Inventario, Estadísticas e Historial; sync automática al entrar a stats.
 */
export function AdminSyncFab() {
  const [screen, setScreen] = useState(currentScreenId);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);
  const autoFor = useRef<string | null>(null);

  useEffect(() => {
    if (!isAdminApp) return;
    const onHash = () => setScreen(currentScreenId());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!isAdminApp) return;
    const tick = () => setHost(fabHost());
    tick();
    const id = window.setInterval(tick, 400);
    return () => window.clearInterval(id);
  }, [screen]);

  const runSync = async (quiet: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const r = await api.syncLoyverseVentas(30);
      if (!quiet) {
        showAuthToast(r.mensaje || `Sync ${r.status}`, 'ok');
      }
      refreshStatsIfPresent();
    } catch (err) {
      if (!quiet) {
        showAuthToast(
          err instanceof Error
            ? err.message
            : 'No se pudieron sincronizar las ventas',
          'err',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!isAdminApp) return;
    if (!AUTO_SYNC_SCREENS.has(screen)) return;
    if (autoFor.current === screen) return;
    autoFor.current = screen;
    const t = window.setTimeout(() => {
      void runSync(true);
    }, 450);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar pantalla stats
  }, [screen]);

  if (!isAdminApp || typeof document === 'undefined') return null;
  // Se deja visible con la guía abierta para que el «?» pueda señalarlo.
  if (!host) return null;
  if (!SYNC_SCREENS.has(screen)) return null;

  return createPortal(
    <button
      type="button"
      className="wk-sync-fab"
      data-audience="admin"
      data-proto-live-ui="1"
      aria-label="Sincronizar ventas de la caja"
      title="Sincronizar ventas"
      disabled={busy}
      onClick={() => void runSync(false)}
    >
      {busy ? '…' : '↻'}
    </button>,
    host,
  );
}

export default AdminSyncFab;
