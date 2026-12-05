import { useEffect, useMemo, useState } from 'react';
import {
  abrirConteo,
  cerrarConteo,
  fetchConteoActivo,
  guardarConteo,
  type ConteoLinea,
  type ConteoSemana,
  type LineaConteoInput,
} from '@/shared/api/conteoApi';
import { AdminCountIcon } from './AdminUiIcons';

type Draft = {
  fisico: string;
  causa: string;
  es_fuga: boolean;
};

type Props = { navigate: (id: string) => void };

function draftsFromConteo(c: ConteoSemana): Record<number, Draft> {
  const d: Record<number, Draft> = {};
  for (const l of c.lineas) {
    d[l.id_insumo] = {
      fisico: l.conteo_fisico != null ? String(l.conteo_fisico) : '',
      causa: l.causa || '',
      es_fuga: l.es_fuga,
    };
  }
  return d;
}

function toPayload(lineas: ConteoLinea[], drafts: Record<number, Draft>): LineaConteoInput[] {
  return lineas.map((l) => {
    const d = drafts[l.id_insumo] || { fisico: '', causa: '', es_fuga: false };
    const raw = d.fisico.trim();
    const fisico = raw === '' ? null : Number(raw);
    return {
      id_insumo: l.id_insumo,
      conteo_fisico: fisico != null && !Number.isNaN(fisico) ? fisico : null,
      causa: d.causa.trim() || null,
      es_fuga: d.es_fuga,
    };
  });
}

