import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  canAccessAdminPanel,
  getStaffRole,
  setStoredStaffPanel,
  type AuthSession,
} from '@/shared/auth/cognito';
import { getAuthState } from '@/shared/auth/session';
import { fetchInsumos, type InsumoRow } from '@/shared/api/adminOpsApi';
import {
  fetchCocinaHoy,
  fetchCocinaTurno,
  registrarMerma,
  registrarProduccion,
  type CocinaHoy,
  type CocinaTurno,
} from '@/shared/api/cocinaApi';
import { openAppGuide } from '@/shared/guide/guideContent';
import { ClientHelpIcon } from '@/shared/components/ui/ClientUiIcons';
import { ADMIN_INK, AdminKitchenIcon } from './AdminUiIcons';
import { RESTAURANT_LOGO, RESTAURANT_LOGO_LOCAL } from './catalog';

type Tab = 'produccion' | 'merma' | 'hoy';

type Props = {
  navigate: (id: string) => void;
  onLogout: () => void;
  /** Dentro del shell móvil (☰ + tabs): sin cabecera/pie de escritorio. */
  embedded?: boolean;
};

const TURNO_LABEL: Record<string, string> = {
  manana: 'Mañana',
  tarde: 'Tarde',
  noche: 'Noche',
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

export function CocinaPanel({ navigate, onLogout, embedded = false }: Props) {
  const auth = getAuthState().auth as AuthSession | null;
  const role = getStaffRole(auth);
  const canSwitch = role === 'tecnico';

  const [tab, setTab] = useState<Tab>('produccion');
  const [insumos, setInsumos] = useState<InsumoRow[]>([]);
  const [turno, setTurno] = useState<CocinaTurno | null>(null);
  const [hoy, setHoy] = useState<CocinaHoy | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Producción
  const [idOrigen, setIdOrigen] = useState('');
  const [cantSalida, setCantSalida] = useState('');
  const [conPrep, setConPrep] = useState(false);
  const [idPrep, setIdPrep] = useState('');
  const [cantEntrada, setCantEntrada] = useState('');

  // Merma
  const [idMerma, setIdMerma] = useState('');
  const [cantMerma, setCantMerma] = useState('');
  const [motivo, setMotivo] = useState<'salsa' | 'corte' | 'otro' | ''>('');
  const [asume, setAsume] = useState<'cocinero' | 'administracion' | ''>('');

  const reload = async () => {
    const [ins, t, h] = await Promise.all([
      fetchInsumos(),
      fetchCocinaTurno(),
      fetchCocinaHoy(),
    ]);
    setInsumos(ins);
    setTurno(t);
    setHoy(h);
  };

  useEffect(() => {
    void (async () => {
      try {
        await reload();
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'No se pudo cargar cocina.');
      }
    })();
  }, []);

  const insumosOpts = useMemo(
    () =>
      [...insumos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [insumos],
  );

  const onProduccion = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const origen = Number(idOrigen);
    const salida = Number(cantSalida);
    if (!origen || !(salida > 0)) {
      setErr('Indique el insumo a granel y la cantidad.');
      return;
    }
    setBusy(true);
    try {
      const r = await registrarProduccion({
        id_insumo_origen: origen,
        cantidad_salida: salida,
        id_insumo_preparado: conPrep && idPrep ? Number(idPrep) : null,
        cantidad_entrada: conPrep && cantEntrada ? Number(cantEntrada) : null,
        turno: turno?.turno,
      });
      setMsg(r.mensaje);
      setCantSalida('');
      setCantEntrada('');
      await reload();
    } catch {
      setErr('No se pudo registrar la producción. Intente de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const onMerma = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    if (!motivo || !asume) {
      setErr('Falta el motivo o quién asume el costo.');
      return;
    }
    const id = Number(idMerma);
    const cant = Number(cantMerma);
    if (!id || !(cant > 0)) {
      setErr('Indique el insumo y la cantidad.');
      return;
    }
    setBusy(true);
    try {
      const r = await registrarMerma({
        id_insumo: id,
        cantidad: cant,
        motivo,
        asume_costo: asume,
        turno: turno?.turno,
      });
      setMsg(`${r.mensaje} Costo ~ $ ${Math.round(r.costo_estimado).toLocaleString('es-CO')}`);
      setCantMerma('');
      setMotivo('');
      setAsume('');
      await reload();
    } catch (ex) {
      const m = ex instanceof Error ? ex.message : '';
      setErr(
        m.includes('motivo') || m.includes('asume')
          ? 'Falta el motivo o quién asume el costo.'
          : 'No se pudo registrar la merma. Intente de nuevo.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dk dk--admin dk--cocina">
      <header className="dk-top dk-top--admin dk-top--cocina">
        <button type="button" className="dk-brand" onClick={() => setTab('produccion')}>
          <Logo size={34} />
          <span className="dk-brand__text">
            <span className="dk-brand__name dk-brand__name--admin">Whopper King</span>
            <span className="dk-brand__tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <AdminKitchenIcon size={14} color="#1a7a4c" />
              Cocina
            </span>
          </span>
        </button>
        <div className="dk-cocina-meta">
          <span>
            Turno {TURNO_LABEL[turno?.turno || ''] || turno?.turno || '—'}
            {turno ? ` - ${turno.hora_local}` : ''}
          </span>
          <span className="dk-hint">{auth?.email}</span>
        </div>
        <nav className="dk-nav" aria-label="Cocina" data-guide="admin-cocina">
          {(
            [
              ['produccion', 'Producción'],
              ['merma', 'Merma'],
              ['hoy', 'Hoy'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`dk-nav__btn${tab === id ? ' is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="dk-nav__btn dk-nav__guide"
            data-proto-action="guia"
            aria-label="Guía del panel"
            onClick={() => openAppGuide({ audience: 'admin', page: 'cocina' })}
          >
            <ClientHelpIcon size={18} color={ADMIN_INK} />
            Guía
          </button>
          {canSwitch && canAccessAdminPanel(auth) ? (
            <button
              type="button"
              className="dk-btn dk-btn--ghost dk-btn--admin-switch"
              onClick={() => {
                setStoredStaffPanel('admin');
                navigate('inventario');
              }}
            >
              Panel admin
            </button>
          ) : null}
        </nav>
      </header>

      <main className="dk-main dk-main--cocina">
        {msg ? <p className="dk-cocina-toast dk-cocina-toast--ok">{msg}</p> : null}
        {err ? <p className="dk-cocina-toast dk-cocina-toast--err">{err}</p> : null}

        {tab === 'produccion' ? (
          <div className="dk-panel dk-panel--cocina">
            <h1>Anotar producción</h1>
            <p className="dk-hint">
              Descuenta el insumo a granel. Si queda algo preparado, también lo ingresa.
            </p>
            <form className="dk-form dk-form--cocina" onSubmit={onProduccion}>
              <label>
                Insumo a granel
                <select
                  value={idOrigen}
                  onChange={(e) => setIdOrigen(e.target.value)}
                  required
                >
                  <option value="">Elegir…</option>
                  {insumosOpts.map((i) => (
                    <option key={i.id_insumo} value={i.id_insumo}>
                      {i.nombre} ({i.unidad}) - stock {i.cantidad_actual}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Cantidad que sale
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  value={cantSalida}
                  onChange={(e) => setCantSalida(e.target.value)}
                  required
                />
              </label>
              <label className="dk-cocina-check">
                <input
                  type="checkbox"
                  checked={conPrep}
                  onChange={(e) => setConPrep(e.target.checked)}
                />
                Queda algo ya preparado
              </label>
              {conPrep ? (
                <>
                  <label>
                    Insumo preparado
                    <select value={idPrep} onChange={(e) => setIdPrep(e.target.value)} required>
                      <option value="">Elegir…</option>
                      {insumosOpts.map((i) => (
                        <option key={`p-${i.id_insumo}`} value={i.id_insumo}>
                          {i.nombre} ({i.unidad})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Cantidad que entra
                    <input
                      type="number"
                      min="0.001"
                      step="any"
                      value={cantEntrada}
                      onChange={(e) => setCantEntrada(e.target.value)}
                      required
                    />
                  </label>
                </>
              ) : null}
              <button type="submit" className="dk-btn dk-btn--admin dk-btn--cocina" disabled={busy}>
                Guardar producción
              </button>
            </form>
          </div>
        ) : null}

        {tab === 'merma' ? (
          <div className="dk-panel dk-panel--cocina">
            <h1>Anotar merma</h1>
            <p className="dk-hint">
              El descarte baja el inventario. Queda el motivo y quién asume el costo.
            </p>
            <form className="dk-form dk-form--cocina" onSubmit={onMerma}>
              <label>
                Insumo
                <select value={idMerma} onChange={(e) => setIdMerma(e.target.value)} required>
                  <option value="">Elegir…</option>
                  {insumosOpts.map((i) => (
                    <option key={`m-${i.id_insumo}`} value={i.id_insumo}>
                      {i.nombre} ({i.unidad}) - stock {i.cantidad_actual}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Cantidad
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  value={cantMerma}
                  onChange={(e) => setCantMerma(e.target.value)}
                  required
                />
              </label>
              <label>
                Motivo
                <select
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value as typeof motivo)}
                  required
                >
                  <option value="">Elegir…</option>
                  <option value="salsa">Salsa</option>
                  <option value="corte">Corte</option>
                  <option value="otro">Otro</option>
                </select>
              </label>
              <label>
                Quién asume el costo
                <select
                  value={asume}
                  onChange={(e) => setAsume(e.target.value as typeof asume)}
                  required
                >
                  <option value="">Elegir…</option>
                  <option value="cocinero">Cocinero</option>
                  <option value="administracion">Administración</option>
                </select>
              </label>
              <button type="submit" className="dk-btn dk-btn--admin dk-btn--cocina" disabled={busy}>
                Guardar merma
              </button>
            </form>
          </div>
        ) : null}

        {tab === 'hoy' ? (
          <div className="dk-panel dk-panel--cocina">
            <h1>Registrado hoy ({hoy?.fecha || '—'})</h1>
            <p className="dk-hint">
              Merma del día: ${' '}
              {Math.round(hoy?.merma_total_pesos || 0).toLocaleString('es-CO')} (aparte de ventas)
            </p>
            <h2>Producción</h2>
            {(hoy?.producciones.length ?? 0) === 0 ? (
              <p className="dk-hint">Nada registrado aún.</p>
            ) : (
              hoy!.producciones.map((p) => (
                <div key={p.id} className="dk-lot-row dk-lot-row--cocina">
                  <span>
                    −{p.cantidad_salida} {p.unidad_origen} {p.insumo_origen}
                    {p.insumo_preparado
                      ? ` → +${p.cantidad_entrada} ${p.unidad_preparado} ${p.insumo_preparado}`
                      : ''}
                    <small>
                      {' '} - {TURNO_LABEL[p.turno] || p.turno}
                    </small>
                  </span>
                </div>
              ))
            )}
            <h2 style={{ marginTop: 20 }}>Merma</h2>
            {(hoy?.mermas.length ?? 0) === 0 ? (
              <p className="dk-hint">Nada registrado aún.</p>
            ) : (
              hoy!.mermas.map((m) => (
                <div key={m.id} className="dk-lot-row dk-lot-row--cocina">
                  <span>
                    −{m.cantidad} {m.unidad} {m.insumo}
                    <small>
                      {' '} - {m.motivo} - asume {m.asume_costo} - ${' '}
                      {Math.round(m.costo_estimado).toLocaleString('es-CO')}
                    </small>
                  </span>
                </div>
              ))
            )}
          </div>
        ) : null}
      </main>

      <footer className="dk-footer">
        <span className="dk-footer__brand">
          <Logo size={26} />
          <span>Cocina - Whopper King</span>
        </span>
        <button type="button" onClick={onLogout}>
          Cerrar sesión
        </button>
      </footer>
    </div>
  );
}

export default CocinaPanel;
