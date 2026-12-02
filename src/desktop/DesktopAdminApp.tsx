import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
import { getAuthState, logout, setAuth, subscribeAuth } from '@/shared/auth/session';
import { showAuthToast } from '@/shared/auth/uiToast';
import { openAppGuide } from '@/shared/guide/guideContent';
import { MSG, errorMsg } from '@/shared/ui/userMessages';
import { ClientHelpIcon } from '@/shared/components/ui/ClientUiIcons';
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
  setSelectedMovement,
  setSelectedOrder,
  setSelectedStock,
  STATS_PERIOD_LABEL,
  STOCK,
  stockAlerts,
  statusLabel,
  type StatsPeriod,
  type StockStatus,
} from './adminCatalog';
import { RESTAURANT_LOGO, RESTAURANT_LOGO_LOCAL } from './catalog';
import type { CierreDia } from '@/shared/api/adminOpsApi';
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
  return (
    <header className="dk-top dk-top--admin">
      <button type="button" className="dk-brand" onClick={() => navigate('inventario')}>
        <Logo size={34} />
        <span className="dk-brand__text">
          <span className="dk-brand__name dk-brand__name--admin">Whopper King</span>
          <span className="dk-brand__tag">
            Panel - Admin{role === 'tecnico' ? ' · técnico' : ''}
          </span>
        </span>
      </button>
      <nav className="dk-nav" aria-label="Admin">
        {showCocinaSwitch ? (
          <button
            type="button"
            className="dk-btn dk-btn--ghost dk-btn--admin-switch"
            onClick={() => {
              setStoredStaffPanel('cocina');
              navigate('cocina');
            }}
          >
            Ir a cocina
          </button>
        ) : null}
        <button
          type="button"
          className={`dk-nav__btn${active === 'inventario' ? ' is-active' : ''}`}
          data-guide="admin-inventario"
          onClick={() => navigate('inventario')}
        >
          Inventario
        </button>
        <button
          type="button"
          className={`dk-nav__btn${active === 'historial' ? ' is-active' : ''}`}
          data-guide="admin-pedidos"
          onClick={() => navigate('historial-movimientos')}
        >
          Historial
        </button>
        <button
          type="button"
          className={`dk-nav__btn${screenId === 'fichas-tecnicas' ? ' is-active' : ''}`}
          data-guide="admin-fichas"
          onClick={() => navigate('fichas-tecnicas')}
        >
          Fichas
        </button>
        <button
          type="button"
          className={`dk-nav__btn${screenId === 'conteo-semana' ? ' is-active' : ''}`}
          onClick={() => navigate('conteo-semana')}
        >
          Conteo
        </button>
        <button
          type="button"
          className={`dk-nav__btn${active === 'estadisticas' ? ' is-active' : ''}`}
          data-guide="admin-stats"
          onClick={() => navigate('numeros-negocio')}
        >
          Estadísticas
        </button>
        <button
          type="button"
          className={`dk-nav__btn${screenId === 'atencion-pqrs' ? ' is-active' : ''}`}
          data-guide="admin-pqrs"
          onClick={() => navigate('atencion-pqrs')}
        >
          Atención
        </button>
        <button
          type="button"
          className="dk-nav__btn dk-nav__guide"
          data-proto-action="guia"
          aria-label="Guía del panel"
          onClick={() => openAppGuide('admin')}
        >
          <ClientHelpIcon size={18} color="#29241f" />
          Guía
        </button>
        <button
          type="button"
          className="dk-btn dk-btn--ghost dk-btn--admin-switch"
          onClick={() => {
            void (async () => {
              try {
                const { pullMenuFromLoyverse } = await import(
                  '@/shared/api/adminMenuApi'
                );
                const { showAuthToast } = await import('@/shared/auth/uiToast');
                const r = await pullMenuFromLoyverse();
                showAuthToast(
                  `Desde Loyverse: ${r.upserted ?? 0}/${r.items_remote ?? 0} ítems`,
                  'ok',
                );
              } catch (e) {
                const { showAuthToast } = await import('@/shared/auth/uiToast');
                showAuthToast(
                  e instanceof Error ? e.message : 'Error al traer de Loyverse',
                );
              }
            })();
          }}
        >
          Traer desde Loyverse
        </button>
        <button
          type="button"
          className="dk-btn dk-btn--ghost dk-btn--admin-switch"
          onClick={() => {
            void (async () => {
              try {
                const { pushMenuToLoyverse } = await import(
                  '@/shared/api/adminMenuApi'
                );
                const { showAuthToast } = await import('@/shared/auth/uiToast');
                const r = await pushMenuToLoyverse();
                showAuthToast(
                  `Loyverse: ${r.pushed}/${r.total} ítems publicados`,
                  'ok',
                );
              } catch (e) {
                const { showAuthToast } = await import('@/shared/auth/uiToast');
                showAuthToast(
                  e instanceof Error ? e.message : 'Error al publicar en Loyverse',
                );
              }
            })();
          }}
        >
          Publicar menú → Loyverse
        </button>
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
      <p className="dk-eyebrow dk-eyebrow--admin">Menú → caja</p>
      <h2 style={{ marginTop: 4 }}>Nuevo ítem de menú</h2>
      <p className="dk-hint">
        Se guarda en el sistema y se publica al instante en la caja (Loyverse).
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
        {busy ? 'Publicando…' : 'Crear y publicar en Loyverse'}
      </button>
    </form>
  );
}