export function ConteoPage({ navigate }: Props) {
  const [conteo, setConteo] = useState<ConteoSemana | null>(null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [soloPrioridad, setSoloPrioridad] = useState(true);
  const [aplicarStock, setAplicarStock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);

  const load = async () => {
    const r = await fetchConteoActivo();
    setConteo(r.conteo);
    if (r.conteo) setDrafts(draftsFromConteo(r.conteo));
  };

  useEffect(() => {
    void load().catch((e) =>
      setErr(e instanceof Error ? e.message : 'No se pudo cargar el conteo.'),
    );
  }, []);

  useEffect(() => {
    if (!conteo?.abierto || !conteo.abierto_en) {
      setElapsed(conteo?.duracion_minutos ?? null);
      return;
    }
    const start = new Date(conteo.abierto_en).getTime();
    const tick = () => setElapsed(Math.round(((Date.now() - start) / 60000) * 10) / 10);
    tick();
    const id = window.setInterval(tick, 15000);
    return () => window.clearInterval(id);
  }, [conteo?.abierto, conteo?.abierto_en, conteo?.duracion_minutos]);

  const visible = useMemo(() => {
    if (!conteo) return [];
    const rows = soloPrioridad
      ? conteo.lineas.filter((l) => l.prioridad)
      : conteo.lineas;
    // Si filtro prioridad vacío, mostrar todas
    return rows.length ? rows : conteo.lineas;
  }, [conteo, soloPrioridad]);

  const onAbrir = async () => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await abrirConteo();
      setConteo(r.conteo);
      setDrafts(draftsFromConteo(r.conteo));
      setMsg(r.mensaje);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo abrir el conteo.');
    } finally {
      setBusy(false);
    }
  };

  const onGuardar = async () => {
    if (!conteo) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    const payload = toPayload(visible, drafts);
    if (payload.some((p) => p.conteo_fisico == null)) {
      setErr('Falta el conteo físico.');
      setBusy(false);
      return;
    }
    try {
      const r = await guardarConteo(conteo.id_conteo, payload);
      setConteo(r.conteo);
      setDrafts(draftsFromConteo(r.conteo));
      setMsg(r.mensaje);
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      setErr(m.includes('físico') ? 'Falta el conteo físico.' : m || 'Error al guardar.');
    } finally {
      setBusy(false);
    }
  };

  const onCerrar = async () => {
    if (!conteo) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    const prioridadIds = new Set(
      conteo.lineas.filter((l) => l.prioridad).map((l) => l.id_insumo),
    );
    const payload = toPayload(conteo.lineas, drafts).filter(
      (p) => p.conteo_fisico != null || !prioridadIds.has(p.id_insumo),
    );
    const faltanPrioridad = conteo.lineas.some((l) => {
      if (!l.prioridad) return false;
      const d = drafts[l.id_insumo];
      return !d || d.fisico.trim() === '' || Number.isNaN(Number(d.fisico));
    });
    if (faltanPrioridad) {
      setErr('Falta el conteo físico.');
      setBusy(false);
      return;
    }
    try {
      const r = await cerrarConteo(conteo.id_conteo, {
        lineas: payload,
        aplicar_stock: aplicarStock,
      });
      setConteo(r.conteo);
      setDrafts(draftsFromConteo(r.conteo));
      setMsg(r.mensaje);
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      setErr(m.includes('físico') ? 'Falta el conteo físico.' : m || 'Error al cerrar.');
    } finally {
      setBusy(false);
    }
  };

  const setDraft = (id: number, patch: Partial<Draft>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || { fisico: '', causa: '', es_fuga: false }), ...patch },
    }));
  };

  return (
    <>
      <button type="button" className="dk-link" onClick={() => navigate('inventario')}>
        ← Inventario
      </button>
      <div className="dk-admin-head" style={{ marginTop: 12 }}>
        <div>
          <p className="dk-eyebrow dk-eyebrow--admin">Inventario</p>
          <h1 className="dk-admin-title">
            <span className="dk-admin-title__icon" aria-hidden>
              <AdminCountIcon size={20} />
            </span>
            Conteo semanal
          </h1>
          <p className="dk-hint">
            Compara el físico con el stock del sistema (ya incluye ventas y correcciones). Si no
            cuadra, escribe la causa o márcalo como fuga.
          </p>
        </div>
        <div className="dk-admin-head__actions">
          {!conteo || !conteo.abierto ? (
            <button
              type="button"
              className="dk-btn dk-btn--admin"
              disabled={busy}
              onClick={() => void onAbrir()}
            >
              Abrir conteo
            </button>
          ) : null}
        </div>
      </div>

      {msg ? <p className="dk-toast">{msg}</p> : null}
      {err ? (
        <p className="dk-toast" style={{ color: '#b42318' }}>
          {err}
        </p>
      ) : null}

      {conteo ? (
        <div className="dk-panel" style={{ marginBottom: 16 }}>
          <div className="dk-stat-grid">
            <div className="dk-stat-card">
              <span>Semana desde</span>
              <strong>{conteo.semana_inicio || '—'}</strong>
            </div>
            <div className="dk-stat-card">
              <span>Minutos</span>
              <strong>
                {elapsed != null ? elapsed : '—'}
                {conteo.abierto ? ' (en curso)' : ''}
              </strong>
            </div>
            <div className="dk-stat-card">
              <span>% diferencia</span>
              <strong>
                {conteo.pct_diferencia != null
                  ? `${conteo.pct_diferencia.toLocaleString('es-CO')} %`
                  : conteo.abierto
                    ? 'Al cerrar'
                    : '—'}
              </strong>
            </div>
            <div className="dk-stat-card">
              <span>Estado</span>
              <strong>{conteo.abierto ? 'Abierto' : 'Cerrado'}</strong>
            </div>
          </div>
        </div>
      ) : (
        <p className="dk-hint">No hay conteo activo. Abre uno para congelar el saldo del sistema.</p>
      )}

      {conteo ? (
        <>
          <label className="dk-cocina-check" style={{ marginBottom: 12 }}>
            <input
              type="checkbox"
              checked={soloPrioridad}
              onChange={(e) => setSoloPrioridad(e.target.checked)}
            />
            Solo carnes y gaseosas (prioridad)
          </label>

          <div className="dk-panel">
            <div className="dk-lot-row" style={{ fontWeight: 800 }}>
              <span style={{ flex: 2 }}>Insumo</span>
              <span style={{ width: 90, textAlign: 'right' }}>Sistema</span>
              <span style={{ width: 100, textAlign: 'right' }}>Físico</span>
              <span style={{ width: 80, textAlign: 'right' }}>Diff</span>
              <span style={{ flex: 1.4 }}>Causa / fuga</span>
            </div>
            {visible.map((l) => {
              const d = drafts[l.id_insumo] || { fisico: '', causa: '', es_fuga: false };
              const fisicoN = d.fisico.trim() === '' ? null : Number(d.fisico);
              const diff =
                fisicoN != null && !Number.isNaN(fisicoN)
                  ? fisicoN - l.stock_sistema
                  : l.diferencia;
              const noCuadra = diff != null && Math.abs(diff) >= 0.001;
              return (
                <div
                  key={l.id_insumo}
                  className="dk-lot-row"
                  style={{
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: 8,
                    borderLeft: l.prioridad ? '3px solid #2457c5' : undefined,
                    paddingLeft: l.prioridad ? 8 : undefined,
                  }}
                >
                  <span style={{ flex: 2 }}>
                    {l.insumo}
                    <small>
                      {' '}
                      {l.unidad}
                      {l.prioridad ? ' - prioridad' : ''}
                    </small>
                  </span>
                  <span style={{ width: 90, textAlign: 'right' }}>
                    {l.stock_sistema.toLocaleString('es-CO', { maximumFractionDigits: 3 })}
                  </span>
                  <span style={{ width: 100 }}>
                    <input
                      type="number"
                      step="any"
                      disabled={!conteo.abierto}
                      value={d.fisico}
                      onChange={(e) => setDraft(l.id_insumo, { fisico: e.target.value })}
                      style={{ width: '100%', minHeight: 44, fontSize: 16 }}
                      aria-label={`Físico ${l.insumo}`}
                    />
                  </span>
                  <span
                    style={{
                      width: 80,
                      textAlign: 'right',
                      color: noCuadra ? '#c2410c' : undefined,
                      fontWeight: 700,
                    }}
                  >
                    {diff != null
                      ? `${diff > 0 ? '+' : ''}${diff.toLocaleString('es-CO', {
                          maximumFractionDigits: 3,
                        })}`
                      : '—'}
                  </span>
                  <span style={{ flex: 1.4, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {noCuadra || d.es_fuga ? (
                      <>
                        <input
                          type="text"
                          disabled={!conteo.abierto}
                          placeholder="Causa (si se sabe)"
                          value={d.causa}
                          onChange={(e) =>
                            setDraft(l.id_insumo, { causa: e.target.value, es_fuga: false })
                          }
                          style={{ minHeight: 44, fontSize: 16 }}
                        />
                        <label
                          style={{
                            display: 'flex',
                            gap: 6,
                            alignItems: 'center',
                            fontSize: 16,
                            minHeight: 44,
                          }}
                        >
                          <input
                            type="checkbox"
                            disabled={!conteo.abierto}
                            checked={d.es_fuga || (!d.causa.trim() && noCuadra)}
                            onChange={(e) =>
                              setDraft(l.id_insumo, {
                                es_fuga: e.target.checked,
                                causa: e.target.checked ? '' : d.causa,
                              })
                            }
                          />
                          Fuga (no se sabe la causa)
                        </label>
                      </>
                    ) : (
                      <span className="dk-hint">Cuadra</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>

          {conteo.abierto ? (
            <div className="dk-page-hero__actions" style={{ marginTop: 16 }}>
              <button
                type="button"
                className="dk-btn dk-btn--ghost"
                disabled={busy}
                onClick={() => void onGuardar()}
              >
                Guardar avance
              </button>
              <label className="dk-cocina-check">
                <input
                  type="checkbox"
                  checked={aplicarStock}
                  onChange={(e) => setAplicarStock(e.target.checked)}
                />
                Al cerrar, ajustar stock al físico
              </label>
              <button
                type="button"
                className="dk-btn dk-btn--admin"
                disabled={busy}
                onClick={() => void onCerrar()}
              >
                Cerrar conteo
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}

export default ConteoPage;
