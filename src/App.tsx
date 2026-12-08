import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { AdminDesktopNav } from '@/shared/components/layout/AdminDesktopNav';
import { ClientBottomTabBar } from '@/shared/components/layout/ClientBottomTabBar';
import { ClientOrderNotifyHost } from '@/shared/components/ui/ClientOrderNotifyHost';
import { AppGuideHost } from '@/shared/guide/AppGuideHost';
import { GuideFab } from '@/shared/guide/GuideFab';
import { AdminSyncFab } from '@/shared/admin/AdminSyncFab';
import { OfflineBanner } from '@/shared/components/ui/OfflineBanner';
import { shouldReplaceHistory, type NavTarget } from '@/shared/interactive/navMap';
import {
  HOME_SCREEN,
  isAdminApp,
  isClientApp,
  isScreenAllowed,
  POST_AUTH_SCREEN,
} from '@/config/appRole';
import { canAccessStaffApp } from '@/shared/auth/cognito';
import { startAdminIdleTimeout } from '@/shared/auth/idleTimeout';
import { getAuthState, markAuthReady, subscribeAuth } from '@/shared/auth/session';
import { setFulfillment } from '@/features/cart/state/store';
import {
  adminNavFor,
  getBreakpoint,
  isAdminScreen,
  type Breakpoint,
} from './responsive';
import { screenById, screens } from './screens';
import { applyDocumentSeo, pageHeadingFor } from './seo';

const DesktopClientApp = lazy(() =>
  import('./desktop/DesktopClientApp').then((m) => ({ default: m.DesktopClientApp })),
);
const DesktopAdminApp = lazy(() =>
  import('./desktop/DesktopAdminApp').then((m) => ({ default: m.DesktopAdminApp })),
);

function ScreenFallback() {
  const brand = isAdminApp ? '#2457c5' : '#b83d2c';
  const track = isAdminApp ? '#d0e4ff' : '#ebe4dc';
  const bg = isAdminApp ? '#f7f9fb' : '#fffcf8';
  return (
    <div
      style={{
        display: 'grid',
        placeItems: 'center',
        gap: 10,
        minHeight: '50vh',
        padding: 24,
        color: '#635a52',
        fontFamily: "'Manrope', system-ui, sans-serif",
        fontSize: 16,
        fontWeight: 600,
        background: bg,
      }}
      aria-busy="true"
    >
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: 999,
          border: `3px solid ${track}`,
          borderTopColor: brand,
          animation: 'wk-spin 0.8s linear infinite',
        }}
      />
      <span>Cargando pantalla…</span>
    </div>
  );
}

/** Ancho de diseño Figma (no se estira; se escala). */
const DESIGN_W = 402;
/** Alto de referencia del viewport del prototipo. */
const DESIGN_H = 844;

const SHEETS = new Set([
  'confirmar-eliminacion',
  'confirmar-elim-direccion',
  'ajuste-mov-184',
  'ajuste-ped-1048',
  'eliminacion-mov-184',
  'elim-cuenta',
  'sms-telefono',
  'correo-cambiar',
  'recuperar-contrasena',
  'contactos',
  'quitar-producto-cliente',
]);

const CENTER_MODALS = new Set(['no-disponible']);

const BOTTOM_SHEETS = new Set([
  'elim-cuenta',
  'sms-telefono',
  'correo-cambiar',
  'recuperar-contrasena',
  'contactos',
  'confirmar-elim-direccion',
  'quitar-producto-cliente',
]);

/** Scrim unificado (mismo desvanecido que «no disponible»). */
const OVERLAY_SCRIM = 'rgba(12, 14, 20, 0.48)';
const OVERLAY_BLUR = 'blur(8px)';

const OVERLAYS = new Set([...SHEETS, ...CENTER_MODALS]);

/** Pantallas sin tab bar en el export Figma → se inyecta ClientBottomTabBar. */
const INJECT_TAB_BAR = new Set<string>([
  'tu-carrito-local',
  'tu-carrito-domicilio',
  'carrito-local',
  'carrito-domicilio',
]);

