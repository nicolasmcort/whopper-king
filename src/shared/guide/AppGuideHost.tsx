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

function isVisible(el: HTMLElement): boolean {
  if (el.closest('[data-proto-tabbar-source]')) return false;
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
  const s = getComputedStyle(el);
  if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') {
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

function findBySelector(selector: string): HTMLElement | null {
  const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
  const candidates: HTMLElement[] = [];
  for (const sel of parts) {
    try {
      document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
        if (isVisible(el) && !el.closest('.wk-guide-overlay')) {
          candidates.push(el);
        }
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

function findTarget(topic: GuideTopic): HTMLElement | null {
  return findBySelector(topic.selector);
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

  const current: GuideTopic | undefined =
    mode === 'tour'
      ? pageId && pageGuide
        ? tipToTopic(pageGuide.tips[step] || pageGuide.tips[0], pageId)
        : topics[step]
      : undefined;

  const closeGuide = useCallback(() => {
    setOpen(false);
    setMode('hub');
    setTargetRect(null);
    setSeeking(false);
    setPageId(undefined);
    setGuideTourActive(false);
    window.dispatchEvent(new Event('wk-guide-closed'));
  }, []);

  const resolveTopicTarget = useCallback((topic: GuideTopic): HTMLElement | null => {
    let el = findTarget(topic);
    if (!el && topic.id === 'pago') {
      el =
        [...document.querySelectorAll<HTMLElement>('button, [role="button"], a')].find(
          (n) =>
            isVisible(n) &&
            !n.closest('.wk-guide-overlay') &&
            /nequi/i.test(n.textContent || ''),
        ) || null;
    }
    return el;
  }, []);

  const prepareStep = useCallback(
    async (topic: GuideTopic, cancelled: () => boolean) => {
      setSeeking(true);
      setSpotInstant(true);
      setTargetRect(null);

      // Antes de navegar: marca tour activo para que enhanceDom no envíe pedidos.
      setGuideTourActive(true);
      const hash = (location.hash || '').replace(/^#\/?/, '');
      if (topic.screen && hash !== topic.screen) {
        navigateGuideScreen(topic.screen);
        await new Promise((r) => setTimeout(r, 450));
      } else if (topic.screen) {
        await new Promise((r) => setTimeout(r, 80));
      }

      for (let i = 0; i < 24; i++) {
        if (cancelled()) return;
        const el = resolveTopicTarget(topic);
        if (el) {
          const r0 = el.getBoundingClientRect();
          const nearBottom = r0.top > window.innerHeight * 0.55;
          const inFixedChrome = !!el.closest(
            '[data-proto-fixed-tabbar], [data-proto-tabbar-clone], [data-proto-injected-tabbar]',
          );
          if (!inFixedChrome) {
            el.scrollIntoView({
              block: nearBottom ? 'nearest' : 'center',
              inline: 'nearest',
              behavior: 'smooth',
            });
            await new Promise((r) => setTimeout(r, 140));
          }
          if (cancelled()) return;
          const live = resolveTopicTarget(topic) || el;
          setTargetRect(live.getBoundingClientRect());
          setSeeking(false);
          requestAnimationFrame(() => setSpotInstant(false));
          return;
        }
        await new Promise((r) => setTimeout(r, 120));
      }
      if (cancelled()) return;
      if (topic.id === 'aviso' && !topic.selector.includes('__none__')) {
        const w = Math.min(320, window.innerWidth - 32);
        setTargetRect(
          new DOMRect((window.innerWidth - w) / 2, window.innerHeight - 120, w, 56),
        );
      } else {
        setTargetRect(null);
      }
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
        const pg = pageGuideFor(aud, detail.page);
        if (pg) {
          setPageId(detail.page);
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
      const el = resolveTopicTarget(current);
      setTargetRect(el ? el.getBoundingClientRect() : null);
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
    if (!tip.selector) {
      // Solo texto: queda en página, sin tour
      return;
    }
    setSpotInstant(true);
    setTargetRect(null);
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
                role={tip.selector ? 'button' : undefined}
                tabIndex={tip.selector ? 0 : undefined}
                className={`wk-guide-card${tip.selector ? '' : ' wk-guide-card--static'}`}
                data-proto-live-ui="1"
                onClick={() => {
                  if (tip.selector) startPageTip(i);
                }}
                onKeyDown={(e) => {
                  if (!tip.selector) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    startPageTip(i);
                  }
                }}
              >
                <div className="wk-guide-card__title">{tip.title}</div>
                <div className="wk-guide-card__body">{tip.body}</div>
                {tip.selector ? (
                  <div className="wk-guide-card__hint">Ver en pantalla</div>
                ) : null}
              </div>
            ))}
          </div>
          <div className="wk-guide-footer">
            <button
              type="button"
              className="wk-guide-btn wk-guide-btn--ghost"
              data-proto-live-ui="1"
              onClick={() => {
                setPageId(undefined);
                setMode('hub');
              }}
            >
              Catálogo general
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
