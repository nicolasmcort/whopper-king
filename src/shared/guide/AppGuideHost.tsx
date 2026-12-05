import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { isAdminApp } from '@/config/appRole';
import {
  OPEN_GUIDE_EVENT,
  navigateGuideScreen,
  pageGuideFor,
  resolvePageGuideKey,
  setGuideTourActive,
  topicsFor,
  type GuideAudience,
  type GuideTopic,
  type OpenGuideDetail,
  type PageGuide,
  type PageTip,
} from './guideContent';
import './app-guide.css';

type Mode = 'hub' | 'tour' | 'page';

function resolveAudience(forced?: GuideAudience): GuideAudience {
  if (forced) return forced;
  if (isAdminApp) return 'admin';
  return 'client';
}

function isPresent(el: HTMLElement): boolean {
  if (el.closest('[data-proto-tabbar-source]')) return false;
  if (el.closest('.wk-guide-overlay')) return false;
  const r = el.getBoundingClientRect();
  // Permitir fuera del viewport: prepareStep hace scrollIntoView.
  if (r.width < 4 && r.height < 4) return false;
  const s = getComputedStyle(el);
  if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) {
    return false;
  }
  return true;
}

function isVisible(el: HTMLElement): boolean {
  if (!isPresent(el)) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return false;
  if (
    r.bottom < 4 ||
    r.top > window.innerHeight - 4 ||
    r.right < 4 ||
    r.left > window.innerWidth - 4
  ) {
    return false;
  }
  return true;
}

function scoreTarget(el: HTMLElement): number {
  const r = el.getBoundingClientRect();
  const area = r.width * r.height;
  const viewport = window.innerWidth * window.innerHeight;
  const sizeScore = area > viewport * 0.45 ? -area : -Math.abs(area - 120 * 120);
  let score = sizeScore + (el.getAttribute('data-guide') ? 50_000 : 0);
  if (el.closest('[data-proto-tabbar-clone], [data-proto-injected-tabbar]')) {
    score += 20_000;
  }
  return score;
}

function findBySelector(
  selector: string,
  opts?: { allowOffscreen?: boolean },
): HTMLElement | null {
  const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
  const ok = opts?.allowOffscreen ? isPresent : isVisible;
  const candidates: HTMLElement[] = [];
  for (const sel of parts) {
    try {
      document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
        if (ok(el)) candidates.push(el);
      });
    } catch {
      /* selector inválido */
    }
    if (candidates.length) break;
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => scoreTarget(b) - scoreTarget(a));
  return candidates[0];
}

function findTarget(
  topic: GuideTopic,
  opts?: { allowOffscreen?: boolean },
): HTMLElement | null {
  return findBySelector(topic.selector, opts);
}

/** Escala acumulada (p. ej. app-shell__scaler) para convertir px de viewport → scrollTop. */
function cumulativeScale(el: HTMLElement): number {
  let scale = 1;
  let n: HTMLElement | null = el;
  while (n) {
    const t = getComputedStyle(n).transform;
    if (t && t !== 'none') {
      const m2 = t.match(/^matrix\(([^)]+)\)$/);
      const m3 = t.match(/^matrix3d\(([^)]+)\)$/);
      if (m2) {
        const a = parseFloat(m2[1].split(',')[0] || '1');
        if (Number.isFinite(a) && a !== 0) scale *= Math.abs(a);
      } else if (m3) {
        const a = parseFloat(m3[1].split(',')[0] || '1');
        if (Number.isFinite(a) && a !== 0) scale *= Math.abs(a);
      }
    }
    n = n.parentElement;
  }
  return scale || 1;
}