function AtencionPqrsPage() {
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
  const [busyId, setBusyId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Record<number, string>>({});

  const reload = async () => {
    const api = await import('@/shared/api/pqrsApi');
    const r = await api.fetchAdminPqrs({
      solo_abiertas: true,
      solo_venccidas: soloVencidas,
    });
    setResumen(r.resumen);
    setItems(r.items);
  };

  useEffect(() => {
    void reload().catch((e) =>
      setToast(e instanceof Error ? e.message : 'No se pudieron cargar las PQRS'),
    );
  }, [soloVencidas]);

  const responder = async (id: number) => {
    const texto = (draft[id] || '').trim();
    if (texto.length < 3) {
      setToast('Escribe una respuesta de al menos 3 caracteres.');
      return;
    }
    setBusyId(id);
    try {
      const api = await import('@/shared/api/pqrsApi');
      const r = await api.responderPqrsAdmin(id, { respuesta: texto });
      setToast(r.mensaje);
      await reload();
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'No se pudo responder.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="dk-admin-head">
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Atención al cliente</p>
          <h1>Atención PQRS</h1>
          <p className="dk-hint">
            Plazo de respuesta: {resumen?.sla_dias_habiles ?? 15} días hábiles. Alertas de
            vencidas y por vencer.
          </p>
        </div>
        <div className="dk-admin-head__actions">
          <button
            type="button"
            className={`dk-pill${soloVencidas ? ' is-active-admin' : ''}`}
            onClick={() => setSoloVencidas((v) => !v)}
          >
            {soloVencidas ? 'Solo vencidas' : 'Abiertas'}
          </button>
        </div>
      </div>
      {toast ? <p className="dk-toast">{toast}</p> : null}
      {resumen ? (
        <div className="dk-stat-grid" style={{ marginBottom: 16 }}>
          <div className="dk-stat-card">
            <span>Abiertas</span>
            <strong>{resumen.abiertas}</strong>
          </div>
          <div className="dk-stat-card dk-stat-card--accent">
            <span>Vencidas</span>
            <strong>{resumen.vencidas}</strong>
          </div>
          <div className="dk-stat-card">
            <span>Por vencer (3 d)</span>
            <strong>{resumen.por_vencer_3d}</strong>
          </div>
        </div>
      ) : null}
      <div className="dk-stats-stack">
        {items.length === 0 ? (
          <p className="dk-hint">No hay PQRS en este filtro.</p>
        ) : (
          items.map((p) => (
            <div key={p.id_pqrs} className="dk-panel">
              <div className="dk-lot-row">
                <strong>{p.num_radicado}</strong>
                <span className="dk-badge-admin">
                  {p.vencida ? 'Vencida' : p.estado || 'abierta'}
                </span>
              </div>
              <p className="dk-hint" style={{ margin: '6px 0' }}>
                {p.tipo} · {p.cliente_nombre} · límite{' '}
                {p.fecha_limite
                  ? new Date(p.fecha_limite).toLocaleDateString('es-CO')
                  : '—'}
                {typeof p.dias_restantes === 'number'
                  ? ` (${p.dias_restantes} d)`
                  : ''}
              </p>
              <p style={{ margin: '0 0 10px', whiteSpace: 'pre-wrap' }}>{p.descripcion}</p>
              <label>
                Respuesta
                <textarea
                  rows={3}
                  value={draft[p.id_pqrs] || ''}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, [p.id_pqrs]: e.target.value }))
                  }
                  placeholder="Respuesta al titular…"
                />
              </label>
              <button
                type="button"
                className="dk-btn dk-btn--admin"
                style={{ marginTop: 8 }}
                disabled={busyId === p.id_pqrs}
                onClick={() => void responder(p.id_pqrs)}
              >
                {busyId === p.id_pqrs ? 'Guardando…' : 'Cerrar con respuesta'}
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );
}

function InventarioPage({ navigate }: { navigate: NavFn }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'todos' | 'alerta'>('todos');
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
        setLiveErr(e instanceof Error ? e.message : 'Sin API');
        setLive(null);
      });
  }, []);

  const protoAlerts = useMemo(() => stockAlerts(), []);
  const liveAlerts = useMemo(
    () => (live ? live.filter((i) => i.en_alerta) : []),
    [live],
  );

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (live) {
      return live.filter((item) => {
        if (filter === 'alerta' && !item.en_alerta) return false;
        if (!needle) return true;
        return item.nombre.toLowerCase().includes(needle);
      });
    }
    return STOCK.filter((item) => {
      if (filter === 'alerta' && item.status === 'ok') return false;
      if (!needle) return true;
      return (
        item.name.toLowerCase().includes(needle) || item.code.toLowerCase().includes(needle)
      );
    });
  }, [q, filter, live]);

  const alertCount = live ? liveAlerts.length : protoAlerts.length;

  return (
    <>
      <MenuLoyversePanel />
      <div className="dk-admin-head">
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Stock</p>
          <h1>Inventario</h1>
          <p className="dk-hint">
            {live
              ? 'Stock actual del local.'
              : liveErr
                ? `No se pudo cargar el stock (${liveErr}).`
                : 'Cargando insumos…'}
          </p>
        </div>
        <div className="dk-admin-head__actions">
          <button
            type="button"
            className="dk-btn dk-btn--admin"
            data-guide="admin-entrada"
            onClick={() => navigate('agregar-existente')}
          >
            Agregar al inventario
          </button>
          <button type="button" className="dk-btn dk-btn--ghost" onClick={() => navigate('conteo-semana')}>
            Conteo semanal
          </button>
          <button type="button" className="dk-btn dk-btn--ghost" onClick={() => navigate('agregar-nuevo')}>
            Nuevo producto
          </button>
        </div>
      </div>

      {lotesVencer.length > 0 ? (
        <div className="dk-panel" style={{ marginBottom: 16 }} data-guide="lotes-vencer">
          <p className="dk-eyebrow dk-eyebrow--admin">Perecederos</p>
          <h2 style={{ margin: '4px 0 8px' }}>
            {lotesVencer.length} lote{lotesVencer.length === 1 ? '' : 's'} por vencer (14 días)
          </h2>
          <p className="dk-hint" style={{ marginBottom: 12 }}>
            Trazabilidad por fecha de ingreso y vencimiento (PEPS usa primero lo más viejo).
          </p>
          <ul className="dk-hint" style={{ margin: 0, paddingLeft: 18 }}>
            {lotesVencer.slice(0, 8).map((l) => (
              <li key={l.id_lote} style={{ marginBottom: 6 }}>
                <strong>{l.insumo}</strong>
                {' · '}
                lote {l.num_lote || l.id_lote}
                {' · ingreso '}
                {l.fecha || '—'}
                {' · vence '}
                {l.vencimiento || '—'}
                {l.alerta_vencimiento === 'vencido' ? ' (vencido)' : ''}
                {' · '}
                {l.cantidad_restante} {l.unidad} · {l.proveedor}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {alertCount > 0 ? (
        <div className="dk-panel" style={{ marginBottom: 16 }}>
          <p className="dk-eyebrow dk-eyebrow--admin">Alertas automáticas</p>
          <h2 style={{ margin: '4px 0 8px' }}>
            {alertCount} insumo{alertCount === 1 ? '' : 's'} en o bajo el mínimo
          </h2>
          <p className="dk-hint" style={{ marginBottom: 12 }}>
            Aviso de reposición en el panel (ADR: sin WhatsApp/SMS este semestre).
          </p>
          <ul className="dk-hint" style={{ margin: 0, paddingLeft: 18 }}>
            {live
              ? liveAlerts.map((a) => (
                  <li key={a.id_insumo} style={{ marginBottom: 6 }}>
                    <strong>{a.nombre}</strong>
                    {' - '}
                    {a.estado} - {a.cantidad_actual} {a.unidad} (mín. {a.stock_minimo})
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
          <button
            type="button"
            className="dk-btn dk-btn--ghost"
            style={{ marginTop: 12 }}
            onClick={() => setFilter('alerta')}
          >
            Ver solo alertas
          </button>
        </div>
      ) : (
        <div className="dk-banner-admin">Sin insumos bajo el mínimo ahora.</div>
      )}

      <div className="dk-toolbar">
        <input
          className="dk-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar producto o código"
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
            En alerta ({alertCount})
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
                  >
                    <td>
                      <strong>{item.nombre}</strong>
                      <small>#{item.id_insumo}</small>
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
                      <small>{item.code}</small>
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
  const item = getSelectedStock();
  const [tab, setTab] = useState<'lotes' | 'movimientos'>('lotes');
  const itemMoves = MOVEMENTS.filter((m) => m.product === item.name);

  return (
    <>
      <button type="button" className="dk-link" onClick={() => navigate('inventario')}>
        ← Inventario
      </button>
      <div className="dk-admin-head" style={{ marginTop: 12 }}>
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">{item.code}</p>
          <h1>{item.name}</h1>
          <p className="dk-hint">Detalle del insumo - umbral mínimo {item.min}</p>
        </div>
        <span className={statusClass(item.status)}>{statusLabel(item.status)}</span>
      </div>

      <div className="dk-split">
        <div className="dk-panel">
          <div className="dk-detail-stock">
            <div className="dk-detail-stock__top">
              <strong>Stock disponible</strong>
              <span className={statusClass(item.status)}>{statusLabel(item.status)}</span>
            </div>
            <p className="dk-detail-stock__value">
              {item.stockValue} <span>{item.unit}</span>
            </p>
            {item.gapToMin ? <p className="dk-detail-stock__gap">{item.gapToMin}</p> : null}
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
              <input readOnly value={item.minValue} />
            </label>
            <label>
              Unidad *
              <input readOnly value={item.unitLabel} />
            </label>
          </div>

          <button type="button" className="dk-btn dk-btn--admin dk-btn--block">
            Guardar alerta
          </button>
          <p className="dk-hint" style={{ marginTop: 12 }}>
            Se guardará con tu usuario: {item.savedBy}. Último cambio: {item.lastChange}.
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
              {(itemMoves.length ? itemMoves : MOVEMENTS.slice(0, 3)).map((m) => (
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
              ))}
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
        if (!idInsumo && ins[0]) setIdInsumo(String(ins[0].id_insumo));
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

    setBusy(true);
    try {
      const api = await import('@/shared/api/adminOpsApi');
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
          };
      if (isNuevo && !body.nombre_insumo) {
        setErr(errorMsg('Falta el nombre del insumo', 'Escríbalo e intente de nuevo'));
        setBusy(false);
        return;
      }
      const r = await api.registrarEntradaLote(body);
      setMsg(r.mensaje);
      setTimeout(() => navigate('inventario'), 900);
    } catch (ex) {
      const m = ex instanceof Error ? ex.message : '';
      setErr(
        m.includes('cantidad') || m.includes('fecha') || m.includes('precio')
          ? MSG.faltaCantidadFechaPrecio
          : errorMsg('No se pudo registrar la entrada', 'Revise la conexión e intente de nuevo'),
      );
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
          <p className="dk-eyebrow dk-eyebrow--admin">Inventario · PEPS</p>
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
        {isNuevo ? (
          <>
            <label>
              Nombre *
              <input required name="nombre" placeholder="Ej. Lechuga" />
            </label>
            <div className="dk-detail-fields" style={{ margin: 0 }}>
              <label>
                Unidad *
                <select name="unidad" defaultValue="kg">
                  <option value="kg">Kilogramos (kg)</option>
                  <option value="g">Gramos (g)</option>
                  <option value="L">Litros (L)</option>
                  <option value="ml">Mililitros (ml)</option>
                  <option value="und">Unidades (und)</option>
                </select>
              </label>
              <label>
                Stock mínimo
                <input name="min" type="number" step="0.1" min="0" defaultValue={0} />
              </label>
            </div>
          </>
        ) : (
          <>
            <label>
              Insumo *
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
                      {i.nombre} ({i.unidad}) · stock {i.cantidad_actual}
                    </option>
                  ))
                )}
              </select>
            </label>
            {selected ? (
              <div className="dk-stock-summary">
                <strong>
                  Stock en {selected.unidad} · Mínimo: {selected.stock_minimo}
                  {'. '}Puede ingresar g/ml y se convierte a la unidad del insumo.
                </strong>
                <span>Stock actual: {selected.cantidad_actual}</span>
              </div>
            ) : null}
            {lotesPreview.length > 0 ? (
              <div className="dk-hint" style={{ marginBottom: 8 }}>
                Lotes al frente (PEPS · más viejo primero):{' '}
                {lotesPreview
                  .map(
                    (l) =>
                      `${l.fecha || '?'} · ${l.cantidad_restante} rest. · ${l.ubicacion || '—'}`,
                  )
                  .join(' · ')}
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
          {!isNuevo ? (
            <label>
              Unidad de lo medido *
              <select
                name="unidad"
                key={selected?.unidad || 'kg'}
                defaultValue={selected?.unidad || 'kg'}
              >
                <option value="kg">kg</option>
                <option value="g">g</option>
                <option value="L">L</option>
                <option value="ml">ml</option>
                <option value="und">und</option>
              </select>
            </label>
          ) : null}
          <label>
            Precio de esta compra *
            <input required name="precio" type="number" step="0.01" min="0" placeholder="COP" />
          </label>
        </div>

        <div className="dk-detail-fields" style={{ margin: 0 }}>
          <label>
            Fecha de recepción *
            <input required name="fecha" type="date" defaultValue={todayIso} />
          </label>
          <label>
            Vencimiento
            <input name="vencimiento" type="date" />
          </label>
        </div>

        <div className="dk-detail-fields" style={{ margin: 0 }}>
          <label>
            Lugar *
            <select name="ubicacion" defaultValue="bodega" required>
              <option value="cuarto_frio">Cuarto frío (carnes)</option>
              <option value="nevera">Nevera (refrigerados)</option>
              <option value="bodega">Bodega (secos)</option>
            </select>
          </label>
          <label>
            Calidad *
            <select name="calidad" defaultValue="ok" required>
              <option value="ok">Ok</option>
              <option value="regular">Regular</option>
              <option value="rechazado">Rechazado (no suma stock)</option>
            </select>
          </label>
        </div>

        <label>
          Nº de lote
          <input name="lote" placeholder="Opcional" />
        </label>

        <label>
          Proveedor *
          <input
            name="proveedor"
            required
            list="wk-proveedores"
            placeholder="Nombre del proveedor"
          />
          <datalist id="wk-proveedores">
            {proveedores.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </label>

        <div className="dk-register-card">
          <div>
            <span>Registra</span>
            <strong>{auth?.email || 'Personal'}</strong>
          </div>
          <div>
            <span>Fecha</span>
            <strong>{todayIso}</strong>
          </div>
        </div>

        {err ? (
          <p className="dk-toast" style={{ color: '#b42318' }}>
            {err}
          </p>
        ) : null}
        {msg ? <p className="dk-toast">{msg}</p> : null}

        <div className="dk-page-hero__actions" style={{ marginTop: 4 }}>
          <button type="submit" className="dk-btn dk-btn--admin" disabled={busy}>
            Guardar entrada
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
      setToast(e instanceof Error ? e.message : MSG.noConfirmar);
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
      setToast(e instanceof Error ? e.message : 'No se pudo anular el pedido.');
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
      setToast(e instanceof Error ? e.message : 'No se pudo revertir.');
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
          <p className="dk-eyebrow dk-eyebrow--admin">Registros</p>
          <h1>Historial</h1>
          <p className="dk-hint">
            Movimientos auditados (fecha/hora/quién). Pedidos: confirmar, corregir o anular
            (revierte stock).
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
                        {m.item_name ? <small> · {m.item_name}</small> : null}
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
                          <button
                            type="button"
                            className="dk-btn dk-btn--ghost"
                            disabled={busyId === m.id_movimiento}
                            onClick={() => void revertirMov(m.id_movimiento)}
                          >
                            Revertir
                          </button>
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
            <p className="dk-hint">
              Sin datos vivos (¿sesión admin?). Se muestran ejemplos locales.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="dk-table-wrap">
          {toast ? <p className="dk-toast">{toast}</p> : null}
          {correcciones.length > 0 ? (
            <div className="dk-panel" style={{ marginBottom: 16 }}>
              <h2 style={{ marginTop: 0 }}>Correcciones HU-010</h2>
              {correcciones.slice(0, 5).map((c) => (
                <div key={c.id} className="dk-lot-row">
                  <span>
                    {c.numero_pedido} - {c.plato}
                    {c.nota ? ` — ${c.nota}` : ''}
                  </span>
                  <strong>{new Date(c.creado_en).toLocaleString('es-CO')}</strong>
                </div>
              ))}
            </div>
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
                        <strong>{o.numero_pedido}</strong>
                        <small>
                          {o.cliente_nombre} - {o.estado} -{' '}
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

      <div className="dk-split">
        <div className="dk-panel">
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
          style={{ maxWidth: 'none' }}
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            navigate('confirmar-correccion');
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
            <input required name="motivo" defaultValue="Porque sí." />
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
      </div>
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
        setNota(`Corrección ${d.numero_pedido}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : MSG.noCargoPedido);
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
            <strong>#{meta.numero_pedido}</strong>
            <span className="dk-badge-admin">Pedido original</span>
          </div>
          <p className="dk-edit-headline">{meta.cliente_nombre}</p>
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
          onSubmit={(e: FormEvent) => {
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
      setErr(e instanceof Error ? e.message : MSG.noGuardo);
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
          <>
            <p className="dk-edit-headline">
              {m.label} - {m.product}
            </p>
            <div className="dk-lot-row">
              <span>Nuevo valor</span>
              <strong>
                {m.defaultNewValue} {m.unit}
              </strong>
            </div>
            <div className="dk-lot-row">
              <span>Diferencia</span>
              <strong>+2 {m.unit}</strong>
            </div>
            <div className="dk-lot-row">
              <span>Motivo</span>
              <strong>Porque sí.</strong>
            </div>
            <p className="dk-hint">
              El valor original se conserva. La corrección quedará vinculada a tu usuario.
            </p>
          </>
        ) : draft ? (
          <>
            <p className="dk-edit-headline">
              #{draft.numero_pedido} - {draft.cliente_nombre}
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
            {err ? <p className="dk-toast">{err}</p> : null}
          </>
        ) : (
          <p className="dk-hint">No hay borrador de corrección. Vuelve a editar el pedido.</p>
        )}
        <div className="dk-page-hero__actions">
          <button
            type="button"
            className="dk-btn dk-btn--admin"
            disabled={kind === 'pedido' ? busy || !draft : false}
            onClick={() => {
              if (kind === 'pedido') void guardarPedido();
              else navigate(list);
            }}
          >
            {kind === 'movimiento'
              ? 'Confirmar modificación'
              : busy
                ? 'Guardando…'
                : 'Confirmar corrección'}
          </button>
          <button type="button" className="dk-btn dk-btn--ghost" onClick={() => navigate(back)}>
            Seguir editando
          </button>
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
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [liveCanal, setLiveCanal] = useState<
    { canal: string; ventas: number; pedidos: number; share_pct: number }[] | null
  >(null);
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
  const [cierreBusy, setCierreBusy] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void (async () => {
      setLoaded(false);
      setStatsError(null);
      try {
        const api = await import('@/shared/api/adminOpsApi');
        const [r, c, m, pc, cd] = await Promise.all([
          api.fetchStatsResumen(period),
          api.fetchStatsCanal(period),
          api.fetchMargenes(period),
          api.fetchStatsPlatoCanal(period),
          api.fetchCierreDia(),
        ]);
        setLiveResumen(r);
        setLiveCanal(c.canales);
        setLiveMargen(m.platos);
        setLivePlatoCanal(pc.filas);
        setCierre(cd);
      } catch {
        setLiveResumen(null);
        setLiveCanal(null);
        setLiveMargen(null);
        setLivePlatoCanal(null);
        setCierre(null);
        setStatsError(MSG.noLeyoVentas);
      } finally {
        setLoaded(true);
      }
    })();
  }, [period, reloadKey]);

  const emptyMsg = 'No hay ventas en este periodo.';
  const noPedidos = loaded && liveResumen != null && liveResumen.pedidos === 0;

  return (
    <>
      <div className="dk-admin-head">
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Indicadores</p>
          <h1>Estadísticas</h1>
          <p className="dk-hint">
            Fuente: {liveResumen?.origen === 'loyverse' ? 'caja (Loyverse)' : 'pedidos de la app'}.
            Los nombres de plato son los del POS. Exporta el periodo a Excel (CSV) o PDF.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="dk-btn dk-btn--admin"
            disabled={syncBusy}
            onClick={() => {
              void (async () => {
                setSyncBusy(true);
                setSyncMsg(null);
                try {
                  const api = await import('@/shared/api/adminOpsApi');
                  const r = await api.syncLoyverseVentas(30);
                  setSyncMsg(r.mensaje || `Sync ${r.status}`);
                  setReloadKey((k) => k + 1);
                } catch (e) {
                  setSyncMsg(
                    e instanceof Error
                      ? e.message
                      : MSG.noLeyoVentas,
                  );
                } finally {
                  setSyncBusy(false);
                }
              })();
            }}
          >
            {syncBusy ? 'Sincronizando…' : 'Leer ventas Loyverse'}
          </button>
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
                const meta = `Whopper King Las Cuadras · ${periodLabel} · ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`;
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
      {statsError ? <p className="dk-toast">{statsError}</p> : null}
      {syncMsg ? <p className="dk-toast">{syncMsg}</p> : null}
      <div className="dk-pill-row">
        {(
          [
            ['dia', 'Día'],
            ['semana', 'Semana'],
            ['mes', 'Mes'],
          ] as const
        ).map(([id, label]) => (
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
          <div className="dk-stat-grid">
            <div className="dk-stat-card dk-stat-card--accent">
              <span>Ventas netas totales</span>
              <strong>
                {liveResumen
                  ? `$ ${Math.round(liveResumen.ventas_netas).toLocaleString('es-CO')}`
                  : '—'}
              </strong>
              <small>
                {liveResumen
                  ? `Ticket prom. $ ${Math.round(liveResumen.ticket_promedio).toLocaleString('es-CO')}`
                  : 'Inicia sesión admin para ver datos vivos'}
              </small>
            </div>
            <div className="dk-stat-card">
              <span>Alertas de stock</span>
              <strong className="dk-stat-up">
                {liveResumen ? String(liveResumen.alertas_stock) : '—'}
              </strong>
            </div>
            <div className="dk-stat-card">
              <span>Cantidad de pedidos</span>
              <strong>{liveResumen ? `${liveResumen.pedidos} órdenes` : '—'}</strong>
            </div>
          </div>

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
                          setSyncMsg(e instanceof Error ? e.message : MSG.noAbrioCierre);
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
                          setSyncMsg(e instanceof Error ? e.message : MSG.noCerroDia);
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
                    ? ` · ${cierre.sesion.duracion_minutos} min`
                    : ''}
                  {cierre.sesion.abierto_en
                    ? ` · desde ${new Date(cierre.sesion.abierto_en).toLocaleTimeString('es-CO')}`
                    : ''}
                </p>
              ) : null}
              {cierre.vacio ? (
                <p className="dk-hint">
                  {cierre.mensaje || 'No se pudieron cargar las ventas de este día.'}
                </p>
              ) : null}
              <div className="dk-stat-grid" style={{ marginTop: 12 }}>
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
                        {c.pedidos} ped. · $ {Math.round(c.ventas).toLocaleString('es-CO')}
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
                          {' '}
                          · esp. {d.esperado.toLocaleString('es-CO', { maximumFractionDigits: 3 })} ·
                          reg. {d.registrado.toLocaleString('es-CO', { maximumFractionDigits: 3 })}
                        </small>
                      </span>
                      <strong style={{ color: d.cuadra ? undefined : '#b83d2c' }}>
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
          {liveCanal && liveCanal.length > 0 ? (
            <div className="dk-split">
              {liveCanal.map((c) => (
                <div key={c.canal} className="dk-panel">
                  <p className="dk-eyebrow dk-eyebrow--admin">{c.canal}</p>
                  <h2>
                    {c.pedidos} pedidos · {c.share_pct}%
                  </h2>
                  <div className="dk-stat-grid" style={{ marginTop: 16 }}>
                    <div className="dk-stat-card">
                      <span>Ventas</span>
                      <strong>$ {Math.round(c.ventas).toLocaleString('es-CO')}</strong>
                    </div>
                  </div>
                </div>
              ))}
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
                    {f.plato} · {f.canal}
                  </span>
                  <strong>
                    {Math.round(f.unidades)} und · ${' '}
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
              <h2 style={{ margin: 0 }}>Top platos · margen</h2>
              <p className="dk-hint">
                Margen = (precio − costo ficha) / precio · ficha + 12% MO + 3% empaque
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
                      {p.tiene_ficha ? (
                        <>
                          <div className="dk-lot-row">
                            <span>Margen</span>
                            <strong>{p.margen_pct}%</strong>
                          </div>
                          <div className="dk-lot-row">
                            <span>Utilidad u.</span>
                            <strong>
                              $ {Math.round(p.utilidad_unitaria || 0).toLocaleString('es-CO')}
                            </strong>
                          </div>
                        </>
                      ) : (
                        <p className="dk-hint">{p.mensaje}</p>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <p className="dk-hint">{loaded ? emptyMsg : 'Cargando…'}</p>
          )}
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
          className="dk-btn dk-btn--ghost dk-btn--block"
          style={{ marginTop: 10 }}
          disabled={busy}
          onClick={() => {
            void import('@/shared/auth/googleOAuth').then((m) =>
              m.startGoogleSignIn(),
            );
          }}
        >
          Continuar con Google
        </button>
      </form>
    </div>
  );
}

function FichasPage({ navigate }: { navigate: NavFn }) {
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
        setToast(e instanceof Error ? e.message : MSG.noCargoPlatos);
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
      setToast(e instanceof Error ? e.message : MSG.noCargoFicha);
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
      setToast(e instanceof Error ? e.message : MSG.noGuardo);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="dk-admin-head">
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Inventario</p>
          <h1>Fichas técnicas</h1>
          <p className="dk-hint">
            Gramaje fijo o porción a ojo. Cada cambio queda en el historial (HU-008).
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
                  {' '}
                  · {p.tipo} · {p.n_insumos} insumos
                </small>
              </span>
              <strong>$ {Math.round(p.precio).toLocaleString('es-CO')}</strong>
            </button>
          ))}
          {productos.length === 0 ? <p className="dk-hint">Sin productos con ficha aún.</p> : null}
        </div>
        <div className="dk-panel dk-form dk-form--wide" style={{ maxWidth: 'none' }}>
          {!receta ? (
            <p className="dk-hint">Elige un plato a la izquierda para editar su ficha.</p>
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
                          ? ` · ${h.modo_anterior ?? '—'} → ${h.modo_nuevo ?? '—'}`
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
          logout();
          setAuthed(false);
          return;
        }
        setAuthed(canAccessStaffApp(s.auth));
      }),
    [],
  );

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
          logout();
          navigate('login');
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
      <footer className="dk-footer">
        <span className="dk-footer__brand">
          <Logo size={26} />
          <span>Panel admin - Whopper King</span>
        </span>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('login');
          }}
        >
          Cerrar sesión
        </button>
      </footer>
    </div>
  );
}

export default DesktopAdminApp;
