import {
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { accountInitials } from '@/shared/account/profile';
import { getAuthState } from '@/shared/auth/session';
import { navigateApp } from '@/shared/nav/navigateApp';
import './desktop.css';
import './admin-mobile-shell.css';

const ADMIN = '#2457c5';
const MUTED = '#64748b';

type TabId = 'inventario' | 'historial' | 'estadisticas';

type Props = {
  title: string;
  children: ReactNode;
  /** Tab inferior resaltada (null en pantallas del menú ☰). */
  activeTab?: TabId | null;
};

function MoreIcon() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 7h16M4 12h16M4 17h16"
        stroke={ADMIN}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </svg>
  );
}

function TabIcon({ id, active }: { id: TabId; active: boolean }) {
  const c = active ? ADMIN : MUTED;
  if (id === 'inventario') {
    return (
      <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M21 8H3v11a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V8Z"
          stroke={c}
          strokeWidth={1.7}
        />
        <path d="M3 8l2.5-4h13L21 8" stroke={c} strokeWidth={1.7} strokeLinejoin="round" />
        <path d="M12 12v5M9.5 14.5h5" stroke={c} strokeWidth={1.7} strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'historial') {
    return (
      <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx={12} cy={12} r={8} stroke={c} strokeWidth={1.7} />
        <path d="M12 8v4l3 2" stroke={c} strokeWidth={1.7} strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 19V10l3.5 2.5L12 7l3.5 4.5L19 9v10H5Z"
        stroke={c}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
    </svg>
  );
}

const TABS: { id: TabId; label: string; screen: string; action: string }[] = [
  { id: 'inventario', label: 'Inventario', screen: 'inventario', action: 'Inventario' },
  {
    id: 'historial',
    label: 'Historial',
    screen: 'historial-movimientos',
    action: 'Historial',
  },
  {
    id: 'estadisticas',
    label: 'Estadísticas',
    screen: 'numeros-negocio',
    action: 'Estadisticas',
  },
];

/**
 * Misma disposición que Inventario Figma: cabecera ☰ + título + avatar,
 * contenido scrolleable y barra inferior Inventario / Historial / Estadísticas.
 */
export function AdminMobileShell({ title, children, activeTab = null }: Props) {
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const initials = accountInitials(
    getAuthState().auth?.email?.slice(0, 2).toUpperCase() || '?',
  );

  useLayoutEffect(() => {
    const find = () =>
      document.querySelector<HTMLElement>('.app-shell--admin .phone-frame') ||
      document.querySelector<HTMLElement>('.phone-frame');
    const sync = () => {
      const el = find();
      // Quitar clon Figma de Inventario para no tapar Inventario/Historial/Estadísticas.
      el?.querySelectorAll(':scope > [data-proto-tabbar-clone]').forEach((node) => {
        node.remove();
      });
      setFrame((prev) => (prev === el ? prev : el));
    };
    sync();
    // El phone-frame a veces monta un tick después del shell (Suspense / scale).
    const id = window.setInterval(sync, 300);
    return () => window.clearInterval(id);
  }, []);

  const tabBar = (
    <nav
      className="wk-admin-mobile-tabs"
      data-wk-admin-mobile-tabs="1"
      data-proto-fixed-tabbar="1"
      aria-label="Admin"
    >
      {TABS.map((tab) => {
        const on = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            className={`wk-admin-mobile-tabs__btn${on ? ' is-active' : ''}`}
            data-proto-action={tab.action}
            data-guide={
              tab.id === 'inventario'
                ? 'admin-inventario'
                : tab.id === 'historial'
                  ? 'admin-pedidos'
                  : 'admin-stats'
            }
            aria-current={on ? 'page' : undefined}
            onClick={() => navigateApp(tab.screen)}
          >
            <TabIcon id={tab.id} active={on} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="wk-admin-mobile-shell dk dk--admin" data-proto-admin-mobile="1">
      <header className="wk-admin-mobile-top">
        <button
          type="button"
          className="wk-admin-mobile-more"
          data-proto-admin-more="1"
          data-proto-action="admin mas"
          data-guide="admin-mas"
          aria-label="Más opciones del panel"
          aria-haspopup="dialog"
        >
          <MoreIcon />
        </button>
        <h1 className="wk-admin-mobile-title">{title}</h1>
        <button
          type="button"
          className="wk-admin-mobile-avatar"
          data-proto-action="mi cuenta"
          aria-label="Mi cuenta"
          onClick={() => navigateApp('mi-cuenta')}
        >
          {initials}
        </button>
      </header>

      <div className="wk-admin-mobile-body">{children}</div>

      {frame ? createPortal(tabBar, frame) : null}
    </div>
  );
}

export default AdminMobileShell;