function scrollParentFor(el: HTMLElement): HTMLElement | null {
  let p: HTMLElement | null = el.parentElement;
  while (p && p !== document.body) {
    if (
      p.classList.contains('phone-scroll') ||
      p.hasAttribute('data-proto-scroll')
    ) {
      return p;
    }
    const s = getComputedStyle(p);
    const oy = s.overflowY;
    if (
      (oy === 'auto' || oy === 'scroll' || oy === 'overlay') &&
      p.scrollHeight > p.clientHeight + 8
    ) {
      return p;
    }
    p = p.parentElement;
  }
  return null;
}

function isFixedGuideChrome(el: HTMLElement): boolean {
  return !!(
    el.closest(
      '[data-proto-fixed-tabbar], [data-proto-tabbar-clone], [data-proto-injected-tabbar]',
    ) ||
    el.classList.contains('wk-sync-fab') ||
    el.classList.contains('wk-guide-fab') ||
    el.closest('.wk-sync-fab, .wk-guide-fab')
  );
}

/**
 * Trae el ancla al área visible del phone-scroll (compensa scale CSS).
 * Deja el control en la franja superior para que el diálogo del tour no lo tape.
 */
function scrollElementIntoGuideView(el: HTMLElement): void {
  if (isFixedGuideChrome(el)) return;

  const scroller = scrollParentFor(el);
  if (scroller) {
    const scale = cumulativeScale(scroller);
    const sRect = scroller.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    // Hueco inferior ≈ diálogo tour (~42dvh) + margen
    const dialogReserve = Math.min(window.innerHeight * 0.42, 320);
    const bandTop = sRect.top + 16;
    const bandBottom = Math.max(bandTop + 80, sRect.bottom - dialogReserve);
    const desiredCenter = bandTop + (bandBottom - bandTop) * 0.4;
    const elCenter = eRect.top + Math.min(eRect.height, 80) / 2;
    const deltaViewport = elCenter - desiredCenter;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = Math.max(
      0,
      Math.min(maxScroll, scroller.scrollTop + deltaViewport / scale),
    );
    return;
  }

  try {
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
  } catch {
    el.scrollIntoView(true);
  }
}

function clampSpotlightRect(rect: DOMRect): DOMRect | null {
  const pad = 10;
  const left = Math.max(6, rect.left - pad);
  const top = Math.max(6, rect.top - pad);
  const width = Math.min(window.innerWidth - left - 6, rect.width + pad * 2);
  const height = Math.min(window.innerHeight - top - 6, rect.height + pad * 2);
  // Si sigue fuera de pantalla, no inventar un agujero vacío.
  if (width < 12 || height < 12) return null;
  if (rect.bottom < 8 || rect.top > window.innerHeight - 8) return null;
  return new DOMRect(left, top, width, height);
}

function Spotlight({
  rect,
  instant,
}: {
  rect: DOMRect | null;
  instant?: boolean;
}) {
  if (!rect) return null;
  const pad = 10;
  const left = Math.max(6, rect.left - pad);
  const top = Math.max(6, rect.top - pad);
  const width = Math.min(window.innerWidth - left - 6, rect.width + pad * 2);
  const height = Math.min(window.innerHeight - top - 6, rect.height + pad * 2);
  if (width < 12 || height < 12) return null;
  return (
    <div
      className={`wk-guide-spotlight${instant ? ' wk-guide-spotlight--instant' : ''}`}
      aria-hidden
      style={{ left, top, width, height }}
    />
  );
}

const GUIDE_SESSION_KEY = 'wk-guide-session';

type GuideSession = {
  open: boolean;
  mode: Mode;
  audience: GuideAudience;
  step: number;
  pageId?: string;
};