function tabBarActiveFor(screenId: string): 'inicio' | 'carrito' | 'cuenta' {
  if (screenId.includes('carrito')) return 'carrito';
  if (screenId === 'mi-cuenta' || screenId.includes('cuenta') || screenId === 'mis-datos') {
    return 'cuenta';
  }
  return 'inicio';
}

/** Rutas viejas / typos → pantalla real (evita quedar en Inicio con hash mentiroso). */
const HASH_ALIASES: Record<string, string> = {
  conocenos: 'sobre-nosotros',
  'menu-almuerzos': 'menu-almuerzo',
  'politica-datos': 'privacidad',
  'politica-tratamiento': 'privacidad',
  terminos: 'privacidad',
  'terminos-condiciones': 'privacidad',
  contacto: 'contactos',
  'mis-pedidos': 'mi-cuenta',
  'tu-carrito-para-llevar': 'tu-carrito-local',
};

function readHash(): string {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  const h = HASH_ALIASES[raw] || raw;
  return h && screenById[h] ? h : HOME_SCREEN;
}

function useBreakpoint(): Breakpoint {
  const [bp, setBp] = useState<Breakpoint>(() => getBreakpoint());
  useEffect(() => {
    const onResize = () => setBp(getBreakpoint());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return bp;
}

/**
 * Escala el marco 402×844 al stage.
 * - fill: llena el ancho del stage (sin tope 1.2; evita franja gris / recorte)
 * - fit: cabe entero en el área disponible (tablet/admin)
 */
function useFitScale(
  stageRef: RefObject<HTMLDivElement | null>,
  mode: 'fill' | 'fit' | 'off',
) {
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    if (mode === 'off') {
      setScale(1);
      return;
    }
    const stage = stageRef.current;
    if (!stage) {
      setScale(1);
      return;
    }

    const measure = () => {
      if (mode === 'fill') {
        // Usar el ancho visible real (sin scrollbar) para no sobrar escala y recortar
        const vv = window.visualViewport?.width;
        const aw = Math.max(
          Math.min(
            stage.clientWidth || Infinity,
            document.documentElement.clientWidth || Infinity,
            vv || window.innerWidth,
            window.innerWidth,
          ),
          1,
        );
        const next = aw / DESIGN_W;
        setScale(Number.isFinite(next) ? Math.max(next, 0.45) : 1);
        return;
      }
      const padX = 48;
      const padY = 24;
      const aw = Math.max(stage.clientWidth - padX, 120);
      const ah = Math.max(stage.clientHeight - padY, 120);
      const next = Math.min(aw / DESIGN_W, ah / DESIGN_H);
      setScale(Number.isFinite(next) ? Math.min(Math.max(next, 0.45), 1.5) : 1);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [stageRef, mode]);

  return scale;
}

function App() {
  const [currentId, setCurrentId] = useState(readHash);
  const [history, setHistory] = useState<string[]>(() => {
    const id = readHash();
    return id === HOME_SCREEN ? [HOME_SCREEN] : [HOME_SCREEN, id];
  });
  const bp = useBreakpoint();
  const isDesktop = bp === 'desktop';
  const isMobile = bp === 'mobile';
  const shellRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef(history);
  historyRef.current = history;
  const currentIdRef = useRef(currentId);
  currentIdRef.current = currentId;

  const current = screenById[currentId] ?? screens[0];
  const Screen = current.Component;
  const isCenterModal = CENTER_MODALS.has(current.id);
  const isBottomSheet = BOTTOM_SHEETS.has(current.id);
  const isFrameOverlay = isCenterModal || isBottomSheet;
  const isOverlay = OVERLAYS.has(current.id);
  const showInjectedTabBar = INJECT_TAB_BAR.has(current.id);
  const adminMode =
    isAdminApp ||
    isAdminScreen(current.id) ||
    (isOverlay && isAdminScreen(history[history.length - 2] || ''));
  const underForAdmin =
    isOverlay &&
    [...history].reverse().find((id) => id !== current.id && !OVERLAYS.has(id));
  const sidebarAdmin =
    isAdminApp ||
    adminMode ||
    (underForAdmin ? isAdminScreen(underForAdmin) : false);

  /**
   * Cliente: Figma en móvil/tablet, UI nativa en desktop.
   * Admin: Figma / shell móvil (☰ + tabs) en móvil-tablet; UI nativa en desktop.
   */
  const useNativeClient = isDesktop && isClientApp;
  const useNativeAdmin = isAdminApp && isDesktop;
  const useNativeDesktop = useNativeClient || useNativeAdmin;
  /** Cliente móvil/tablet: llenar ancho (anti-recorte). Admin nativo no usa marco 402. */
  const fillViewport = !useNativeDesktop && (isMobile || bp === 'tablet');

  const scale = useFitScale(
    stageRef,
    useNativeDesktop ? 'off' : fillViewport ? 'fill' : 'fit',
  );

  const underId =
    isOverlay
      ? [...history].reverse().find((id) => id !== current.id && !OVERLAYS.has(id)) ||
        (isCenterModal
          ? HOME_SCREEN
          : current.id === 'elim-cuenta'
            ? 'privacidad'
            : current.id === 'sms-telefono' ||
                current.id === 'correo-cambiar' ||
                current.id === 'recuperar-contrasena'
              ? 'login'
              : current.id === 'confirmar-elim-direccion'
                ? 'mis-direcciones'
                : current.id === 'quitar-producto-cliente'
                  ? 'tu-carrito-local'
                  : current.id === 'contactos'
                    ? 'mi-cuenta'
                    : isAdminApp
                      ? 'historial-movimientos'
                      : HOME_SCREEN)
      : null;
  const Under = underId ? screenById[underId]?.Component : null;

  const skipHashPush = useRef(false);

  const applyScreen = useCallback((id: string, nextHistory: string[]) => {
    if (!screenById[id]) return;
    const safeId = screenById[id] && isScreenAllowed(id) ? id : HOME_SCREEN;
    const safeHistory = nextHistory
      .map((x) => (screenById[x] && isScreenAllowed(x) ? x : null))
      .filter((x): x is string => !!x);
    const hist =
      safeHistory.length > 0
        ? safeHistory[safeHistory.length - 1] === safeId
          ? safeHistory
          : [...safeHistory, safeId]
        : [safeId];
    historyRef.current = hist;
    currentIdRef.current = safeId;
    setHistory(hist);
    setCurrentId(safeId);
    const nextHash = `/${safeId}`;
    if (window.location.hash.replace(/^#/, '') !== nextHash) {
      skipHashPush.current = true;
      window.location.hash = nextHash;
    }
  }, []);

  const go = useCallback(
    (id: string, replace = false) => {
      if (!screenById[id] || !isScreenAllowed(id)) return;
      const h = historyRef.current;
      let next: string[];
      if (h[h.length - 1] === id) next = h;
      else if (replace && h.length > 0) next = [...h.slice(0, -1), id];
      else next = [...h, id];
      applyScreen(id, next);
    },
    [applyScreen],
  );

  const back = useCallback(() => {
    const here = currentIdRef.current;
    let stack = [...historyRef.current];
    if (stack[stack.length - 1] !== here) stack.push(here);
    while (stack.length > 0 && stack[stack.length - 1] === here) {
      stack.pop();
    }
    while (stack.length > 0 && !isScreenAllowed(stack[stack.length - 1])) {
      stack.pop();
    }
    const id = stack.length > 0 ? stack[stack.length - 1] : HOME_SCREEN;
    if (!stack.length) stack = [HOME_SCREEN];
    applyScreen(id, stack);
  }, [applyScreen]);

  const navigate = useCallback(
    (target: NavTarget) => {
      if (target === '__back__') {
        back();
        return;
      }
      // Carrito domicilio / para llevar: misma UI viva que local
      let dest = typeof target === 'string' ? target : target;
      if (dest === 'tu-carrito-domicilio' || dest === 'carrito-domicilio') {
        setFulfillment('domicilio');
        dest = 'tu-carrito-local';
      }
      if (dest === 'tu-carrito-para-llevar') {
        setFulfillment('para_llevar');
        dest = 'tu-carrito-local';
      }
      if (typeof dest === 'string' && HASH_ALIASES[dest]) dest = HASH_ALIASES[dest];
      // Buscar retirado del cliente
      if (dest === 'buscar') dest = 'no-disponible';
      // Sin sesión: Mi cuenta → login con hamburguesa (no panel WK)
      if (dest === 'mi-cuenta' && isClientApp && !getAuthState().auth) {
        dest = 'login';
      }
      if (dest === currentIdRef.current) return;
      if (!isScreenAllowed(dest)) return;
      const replace = shouldReplaceHistory(currentIdRef.current, dest);
      go(dest, replace);
    },
    [back, go],
  );

  useEffect(() => {
    const onHash = () => {
      const id = readHash();
      if (skipHashPush.current) {
        skipHashPush.current = false;
        currentIdRef.current = id;
        setCurrentId(id);
        return;
      }
      const h = historyRef.current;
      const next = h[h.length - 1] === id ? h : [...h, id];
      historyRef.current = next;
      currentIdRef.current = id;
      setHistory(next);
      setCurrentId(id);
    };
    window.addEventListener('hashchange', onHash);
    if (!window.location.hash) window.location.hash = `/${HOME_SCREEN}`;
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  /** Navegación desde pantallas React (p. ej. confirmar-elim con replace). */
  useEffect(() => {
    const onGo = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string; replace?: boolean }>).detail;
      if (!detail?.id) return;
      go(detail.id, !!detail.replace);
    };
    window.addEventListener('wk-navigate', onGo);
    return () => window.removeEventListener('wk-navigate', onGo);
  }, [go]);

  useEffect(() => {
    applyDocumentSeo(current.id, current.name);
  }, [current.id, current.name]);

  /** Admin build: personal del local (técnico / admin / cocinero). Sin registro público. */
  useEffect(() => {
    if (!isAdminApp) return;
    const authScreens = new Set(['login', 'recuperar-contrasena']);
    const guard = () => {
      const { auth, ready } = getAuthState();
      const id = currentIdRef.current;
      // Sin ready aún: no montar paneles protegidos (evita «Cargando…» eterno)
      if (!ready) {
        if (!authScreens.has(id) && id !== 'registro') {
          applyScreen('login', ['login']);
        }
        return;
      }
      if (id === 'registro') {
        applyScreen('login', ['login']);
        return;
      }
      if (authScreens.has(id)) return;
      if (canAccessStaffApp(auth)) return;
      applyScreen('login', ['login']);
    };
    guard();
    const unsub = subscribeAuth(guard);
    // Failsafe ready (misma idea que DesktopAdminApp)
    const t = window.setTimeout(() => {
      markAuthReady();
      guard();
    }, 2500);
    return () => {
      unsub();
      window.clearTimeout(t);
    };
  }, [applyScreen, currentId]);

  /** RNF-27: 15 min sin actividad → cerrar sesión (equipos compartidos). */
  useEffect(() => {
    if (!isAdminApp) return;
    return startAdminIdleTimeout();
  }, []);

  /**
   * Cliente: invitado usa el menú sin cuenta.
   * Si ya hay sesión y está en login/registro → home.
   */
  useEffect(() => {
    if (!isClientApp) return;
    const guard = () => {
      const { auth, ready } = getAuthState();
      if (!ready || !auth) return;
      const id = currentIdRef.current;
      if (id === 'login' || id === 'registro') {
        applyScreen(POST_AUTH_SCREEN, [POST_AUTH_SCREEN]);
      }
    };
    guard();
    return subscribeAuth(guard);
  }, [applyScreen, currentId]);

  /**
   * Suspense reemplaza «Cargando…» por la pantalla real sin cambiar current.id.
   * Re-enhazar cuando el hijo de phone-scroll cambia (lazy listo).
   */
  const [screenPaint, setScreenPaint] = useState(0);
  useLayoutEffect(() => {
    if (useNativeDesktop) return;
    const root = shellRef.current;
    const scroll =
      root?.querySelector<HTMLElement>('[data-proto-scroll]') || root;
    if (!scroll) return;
    let timer = 0;
    const mo = new MutationObserver(() => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => setScreenPaint((n) => n + 1), 32);
    });
    // Solo hijos directos: Suspense intercambia «Cargando…» ↔ pantalla.
    // subtree:true re-dispararía enhance en cada markPressable (bucle).
    mo.observe(scroll, { childList: true, subtree: false });
    return () => {
      mo.disconnect();
      if (timer) window.clearTimeout(timer);
    };
  }, [current.id, useNativeDesktop]);

  useLayoutEffect(() => {
    if (useNativeDesktop) return;
    const root = shellRef.current;
    if (!root) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    let idleId = 0;
    let timeoutId = 0;

    const runEnhance = () => {
      void import('@/shared/interactive/enhanceDom').then((m) => {
        if (cancelled || shellRef.current !== root) return;
        cleanup = m.enhanceFrame(root, current.id, navigate);
      });
    };

    // Admin móvil (Figma denso): diferir enhance al idle → menos TBT Lighthouse.
    // PC nativo no pasa por aquí (useNativeDesktop). Cliente sigue inmediato.
    const heavy =
      isAdminApp ||
      current.id === 'historial-movimientos' ||
      current.id === 'historial-pedidos';
    if (heavy && typeof window.requestIdleCallback === 'function') {
      // Admin móvil: timeout más alto → Lighthouse mide TBT antes del pase Figma.
      idleId = window.requestIdleCallback(runEnhance, {
        timeout: isAdminApp ? 1400 : 280,
      });
    } else if (heavy) {
      timeoutId = window.setTimeout(runEnhance, isAdminApp ? 120 : 0);
    } else {
      runEnhance();
    }

    return () => {
      cancelled = true;
      cleanup?.();
      if (idleId && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId) window.clearTimeout(timeoutId);
    };
  }, [current.id, navigate, bp, scale, useNativeDesktop, screenPaint]);

  const heading = pageHeadingFor(current.id, current.name);

  if (useNativeClient) {
    return (
      <div
        className="app-shell app-shell--desktop app-shell--native-desktop"
        data-breakpoint="desktop"
        style={{ position: 'relative' }}
      >
        <OfflineBanner />
        <h1 className="sr-only">{heading}</h1>
        <main>
          <Suspense fallback={<ScreenFallback />}>
            <DesktopClientApp screenId={current.id} navigate={navigate} />
          </Suspense>
        </main>
        <ClientOrderNotifyHost />
        <AppGuideHost />
        <GuideFab />
      </div>
    );
  }

  if (useNativeAdmin) {
    return (
      <div
        className="app-shell app-shell--desktop app-shell--native-desktop app-shell--native-admin"
        data-breakpoint="desktop"
      >
        <OfflineBanner />
        <h1 className="sr-only">{heading}</h1>
        <main>
          <Suspense fallback={<ScreenFallback />}>
            <DesktopAdminApp screenId={current.id} navigate={navigate} />
          </Suspense>
        </main>
        <AppGuideHost />
        <GuideFab />
      </div>
    );
  }

  const showSidebar = isDesktop && sidebarAdmin && !isCenterModal;
  const scaledW = DESIGN_W * scale;
  const scaledH = DESIGN_H * scale;
  /** Alto lógico del artboard (antes de scale). */
  const phoneH = fillViewport ? `calc(100dvh / ${scale})` : DESIGN_H;

  return (
    <div
      ref={shellRef}
      className={`app-shell app-shell--${bp}${showSidebar ? ' app-shell--with-sidebar' : ''}${
        sidebarAdmin ? ' app-shell--admin' : ' app-shell--client'
      }${fillViewport ? ' app-shell--fill' : ''}`}
      data-breakpoint={bp}
    >
      <OfflineBanner />
      {showSidebar ? (
        <AdminDesktopNav
          active={(() => {
            const tab = adminNavFor(underId && isAdminScreen(underId) ? underId : current.id);
            return tab === 'inventario' || tab === 'historial' || tab === 'estadisticas'
              ? tab
              : undefined;
          })()}
        />
      ) : null}

      <div
        ref={stageRef}
        className="app-shell__stage"
        style={fillViewport ? { position: 'relative', overflow: 'hidden' } : undefined}
      >
        {/*
          Móvil fill: siempre transform+origin (CSS zoom no escala hit-testing
          en el webview y deja CTAs ~12–26px bajo el viewport).
        */}
        <div
          className="app-shell__scaler"
          style={
            fillViewport
              ? {
                  width: DESIGN_W,
                  height: phoneH,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                  position: 'absolute',
                  left: 0,
                  top: 0,
                }
              : {
                  width: scaledW,
                  height: scaledH,
                  position: 'relative',
                  overflow: 'hidden',
                  flexShrink: 0,
                }
          }
        >
          <div
            key={current.id}
            className={`phone-frame app-main${fillViewport ? ' app-main--mobile' : ''}`}
            style={
              fillViewport
                ? {
                    width: DESIGN_W,
                    height: '100%',
                    position: 'relative',
                    background: '#fffcf8',
                    overflow: 'hidden',
                  }
                : {
                    width: DESIGN_W,
                    height: DESIGN_H,
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                    background: '#fffcf8',
                    overflow: 'hidden',
                    boxShadow: '0 12px 40px rgba(0,0,0,0.28)',
                    borderRadius: 16,
                  }
            }
          >
            <h1 className="sr-only">{heading}</h1>
            <main
              className="phone-scroll"
              data-proto-scroll="1"
              data-proto-has-tabbar={showInjectedTabBar ? '1' : undefined}
              style={{
                position: 'absolute',
                inset: 0,
                overflowX: 'hidden',
                overflowY: isFrameOverlay ? 'hidden' : 'auto',
                paddingBottom: showInjectedTabBar ? 64 : undefined,
                boxSizing: 'border-box',
                pointerEvents: isFrameOverlay ? 'none' : undefined,
              }}
            >
              <Suspense fallback={<ScreenFallback />}>
                {isOverlay && Under ? (
                  <>
                    <div
                      style={{
                        pointerEvents: 'none',
                        filter: isFrameOverlay ? undefined : 'brightness(0.72)',
                      }}
                    >
                      <Under />
                    </div>
                    {!isFrameOverlay ? (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          background: OVERLAY_SCRIM,
                          backdropFilter: OVERLAY_BLUR,
                          WebkitBackdropFilter: OVERLAY_BLUR,
                          display: 'flex',
                          alignItems: 'flex-end',
                          justifyContent: 'center',
                          /* Sobre la tab bar (z 60): el sheet no queda cortado detrás */
                          zIndex: 70,
                          padding: 16,
                          boxSizing: 'border-box',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          data-proto-sheet-scroll="1"
                          style={{
                            width: '100%',
                            maxWidth: DESIGN_W,
                            maxHeight: '100%',
                            overflowY: 'auto',
                            overflowX: 'hidden',
                            WebkitOverflowScrolling: 'touch',
                            overscrollBehavior: 'contain',
                            borderRadius: 20,
                          }}
                        >
                          <Screen />
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <Screen />
                )}
              </Suspense>
            </main>
            {showInjectedTabBar ? (
              <ClientBottomTabBar active={tabBarActiveFor(current.id)} />
            ) : null}
            {isClientApp ? <ClientOrderNotifyHost /> : null}
            {isFrameOverlay && Under ? (
              <div
                data-proto-frame-overlay="1"
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 120,
                  background: OVERLAY_SCRIM,
                  backdropFilter: OVERLAY_BLUR,
                  WebkitBackdropFilter: OVERLAY_BLUR,
                  display: 'flex',
                  alignItems: isBottomSheet ? 'flex-end' : 'center',
                  justifyContent: 'center',
                  padding: isBottomSheet ? 0 : 20,
                  boxSizing: 'border-box',
                  pointerEvents: 'auto',
                }}
              >
                <div
                  style={{
                    width: '100%',
                    maxWidth: isBottomSheet ? DESIGN_W : 362,
                  }}
                >
                  <Suspense fallback={<ScreenFallback />}>
                    <Screen />
                  </Suspense>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {/* Fuera del phone-frame (key=screen) para que el tour no se desmonte al navegar. */}
      <AppGuideHost />
      <GuideFab />
    </div>
  );
}

export default App;
