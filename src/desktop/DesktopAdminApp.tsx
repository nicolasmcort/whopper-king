import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  canAccessAdminPanel,
  canAccessCocinaPanel,
  canAccessStaffApp,
  confirmSignUp,
  getStaffRole,
  mapCognitoError,
  postAuthStaffScreen,
  setStoredStaffPanel,
  signIn,
  signUp,
  type AuthSession,
} from '@/shared/auth/cognito';
import {
  getAuthState,
  logout,
  markAuthReady,
  setAuth,
  subscribeAuth,
} from '@/shared/auth/session';
import { showAuthToast } from '@/shared/auth/uiToast';
import { openAppGuide } from '@/shared/guide/guideContent';
import { MSG, errorMsg, friendlyApiError } from '@/shared/ui/userMessages';
import { displayRef } from '@/shared/ui/displaySanitize';
import { ClientGoogleIcon, ClientHelpIcon } from '@/shared/components/ui/ClientUiIcons';
import {
  ADMIN_INK,
  AdminAlertBoxIcon,
  AdminCalendarIcon,
  AdminCountIcon,
  AdminDownloadIcon,
  AdminHistoryIcon,
  AdminInventoryIcon,
  AdminKitchenIcon,
  AdminLogoutIcon,
  AdminPlusIcon,
  AdminRecipeIcon,
  AdminStatsIcon,
  AdminSupportIcon,
  AdminUploadIcon,
} from './AdminUiIcons';
import { CocinaPanel } from './CocinaPanel';
import { ConteoPage } from './ConteoPage';

/** Personal del local (técnico / admin / cocinero) o allowlist (= técnico). */
function acceptStaffSession(session: AuthSession): boolean {
  if (canAccessStaffApp(session)) {
    setAuth(session);
    return true;
  }
  logout();
  showAuthToast(
    'Tu cuenta no tiene acceso al panel. Usa un correo del equipo o el grupo técnico, administrador o cocinero.',
  );
  return false;
}
import { adminNavFor } from '../responsive';
import {
  getSelectedMovement,
  getSelectedOrder,
  getSelectedStock,
  MOVEMENTS,
  ORDERS,
  PROVIDERS,
  RECEIVERS,
  setSelectedLiveStock,
  setSelectedMovement,
  setSelectedOrder,
  setSelectedStock,
  STATS_PERIOD_LABEL,
  STATS_PERIOD_PILLS,
  STATS_PLATES,
  STOCK,
  stockAlerts,
  stockItemFromLive,
  displayInsumoName,
  statusLabel,
  stockStatusRank,
  statsDayMetric,
  statsForPeriod,
  gapToMinLabel,
  type StatsPeriod,
  type StockStatus,
} from './adminCatalog';
import { RESTAURANT_LOGO, RESTAURANT_LOGO_LOCAL } from './catalog';
import type { CierreDia, ConsumoInsumoFila } from '@/shared/api/adminOpsApi';
import './desktop.css';

type NavFn = (id: string) => void;

type Props = {
  screenId: string;
  navigate: NavFn;
};

function Logo({ size = 36 }: { size?: number }) {
  return (
    <img
      className="dk-logo"
      src={RESTAURANT_LOGO}
      alt=""
      width={size}
      height={size}
      onError={(e) => {
        const el = e.currentTarget;
        if (el.src !== RESTAURANT_LOGO_LOCAL) el.src = RESTAURANT_LOGO_LOCAL;
      }}
    />
  );
}

function AdminTop({ screenId, navigate }: Props) {
  const active = adminNavFor(screenId);
  const auth = getAuthState().auth;
  const role = getStaffRole(auth);
  const showCocinaSwitch = role === 'tecnico' && canAccessCocinaPanel(auth);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!toolsOpen) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (toolsRef.current && t && !toolsRef.current.contains(t)) {
        setToolsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [toolsOpen]);

  const pullMenu = () => {
    setToolsOpen(false);
    void (async () => {
      try {
        const { pullMenuFromLoyverse } = await import('@/shared/api/adminMenuApi');
        const r = await pullMenuFromLoyverse();
        showAuthToast(`Menú actualizado: ${r.upserted ?? 0} de ${r.items_remote ?? 0}`, 'ok');
      } catch (e) {
        showAuthToast(friendlyApiError(e, 'No se pudo traer el menú de la caja'));
      }
    })();
  };

  const pushMenu = () => {
    setToolsOpen(false);
    void (async () => {
      try {
        const { pushMenuToLoyverse } = await import('@/shared/api/adminMenuApi');
        const r = await pushMenuToLoyverse();
        showAuthToast(`Publicado en caja: ${r.pushed} de ${r.total}`, 'ok');
      } catch (e) {
        showAuthToast(friendlyApiError(e, 'No se pudo publicar el menú en la caja'));
      }
    })();
  };

  const navInk = (id: string) => (active === id ? ADMIN_INK : '#4b5563');

  return (
    <header className="dk-top dk-top--admin">
      <button type="button" className="dk-brand" onClick={() => navigate('inventario')}>
        <Logo size={34} />
        <span className="dk-brand__text">
          <span className="dk-brand__name dk-brand__name--admin">Whopper King</span>
          <span className="dk-brand__tag">
            Panel - Admin{role === 'tecnico' ? ' - técnico' : ''}
          </span>
        </span>
      </button>
      <nav className="dk-nav dk-nav--admin-primary" aria-label="Admin">
        <button
          type="button"
          className={`dk-nav__btn${active === 'inventario' ? ' is-active' : ''}`}
          data-guide="admin-inventario"
          onClick={() => navigate('inventario')}
        >
          <span className="dk-nav__btn-icon">
            <AdminInventoryIcon size={16} color={navInk('inventario')} />
          </span>
          Inventario
        </button>
        <button
          type="button"
          className={`dk-nav__btn${active === 'historial' ? ' is-active' : ''}`}
          data-guide="admin-pedidos"
          onClick={() => navigate('historial-movimientos')}
        >
          <span className="dk-nav__btn-icon">
            <AdminHistoryIcon size={16} color={navInk('historial')} />
          </span>
          Historial
        </button>
        <button
          type="button"
          className={`dk-nav__btn${active === 'fichas' ? ' is-active' : ''}`}
          data-guide="admin-fichas"
          onClick={() => navigate('fichas-tecnicas')}
        >
          <span className="dk-nav__btn-icon">
            <AdminRecipeIcon size={16} color={navInk('fichas')} />
          </span>
          Fichas
        </button>
        <button
          type="button"
          className={`dk-nav__btn${active === 'conteo' ? ' is-active' : ''}`}
          onClick={() => navigate('conteo-semana')}
        >
          <span className="dk-nav__btn-icon">
            <AdminCountIcon size={16} color={navInk('conteo')} />
          </span>
          Conteo
        </button>
        <button
          type="button"
          className={`dk-nav__btn${active === 'estadisticas' ? ' is-active' : ''}`}
          data-guide="admin-stats"
          onClick={() => navigate('numeros-negocio')}
        >
          <span className="dk-nav__btn-icon">
            <AdminStatsIcon size={16} color={navInk('estadisticas')} />
          </span>
          Estadísticas
        </button>
        <button
          type="button"
          className={`dk-nav__btn${active === 'atencion' ? ' is-active' : ''}`}
          data-guide="admin-pqrs"
          onClick={() => navigate('atencion-pqrs')}
        >
          <span className="dk-nav__btn-icon">
            <AdminSupportIcon size={16} color={navInk('atencion')} />
          </span>
          Atención
        </button>

        <div className="dk-admin-tools" ref={toolsRef}>
          <button
            type="button"
            className={`dk-nav__btn dk-admin-tools__trigger${toolsOpen ? ' is-open' : ''}`}
            data-guide="admin-mas"
            aria-expanded={toolsOpen}
            aria-haspopup="menu"
            onClick={() => setToolsOpen((o) => !o)}
          >
            Más
            <span className="dk-admin-tools__chev" aria-hidden>
              ▾
            </span>
          </button>
          {toolsOpen ? (
            <div className="dk-admin-tools__panel" role="menu" aria-label="Herramientas del panel">
              <p className="dk-admin-tools__label">Herramientas</p>
              <button
                type="button"
                className="dk-admin-tools__item"
                role="menuitem"
                data-proto-action="guia"
                onClick={() => {
                  setToolsOpen(false);
                  openAppGuide('admin');
                }}
              >
                <ClientHelpIcon size={18} color={ADMIN_INK} />
                <span>
                  <strong>Guía del panel</strong>
                  <small>Recorrido y tips de uso</small>
                </span>
              </button>
              <button
                type="button"
                className="dk-admin-tools__item"
                role="menuitem"
                onClick={pullMenu}
              >
                <AdminDownloadIcon size={18} />
                <span>
                  <strong>Traer menú</strong>
                  <small>Actualizar carta desde la caja</small>
                </span>
              </button>
              <button
                type="button"
                className="dk-admin-tools__item"
                role="menuitem"
                onClick={pushMenu}
              >
                <AdminUploadIcon size={18} />
                <span>
                  <strong>Publicar menú</strong>
                  <small>Enviar carta del sistema a la caja</small>
                </span>
              </button>
              {showCocinaSwitch ? (
                <button
                  type="button"
                  className="dk-admin-tools__item"
                  role="menuitem"
                  onClick={() => {
                    setToolsOpen(false);
                    setStoredStaffPanel('cocina');
                    navigate('cocina');
                  }}
                >
                  <AdminKitchenIcon size={18} />
                  <span>
                    <strong>Ir a cocina</strong>
                    <small>Panel de producción y merma</small>
                  </span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </nav>
    </header>
  );
}

function statusClass(s: StockStatus): string {
  return `dk-status dk-status--${s}`;
}

function MenuLoyversePanel() {
  const [busy, setBusy] = useState(false);
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('15000');
  const [categoria, setCategoria] = useState('hamburguesas');

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const { createAdminMenuItem } = await import('@/shared/api/adminMenuApi');
      const { showAuthToast } = await import('@/shared/auth/uiToast');
      const item = await createAdminMenuItem({
        nombre: nombre.trim(),
        precio: Number(precio),
        categoria,
        descripcion: `Creado desde admin - ${new Date().toLocaleString('es-CO')}`,
      });
      showAuthToast(`«${item.nombre}» guardado y publicado en la caja`, 'ok');
      setNombre('');
    } catch (err) {
      const { showAuthToast } = await import('@/shared/auth/uiToast');
      showAuthToast(err instanceof Error ? err.message : MSG.noCrearProducto);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="dk-panel dk-form" onSubmit={onCreate} style={{ marginBottom: 20 }}>
      <p className="dk-eyebrow dk-eyebrow--admin">Carta</p>
      <h2 style={{ marginTop: 4 }}>Agregar plato al menú</h2>
      <p className="dk-hint">
        Se guarda en el sistema y aparece de inmediato en la caja registradora.
      </p>
      <label>
        Nombre
        <input
          required
          value={nombre}
          onChange={(ev) => setNombre(ev.target.value)}
          placeholder="Ej. Whopper Picante"
        />
      </label>
      <div className="dk-detail-fields" style={{ margin: 0 }}>
        <label>
          Precio (COP)
          <input
            required
            type="number"
            min={1}
            value={precio}
            onChange={(ev) => setPrecio(ev.target.value)}
          />
        </label>
        <label>
          Categoría
          <select value={categoria} onChange={(ev) => setCategoria(ev.target.value)}>
            <option value="hamburguesas">Hamburguesas</option>
            <option value="acompanamientos">Acompañamientos</option>
            <option value="bebidas">Bebidas</option>
            <option value="combos">Combos</option>
          </select>
        </label>
      </div>
      <button type="submit" className="dk-btn dk-btn--admin" disabled={busy}>
        {busy ? 'Publicando…' : 'Crear y publicar en caja'}
      </button>
    </form>
  );
}

export function AtencionPqrsPage() {
  const [resumen, setResumen] = useState<{
    abiertas: number;
    vencidas: number;
    por_vencer_3d: number;
    sla_dias_habiles: number;
  } | null>(null);
  const [items, setItems] = useState<
    import('@/shared/api/pqrsApi').PqrsAdminItem[]
  >([]);
  const [soloVencidas, setSoloVencidas] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [toastErr, setToastErr] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Record<number, string>>({});

  const reload = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const api = await import('@/shared/api/pqrsApi');
      const r = await api.fetchAdminPqrs({
        solo_abiertas: true,
        solo_venccidas: soloVencidas,
      });
      setResumen(r.resumen);
      setItems(r.items);
    } catch (e) {
      setResumen(null);
      setItems([]);
      const status =
        e && typeof e === 'object' && 'status' in e
          ? Number((e as { status: unknown }).status)
          : 0;
      if (status === 401) {
        setLoadError('Sesión expirada. Cierra sesión e inicia de nuevo para ver las PQRS.');
      } else if (status === 403) {
        setLoadError('Tu cuenta no tiene permiso para atender PQRS.');
      } else if (status === 500 || status >= 502) {
        setLoadError(
          'El servidor de PQRS falló al consultar. Si sigue pasando, avise a soporte técnico.',
        );
      } else {
        setLoadError(friendlyApiError(e, MSG.noCargoPqrs));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
  }, [soloVencidas]);

  const flash = (msg: string, err = false) => {
    setToast(msg);
    setToastErr(err);
  };

  const responder = async (id: number) => {
    const texto = (draft[id] || '').trim();
    if (texto.length < 3) {
      flash('Escribe una respuesta de al menos 3 caracteres.', true);
      return;
    }
    setBusyId(id);
    try {
      const api = await import('@/shared/api/pqrsApi');
      const r = await api.responderPqrsAdmin(id, { respuesta: texto });
      flash(r.mensaje, false);
      await reload();
    } catch (e) {
      flash(friendlyApiError(e, 'No se pudo responder. Revise la conexión.'), true);
    } finally {
      setBusyId(null);
    }
  };

  const tipoLabel = (t: string) => {
    const map: Record<string, string> = {
      peticion: 'Petición',
      queja: 'Queja',
      reclamo: 'Reclamo',
      sugerencia: 'Sugerencia',
    };
    return map[t] || t;
  };
  const estadoLabel = (p: { vencida?: boolean; estado?: string }) =>
    p.vencida ? 'Vencida' : p.estado === 'cerrada' ? 'Cerrada' : 'Abierta';
  const uiText = (value?: string | null) => displayRef(value);

  return (
    <div className="dk-pqrs">
      <div className="dk-admin-head dk-pqrs__head">
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Atención al cliente</p>
          <h1 className="dk-admin-title">
            <span className="dk-admin-title__icon" aria-hidden>
              <AdminSupportIcon size={20} />
            </span>
            Atención PQRS
          </h1>
          <p className="dk-hint dk-pqrs__sla">
            Plazo: {resumen?.sla_dias_habiles ?? 15} días hábiles.
          </p>
        </div>
        <div className="dk-admin-head__actions dk-pqrs__filters" role="tablist" aria-label="Filtro PQRS">
          <button
            type="button"
            className={`dk-pill${!soloVencidas ? ' is-active-admin' : ''}`}
            onClick={() => setSoloVencidas(false)}
          >
            Abiertas
          </button>
          <button
            type="button"
            className={`dk-pill${soloVencidas ? ' is-active-admin' : ''}`}
            onClick={() => setSoloVencidas(true)}
          >
            Solo vencidas
          </button>
        </div>
      </div>
      {toast ? (
        <p className={`dk-toast${toastErr ? ' dk-toast--error' : ''}`} role={toastErr ? 'alert' : undefined}>
          {toast}
        </p>
      ) : null}
      {loadError ? (
        <div className="dk-panel dk-pqrs__error" style={{ marginBottom: 16 }}>
          <p className="dk-toast dk-toast--error" role="alert" style={{ marginBottom: 12 }}>
            {loadError}
          </p>
          <button type="button" className="dk-btn dk-btn--admin" onClick={() => void reload()}>
            Reintentar
          </button>
        </div>
      ) : null}
      {resumen ? (
        <div className="dk-stat-grid dk-pqrs__stats">
          <div className="dk-stat-card">
            <span>Abiertas</span>
            <strong>{resumen.abiertas}</strong>
          </div>
          <div className="dk-stat-card dk-stat-card--accent">
            <span>Vencidas</span>
            <strong>{resumen.vencidas}</strong>
          </div>
          <div className="dk-stat-card">
            <span>Por vencer</span>
            <strong>{resumen.por_vencer_3d}</strong>
          </div>
        </div>
      ) : null}
      <div className="dk-stats-stack dk-pqrs__list">
        {loading ? (
          <p className="dk-hint">Cargando PQRS…</p>
        ) : loadError ? null : items.length === 0 ? (
          <p className="dk-hint">No hay PQRS en este filtro.</p>
        ) : (
          items.map((p) => (
            <article
              key={p.id_pqrs}
              className={`dk-panel dk-pqrs__card${p.vencida ? ' is-vencida' : ''}`}
            >
              <header className="dk-pqrs__card-top">
                <strong className="dk-pqrs__radicado">{uiText(p.num_radicado)}</strong>
                <span className={`dk-badge-admin${p.vencida ? ' dk-badge-admin--warn' : ''}`}>
                  {estadoLabel(p)}
                </span>
              </header>
              <p className="dk-pqrs__meta">
                <span className="dk-pqrs__chip">{tipoLabel(p.tipo)}</span>
                <span>{uiText(p.cliente_nombre)}</span>
                <span>
                  Límite{' '}
                  {p.fecha_limite
                    ? new Date(p.fecha_limite).toLocaleDateString('es-CO')
                    : '—'}
                  {typeof p.dias_restantes === 'number'
                    ? ` (${p.dias_restantes > 0 ? '+' : ''}${p.dias_restantes} d)`
                    : ''}
                </span>
              </p>
              <p className="dk-pqrs__body">{uiText(p.descripcion)}</p>
              <label className="dk-pqrs__reply">
                Respuesta
                <textarea
                  rows={3}
                  value={draft[p.id_pqrs] || ''}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, [p.id_pqrs]: e.target.value }))
                  }
                  placeholder="Escribe la respuesta al titular…"
                />
              </label>
              <button
                type="button"
                className="dk-btn dk-btn--admin dk-pqrs__submit"
                disabled={busyId === p.id_pqrs}
                onClick={() => void responder(p.id_pqrs)}
              >
                {busyId === p.id_pqrs ? 'Guardando…' : 'Cerrar con respuesta'}
              </button>
            </article>
          ))
        )}
      </div>
    </div>
  );
}