function readGuideSession(): GuideSession | null {
  try {
    const raw = sessionStorage.getItem(GUIDE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuideSession;
    if (!parsed || typeof parsed.open !== 'boolean') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeGuideSession(s: GuideSession | null) {
  try {
    if (!s || !s.open) sessionStorage.removeItem(GUIDE_SESSION_KEY);
    else sessionStorage.setItem(GUIDE_SESSION_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

function tipToTopic(tip: PageTip, screen: string): GuideTopic {
  return {
    id: tip.id,
    title: tip.title,
    body: tip.body,
    screen,
    selector: tip.selector || '[data-guide="__none__"]',
  };
}

export function AppGuideHost() {
  const saved = typeof window !== 'undefined' ? readGuideSession() : null;
  const [open, setOpen] = useState(() => saved?.open ?? false);
  const [mode, setMode] = useState<Mode>(() => saved?.mode ?? 'hub');
  const [audience, setAudience] = useState<GuideAudience>(
    () => saved?.audience ?? resolveAudience(),
  );
  const [step, setStep] = useState(() => saved?.step ?? 0);
  const [pageId, setPageId] = useState<string | undefined>(() => saved?.pageId);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [seeking, setSeeking] = useState(false);
  const [spotInstant, setSpotInstant] = useState(false);

  const topics = useMemo(() => topicsFor(audience), [audience]);
  const pageGuide: PageGuide | null = useMemo(
    () => (pageId ? pageGuideFor(audience, pageId) : null),
    [audience, pageId],
  );

  // Memo estable: tipToTopic() nuevo en cada render reiniciaba prepareStep → “Buscando…” eterno.
  const current: GuideTopic | undefined = useMemo(() => {
    if (mode !== 'tour') return undefined;
    if (pageId && pageGuide) {
      const tip = pageGuide.tips[step] || pageGuide.tips[0];
      return tip ? tipToTopic(tip, pageId) : undefined;
    }
    return topics[step];
  }, [mode, pageId, pageGuide, step, topics]);

  const closeGuide = useCallback(() => {
    setOpen(false);
    setMode('hub');
    setTargetRect(null);
    setSeeking(false);
    setPageId(undefined);
    setGuideTourActive(false);
    window.dispatchEvent(new Event('wk-guide-closed'));
  }, []);

  const resolveTopicTarget = useCallback(
    (topic: GuideTopic, opts?: { allowOffscreen?: boolean }): HTMLElement | null => {
      let el = findTarget(topic, opts);
      if (!el && topic.id === 'pago') {
        el =
          [...document.querySelectorAll<HTMLElement>('button, [role="button"], a')].find(
            (n) =>
              (opts?.allowOffscreen ? isPresent(n) : isVisible(n)) &&
              !n.closest('.wk-guide-overlay') &&
              /nequi/i.test(n.textContent || ''),
          ) || null;
      }
      // Fallbacks admin móvil (Figma) si faltan data-guide de desktop
      if (!el && isAdminApp) {
        const fallbacks: Record<string, string> = {
          entrada:
            '[data-figma-id="404:3724"], [data-proto-action*="agregar"], [data-proto-action*="entrada"]',
          inventario:
            '[data-figma-id="404:3724"], [data-proto-tabbar-clone] [data-proto-action*="inventario"], [data-wk-admin-mobile-tabs] [data-proto-action*="Inventario"]',
          pedidos:
            '[data-proto-tabbar-clone] [data-proto-action*="historial"], [data-wk-admin-mobile-tabs] [data-proto-action*="Historial"], [data-figma-id="404:2299"]',
          stats:
            '[data-proto-tabbar-clone] [data-proto-action*="estadisticas"], [data-proto-tabbar-clone] [data-proto-action*="numeros"], [data-wk-admin-mobile-tabs] [data-proto-action*="Estadisticas"]',
          nav: '[data-wk-admin-mobile-tabs], [data-proto-tabbar-clone][data-proto-admin-tabbar]',
          mas: '[data-proto-admin-more], [data-guide="admin-mas"]',
          sync: '.wk-sync-fab',
          export:
            '[data-proto-download-wired="1"], [data-proto-stats-extra-actions] button, [data-proto-action*="Descargar"], [data-proto-action*="Exportar"], [data-proto-action*="Actualizar"]',
          'que-ver':
            '[data-proto-stats-category], [data-figma-id="733:8243"]',
          periodo:
            '[data-proto-stats-period], button[aria-pressed]',
          metricas: '[data-proto-metric-tab]',
        };
        const fb = fallbacks[topic.id];
        if (fb) el = findBySelector(fb, opts);
      }
      return el;
    },
    [],
  );

  const prepareStep = useCallback(
    async (topic: GuideTopic, cancelled: () => boolean) => {
      setSeeking(true);
      setSpotInstant(true);
      setTargetRect(null);

      // Antes de navegar: marca tour activo para que enhanceDom no envíe pedidos.
      setGuideTourActive(true);

      const noAnchor =
        !topic.selector ||
        topic.selector.includes('__none__') ||
        topic.selector.trim() === '';

      if (noAnchor) {
        if (cancelled()) return;
        setTargetRect(null);
        setSeeking(false);
        requestAnimationFrame(() => setSpotInstant(false));
        return;
      }

      const hash = (location.hash || '').replace(/^#\/?/, '');
      if (topic.screen && hash !== topic.screen) {
        navigateGuideScreen(topic.screen);
        await new Promise((r) => setTimeout(r, 450));
      } else if (topic.screen) {
        await new Promise((r) => setTimeout(r, 80));
      }

      for (let i = 0; i < 20; i++) {
        if (cancelled()) return;
        const el = resolveTopicTarget(topic, { allowOffscreen: true });
        if (el) {
          // Hasta 3 pasadas: el scale del phone-frame suele dejar el ancla bajo el fold.
          for (let pass = 0; pass < 3; pass++) {
            if (cancelled()) return;
            scrollElementIntoGuideView(el);
            await new Promise((r) => setTimeout(r, pass === 0 ? 60 : 100));
            if (cancelled()) return;
            const r = el.getBoundingClientRect();
            if (isVisible(el) || (r.top >= 8 && r.bottom <= window.innerHeight - 8)) {
              break;
            }
          }
          if (cancelled()) return;
          const live =
            resolveTopicTarget(topic, { allowOffscreen: true }) || el;
          const raw = live.getBoundingClientRect();
          const clamped = clampSpotlightRect(raw);
          // Si aún no entra, última corrección agresiva al scroller.
          if (!clamped) {
            scrollElementIntoGuideView(live);
            await new Promise((r) => setTimeout(r, 80));
            if (cancelled()) return;
            setTargetRect(clampSpotlightRect(live.getBoundingClientRect()));
          } else {
            setTargetRect(raw);
          }
          setSeeking(false);
          requestAnimationFrame(() => setSpotInstant(false));
          return;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      if (cancelled()) return;
      // Sin ancla: mostrar tip igual (no dejar “Buscando…” colgado).
      setTargetRect(null);
      setSeeking(false);
      requestAnimationFrame(() => setSpotInstant(false));
    },
    [resolveTopicTarget],
  );

  useEffect(() => {
    writeGuideSession(
      open ? { open, mode, audience, step, pageId } : null,
    );
  }, [open, mode, audience, step, pageId]);

  useEffect(() => {
    setGuideTourActive(open && mode === 'tour');
    return () => setGuideTourActive(false);
  }, [open, mode]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<OpenGuideDetail>).detail || {};
      const aud = resolveAudience(detail.audience);
      setAudience(aud);
      setTargetRect(null);
      setSeeking(false);
      setStep(0);
      if (detail.page) {
        const pageKey = resolvePageGuideKey(detail.page);
        const pg = pageGuideFor(aud, pageKey);
        if (pg) {
          setPageId(pageKey);
          setMode('page');
        } else {
          setPageId(undefined);
          setMode('hub');
        }
      } else {
        setPageId(undefined);
        setMode('hub');
      }
      setOpen(true);
    };
    window.addEventListener(OPEN_GUIDE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_GUIDE_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open || mode !== 'tour' || !current) return;
    let dead = false;
    void prepareStep(current, () => dead);
    return () => {
      dead = true;
    };
  }, [open, mode, step, current, prepareStep]);

  useEffect(() => {
    if (!open || mode !== 'tour' || !current) return;
    const onResize = () => {
      const el = resolveTopicTarget(current, { allowOffscreen: true });
      if (!el) {
        setTargetRect(null);
        return;
      }
      const raw = el.getBoundingClientRect();
      setTargetRect(clampSpotlightRect(raw) ? raw : null);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
  }, [open, mode, current, resolveTopicTarget]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mode === 'tour') {
          setMode(pageId ? 'page' : 'hub');
          setTargetRect(null);
          setGuideTourActive(false);
        } else if (mode === 'page') {
          closeGuide();
        } else {
          closeGuide();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, mode, pageId, closeGuide]);

  if (!open || typeof document === 'undefined') return null;

  const catalogTopics = pageId && pageGuide ? null : topics;
  const pageTips = pageGuide?.tips || [];

  const startTour = (from = 0) => {
    if (audience === 'admin') {
      const hash = (location.hash || '').replace(/^#\/?/, '');
      if (hash === 'login' || hash === 'registro' || hash === 'recuperar-contrasena') {
        void import('@/shared/auth/uiToast').then(({ showAuthToast }) => {
          showAuthToast(
            'Entra al panel con tu cuenta del local para ver cada control resaltado en la guía.',
            'ok',
          );
        });
      }
    }
    setSpotInstant(true);
    setTargetRect(null);
    setStep(from);
    setMode('tour');
  };

  const startPageTip = (tipIndex: number) => {
    const tip = pageTips[tipIndex];
    if (!tip) return;
    // Con o sin selector: abre el tip a pantalla completa (spotlight si hay ancla).
    setSpotInstant(true);
    setTargetRect(null);
    setSeeking(false);
    setStep(tipIndex);
    setMode('tour');
  };

  const tourHasSpot = mode === 'tour' && !!targetRect;
  const tourDockTop =
    mode === 'tour' &&
    !!targetRect &&
    targetRect.top + targetRect.height / 2 > window.innerHeight * 0.5;

  const dialogTitle =
    mode === 'hub'
      ? audience === 'admin'
        ? 'Guía del panel'
        : 'Guía de la app'
      : mode === 'page'
        ? pageGuide?.title || 'Guía de esta pantalla'
        : current?.title || 'Guía';

  const dialogSub =
    mode === 'hub'
      ? 'Manual corto: elige un tema o recorre la pantalla paso a paso.'
      : mode === 'page'
        ? 'Qué hace cada zona de esta pantalla (solo explicación; no envía pedidos).'
        : pageId && pageGuide
          ? `Tip ${step + 1} de ${pageTips.length}`
          : `Paso ${step + 1} de ${topics.length}`;

  const tourLen = pageId && pageGuide ? pageTips.length : topics.length;

  const dialog = (
    <div
      className={`wk-guide-dialog${mode === 'tour' ? ' wk-guide-dialog--tour' : ''}`}
      data-proto-live-ui="1"
      role="dialog"
      aria-modal="true"
      aria-label={dialogTitle}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="wk-guide-header">
        <div className="wk-guide-header__text">
          <h2 className="wk-guide-title">{dialogTitle}</h2>
          <p className="wk-guide-sub">{dialogSub}</p>
        </div>
        <button
          type="button"
          className="wk-guide-close"
          data-proto-live-ui="1"
          aria-label="Cerrar guía"
          onClick={closeGuide}
        >
          ×
        </button>
      </div>

      {mode === 'hub' ? (
        <>
          <div className="wk-guide-list">
            {catalogTopics?.map((t, i) => (
              <div
                key={t.id}
                role="button"
                tabIndex={0}
                className="wk-guide-card"
                data-proto-live-ui="1"
                onClick={() => startTour(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    startTour(i);
                  }
                }}
              >
                <div className="wk-guide-card__title">{t.title}</div>
                <div className="wk-guide-card__body">{t.body}</div>
              </div>
            ))}
          </div>
          <div className="wk-guide-footer">
            <button
              type="button"
              className="wk-guide-btn wk-guide-btn--primary"
              data-proto-live-ui="1"
              onClick={() => startTour(0)}
            >
              Recorrer paso a paso
            </button>
          </div>
        </>
      ) : mode === 'page' ? (
        <>
          <div className="wk-guide-list">
            {pageTips.map((tip, i) => (
              <div
                key={tip.id}
                role="button"
                tabIndex={0}
                className="wk-guide-card"
                data-proto-live-ui="1"
                onClick={() => startPageTip(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    startPageTip(i);
                  }
                }}
              >
                <div className="wk-guide-card__title">{tip.title}</div>
                <div className="wk-guide-card__body">{tip.body}</div>
                <div className="wk-guide-card__hint">
                  {tip.selector ? 'Ver en pantalla' : 'Leer tip'}
                </div>
              </div>
            ))}
          </div>
          <div className="wk-guide-footer">
            <p className="wk-guide-muted wk-guide-muted--note">
              ¿Buscas otro tema (fichas, cocina, Loyverse…)? Abre el catálogo completo del panel.
            </p>
            <button
              type="button"
              className="wk-guide-btn wk-guide-btn--ghost"
              data-proto-live-ui="1"
              onClick={() => {
                setPageId(undefined);
                setMode('hub');
              }}
            >
              Abrir catálogo general
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="wk-guide-body">
            <p>{current?.body}</p>
            {seeking ? (
              <p className="wk-guide-muted">Buscando el control en la pantalla…</p>
            ) : !targetRect && current?.selector && !current.selector.includes('__none__') ? (
              <p className="wk-guide-muted">
                No encontramos ese control ahora. Prueba Siguiente o vuelve al índice.
              </p>
            ) : null}
            <p className="wk-guide-muted wk-guide-muted--note">
              Solo explicación: la guía no envía pedidos ni confirma pagos.
            </p>
          </div>
          <div className="wk-guide-footer wk-guide-footer--tour">
            <span className="wk-guide-step">
              {step + 1} de {tourLen}
            </span>
            <div className="wk-guide-actions">
              <button
                type="button"
                className="wk-guide-btn wk-guide-btn--ghost"
                data-proto-live-ui="1"
                onClick={() => {
                  setSpotInstant(true);
                  setTargetRect(null);
                  if (step <= 0) {
                    setMode(pageId ? 'page' : 'hub');
                    setGuideTourActive(false);
                  } else {
                    setStep((s) => s - 1);
                  }
                }}
              >
                Anterior
              </button>
              <button
                type="button"
                className="wk-guide-btn wk-guide-btn--primary"
                data-proto-live-ui="1"
                onClick={() => {
                  setSpotInstant(true);
                  setTargetRect(null);
                  if (step >= tourLen - 1) {
                    setMode(pageId ? 'page' : 'hub');
                    setGuideTourActive(false);
                    return;
                  }
                  setStep((s) => s + 1);
                }}
              >
                {step >= tourLen - 1 ? 'Listo' : 'Siguiente'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return createPortal(
    <div
      className={[
        'wk-guide-overlay',
        mode === 'tour' ? 'wk-guide-overlay--tour' : '',
        tourDockTop ? 'wk-guide-overlay--tour-top' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-audience={audience}
      data-proto-live-ui="1"
      onClick={() => {
        if (mode === 'hub' || mode === 'page') closeGuide();
      }}
    >
      {mode === 'tour' ? <Spotlight rect={targetRect} instant={spotInstant || seeking} /> : null}
      {dialog}
    </div>,
    document.body,
  );
}

export default AppGuideHost;