function InventarioPage({ navigate }: { navigate: NavFn }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'todos' | 'alerta' | 'proximo' | 'ok'>('todos');
  const [live, setLive] = useState<
    | null
    | {
        id_insumo: number;
        nombre: string;
        cantidad_actual: number;
        stock_minimo: number;
        unidad: string;
        estado: string;
        en_alerta: boolean;
      }[]
  >(null);
  const [lotesVencer, setLotesVencer] = useState<
    import('@/shared/api/adminOpsApi').LoteRow[]
  >([]);
  const [liveErr, setLiveErr] = useState<string | null>(null);

  useEffect(() => {
    const load = () =>
      void import('@/shared/api/adminOpsApi')
        .then(async (m) => {
          const [rows, lotes] = await Promise.all([
            m.fetchInsumos(false),
            m.fetchLotes(undefined, { por_vencer_dias: 14 }).catch(() => []),
          ]);
          setLive(rows);
          setLotesVencer(lotes);
          setLiveErr(null);
        })
        .catch((e) => {
          setLiveErr(friendlyApiError(e, 'Sin API'));
          setLive(null);
        });
    load();
    window.addEventListener('wk-admin-sales-synced', load);
    return () => window.removeEventListener('wk-admin-sales-synced', load);
  }, []);

  const protoAlerts = useMemo(() => stockAlerts(), []);
  const liveAlerts = useMemo(
    () =>
      live
        ? live.filter((i) => i.estado === 'agotado' || i.estado === 'bajo')
        : [],
    [live],
  );

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (live) {
      return live
        .filter((item) => {
          // En alerta = solo Agotado / Debajo del mínimo (no Próximo).
          if (
            filter === 'alerta' &&
            item.estado !== 'agotado' &&
            item.estado !== 'bajo'
          ) {
            return false;
          }
          if (filter === 'proximo' && item.estado !== 'proximo') return false;
          if (filter === 'ok' && item.estado !== 'ok') return false;
          if (!needle) return true;
          return item.nombre.toLowerCase().includes(needle);
        })
        .slice()
        .sort((a, b) => {
          const byStatus = stockStatusRank(a.estado) - stockStatusRank(b.estado);
          if (byStatus !== 0) return byStatus;
          return a.nombre.localeCompare(b.nombre, 'es');
        });
    }
    return STOCK.filter((item) => {
      if (filter === 'alerta' && item.status !== 'agotado' && item.status !== 'bajo') {
        return false;
      }
      if (filter === 'proximo' && item.status !== 'proximo') return false;
      if (filter === 'ok' && item.status !== 'ok') return false;
      if (!needle) return true;
      return (
        item.name.toLowerCase().includes(needle) || item.code.toLowerCase().includes(needle)
      );
    })
      .slice()
      .sort((a, b) => {
        const byStatus = stockStatusRank(a.status) - stockStatusRank(b.status);
        if (byStatus !== 0) return byStatus;
        return a.name.localeCompare(b.name, 'es');
      });
  }, [q, filter, live]);

  const alertCount = live ? liveAlerts.length : protoAlerts.length;

  return (
    <>
      <MenuLoyversePanel />
      <div className="dk-admin-head">
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Stock</p>
          <h1 className="dk-admin-title">
            <span className="dk-admin-title__icon" aria-hidden>
              <AdminInventoryIcon size={20} />
            </span>
            Inventario
          </h1>
          <p className="dk-hint">
            {live
              ? 'Stock actual del local.'
              : liveErr
                ? `No se pudo cargar el stock (${liveErr}).`
                : 'Cargando insumos…'}
          </p>
        </div>
        <div className="dk-admin-head__actions dk-admin-head__actions--tight">
          <button
            type="button"
            className="dk-btn dk-btn--admin"
            data-guide="admin-entrada"
            onClick={() => navigate('agregar-existente')}
          >
            <AdminPlusIcon size={16} color="#fff" />
            Agregar al inventario
          </button>
          <button type="button" className="dk-btn dk-btn--ghost" onClick={() => navigate('agregar-nuevo')}>
            <AdminPlusIcon size={16} />
            Nuevo producto
          </button>
          <button type="button" className="dk-btn dk-btn--ghost" onClick={() => navigate('conteo-semana')}>
            <AdminCountIcon size={16} />
            Conteo semanal
          </button>
        </div>
      </div>

      {lotesVencer.length > 0 ? (
        <div className="dk-panel" style={{ marginBottom: 16 }} data-guide="lotes-vencer">
          <p className="dk-eyebrow dk-eyebrow--admin">Perecederos</p>
          <h2 className="dk-admin-title" style={{ margin: '4px 0 8px' }}>
            <span className="dk-admin-title__icon" aria-hidden>
              <AdminCalendarIcon size={18} />
            </span>
            {lotesVencer.length} lote{lotesVencer.length === 1 ? '' : 's'} por vencer (14 días)
          </h2>
          <p className="dk-hint" style={{ marginBottom: 12 }}>
            Trazabilidad por fecha de ingreso y vencimiento (PEPS usa primero lo más viejo).
          </p>
          <ul className="dk-hint" style={{ margin: 0, paddingLeft: 18 }}>
            {lotesVencer.slice(0, 8).map((l) => (
              <li key={l.id_lote} style={{ marginBottom: 6 }}>
                <strong>{l.insumo}</strong>
                {' - '}
                lote {displayRef(l.num_lote) || l.id_lote}
                {' - ingreso '}
                {l.fecha || '—'}
                {' - vence '}
                {l.vencimiento || '—'}
                {l.alerta_vencimiento === 'vencido' ? ' (vencido)' : ''}
                {' - '}
                {l.cantidad_restante} {l.unidad} - {l.proveedor}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {!live && liveErr ? (
        <div className="dk-banner-admin dk-banner-admin--demo" style={{ marginBottom: 12 }}>
          DEMO - Se muestran insumos de ejemplo (API no disponible).
        </div>
      ) : null}

      {alertCount > 0 ? (
        <div className="dk-panel" style={{ marginBottom: 16 }}>
          <p className="dk-eyebrow dk-eyebrow--admin">Reposición</p>
          <h2 className="dk-admin-title" style={{ margin: '4px 0 8px' }}>
            <span className="dk-admin-title__icon" aria-hidden>
              <AdminAlertBoxIcon size={18} />
            </span>
            {alertCount} insumo{alertCount === 1 ? '' : 's'} en o bajo el mínimo
          </h2>
          <p className="dk-hint" style={{ marginBottom: 12 }}>
            Revisa estos productos y registra una entrada cuando llegue mercancía.
          </p>
          <ul className="dk-hint" style={{ margin: 0, paddingLeft: 18 }}>
            {live
              ? liveAlerts.map((a) => (
                  <li key={a.id_insumo} style={{ marginBottom: 6 }}>
                    <button
                      type="button"
                      className="dk-link"
                      onClick={() => {
                        setSelectedLiveStock(stockItemFromLive(a));
                        navigate('detalle-carne');
                      }}
                    >
                      {displayInsumoName(a.nombre, a.unidad)}
                    </button>
                    {' - '}
                    {statusLabel(a.estado as StockStatus)} - {a.cantidad_actual} {a.unidad}{' '}
                    (mín. {a.stock_minimo})
                  </li>
                ))
              : protoAlerts.map((a) => (
                  <li key={a.id} style={{ marginBottom: 6 }}>
                    <button
                      type="button"
                      className="dk-link"
                      onClick={() => {
                        setSelectedStock(a.id);
                        navigate(a.detailScreen);
                        setFilter('alerta');
                      }}
                    >
                      {a.name}
                    </button>
                    {' - '}
                    {statusLabel(a.status)} - stock {a.stock} (mín. {a.min})
                  </li>
                ))}
          </ul>
        </div>
      ) : (
        <div className="dk-banner-admin">Sin insumos bajo el mínimo ahora.</div>
      )}

      <div className="dk-toolbar">
        <input
          className="dk-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar producto"
        />
        <div className="dk-pill-row" style={{ margin: 0 }}>
          <button
            type="button"
            className={`dk-pill${filter === 'todos' ? ' is-active-admin' : ''}`}
            onClick={() => setFilter('todos')}
          >
            Todos
          </button>
          <button
            type="button"
            className={`dk-pill${filter === 'alerta' ? ' is-active-admin' : ''}`}
            onClick={() => setFilter('alerta')}
          >
            En alerta
          </button>
          <button
            type="button"
            className={`dk-pill${filter === 'proximo' ? ' is-active-admin' : ''}`}
            onClick={() => setFilter('proximo')}
          >
            Próximos
          </button>
          <button
            type="button"
            className={`dk-pill${filter === 'ok' ? ' is-active-admin' : ''}`}
            onClick={() => setFilter('ok')}
          >
            Disponibles
          </button>
        </div>
      </div>

      <div className="dk-table-wrap">
        <table className="dk-table">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Stock</th>
              <th>Mín.</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {live
              ? (rows as NonNullable<typeof live>).map((item) => (
                  <tr
                    key={item.id_insumo}
                    className={`dk-table__row dk-table__row--${item.estado}`}
                    onClick={() => {
                      setSelectedLiveStock(stockItemFromLive(item));
                      navigate('detalle-carne');
                    }}
                  >
                    <td>
                      <strong>{displayInsumoName(item.nombre, item.unidad)}</strong>
                    </td>
                    <td>
                      {item.cantidad_actual} {item.unidad}
                    </td>
                    <td>
                      {item.stock_minimo} {item.unidad}
                    </td>
                    <td>
                      <span className={statusClass(item.estado as StockStatus)}>
                        {statusLabel(item.estado as StockStatus)}
                      </span>
                    </td>
                  </tr>
                ))
              : (rows as typeof STOCK).map((item) => (
                  <tr
                    key={item.id}
                    className={`dk-table__row dk-table__row--${item.status}`}
                    onClick={() => {
                      setSelectedStock(item.id);
                      navigate(item.detailScreen);
                    }}
                  >
                    <td>
                      <strong>{item.name}</strong>
                    </td>
                    <td>{item.stock}</td>
                    <td>{item.min}</td>
                    <td>
                      <span className={statusClass(item.status)}>{statusLabel(item.status)}</span>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function DetallePage({ navigate }: { navigate: NavFn }) {
  const base = getSelectedStock();
  const [item, setItem] = useState(base);
  const [minValue, setMinValue] = useState(base.minValue.replace(',', '.'));
  const [unitCode, setUnitCode] = useState(base.unit);
  const [tab, setTab] = useState<'lotes' | 'movimientos'>('lotes');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const auth = getAuthState().auth;
  const actor =
    (auth?.name || '').trim() || (auth?.email || '').split('@')[0] || item.savedBy;

  useEffect(() => {
    const next = getSelectedStock();
    setItem(next);
    setMinValue(String(next.minValue).replace(',', '.'));
    setUnitCode(next.unit);
  }, [base.id]);

  const itemMoves = MOVEMENTS.filter((m) => m.product === item.name);
  const gapText = gapToMinLabel({
    ...item,
    minValue,
    unit: unitCode,
  });

  const onSaveAlert = async () => {
    setMsg(null);
    setErr(null);
    const minNum = Number.parseFloat(minValue);
    if (!Number.isFinite(minNum) || minNum < 0) {
      setErr('Indica un stock mínimo válido (≥ 0).');
      return;
    }
    setBusy(true);
    const nowLabel = new Date().toLocaleString('es-CO', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    const liveId = item.id.startsWith('live-')
      ? Number(item.id.replace(/^live-/, ''))
      : NaN;
    try {
      const { applyStockAlertDraft, setSelectedLiveStock, stockItemFromLive } =
        await import('./adminCatalog');
      if (Number.isFinite(liveId)) {
        const api = await import('@/shared/api/adminOpsApi');
        const updated = await api.actualizarAlertaInsumo(liveId, {
          stock_minimo: minNum,
          unidad: unitCode,
        });
        const next = applyStockAlertDraft(
          stockItemFromLive(updated),
          updated.stock_minimo,
          updated.unidad,
          { savedBy: actor, lastChange: `${actor}, ${nowLabel}` },
        );
        setSelectedLiveStock(next);
        setItem(next);
        setMsg(updated.mensaje || 'Alerta guardada');
        showAuthToast(updated.mensaje || 'Alerta guardada', 'ok');
      } else {
        const next = applyStockAlertDraft(item, minNum, unitCode, {
          savedBy: actor,
          lastChange: `${actor}, ${nowLabel}`,
        });
        setSelectedLiveStock(next);
        setItem(next);
        setMsg('Alerta de stock actualizada');
        showAuthToast('Alerta de stock actualizada', 'ok');
      }
    } catch (ex) {
      const m = ex instanceof Error ? ex.message : '';
      setErr(m || 'No se pudo guardar la alerta.');
      showAuthToast(m || 'No se pudo guardar la alerta.', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="dk-link" onClick={() => navigate('inventario')}>
        ← Inventario
      </button>
      <div className="dk-admin-head" style={{ marginTop: 12 }}>
        <div>
          <h1>{item.name}</h1>
          <p className="dk-hint">Detalle del insumo - mínimo {item.min}</p>
        </div>
      </div>

      <div className="dk-split">
        <div className="dk-panel">
          <div className="dk-detail-stock">
            <div className="dk-detail-stock__top">
              <strong>Stock disponible</strong>
              <span className={statusClass(item.status)}>{statusLabel(item.status)}</span>
            </div>
            <p className="dk-detail-stock__value">
              {item.stockValue} <span>{unitCode}</span>
            </p>
            {gapText ? <p className="dk-detail-stock__gap">{gapText}</p> : null}
            <button
              type="button"
              className="dk-btn dk-btn--admin"
              onClick={() => navigate('agregar-existente')}
            >
              Agregar
            </button>
          </div>

          <div className="dk-detail-fields">
            <label>
              Stock mínimo *
              <input
                type="number"
                min={0}
                step="any"
                value={minValue}
                onChange={(e) => setMinValue(e.target.value)}
              />
            </label>
            <label>
              Unidad *
              <select value={unitCode} onChange={(e) => setUnitCode(e.target.value)}>
                <option value="kg">Kilogramos (kg)</option>
                <option value="g">Gramos (g)</option>
                <option value="L">Litros (L)</option>
                <option value="ml">Mililitros (ml)</option>
                <option value="und">Unidades (und)</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            className="dk-btn dk-btn--admin"
            style={{ marginTop: 12, width: '100%' }}
            disabled={busy}
            onClick={() => void onSaveAlert()}
          >
            {busy ? 'Guardando…' : 'Guardar alerta'}
          </button>
          {msg ? <p className="dk-hint" style={{ marginTop: 8 }}>{msg}</p> : null}
          {err ? (
            <p className="dk-hint" style={{ marginTop: 8, color: '#9f1239' }}>
              {err}
            </p>
          ) : null}
          <p className="dk-hint" style={{ marginTop: 12 }}>
            Se guardará con tu usuario: {actor}. Último cambio: {item.lastChange}.
          </p>
        </div>

        <div className="dk-panel">
          <div className="dk-pill-row" style={{ marginTop: 0 }}>
            <button
              type="button"
              className={`dk-pill${tab === 'lotes' ? ' is-active-admin' : ''}`}
              onClick={() => setTab('lotes')}
            >
              Lotes
            </button>
            <button
              type="button"
              className={`dk-pill${tab === 'movimientos' ? ' is-active-admin' : ''}`}
              onClick={() => setTab('movimientos')}
            >
              Movimientos
            </button>
          </div>

          {tab === 'lotes' ? (
            <div className="dk-lot-card">
              <div className="dk-detail-stock__top">
                <strong>{item.lot.code}</strong>
                {item.lot.badge ? (
                  <span className="dk-badge-admin">{item.lot.badge}</span>
                ) : null}
              </div>
              <div className="dk-lot-row">
                <span>Disponible / recibido</span>
                <strong>{item.lot.availableReceived}</strong>
              </div>
              <div className="dk-lot-row">
                <span>Recepción - vence</span>
                <strong>{item.lot.receptionExpires}</strong>
              </div>
              <div className="dk-lot-row">
                <span>Proveedor</span>
                <strong>{item.lot.provider}</strong>
              </div>
              <div className="dk-lot-row">
                <span>Recibió</span>
                <strong style={{ whiteSpace: 'pre-line', textAlign: 'right' }}>
                  {item.lot.receivedBy}
                </strong>
              </div>
            </div>
          ) : (
            <div className="dk-feature-list">
              {itemMoves.length === 0 ? (
                <p className="dk-hint">Sin movimientos de ejemplo para este insumo.</p>
              ) : (
                itemMoves.map((m) => (
                  <div key={m.id} className="dk-feature-row" style={{ cursor: 'default' }}>
                    <span className="dk-feature-row__lead">
                      <span>
                        <strong>
                          {m.label} - {m.qty}
                        </strong>
                        <small>
                          {m.product} - {m.when}
                        </small>
                      </span>
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="dk-page-hero__actions" style={{ marginTop: 18 }}>
            <button
              type="button"
              className="dk-btn dk-btn--admin"
              onClick={() => navigate('agregar-existente')}
            >
              Registrar movimiento
            </button>
            <button
              type="button"
              className="dk-btn dk-btn--ghost"
              onClick={() => navigate('historial-movimientos')}
            >
              Ver historial
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function AgregarPage({ screenId, navigate }: Props) {
  const isNuevo = screenId === 'agregar-nuevo';
  const auth = getAuthState().auth;
  const todayIso = useMemo(() => {
    const d = new Date();
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }, []);

  const [insumos, setInsumos] = useState<
    { id_insumo: number; nombre: string; unidad: string; cantidad_actual: number; stock_minimo: number }[]
  >([]);
  const [proveedores, setProveedores] = useState<string[]>([...PROVIDERS]);
  const [idInsumo, setIdInsumo] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lotesPreview, setLotesPreview] = useState<
    { id_lote: number; fecha: string | null; cantidad_restante: number; ubicacion: string | null }[]
  >([]);

  const selected = insumos.find((i) => String(i.id_insumo) === idInsumo);

  useEffect(() => {
    void (async () => {
      try {
        const api = await import('@/shared/api/adminOpsApi');
        const [ins, prov] = await Promise.all([api.fetchInsumos(), api.fetchProveedores()]);
        setInsumos(ins);
        if (prov.length) setProveedores(prov.map((p) => p.nombre));
        if (!idInsumo) {
          const fromDetail = getSelectedStock();
          const liveId = fromDetail.id.startsWith('live-')
            ? fromDetail.id.replace(/^live-/, '')
            : '';
          const match =
            (liveId && ins.find((i) => String(i.id_insumo) === liveId)) ||
            ins.find((i) => i.nombre.toLowerCase() === fromDetail.name.toLowerCase()) ||
            ins[0];
          if (match) setIdInsumo(String(match.id_insumo));
        }
      } catch {
        /* fallback nombres prototipo en proveedores */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carga inicial
  }, []);

  useEffect(() => {
    if (!idInsumo || isNuevo) {
      setLotesPreview([]);
      return;
    }
    void import('@/shared/api/adminOpsApi')
      .then((m) => m.fetchLotes(Number(idInsumo)))
      .then((rows) =>
        setLotesPreview(
          rows.slice(0, 5).map((r) => ({
            id_lote: r.id_lote,
            fecha: r.fecha,
            cantidad_restante: r.cantidad_restante,
            ubicacion: r.ubicacion,
          })),
        ),
      )
      .catch(() => setLotesPreview([]));
  }, [idInsumo, isNuevo]);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const fd = new FormData(e.currentTarget);
    const cantidad = Number(fd.get('qty'));
    const precio = Number(fd.get('precio'));
    const fecha = String(fd.get('fecha') || '').trim();
    const proveedor = String(fd.get('proveedor') || '').trim();
    if (!(cantidad > 0) || !fecha || Number.isNaN(precio) || precio < 0) {
      setErr(MSG.faltaCantidadFechaPrecio);
      return;
    }
    if (!proveedor) {
      setErr(errorMsg('Falta el proveedor', 'Indíquelo e intente de nuevo'));
      return;
    }
    const ubicacion = String(fd.get('ubicacion') || 'bodega') as
      | 'cuarto_frio'
      | 'nevera'
      | 'bodega';
    const calidad = String(fd.get('calidad') || 'ok') as 'ok' | 'regular' | 'rechazado';
    const vencimiento = String(fd.get('vencimiento') || '').trim() || null;
    const numLote = String(fd.get('lote') || '').trim() || undefined;
    const recibidoPor = String(fd.get('recibido_por') || '').trim();

    setBusy(true);
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const nota = recibidoPor ? `Recibido por ${recibidoPor}` : undefined;
      const body = isNuevo
        ? {
            nombre_insumo: String(fd.get('nombre') || '').trim(),
            unidad: String(fd.get('unidad') || 'kg'),
            stock_minimo: Number(fd.get('min') || 0),
            cantidad,
            fecha,
            precio,
            ubicacion,
            calidad,
            proveedor,
            num_lote: numLote,
            vencimiento,
            nota,
          }
        : {
            id_insumo: Number(idInsumo),
            cantidad,
            unidad: String(fd.get('unidad') || selected?.unidad || 'kg'),
            fecha,
            precio,
            ubicacion,
            calidad,
            proveedor,
            num_lote: numLote,
            vencimiento,
            nota,
          };
      if (isNuevo && !body.nombre_insumo) {
        setErr(errorMsg('Falta el nombre del insumo', 'Escríbalo e intente de nuevo'));
        setBusy(false);
        return;
      }
      const r = await api.registrarEntradaLote(body);
      setMsg(r.mensaje);
      // Mantener busy hasta navegar para evitar doble registro.
      window.setTimeout(() => navigate('inventario'), 900);
    } catch (ex) {
      const m = ex instanceof Error ? ex.message : '';
      setErr(
        m.includes('cantidad') || m.includes('fecha') || m.includes('precio')
          ? MSG.faltaCantidadFechaPrecio
          : errorMsg('No se pudo registrar la entrada', 'Revise la conexión e intente de nuevo'),
      );
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="dk-link" onClick={() => navigate('inventario')}>
        ← Inventario
      </button>
      <div className="dk-admin-head" style={{ marginTop: 12 }}>
        <div>
          <h1>{isNuevo ? 'Nuevo producto' : 'Registrar entrada'}</h1>
          <p className="dk-hint">
            Anota cantidad, calidad, fecha, precio, lugar y proveedor. El stock sube hoy; lo más
            viejo queda al frente.
          </p>
        </div>
      </div>

      <div className="dk-pill-row">
        <button
          type="button"
          className={`dk-pill${!isNuevo ? ' is-active-admin' : ''}`}
          onClick={() => navigate('agregar-existente')}
        >
          Producto existente
        </button>
        <button
          type="button"
          className={`dk-pill${isNuevo ? ' is-active-admin' : ''}`}
          onClick={() => navigate('agregar-nuevo')}
        >
          Nuevo producto
        </button>
      </div>

      <form className="dk-panel dk-form dk-form--wide" onSubmit={onSubmit}>
        <p className="dk-form-section">Producto</p>
        {isNuevo ? (
          <>
            <label>
              Nombre del producto *
              <input required name="nombre" placeholder="Ej. Aceite de girasol" />
            </label>
            <label>
              Stock mínimo
              <input name="min" type="number" step="0.1" min="0" defaultValue={0} />
            </label>
          </>
        ) : (
          <>
            <label>
              Producto *
              <select
                name="producto"
                value={idInsumo}
                onChange={(e) => setIdInsumo(e.target.value)}
                required
              >
                {insumos.length === 0 ? (
                  <option value="">Cargando…</option>
                ) : (
                  insumos.map((i) => (
                    <option key={i.id_insumo} value={i.id_insumo}>
                      {displayInsumoName(i.nombre, i.unidad)} - {i.unidad} - stock{' '}
                      {i.cantidad_actual}
                    </option>
                  ))
                )}
              </select>
            </label>
            {selected ? (
              <div className="dk-stock-summary">
                <strong>
                  Unidad: {selected.unidad} - Mínimo: {selected.stock_minimo}
                </strong>
                <span>Stock actual: {selected.cantidad_actual}</span>
              </div>
            ) : null}
            {lotesPreview.length > 0 ? (
              <div className="dk-hint" style={{ marginBottom: 8 }}>
                Lotes al frente (PEPS - más viejo primero):{' '}
                {lotesPreview
                  .map(
                    (l) =>
                      `${l.fecha || '?'} - ${l.cantidad_restante} rest. - ${l.ubicacion || '—'}`,
                  )
                  .join(' - ')}
              </div>
            ) : null}
          </>
        )}

        <p className="dk-form-section">Datos de recepción</p>

        <div className="dk-detail-fields" style={{ margin: 0 }}>
          <label>
            Cantidad recibida *
            <input required name="qty" type="number" step="any" min="0.001" />
          </label>
          <label>
            Unidad *
            <select
              name="unidad"
              key={isNuevo ? 'nuevo' : selected?.unidad || 'kg'}
              defaultValue={isNuevo ? 'kg' : selected?.unidad || 'kg'}
              required
            >
              <option value="kg">Kilogramos (kg)</option>
              <option value="g">Gramos (g)</option>
              <option value="L">Litros (L)</option>
              <option value="ml">Mililitros (ml)</option>
              <option value="und">Unidades (und)</option>
            </select>
          </label>
        </div>

        <label>
          Lote
          <input name="lote" placeholder="AAAAAAA-AAAAAAA-000000" />
        </label>

        <label>
          Proveedor *
          <select name="proveedor" required defaultValue="">
            <option value="" disabled>
              Seleccionar proveedor
            </option>
            {proveedores.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        <label>
          Recibido por *
          <select name="recibido_por" required defaultValue={RECEIVERS[0]}>
            {RECEIVERS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>

        <div className="dk-detail-fields" style={{ margin: 0 }}>
          <label>
            Recibido el *
            <input required name="fecha" type="date" defaultValue={todayIso} />
          </label>
          <label>
            Vencimiento *
            <input required name="vencimiento" type="date" defaultValue={todayIso} />
          </label>
        </div>

        <div className="dk-detail-fields" style={{ margin: 0 }}>
          <label>
            Precio de esta compra *
            <input required name="precio" type="number" step="0.01" min="0" placeholder="COP" />
          </label>
          <label>
            Lugar *
            <select name="ubicacion" defaultValue="bodega" required>
              <option value="cuarto_frio">Cuarto frío (carnes)</option>
              <option value="nevera">Nevera (refrigerados)</option>
              <option value="bodega">Bodega (secos)</option>
            </select>
          </label>
        </div>

        <label>
          Calidad *
          <select name="calidad" defaultValue="ok" required>
            <option value="ok">Ok</option>
            <option value="regular">Regular</option>
            <option value="rechazado">Rechazado (no suma stock)</option>
          </select>
        </label>

        <p className="dk-hint" style={{ margin: 0 }}>
          * Campos obligatorios.
        </p>

        <div className="dk-register-card">
          <div>
            <span>Registra</span>
            <strong>{auth?.email || 'Personal'}</strong>
          </div>
          <div>
            <span>Fecha y hora</span>
            <strong>
              {new Date().toLocaleString('es-CO', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </strong>
          </div>
        </div>

        {err ? (
          <p className="dk-toast dk-toast--error">
            {err}
          </p>
        ) : null}
        {msg ? <p className="dk-toast">{msg}</p> : null}

        <div className="dk-page-hero__actions" style={{ marginTop: 4 }}>
          <button type="submit" className="dk-btn dk-btn--admin" disabled={busy}>
            Guardar
          </button>
          <button
            type="button"
            className="dk-btn dk-btn--ghost"
            onClick={() => navigate('inventario')}
          >
            Cancelar
          </button>
        </div>
      </form>
    </>
  );
}

function HistorialPage({ screenId, navigate }: Props) {
  const isPedidos = screenId.includes('pedido') || screenId === 'historial-pedidos';
  const [pedidosLive, setPedidosLive] = useState<
    {
      id_pedido: number;
      numero_pedido: string;
      total: number;
      fecha: string;
      lugar: string | null;
      estado: string;
      cliente_nombre: string;
    }[] | null
  >(null);
  const [movimientosLive, setMovimientosLive] = useState<
    import('@/shared/api/adminOpsApi').MovimientoStockRow[] | null
  >(null);
  const [correcciones, setCorrecciones] = useState<
    { id: number; numero_pedido: string; plato: string; nota: string | null; creado_en: string }[]
  >([]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const reloadPedidos = async () => {
    const api = await import('@/shared/api/adminOpsApi');
    const [p, c] = await Promise.all([
      api.fetchPedidosAdmin('mes'),
      api.fetchCorrecciones(),
    ]);
    setPedidosLive(p);
    setCorrecciones(c);
  };

  const reloadMovimientos = async () => {
    const api = await import('@/shared/api/adminOpsApi');
    setMovimientosLive(await api.fetchMovimientosStock(100));
  };

  useEffect(() => {
    if (!isPedidos) {
      void (async () => {
        try {
          await reloadMovimientos();
        } catch {
          setMovimientosLive(null);
        }
      })();
      return;
    }
    void (async () => {
      try {
        await reloadPedidos();
      } catch {
        setPedidosLive(null);
      }
    })();
  }, [isPedidos]);

  const confirmar = async (id: number) => {
    setBusyId(id);
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const r = await api.confirmarPedidoAdmin(id);
      setToast(r.mensaje);
      setPedidosLive((prev) =>
        prev
          ? prev.map((p) => (p.id_pedido === id ? { ...p, estado: r.estado } : p))
          : prev,
      );
    } catch (e) {
      setToast(friendlyApiError(e, MSG.noConfirmar));
    } finally {
      setBusyId(null);
    }
  };

  const anular = async (id: number) => {
    if (!window.confirm('¿Anular este pedido y revertir el inventario descontado?')) return;
    setBusyId(id);
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const r = await api.anularPedidoAdmin(id);
      setToast(r.mensaje);
      setPedidosLive((prev) =>
        prev
          ? prev.map((p) => (p.id_pedido === id ? { ...p, estado: r.estado } : p))
          : prev,
      );
    } catch (e) {
      setToast(friendlyApiError(e, 'No se pudo anular el pedido.'));
    } finally {
      setBusyId(null);
    }
  };

  const revertirMov = async (id: number) => {
    if (!window.confirm('¿Compensar este movimiento? El original se conserva en el historial.')) return;
    setBusyId(id);
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const r = await api.revertirMovimientoStock(id);
      setToast(r.mensaje);
      await reloadMovimientos();
    } catch (e) {
      setToast(friendlyApiError(e, 'No se pudo revertir.'));
    } finally {
      setBusyId(null);
    }
  };

  const abrirCorreccion = (id: number) => {
    void import('@/shared/api/adminOpsApi').then((api) => {
      api.setCorrPedidoId(id);
      navigate('editar-pedido');
    });
  };

  return (
    <>
      <div className="dk-admin-head">
        <div>
          <h1 className="dk-admin-title">
            <span className="dk-admin-title__icon" aria-hidden>
              <AdminHistoryIcon size={20} />
            </span>
            Historial
          </h1>
          <p className="dk-hint">
            Entradas y salidas de inventario con fecha, hora y responsable. En pedidos puedes
            confirmar, corregir o anular (revierte el stock).
          </p>
        </div>
      </div>
      <div className="dk-pill-row">
        <button
          type="button"
          className={`dk-pill${!isPedidos ? ' is-active-admin' : ''}`}
          onClick={() => navigate('historial-movimientos')}
        >
          Movimientos
        </button>
        <button
          type="button"
          className={`dk-pill${isPedidos ? ' is-active-admin' : ''}`}
          onClick={() => navigate('historial-pedidos')}
        >
          Pedidos
        </button>
      </div>

      {!isPedidos ? (
        <div className="dk-table-wrap">
          {toast ? <p className="dk-toast">{toast}</p> : null}
          <table className="dk-table">
            <thead>
              <tr>
                <th>Movimiento</th>
                <th>Insumo</th>
                <th>Cantidad</th>
                <th>Cuándo / quién</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {movimientosLive && movimientosLive.length > 0
                ? movimientosLive.map((m) => (
                    <tr key={m.id_movimiento} className="dk-table__row">
                      <td>
                        <strong>#{m.id_movimiento}</strong>
                        <small>{m.tipo}</small>
                      </td>
                      <td>
                        {m.insumo}
                        {m.item_name ? <small> - {m.item_name}</small> : null}
                      </td>
                      <td>
                        {m.cantidad} {m.unidad}
                      </td>
                      <td>
                        {m.creado_en
                          ? new Date(m.creado_en).toLocaleString('es-CO', {
                              timeZone: 'America/Bogota',
                            })
                          : '—'}
                        <small>{m.actor_sub ? m.actor_sub.slice(0, 12) : 'sistema'}</small>
                      </td>
                      <td>
                        {m.ya_revertido || m.id_movimiento_origen ? (
                          <span className="dk-badge-admin">
                            {m.ya_revertido ? 'Revertido' : 'Compensa'}
                          </span>
                        ) : (
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="dk-btn dk-btn--admin"
                              onClick={() => {
                                void import('@/shared/admin/adminHistoryPersist').then((p) => {
                                  p.setLiveMovement(p.movementFromApiRow(m));
                                  navigate('editar-movimiento');
                                });
                              }}
                            >
                              Corregir
                            </button>
                            <button
                              type="button"
                              className="dk-btn dk-btn--ghost"
                              disabled={busyId === m.id_movimiento}
                              onClick={() => {
                                void import('@/shared/admin/adminHistoryPersist').then((p) => {
                                  p.setLiveMovement(p.movementFromApiRow(m));
                                });
                                void revertirMov(m.id_movimiento);
                              }}
                            >
                              Revertir
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                : MOVEMENTS.map((m) => (
                    <tr
                      key={m.id}
                      className="dk-table__row"
                      onClick={() => {
                        setSelectedMovement(m.id);
                        navigate('editar-movimiento');
                      }}
                    >
                      <td>
                        <strong>{m.label}</strong>
                        <small>{m.type}</small>
                      </td>
                      <td>{m.product}</td>
                      <td>{m.qty}</td>
                      <td>{m.when}</td>
                      <td />
                    </tr>
                  ))}
            </tbody>
          </table>
          {!movimientosLive ? (
            <p className="dk-banner-admin dk-banner-admin--demo">
              DEMO - Sin datos vivos (¿sesión admin?). Ejemplos locales abajo.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="dk-table-wrap">
          {toast ? <p className="dk-toast">{toast}</p> : null}
          {correcciones.length > 0 ? (
            <div className="dk-panel" style={{ marginBottom: 16 }}>
              <h2 style={{ marginTop: 0 }}>Correcciones</h2>
              {correcciones.slice(0, 5).map((c) => (
                <div key={c.id} className="dk-lot-row">
                  <span>
                    {displayRef(c.numero_pedido)} - {displayRef(c.plato)}
                    {c.nota ? ` — ${displayRef(c.nota)}` : ''}
                  </span>
                  <strong>{new Date(c.creado_en).toLocaleString('es-CO')}</strong>
                </div>
              ))}
            </div>
          ) : null}
          {!pedidosLive ? (
            <p className="dk-banner-admin dk-banner-admin--demo" style={{ marginBottom: 12 }}>
              DEMO - Sin pedidos vivos. Ejemplos locales abajo.
            </p>
          ) : null}
          <table className="dk-table">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Canal</th>
                <th>Total</th>
                <th>Utilidad</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {pedidosLive && pedidosLive.length > 0
                ? pedidosLive.map((o) => (
                    <tr key={o.id_pedido} className="dk-table__row">
                      <td>
                        <strong>{displayRef(o.numero_pedido)}</strong>
                        <small>
                          {displayRef(o.cliente_nombre)} - {o.estado} -{' '}
                          {new Date(o.fecha).toLocaleString('es-CO')}
                        </small>
                      </td>
                      <td>{o.lugar || 'local'}</td>
                      <td>$ {Math.round(o.total).toLocaleString('es-CO')}</td>
                      <td>—</td>
                      <td>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {o.estado === 'recibido' || o.estado === 'por_cobrar' ? (
                            <button
                              type="button"
                              className="dk-btn dk-btn--admin"
                              disabled={busyId === o.id_pedido}
                              onClick={(e) => {
                                e.stopPropagation();
                                void confirmar(o.id_pedido);
                              }}
                            >
                              {busyId === o.id_pedido ? '…' : 'Confirmar'}
                            </button>
                          ) : (
                            <span className="dk-badge-admin">{o.estado}</span>
                          )}
                          {o.estado !== 'anulado' && o.estado !== 'cancelado' ? (
                            <>
                              <button
                                type="button"
                                className="dk-btn dk-btn--ghost"
                                disabled={busyId === o.id_pedido}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  abrirCorreccion(o.id_pedido);
                                }}
                              >
                                Corregir
                              </button>
                              <button
                                type="button"
                                className="dk-btn dk-btn--soft"
                                disabled={busyId === o.id_pedido}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void anular(o.id_pedido);
                                }}
                              >
                                Anular
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                : ORDERS.map((o) => (
                    <tr key={o.id} className="dk-table__row">
                      <td>
                        <strong>{o.code}</strong>
                        <small>{o.when}</small>
                      </td>
                      <td>{o.channel}</td>
                      <td>{o.total}</td>
                      <td>{o.utilidad}</td>
                      <td>
                        <button
                          type="button"
                          className="dk-btn dk-btn--ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOrder(o.id);
                            navigate('editar-pedido');
                          }}
                        >
                          Corregir
                        </button>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function EditMovimientoPage({ navigate }: { navigate: NavFn }) {
  const m = getSelectedMovement();
  const stamp = useMemo(() => {
    const d = new Date();
    const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()} - ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, []);

  return (
    <>
      <button type="button" className="dk-link" onClick={() => navigate('historial-movimientos')}>
        ← Historial - Movimientos
      </button>
      <div className="dk-admin-head" style={{ marginTop: 12 }}>
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Movimientos</p>
          <h1>Editar {m.label}</h1>
          <p className="dk-hint">Corrige la cantidad; el registro original se conserva.</p>
        </div>
      </div>

      <div className="dk-panel" style={{ width: '100%', maxWidth: 'none' }}>
          <div className="dk-detail-stock__top">
            <strong>{m.label}</strong>
            <span className="dk-badge-admin">{m.badge}</span>
          </div>
          <p className="dk-edit-headline">{m.headline}</p>
          <div className="dk-lot-row">
            <span>Lote</span>
            <strong>{m.lot}</strong>
          </div>
          <div className="dk-lot-row">
            <span>Recibió</span>
            <strong>{m.receivedBy}</strong>
          </div>
          <div className="dk-lot-row">
            <span>Fecha original</span>
            <strong>{m.originalDate}</strong>
          </div>
      </div>

        <form
          className="dk-panel dk-form dk-form--wide"
          style={{ maxWidth: 'none', width: '100%' }}
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const nuevo = String(fd.get('nuevo') || '').trim();
            const motivo = String(fd.get('motivo') || 'Corrección').trim();
            const qty = Number.parseFloat(nuevo.replace(',', '.'));
            void import('@/shared/admin/adminHistoryPersist').then((persist) => {
              const live = persist.getLiveMovement();
              if (live && Number.isFinite(qty) && qty >= 0) {
                persist.setMovCorrDraft({
                  id_movimiento: live.id_movimiento,
                  id_insumo: live.id_insumo,
                  insumo: live.insumo,
                  unidad: live.unidad || m.unit,
                  cantidad_original: live.cantidad,
                  cantidad_nueva: qty,
                  motivo,
                });
              }
              navigate('confirmar-correccion');
            });
          }}
        >
          <p className="dk-form-section">Corregir cantidad</p>
          <div className="dk-detail-fields" style={{ margin: 0 }}>
            <div className="dk-stock-summary">
              <span>Actual</span>
              <strong>{m.currentValue}</strong>
            </div>
            <label>
              Nuevo valor ({m.unit}) *
              <input required name="nuevo" defaultValue={m.defaultNewValue} />
            </label>
          </div>
          <label>
            Motivo de la corrección *
            <input required name="motivo" placeholder="Porque…" defaultValue="" />
          </label>
          <div className="dk-register-card">
            <div>
              <span>Registra</span>
              <strong>Ana Torres</strong>
            </div>
            <div>
              <span>Fecha y hora</span>
              <strong>{stamp}</strong>
            </div>
          </div>
          <div className="dk-info-banner">
            <span className="dk-info-banner__icon" aria-hidden>
              i
            </span>
            <p>El registro original se conserva para consultar su historial.</p>
          </div>
          <div className="dk-page-hero__actions" style={{ marginTop: 4 }}>
            <button type="submit" className="dk-btn dk-btn--admin">
              Revisar corrección
            </button>
            <button
              type="button"
              className="dk-btn dk-btn--ghost"
              onClick={() => navigate('historial-movimientos')}
            >
              Cancelar
            </button>
          </div>
        </form>
    </>
  );
}

function EditPedidoPage({ navigate }: { navigate: NavFn }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<{
    id_pedido: number;
    numero_pedido: string;
    cliente_nombre: string;
    total: number;
    fecha: string;
    lugar: string | null;
  } | null>(null);
  const [lineas, setLineas] = useState<
    { id_detalle: number; nombre: string; cantidad_efectiva: number; precio_unitario: number }[]
  >([]);
  const [qtys, setQtys] = useState<Record<number, number>>({});
  const [nota, setNota] = useState('Ajuste de cantidades');
  const stamp = useMemo(() => {
    const d = new Date();
    const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()} - ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const api = await import('@/shared/api/adminOpsApi');
        const id = api.getCorrPedidoId();
        if (!id) {
          setError('Selecciona un pedido en Historial → Corregir.');
          setLoading(false);
          return;
        }
        const d = await api.fetchPedidoDetalleAdmin(id);
        setMeta({
          id_pedido: d.id_pedido,
          numero_pedido: d.numero_pedido,
          cliente_nombre: d.cliente_nombre,
          total: d.total,
          fecha: d.fecha,
          lugar: d.lugar,
        });
        setLineas(
          d.lineas.map((l) => ({
            id_detalle: l.id_detalle,
            nombre: l.nombre,
            cantidad_efectiva: l.cantidad_efectiva,
            precio_unitario: l.precio_unitario,
          })),
        );
        const q: Record<number, number> = {};
        for (const l of d.lineas) q[l.id_detalle] = l.cantidad_efectiva;
        setQtys(q);
        setNota(`Corrección ${displayRef(d.numero_pedido)}`);
      } catch (e) {
        setError(friendlyApiError(e, MSG.noCargoPedido));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return <p className="dk-hint">Cargando pedido…</p>;
  }
  if (error || !meta) {
    return (
      <div className="dk-empty-card">
        <h3>{error || 'Sin pedido'}</h3>
        <button type="button" className="dk-btn dk-btn--admin" onClick={() => navigate('historial-pedidos')}>
          Volver al historial
        </button>
      </div>
    );
  }

  return (
    <>
      <button type="button" className="dk-link" onClick={() => navigate('historial-pedidos')}>
        ← Historial - Pedidos
      </button>
      <div className="dk-admin-head" style={{ marginTop: 12 }}>
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Pedidos</p>
          <h1>Editar pedido</h1>
          <p className="dk-hint">Ajusta cantidades; la venta original se conserva.</p>
        </div>
      </div>

      <div className="dk-split">
        <div className="dk-panel">
          <div className="dk-detail-stock__top">
            <strong>#{displayRef(meta.numero_pedido)}</strong>
            <span className="dk-badge-admin">Pedido original</span>
          </div>
          <p className="dk-edit-headline">{displayRef(meta.cliente_nombre)}</p>
          <div className="dk-lot-row">
            <span>Total original</span>
            <strong>$ {Math.round(meta.total).toLocaleString('es-CO')}</strong>
          </div>
          <div className="dk-lot-row">
            <span>Canal</span>
            <strong>{meta.lugar || 'local'}</strong>
          </div>
          <div className="dk-lot-row">
            <span>Fecha original</span>
            <strong>{new Date(meta.fecha).toLocaleString('es-CO')}</strong>
          </div>
        </div>

        <form
          className="dk-panel dk-form dk-form--wide"
          style={{ maxWidth: 'none' }}
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            void import('@/shared/api/adminOpsApi').then((api) => {
              api.setCorrDraft({
                id_pedido: meta.id_pedido,
                numero_pedido: meta.numero_pedido,
                cliente_nombre: meta.cliente_nombre,
                nota,
                lineas: lineas.map((l) => ({
                  id_detalle: l.id_detalle,
                  nombre: l.nombre,
                  cantidad_corregida: qtys[l.id_detalle] ?? l.cantidad_efectiva,
                })),
              });
              navigate('confirmar-pedido');
            });
          }}
        >
          <p className="dk-form-section">Productos del pedido</p>
          {lineas.map((it) => (
            <div key={it.id_detalle} className="dk-order-item">
              <div className="dk-order-item__top">
                <div>
                  <strong>{it.nombre}</strong>
                  <small>
                    Original efectivo: {it.cantidad_efectiva} - $
                    {Math.round(it.precio_unitario).toLocaleString('es-CO')} c/u
                  </small>
                </div>
              </div>
              <div className="dk-order-item__row">
                <strong>
                  ${' '}
                  {Math.round(
                    it.precio_unitario * (qtys[it.id_detalle] ?? it.cantidad_efectiva),
                  ).toLocaleString('es-CO')}
                </strong>
                <div className="dk-qty">
                  <button
                    type="button"
                    aria-label="Menos"
                    onClick={() =>
                      setQtys((prev) => ({
                        ...prev,
                        [it.id_detalle]: Math.max(0, (prev[it.id_detalle] ?? 0) - 1),
                      }))
                    }
                  >
                    −
                  </button>
                  <span>{qtys[it.id_detalle] ?? 0}</span>
                  <button
                    type="button"
                    aria-label="Más"
                    onClick={() =>
                      setQtys((prev) => ({
                        ...prev,
                        [it.id_detalle]: (prev[it.id_detalle] ?? 0) + 1,
                      }))
                    }
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          ))}
          <label>
            Motivo de la corrección *
            <input required value={nota} onChange={(e) => setNota(e.target.value)} />
          </label>
          <div className="dk-register-card">
            <div>
              <span>Registra</span>
              <strong>Administración</strong>
            </div>
            <div>
              <span>Fecha y hora</span>
              <strong>{stamp}</strong>
            </div>
          </div>
          <div className="dk-page-hero__actions" style={{ marginTop: 4 }}>
            <button type="submit" className="dk-btn dk-btn--admin">
              Revisar pedido
            </button>
            <button
              type="button"
              className="dk-btn dk-btn--ghost"
              onClick={() => navigate('historial-pedidos')}
            >
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

function MovConfirmPersist({
  navigate,
  movementLabel,
}: {
  navigate: NavFn;
  movementLabel: string;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    void import('@/shared/admin/adminHistoryPersist').then((m) => {
      const draft = m.getMovCorrDraft();
      const live = m.getLiveMovement();
      if (draft) {
        setInfo(
          `Se revertirá MOV-${draft.id_movimiento} y se registrará ${draft.cantidad_nueva} ${draft.unidad} de ${draft.insumo}.`,
        );
      } else if (live) {
        setInfo(`Se revertirá MOV-${live.id_movimiento} (${live.insumo}).`);
      } else {
        setInfo(null);
      }
    });
  }, []);

  const aplicar = async () => {
    setBusy(true);
    setErr(null);
    try {
      const persist = await import('@/shared/admin/adminHistoryPersist');
      const api = await import('@/shared/api/adminOpsApi');
      const draft = persist.getMovCorrDraft();
      const live = persist.getLiveMovement();
      const id = draft?.id_movimiento || live?.id_movimiento;
      if (!id) {
        setErr('Elige un movimiento vivo en el historial (o usa Revertir ahí).');
        setBusy(false);
        return;
      }
      await api.revertirMovimientoStock(id);
      const qty = draft?.cantidad_nueva ?? 0;
      const idInsumo = draft?.id_insumo || live?.id_insumo;
      if (qty > 0 && idInsumo) {
        const today = new Date();
        const fecha = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10);
        await api.registrarEntradaLote({
          id_insumo: idInsumo,
          cantidad: qty,
          unidad: draft?.unidad || live?.unidad || 'kg',
          fecha,
          precio: 0,
          ubicacion: 'bodega',
          calidad: 'ok',
          proveedor: 'Ajuste interno',
          nota: draft?.motivo ? `Corrección: ${draft.motivo}` : 'Corrección de movimiento',
        });
      }
      persist.clearMovCorrDraft();
      persist.clearLiveMovement();
      showAuthToast('Corrección aplicada', 'ok');
      navigate('historial-movimientos');
    } catch (e) {
      setErr(friendlyApiError(e, MSG.noGuardo));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="dk-edit-headline">{movementLabel}</p>
      {info ? <p className="dk-hint">{info}</p> : (
        <p className="dk-toast dk-toast--error" role="alert">
          Selecciona un movimiento en Historial (lista viva o Revertir) para poder guardar.
        </p>
      )}
      {err ? <p className="dk-toast dk-toast--error">{err}</p> : null}
      <div className="dk-page-hero__actions" style={{ marginTop: 12 }}>
        <button
          type="button"
          className="dk-btn dk-btn--admin"
          disabled={busy || !info}
          onClick={() => void aplicar()}
        >
          {busy ? 'Guardando…' : 'Confirmar corrección'}
        </button>
        <button
          type="button"
          className="dk-btn dk-btn--ghost"
          onClick={() => navigate('editar-movimiento')}
        >
          Seguir editando
        </button>
        <button
          type="button"
          className="dk-btn dk-btn--ghost"
          onClick={() => navigate('historial-movimientos')}
        >
          Volver al historial
        </button>
      </div>
    </>
  );
}

function ConfirmPage({
  navigate,
  kind,
}: {
  navigate: NavFn;
  kind: 'movimiento' | 'pedido';
}) {
  const m = getSelectedMovement();
  const [draft, setDraft] = useState<import('@/shared/api/adminOpsApi').CorrDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const back = kind === 'movimiento' ? 'editar-movimiento' : 'editar-pedido';
  const list = kind === 'movimiento' ? 'historial-movimientos' : 'historial-pedidos';

  useEffect(() => {
    if (kind !== 'pedido') return;
    void import('@/shared/api/adminOpsApi').then((api) => setDraft(api.getCorrDraft()));
  }, [kind]);

  const guardarPedido = async () => {
    if (!draft) return;
    setBusy(true);
    setErr(null);
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const { corregirPedidoWithOfflineQueue } = await import(
        '@/shared/offline/correctionQueue'
      );
      const body = {
        lineas: draft.lineas.map((l) => ({
          id_detalle: l.id_detalle,
          cantidad_corregida: l.cantidad_corregida,
        })),
        nota: draft.nota,
      };
      const { queued } = await corregirPedidoWithOfflineQueue(draft.id_pedido, body);
      api.clearCorrDraft();
      if (queued) {
        setErr(MSG.sinConexionCola);
        window.setTimeout(() => navigate(list), 1400);
      } else {
        navigate(list);
      }
    } catch (e) {
      setErr(friendlyApiError(e, MSG.noGuardo));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="dk-link" onClick={() => navigate(back)}>
        ← Seguir editando
      </button>
      <div className="dk-admin-head" style={{ marginTop: 12 }}>
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Confirmación</p>
          <h1>{kind === 'movimiento' ? '¿Guardar corrección?' : '¿Confirmar corrección?'}</h1>
        </div>
      </div>
      <div className="dk-panel dk-form--wide" style={{ maxWidth: 640 }}>
        {kind === 'movimiento' ? (
          <MovConfirmPersist navigate={navigate} movementLabel={`${m.label} - ${m.product}`} />
        ) : draft ? (
          <>
            <p className="dk-edit-headline">
              #{displayRef(draft.numero_pedido)} - {displayRef(draft.cliente_nombre)}
            </p>
            <p className="dk-hint" style={{ whiteSpace: 'pre-line' }}>
              {draft.lineas
                .map((it) => `${it.cantidad_corregida} × ${it.nombre}`)
                .join('\n')}
            </p>
            <div className="dk-lot-row">
              <span>Motivo</span>
              <strong>{draft.nota}</strong>
            </div>
            <p className="dk-hint">
              Se guarda como movimiento aparte y se actualiza el inventario (sistema + caja).
            </p>
            {err ? <p className="dk-toast dk-toast--error">{err}</p> : null}
          </>
        ) : (
          <p className="dk-hint">No hay borrador de corrección. Vuelve a editar el pedido.</p>
        )}
        <div className="dk-page-hero__actions">
          {kind === 'pedido' ? (
            <button
              type="button"
              className="dk-btn dk-btn--admin"
              disabled={busy || !draft}
              onClick={() => void guardarPedido()}
            >
              {busy ? 'Guardando…' : 'Confirmar corrección'}
            </button>
          ) : null}
          {kind === 'pedido' ? (
            <button type="button" className="dk-btn dk-btn--ghost" onClick={() => navigate(back)}>
              Seguir editando
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}

function StatsPage({ screenId, navigate }: Props) {
  const tab =
    screenId === 'ventas-canal'
      ? 'canal'
      : screenId === 'platos-insumos'
        ? 'platos'
        : 'numeros';
  const [period, setPeriod] = useState<StatsPeriod>('dia');
  const [liveResumen, setLiveResumen] = useState<{
    ventas_netas: number;
    pedidos: number;
    ticket_promedio: number;
    alertas_stock: number;
    origen?: string;
  } | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [liveCanal, setLiveCanal] = useState<
    {
      canal: string;
      titulo?: string;
      ventas: number;
      pedidos: number;
      utilidades?: number;
      share_pct: number;
      share_utilidad_pct?: number;
    }[] | null
  >(null);
  const [canalComparar, setCanalComparar] = useState<
    {
      clave: string;
      titulo: string;
      ventas: number;
      utilidades: number;
      pedidos: number;
      share_pct: number;
      share_utilidad_pct: number;
    }[] | null
  >(null);
  const [canalMetric, setCanalMetric] = useState<'ventas' | 'utilidades'>('ventas');
  const [liveMargen, setLiveMargen] = useState<
    {
      nombre: string;
      unidades: number;
      margen_pct?: number;
      utilidad_unitaria?: number;
      tiene_ficha: boolean;
      mensaje?: string;
      precio: number;
      costo_ficha?: number;
    }[] | null
  >(null);
  const [livePlatoCanal, setLivePlatoCanal] = useState<
    { plato: string; canal: string; unidades: number; ventas: number }[] | null
  >(null);
  const [cierre, setCierre] = useState<CierreDia | null>(null);
  const [liveConsumo, setLiveConsumo] = useState<{
    insumos: ConsumoInsumoFila[];
    costo_total: number;
  } | null>(null);
  const [cierreBusy, setCierreBusy] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void (async () => {
      setLoaded(false);
      setStatsError(null);
      try {
        const api = await import('@/shared/api/adminOpsApi');
        const [r, c, m, pc, cd, cons] = await Promise.all([
          api.fetchStatsResumen(period),
          api.fetchStatsCanal(period),
          api.fetchMargenes(period),
          api.fetchStatsPlatoCanal(period),
          api.fetchCierreDia(),
          api.loadStatsConsumo(period).catch(() => null),
        ]);
        setLiveResumen(r);
        setLiveCanal(c.canales);
        setCanalComparar(c.comparar ?? null);
        setLiveMargen(m.platos);
        setLivePlatoCanal(pc.filas);
        setCierre(cd);
        if (cons && cons.insumos.length > 0) {
          setLiveConsumo({
            insumos: cons.insumos,
            costo_total: cons.costo_total,
          });
        } else {
          setLiveConsumo(null);
        }
      } catch {
        setLiveResumen(null);
        setLiveCanal(null);
        setCanalComparar(null);
        setLiveMargen(null);
        setLivePlatoCanal(null);
        setCierre(null);
        setLiveConsumo(null);
        setStatsError(MSG.noLeyoVentas);
      } finally {
        setLoaded(true);
      }
    })();
  }, [period, reloadKey]);

  // El FAB ↻ dispara sync; al terminar refresca esta vista.
  useEffect(() => {
    const onSynced = () => setReloadKey((k) => k + 1);
    window.addEventListener('wk-admin-sales-synced', onSynced);
    return () => window.removeEventListener('wk-admin-sales-synced', onSynced);
  }, []);

  const emptyMsg = 'No hay ventas en este periodo.';
  const noPedidos = loaded && liveResumen != null && liveResumen.pedidos === 0;
  const protoStats = statsForPeriod(period);

  return (
    <>
      <div className="dk-admin-head">
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Indicadores</p>
          <h1 className="dk-admin-title">
            <span className="dk-admin-title__icon" aria-hidden>
              <AdminStatsIcon size={20} />
            </span>
            Estadísticas
          </h1>
          <p className="dk-hint">
            Fuente: {liveResumen?.origen === 'loyverse' ? 'caja registradora' : 'pedidos de la app'}.
            Exporta el periodo a Excel (CSV) o PDF.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="dk-btn dk-btn--ghost"
            disabled={!liveResumen}
            onClick={() => {
              void (async () => {
                const { downloadReportCsv } = await import(
                  '@/shared/reports/exportReport'
                );
                const periodLabel = STATS_PERIOD_LABEL[period];
                const stamp = new Date().toISOString().slice(0, 10);
                downloadReportCsv(`whopper-king-stats-${period}-${stamp}`, [
                  {
                    title: `Resumen (${periodLabel})`,
                    headers: ['Métrica', 'Valor'],
                    rows: [
                      ['Ventas netas', liveResumen?.ventas_netas ?? ''],
                      ['Ticket promedio', liveResumen?.ticket_promedio ?? ''],
                      ['Pedidos', liveResumen?.pedidos ?? ''],
                      ['Alertas stock', liveResumen?.alertas_stock ?? ''],
                      ['Origen', liveResumen?.origen ?? ''],
                    ],
                  },
                  {
                    title: 'Ventas por canal',
                    headers: ['Canal', 'Ventas', 'Pedidos'],
                    rows: (liveCanal || []).map((c) => [
                      c.canal,
                      c.ventas,
                      c.pedidos,
                    ]),
                  },
                  {
                    title: 'Plato × canal',
                    headers: ['Plato', 'Canal', 'Unidades', 'Ventas'],
                    rows: (livePlatoCanal || []).map((f) => [
                      f.plato,
                      f.canal,
                      f.unidades,
                      f.ventas,
                    ]),
                  },
                  {
                    title: 'Márgenes',
                    headers: ['Plato', 'Costo ficha', 'Precio', 'Margen %'],
                    rows: (liveMargen || []).map((m) => [
                      m.nombre,
                      m.costo_ficha ?? '',
                      m.precio,
                      m.margen_pct ?? '',
                    ]),
                  },
                ]);
                setSyncMsg('CSV descargado (ábrelo en Excel).');
              })();
            }}
          >
            Exportar Excel (CSV)
          </button>
          <button
            type="button"
            className="dk-btn dk-btn--ghost"
            disabled={!liveResumen}
            onClick={() => {
              void (async () => {
                const { openReportPdfPrint } = await import(
                  '@/shared/reports/exportReport'
                );
                const periodLabel = STATS_PERIOD_LABEL[period];
                const meta = `Whopper King Las Cuadras - ${periodLabel} - ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`;
                openReportPdfPrint(
                  `Reporte de estadísticas — ${periodLabel}`,
                  [
                    {
                      title: 'Resumen',
                      headers: ['Métrica', 'Valor'],
                      rows: [
                        [
                          'Ventas netas',
                          liveResumen
                            ? `$ ${Math.round(liveResumen.ventas_netas).toLocaleString('es-CO')}`
                            : '—',
                        ],
                        ['Pedidos', liveResumen?.pedidos ?? '—'],
                        ['Ticket promedio', liveResumen?.ticket_promedio ?? '—'],
                        ['Origen', liveResumen?.origen ?? '—'],
                      ],
                    },
                    {
                      title: 'Ventas por canal',
                      headers: ['Canal', 'Ventas', 'Pedidos'],
                      rows: (liveCanal || []).map((c) => [
                        c.canal,
                        c.ventas,
                        c.pedidos,
                      ]),
                    },
                    {
                      title: 'Plato × canal',
                      headers: ['Plato', 'Canal', 'Unidades', 'Ventas'],
                      rows: (livePlatoCanal || []).map((f) => [
                        f.plato,
                        f.canal,
                        f.unidades,
                        f.ventas,
                      ]),
                    },
                  ],
                  meta,
                );
              })();
            }}
          >
            Exportar PDF
          </button>
          <span className="dk-badge-admin">{STATS_PERIOD_LABEL[period]}</span>
        </div>
      </div>
      {statsError ? <p className="dk-toast dk-toast--error">{statsError}</p> : null}
      <div className="dk-pill-row">
        {STATS_PERIOD_PILLS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={`dk-pill${period === id ? ' is-active-admin' : ''}`}
            onClick={() => setPeriod(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="dk-pill-row">
        <button
          type="button"
          className={`dk-pill${tab === 'numeros' ? ' is-active-admin' : ''}`}
          onClick={() => navigate('numeros-negocio')}
        >
          Números del negocio
        </button>
        <button
          type="button"
          className={`dk-pill${tab === 'canal' ? ' is-active-admin' : ''}`}
          onClick={() => navigate('ventas-canal')}
        >
          Ventas por canal
        </button>
        <button
          type="button"
          className={`dk-pill${tab === 'platos' ? ' is-active-admin' : ''}`}
          onClick={() => navigate('platos-insumos')}
        >
          Platos e insumos
        </button>
      </div>

      {tab === 'numeros' ? (
        <div className="dk-stats-stack">
          {noPedidos ? <p className="dk-hint">{emptyMsg}</p> : null}
          <div className="dk-stat-grid dk-stat-grid--3">
            <div className="dk-stat-card dk-stat-card--accent">
              <span>Ventas netas totales</span>
              <strong>
                {liveResumen
                  ? `$ ${Math.round(liveResumen.ventas_netas).toLocaleString('es-CO')}`
                  : protoStats.netSales}
              </strong>
              <small>
                {liveResumen
                  ? `Ticket prom. $ ${Math.round(liveResumen.ticket_promedio).toLocaleString('es-CO')}`
                  : protoStats.yesterdayCut}
              </small>
            </div>
            <div className="dk-stat-card">
              <span>Alertas de stock</span>
              <strong className="dk-stat-up">
                {liveResumen ? String(liveResumen.alertas_stock) : String(stockAlerts().length)}
              </strong>
            </div>
            <div className="dk-stat-card">
              <span>Cantidad de pedidos</span>
              <strong>
                {liveResumen ? `${liveResumen.pedidos} órdenes` : protoStats.ordersCount}
              </strong>
            </div>
          </div>

          <div className="dk-panel">
            <div className="dk-pill-row" style={{ marginBottom: 8 }}>
              <button
                type="button"
                className={`dk-pill${canalMetric === 'ventas' ? ' is-active-admin' : ''}`}
                onClick={() => setCanalMetric('ventas')}
              >
                Ventas
              </button>
              <button
                type="button"
                className={`dk-pill${canalMetric === 'utilidades' ? ' is-active-admin' : ''}`}
                onClick={() => setCanalMetric('utilidades')}
              >
                Utilidades brutas
              </button>
            </div>
            {(() => {
              const dayView = statsDayMetric(period, canalMetric);
              const maxV = Math.max(...dayView.rows.map((r) => r.value), 1);
              return (
                <>
                  <h2 style={{ marginTop: 0 }}>{dayView.title}</h2>
                  <p className="dk-hint">{dayView.note}</p>
                  <div className="dk-week-bars" aria-label={dayView.title}>
                    {dayView.rows.map((b) => (
                      <div key={b.day} className="dk-week-bars__col">
                        <div className="dk-week-bars__track">
                          <div
                            className="dk-week-bars__fill"
                            style={{
                              height: `${Math.round((100 * b.value) / maxV)}%`,
                              background: b.peak ? '#2457c5' : undefined,
                            }}
                          />
                        </div>
                        <span style={{ color: b.peak ? '#2457c5' : undefined }}>
                          {b.day.slice(0, 3)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="dk-lot-row" style={{ marginTop: 12 }}>
                    <span>Pico: {dayView.peakDay}</span>
                    <strong>
                      $ {Math.round(dayView.peakValue).toLocaleString('es-CO')}
                    </strong>
                  </div>
                  {dayView.rows.map((r) => (
                    <div key={r.day} className="dk-lot-row">
                      <span style={{ fontWeight: r.peak ? 700 : 500, color: r.peak ? '#2457c5' : undefined }}>
                        {r.day}
                      </span>
                      <strong style={{ color: r.peak ? '#2457c5' : undefined }}>
                        $ {Math.round(r.value).toLocaleString('es-CO')}
                      </strong>
                    </div>
                  ))}
                </>
              );
            })()}
          </div>
          {syncMsg ? <p className="dk-toast">{syncMsg}</p> : null}

          {cierre ? (
            <div className="dk-panel">
              <div className="dk-admin-head" style={{ marginTop: 0, marginBottom: 8 }}>
                <div>
                  <h2 style={{ margin: 0 }}>Cierre del día ({cierre.fecha})</h2>
                  <p className="dk-hint">
                    {cierre.nota} Origen: {cierre.origen === 'loyverse' ? 'Loyverse' : 'app'}.
                    {cierre.dia_cuadra === false ? ' Hay diferencias.' : ' El día cuadra.'}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="dk-btn dk-btn--ghost"
                    disabled={cierreBusy}
                    onClick={() => {
                      void (async () => {
                        setCierreBusy(true);
                        try {
                          const api = await import('@/shared/api/adminOpsApi');
                          const r = await api.abrirCierreDia(cierre.fecha);
                          setSyncMsg(r.mensaje);
                          setReloadKey((k) => k + 1);
                        } catch (e) {
                          setSyncMsg(friendlyApiError(e, MSG.noAbrioCierre));
                        } finally {
                          setCierreBusy(false);
                        }
                      })();
                    }}
                  >
                    Abrir cierre
                  </button>
                  <button
                    type="button"
                    className="dk-btn dk-btn--admin"
                    disabled={cierreBusy}
                    onClick={() => {
                      void (async () => {
                        setCierreBusy(true);
                        try {
                          const api = await import('@/shared/api/adminOpsApi');
                          const r = await api.cerrarCierreDia(cierre.fecha);
                          setSyncMsg(r.mensaje);
                          setCierre(r.resumen);
                          setReloadKey((k) => k + 1);
                        } catch (e) {
                          setSyncMsg(friendlyApiError(e, MSG.noCerroDia));
                        } finally {
                          setCierreBusy(false);
                        }
                      })();
                    }}
                  >
                    Cerrar día
                  </button>
                </div>
              </div>
              {cierre.sesion ? (
                <p className="dk-hint">
                  Sesión {cierre.sesion.abierto ? 'abierta' : 'cerrada'}
                  {cierre.sesion.duracion_minutos != null
                    ? ` - ${cierre.sesion.duracion_minutos} min`
                    : ''}
                  {cierre.sesion.abierto_en
                    ? ` - desde ${new Date(cierre.sesion.abierto_en).toLocaleTimeString('es-CO')}`
                    : ''}
                </p>
              ) : null}
              {cierre.vacio ? (
                <p className="dk-hint">
                  {cierre.mensaje || 'No se pudieron cargar las ventas de este día.'}
                </p>
              ) : null}
              <div className="dk-stat-grid dk-stat-grid--4" style={{ marginTop: 12 }}>
                <div className="dk-stat-card">
                  <span>Ventas hoy</span>
                  <strong>$ {Math.round(cierre.ventas_netas).toLocaleString('es-CO')}</strong>
                </div>
                <div className="dk-stat-card">
                  <span>Pedidos / und</span>
                  <strong>
                    {cierre.pedidos} / {Math.round(cierre.unidades)}
                  </strong>
                </div>
                <div className="dk-stat-card">
                  <span>Correcciones</span>
                  <strong>{cierre.correcciones.movimientos}</strong>
                  <small>
                    Cant. ajustada: {Math.round(cierre.correcciones.cantidad_ajustada)}
                  </small>
                </div>
                <div className="dk-stat-card">
                  <span>Movimientos inventario</span>
                  <strong>{cierre.movimientos_inventario?.cantidad ?? 0}</strong>
                  <small>
                    Und:{' '}
                    {(cierre.movimientos_inventario?.total_unidades ?? 0).toLocaleString('es-CO', {
                      maximumFractionDigits: 2,
                    })}
                  </small>
                </div>
              </div>

              {cierre.canales.length > 0 ? (
                <>
                  <h3 style={{ marginTop: 16 }}>Ventas por canal</h3>
                  {cierre.canales.map((c) => (
                    <div key={c.canal} className="dk-lot-row">
                      <span>{c.canal}</span>
                      <strong>
                        {c.pedidos} ped. - $ {Math.round(c.ventas).toLocaleString('es-CO')}
                      </strong>
                    </div>
                  ))}
                </>
              ) : null}

              {(cierre.entradas?.length ?? 0) > 0 ? (
                <>
                  <h3 style={{ marginTop: 16 }}>Entradas del día</h3>
                  {cierre.entradas!.map((i) => (
                    <div key={`e-${i.insumo}`} className="dk-lot-row">
                      <span>{i.insumo}</span>
                      <strong>
                        +{i.cantidad.toLocaleString('es-CO', { maximumFractionDigits: 3 })}{' '}
                        {i.unidad}
                      </strong>
                    </div>
                  ))}
                </>
              ) : null}

              {cierre.consumo_insumos.length > 0 ? (
                <>
                  <h3 style={{ marginTop: 16 }}>Consumo esperado (fichas)</h3>
                  {cierre.consumo_insumos.slice(0, 12).map((i) => (
                    <div key={i.insumo} className="dk-lot-row">
                      <span>{i.insumo}</span>
                      <strong>
                        {i.cantidad.toLocaleString('es-CO', { maximumFractionDigits: 3 })}{' '}
                        {i.unidad}
                      </strong>
                    </div>
                  ))}
                </>
              ) : null}

              {(cierre.diferencias?.length ?? 0) > 0 ? (
                <>
                  <h3 style={{ marginTop: 16 }}>Diferencias del día</h3>
                  <p className="dk-hint">Registrado − esperado. Si no es cero, el día no cuadra.</p>
                  {cierre.diferencias!.slice(0, 15).map((d) => (
                    <div key={`d-${d.insumo}`} className="dk-lot-row">
                      <span>
                        {d.insumo}
                        <small>
                          {' '} - esp. {d.esperado.toLocaleString('es-CO', { maximumFractionDigits: 3 })} - reg. {d.registrado.toLocaleString('es-CO', { maximumFractionDigits: 3 })}
                        </small>
                      </span>
                      <strong className={d.cuadra ? undefined : 'dk-warn-text'}>
                        {d.diferencia > 0 ? '+' : ''}
                        {d.diferencia.toLocaleString('es-CO', { maximumFractionDigits: 3 })}{' '}
                        {d.unidad}
                      </strong>
                    </div>
                  ))}
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'canal' ? (
        <div className="dk-stats-stack">
          <div className="dk-pill-row">
            <button
              type="button"
              className={`dk-pill${canalMetric === 'ventas' ? ' is-active-admin' : ''}`}
              onClick={() => setCanalMetric('ventas')}
            >
              Ventas
            </button>
            <button
              type="button"
              className={`dk-pill${canalMetric === 'utilidades' ? ' is-active-admin' : ''}`}
              onClick={() => setCanalMetric('utilidades')}
            >
              Utilidades brutas
            </button>
          </div>
          {canalComparar && canalComparar.length >= 2 ? (
            <div className="dk-panel">
              <h2 style={{ marginTop: 0 }}>Comparar canales</h2>
              <p className="dk-hint">
                {canalMetric === 'utilidades'
                  ? 'Participación por utilidad bruta (venta − costo ficha).'
                  : 'Participación por ventas cobradas.'}
              </p>
              <div
                style={{
                  display: 'flex',
                  height: 16,
                  borderRadius: 9999,
                  overflow: 'hidden',
                  background: '#e6e8ea',
                  marginTop: 12,
                }}
              >
                <div
                  style={{
                    width: `${canalMetric === 'utilidades' ? canalComparar[0].share_utilidad_pct : canalComparar[0].share_pct}%`,
                    background: '#2457c5',
                  }}
                />
                <div
                  style={{
                    flex: 1,
                    background: '#1e1e1f',
                  }}
                />
              </div>
              <div className="dk-lot-row" style={{ marginTop: 10 }}>
                <span>
                  {canalComparar[0].titulo}{' '}
                  {canalMetric === 'utilidades'
                    ? canalComparar[0].share_utilidad_pct
                    : canalComparar[0].share_pct}
                  %
                </span>
                <span>
                  {canalComparar[1].titulo}{' '}
                  {canalMetric === 'utilidades'
                    ? canalComparar[1].share_utilidad_pct
                    : canalComparar[1].share_pct}
                  %
                </span>
              </div>
              <div className="dk-lot-row">
                <span>Diferencia</span>
                <strong>
                  ${' '}
                  {Math.round(
                    Math.abs(
                      (canalMetric === 'utilidades'
                        ? canalComparar[0].utilidades
                        : canalComparar[0].ventas) -
                        (canalMetric === 'utilidades'
                          ? canalComparar[1].utilidades
                          : canalComparar[1].ventas),
                    ),
                  ).toLocaleString('es-CO')}
                </strong>
              </div>
            </div>
          ) : null}
          {liveCanal && liveCanal.length > 0 ? (
            <div className="dk-canal-grid">
              {liveCanal.map((c) => {
                const share =
                  canalMetric === 'utilidades'
                    ? c.share_utilidad_pct ?? c.share_pct
                    : c.share_pct;
                return (
                  <div key={c.canal} className="dk-panel dk-canal-card">
                    <p className="dk-eyebrow dk-eyebrow--admin">
                      {c.titulo || c.canal}
                    </p>
                    <h2>
                      {c.pedidos} pedidos - {share}%
                    </h2>
                    <div className="dk-canal-card__metrics">
                      <div className="dk-stat-card">
                        <span>Ventas</span>
                        <strong>
                          $ {Math.round(c.ventas).toLocaleString('es-CO')}
                        </strong>
                      </div>
                      <div className="dk-stat-card">
                        <span>Utilidad bruta</span>
                        <strong>
                          ${' '}
                          {Math.round(c.utilidades || 0).toLocaleString('es-CO')}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="dk-hint">{loaded ? emptyMsg : 'Cargando…'}</p>
          )}

          <div className="dk-panel">
            <h2>Plato × canal</h2>
            <p className="dk-hint">Unidades vendidas por plato y canal en el periodo.</p>
            {livePlatoCanal && livePlatoCanal.length > 0 ? (
              livePlatoCanal.slice(0, 40).map((f, i) => (
                <div key={`${f.plato}-${f.canal}-${i}`} className="dk-lot-row">
                  <span>
                    {f.plato} - {f.canal}
                  </span>
                  <strong>
                    {Math.round(f.unidades)} und - ${' '}
                    {Math.round(f.ventas).toLocaleString('es-CO')}
                  </strong>
                </div>
              ))
            ) : (
              <p className="dk-hint">{loaded ? emptyMsg : 'Cargando…'}</p>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'platos' ? (
        <div className="dk-stats-stack">
          <div className="dk-admin-head" style={{ marginTop: 0 }}>
            <div>
              <h2 style={{ margin: 0 }}>Top platos - margen</h2>
              <p className="dk-hint">
                Margen = (precio − costo ficha) / precio - ficha + 12% MO + 3% empaque
              </p>
            </div>
          </div>
          {liveMargen && liveMargen.some((p) => p.unidades > 0) ? (
            <div className="dk-plate-grid">
              {liveMargen
                .filter((p) => p.unidades > 0)
                .slice(0, 12)
                .map((p) => (
                  <div key={p.nombre} className="dk-plate-card">
                    <div>
                      <strong>{p.nombre}</strong>
                      <small>{p.unidades} und</small>
                      <div className="dk-lot-row">
                        <span>Ventas</span>
                        <strong>
                          $ {Math.round(p.precio * p.unidades).toLocaleString('es-CO')}
                        </strong>
                      </div>
                      {p.tiene_ficha ? (
                        <>
                          <div className="dk-lot-row">
                            <span>Utilidad</span>
                            <strong>
                              ${' '}
                              {Math.round(
                                (p.utilidad_unitaria || 0) * p.unidades,
                              ).toLocaleString('es-CO')}
                            </strong>
                          </div>
                          <div className="dk-lot-row">
                            <span>Margen</span>
                            <strong>{p.margen_pct}%</strong>
                          </div>
                        </>
                      ) : (
                        <p className="dk-hint">{p.mensaje}</p>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          ) : liveMargen ? (
            <p className="dk-hint">{emptyMsg}</p>
          ) : (
            <div className="dk-plate-grid">
              {STATS_PLATES.map((p) => (
                <div key={p.productId} className="dk-plate-card">
                  {p.image ? (
                    <img
                      src={p.image}
                      alt=""
                      width={56}
                      height={56}
                      style={{
                        width: 56,
                        height: 56,
                        objectFit: 'cover',
                        borderRadius: 10,
                        flexShrink: 0,
                      }}
                    />
                  ) : null}
                  <div>
                    <strong>{p.name}</strong>
                    <small>{p.units}</small>
                    <div className="dk-lot-row">
                      <span>Ventas</span>
                      <strong>{p.sales}</strong>
                    </div>
                    <div className="dk-lot-row">
                      <span>Utilidad</span>
                      <strong>{p.profit}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="dk-panel">
            <h2 style={{ marginTop: 0 }}>
              Insumos utilizados - {STATS_PERIOD_LABEL[period]}
            </h2>
            <p className="dk-hint">
              Consumo estimado por fichas (Loyverse + app) - misma carga que móvil.
            </p>
            <div className="dk-stat-card" style={{ marginBottom: 12 }}>
              <span>Costo total de insumos</span>
              <strong>
                {liveConsumo
                  ? `$ ${Math.round(liveConsumo.costo_total).toLocaleString('es-CO')}`
                  : loaded
                    ? '—'
                    : '…'}
              </strong>
            </div>
            {liveConsumo && liveConsumo.insumos.length > 0
              ? liveConsumo.insumos.slice(0, 10).map((row) => (
                  <div key={row.insumo} className="dk-lot-row">
                    <span>{row.insumo.replace(/\s*\([^)]*\)\s*$/, '')}</span>
                    <strong>
                      {row.cantidad.toLocaleString('es-CO', { maximumFractionDigits: 3 })}{' '}
                      {row.unidad}
                      {` - $ ${Math.round(row.costo || 0).toLocaleString('es-CO')}`}
                    </strong>
                  </div>
                ))
              : (
                  <p className="dk-hint">
                    {loaded ? emptyMsg : 'Cargando…'}
                  </p>
                )}
          </div>
        </div>
      ) : null}
    </>
  );
}

function AdminAuthPage({ navigate }: { navigate: NavFn }) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sync = () => {
      const auth = getAuthState().auth;
      if (canAccessStaffApp(auth)) navigate(postAuthStaffScreen(auth));
    };
    sync();
    return subscribeAuth(sync);
  }, [navigate]);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get('correo') || '').trim();
    const password = String(fd.get('pass') || '');
    setBusy(true);
    try {
      const session = await signIn(email, password);
      if (!acceptStaffSession(session)) {
        navigate('login');
        return;
      }
      showAuthToast('¡Bienvenido!', 'ok');
      navigate(postAuthStaffScreen(session));
    } catch (err) {
      showAuthToast(mapCognitoError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dk-center-stage dk-center-stage--admin-auth">
      <form className="dk-panel dk-panel--narrow dk-panel--admin-auth dk-form" onSubmit={onSubmit}>
        <div className="dk-auth-logo dk-auth-logo--admin">
          <Logo size={64} />
        </div>
        <p className="dk-eyebrow dk-eyebrow--admin">Administración</p>
        <h1>Iniciar sesión</h1>
        <p className="dk-hint">
          Personal del local: técnico (ambos paneles), administrador o cocinero.
        </p>
        <label>
          Correo
          <input type="email" required name="correo" autoComplete="username" />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            required
            name="pass"
            minLength={8}
            autoComplete="current-password"
          />
        </label>
        <button type="submit" className="dk-btn dk-btn--admin dk-btn--block" disabled={busy}>
          {busy ? 'Espera…' : 'Entrar al panel'}
        </button>
        <button
          type="button"
          className="dk-btn dk-btn--google dk-btn--block"
          style={{ marginTop: 10 }}
          disabled={busy}
          onClick={() => {
            void import('@/shared/auth/googleOAuth').then((m) =>
              m.startGoogleSignIn(),
            );
          }}
        >
          <ClientGoogleIcon size={18} />
          Continuar con Google
        </button>
      </form>
    </div>
  );
}

export function FichasPage({ navigate }: { navigate: NavFn }) {
  const [productos, setProductos] = useState<
    { id_producto: number; nombre: string; tipo: string; n_insumos: number; precio: number }[]
  >([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [receta, setReceta] = useState<{
    nombre: string;
    lineas: {
      id_insumo: number;
      nombre: string;
      unidad: string;
      cantidad_receta: number;
      modo_porcion: 'fijo' | 'a_ojo';
    }[];
    insumos_disponibles: { id_insumo: number; nombre: string; unidad: string }[];
  } | null>(null);
  const [rows, setRows] = useState<
    { id_insumo: number; cantidad_receta: number; modo_porcion: 'fijo' | 'a_ojo' }[]
  >([]);
  const [historial, setHistorial] = useState<
    {
      id_historial: number;
      insumo: string;
      unidad: string;
      cantidad_anterior: number | null;
      cantidad_nueva: number | null;
      modo_anterior: string | null;
      modo_nuevo: string | null;
      registrado_en: string | null;
    }[]
  >([]);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const api = await import('@/shared/api/adminOpsApi');
        const list = await api.fetchProductosFicha();
        setProductos(list);
      } catch (e) {
        setToast(friendlyApiError(e, MSG.noCargoPlatos));
      }
    })();
  }, []);

  const openProducto = async (id: number) => {
    setSelected(id);
    setBusy(true);
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const [r, h] = await Promise.all([
        api.fetchReceta(id),
        api.fetchRecetaHistorial(id),
      ]);
      setReceta({
        nombre: r.nombre,
        lineas: r.lineas,
        insumos_disponibles: r.insumos_disponibles,
      });
      setRows(
        r.lineas.map((l) => ({
          id_insumo: l.id_insumo,
          cantidad_receta: l.cantidad_receta,
          modo_porcion: l.modo_porcion || 'fijo',
        })),
      );
      setHistorial(h);
    } catch (e) {
      setToast(friendlyApiError(e, MSG.noCargoFicha));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (selected == null) return;
    const payload = rows.filter((x) => x.id_insumo && x.cantidad_receta > 0);
    if (rows.length > 0 && payload.length === 0) {
      setToast(MSG.faltaInsumoCantidad);
      return;
    }
    setBusy(true);
    try {
      const api = await import('@/shared/api/adminOpsApi');
      const r = await api.saveReceta(selected, payload);
      const h = await api.fetchRecetaHistorial(selected);
      setToast(`Ficha de «${r.nombre}» guardada (${r.lineas.length} insumos).`);
      setProductos((prev) =>
        prev.map((p) =>
          p.id_producto === selected ? { ...p, n_insumos: r.lineas.length } : p,
        ),
      );
      setReceta({
        nombre: r.nombre,
        lineas: r.lineas,
        insumos_disponibles: r.insumos_disponibles,
      });
      setRows(
        r.lineas.map((l) => ({
          id_insumo: l.id_insumo,
          cantidad_receta: l.cantidad_receta,
          modo_porcion: l.modo_porcion || 'fijo',
        })),
      );
      setHistorial(h);
    } catch (e) {
      setToast(friendlyApiError(e, MSG.noGuardo));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="dk-admin-head">
        <div>
          <h1 className="dk-admin-title">
            <span className="dk-admin-title__icon" aria-hidden>
              <AdminRecipeIcon size={20} />
            </span>
            Fichas técnicas
          </h1>
          <p className="dk-hint">
            Define el gramaje de cada plato. Cada cambio queda registrado con fecha y responsable.
          </p>
        </div>
      </div>
      {toast ? <p className="dk-toast">{toast}</p> : null}
      <div className="dk-split">
        <div className="dk-panel">
          <h2 style={{ marginTop: 0 }}>Platos / combos</h2>
          {productos.map((p) => (
            <button
              key={p.id_producto}
              type="button"
              className="dk-lot-row"
              style={{
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
                background: selected === p.id_producto ? 'rgba(0,0,0,0.06)' : undefined,
              }}
              onClick={() => void openProducto(p.id_producto)}
            >
              <span>
                {p.nombre}
                <small>
                  {' '} - {p.tipo} - {p.n_insumos} insumos
                </small>
              </span>
              <strong>$ {Math.round(p.precio).toLocaleString('es-CO')}</strong>
            </button>
          ))}
          {productos.length === 0 ? (
            <div className="dk-empty-card" style={{ marginTop: 8 }}>
              <h3>Aún no hay fichas</h3>
              <p>Cuando el menú esté cargado, elige un plato aquí para armar su receta.</p>
              <button type="button" className="dk-btn dk-btn--admin" onClick={() => navigate('inventario')}>
                Ir a inventario
              </button>
            </div>
          ) : null}
        </div>
        <div className="dk-panel dk-form dk-form--wide" style={{ maxWidth: 'none' }}>
          {!receta ? (
            productos.length > 0 ? (
              <div className="dk-empty-card">
                <h3>Elige un plato</h3>
                <p>Selecciona un ítem de la lista para ver o editar su ficha técnica.</p>
              </div>
            ) : (
              <p className="dk-hint">Sin platos disponibles todavía.</p>
            )
          ) : (
            <>
              <h2 style={{ marginTop: 0 }}>{receta.nombre}</h2>
              {rows.map((row, idx) => {
                const meta = receta.insumos_disponibles.find((i) => i.id_insumo === row.id_insumo);
                return (
                  <div
                    key={`${row.id_insumo}-${idx}`}
                    className="dk-lot-row"
                    style={{ gap: 8, flexWrap: 'wrap' }}
                  >
                    <select
                      value={row.id_insumo}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, id_insumo: id } : r)),
                        );
                      }}
                      style={{ flex: 1, minWidth: 140 }}
                    >
                      {receta.insumos_disponibles.map((i) => (
                        <option key={i.id_insumo} value={i.id_insumo}>
                          {i.nombre} ({i.unidad})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={row.cantidad_receta}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, cantidad_receta: v } : r,
                          ),
                        );
                      }}
                      style={{ width: 90 }}
                    />
                    <span>{meta?.unidad || ''}</span>
                    <select
                      value={row.modo_porcion}
                      onChange={(e) => {
                        const modo = e.target.value as 'fijo' | 'a_ojo';
                        setRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, modo_porcion: modo } : r)),
                        );
                      }}
                      style={{ width: 120 }}
                      title="Tipo de porción"
                    >
                      <option value="fijo">Gramaje fijo</option>
                      <option value="a_ojo">Porción a ojo</option>
                    </select>
                    <button
                      type="button"
                      className="dk-btn-remove"
                      onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Quitar
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                className="dk-btn dk-btn--ghost"
                onClick={() => {
                  const first = receta.insumos_disponibles[0];
                  if (!first) return;
                  setRows((prev) => [
                    ...prev,
                    {
                      id_insumo: first.id_insumo,
                      cantidad_receta: 0.1,
                      modo_porcion: 'fijo',
                    },
                  ]);
                }}
              >
                Agregar insumo
              </button>
              <div className="dk-page-hero__actions" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="dk-btn dk-btn--admin"
                  disabled={busy}
                  onClick={() => void save()}
                >
                  {busy ? 'Guardando…' : 'Guardar ficha'}
                </button>
                <button
                  type="button"
                  className="dk-btn dk-btn--ghost"
                  onClick={() => navigate('inventario')}
                >
                  Ir a inventario
                </button>
              </div>

              <div style={{ marginTop: 24 }}>
                <h3 style={{ margin: '0 0 8px' }}>Historial de gramaje</h3>
                {historial.length === 0 ? (
                  <p className="dk-hint">Aún no hay cambios registrados para este plato.</p>
                ) : (
                  historial.slice(0, 20).map((h) => (
                    <div key={h.id_historial} className="dk-lot-row">
                      <span>
                        {h.insumo}: {h.cantidad_anterior ?? '—'} → {h.cantidad_nueva ?? '—'}{' '}
                        {h.unidad}
                        {h.modo_anterior !== h.modo_nuevo
                          ? ` - ${h.modo_anterior ?? '—'} → ${h.modo_nuevo ?? '—'}`
                          : ''}
                      </span>
                      <strong>
                        {h.registrado_en
                          ? new Date(h.registrado_en).toLocaleString('es-CO')
                          : ''}
                      </strong>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function AdminBody({ screenId, navigate }: Props) {
  // Sin «Crear cuenta» en admin (seguridad): siempre el login del panel.
  if (screenId === 'login' || screenId === 'registro') {
    return <AdminAuthPage navigate={navigate} />;
  }
  if (screenId === 'fichas-tecnicas') return <FichasPage navigate={navigate} />;
  if (screenId === 'conteo-semana') return <ConteoPage navigate={navigate} />;
  if (screenId === 'atencion-pqrs') return <AtencionPqrsPage />;
  if (screenId === 'inventario') return <InventarioPage navigate={navigate} />;
  if (screenId === 'detalle-carne') return <DetallePage navigate={navigate} />;
  if (screenId === 'agregar-existente' || screenId === 'agregar-nuevo') {
    return <AgregarPage screenId={screenId} navigate={navigate} />;
  }
  if (
    screenId.startsWith('historial') ||
    screenId.includes('movimiento') ||
    screenId.includes('ajuste') ||
    screenId.includes('eliminacion') ||
    screenId.includes('registro') ||
    screenId.startsWith('editar-pedido') ||
    screenId.startsWith('confirmar-pedido') ||
    screenId.startsWith('pedido-')
  ) {
    if (screenId === 'editar-movimiento' || screenId === 'ajuste-mov-184') {
      return <EditMovimientoPage navigate={navigate} />;
    }
    if (screenId === 'editar-pedido' || screenId === 'ajuste-ped-1048' || screenId === 'pedido-anadir') {
      return <EditPedidoPage navigate={navigate} />;
    }
    if (
      screenId === 'confirmar-correccion' ||
      (screenId.includes('confirm') && screenId.includes('mov'))
    ) {
      return <ConfirmPage navigate={navigate} kind="movimiento" />;
    }
    if (
      screenId === 'confirmar-pedido' ||
      (screenId.includes('confirm') && screenId.includes('ped'))
    ) {
      return <ConfirmPage navigate={navigate} kind="pedido" />;
    }
    if (screenId.includes('confirm') || screenId.includes('eliminacion') || screenId.includes('registro')) {
      return <ConfirmPage navigate={navigate} kind="movimiento" />;
    }
    return <HistorialPage screenId={screenId} navigate={navigate} />;
  }
  if (
    screenId === 'numeros-negocio' ||
    screenId === 'ventas-canal' ||
    screenId === 'platos-insumos'
  ) {
    return <StatsPage screenId={screenId} navigate={navigate} />;
  }
  if (screenId === 'no-implementada') {
    return (
      <div className="dk-empty-card">
        <h3>Función no implementada</h3>
        <p>Esta pantalla del admin aún no está en el prototipo desktop.</p>
        <button type="button" className="dk-btn dk-btn--admin" onClick={() => navigate('inventario')}>
          Volver a inventario
        </button>
      </div>
    );
  }
  return <InventarioPage navigate={navigate} />;
}

/** UI desktop del panel admin / cocina — layout web completo. */
export function DesktopAdminApp({ screenId, navigate }: Props) {
  const isAuthScreen = screenId === 'login' || screenId === 'registro';
  const [authReady, setAuthReady] = useState(() => getAuthState().ready);
  const [authed, setAuthed] = useState(() => canAccessStaffApp(getAuthState().auth));

  useEffect(
    () =>
      subscribeAuth(() => {
        const s = getAuthState();
        setAuthReady(s.ready);
        if (s.auth && !canAccessStaffApp(s.auth)) {
          logout({ clearHostedUi: false, afterHash: '#/login' });
          setAuthed(false);
          return;
        }
        setAuthed(canAccessStaffApp(s.auth));
      }),
    [],
  );

  // Failsafe: no quedarse eterno en «Cargando sesión…» si bootstrap no emite
  useEffect(() => {
    if (authReady) return;
    const t = window.setTimeout(() => {
      markAuthReady();
      const s = getAuthState();
      setAuthReady(true);
      setAuthed(canAccessStaffApp(s.auth));
    }, 2000);
    return () => window.clearTimeout(t);
  }, [authReady]);

  useEffect(() => {
    if (!authReady) return;
    if (!authed && !isAuthScreen) navigate('login');
  }, [authReady, authed, isAuthScreen, navigate]);

  /** Cocineros no entran al panel admin; técnicos/admins no se fuerzan fuera de cocina. */
  useEffect(() => {
    if (!authReady || !authed || isAuthScreen) return;
    const auth = getAuthState().auth;
    const role = getStaffRole(auth);
    const onCocina = screenId === 'cocina';
    if (role === 'cocinero' && !onCocina) {
      navigate('cocina');
      return;
    }
    if (role === 'administrador' && onCocina) {
      // admin puede ver cocina (plan); no redirigir
    }
    if (onCocina && !canAccessCocinaPanel(auth)) {
      navigate('inventario');
      return;
    }
    if (!onCocina && !canAccessAdminPanel(auth) && canAccessCocinaPanel(auth)) {
      navigate('cocina');
    }
  }, [authReady, authed, isAuthScreen, screenId, navigate]);

  /** Pull Loyverse → Neon al navegar secciones clave del panel admin. */
  useEffect(() => {
    if (!authed || isAuthScreen || screenId === 'cocina') return;
    if (!canAccessAdminPanel(getAuthState().auth)) return;
    void (async () => {
      const {
        shouldPullLoyverseOnScreen,
        pullMenuFromLoyverseThrottled,
      } = await import('@/shared/api/adminMenuApi');
      if (!shouldPullLoyverseOnScreen(screenId)) return;
      try {
        await pullMenuFromLoyverseThrottled(false);
      } catch {
        /* silencioso: el botón manual sigue disponible */
      }
    })();
  }, [screenId, authed, isAuthScreen]);

  if (!authReady) {
    return (
      <div className="dk dk--admin dk--admin-auth">
        <main className="dk-main dk-main--auth">
          <p className="dk-hint">Cargando sesión…</p>
        </main>
      </div>
    );
  }

  if (isAuthScreen || !authed) {
    return (
      <div className="dk dk--admin dk--admin-auth">
        <main className="dk-main dk-main--auth">
          <AdminAuthPage navigate={navigate} />
        </main>
      </div>
    );
  }

  if (screenId === 'cocina') {
    return (
      <CocinaPanel
        navigate={navigate}
        onLogout={() => {
          logout({ clearHostedUi: true, afterHash: '#/login' });
        }}
      />
    );
  }

  return (
    <div className="dk dk--admin">
      <AdminTop screenId={screenId} navigate={navigate} />
      <main className="dk-main">
        <AdminBody screenId={screenId} navigate={navigate} />
      </main>
      <footer className="dk-footer dk-footer--admin">
        <span className="dk-footer__brand">
          <Logo size={28} />
          <span>Whopper King - Panel</span>
        </span>
        <div className="dk-footer__actions">
          <button
            type="button"
            className="dk-footer__link"
            onClick={() => {
              logout({ clearHostedUi: true, afterHash: '#/login' });
            }}
          >
            <AdminLogoutIcon size={16} />
            Cerrar sesión
          </button>
        </div>
      </footer>
    </div>
  );
}

export default DesktopAdminApp;
