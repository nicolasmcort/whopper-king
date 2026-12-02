import type { ReactNode } from 'react';
import { ClientCartIconOutline } from '@/shared/components/ui/ClientCartIcon';
import { ClientHomeIcon, ClientUserIcon } from '@/shared/components/ui/ClientUiIcons';

const MUTED = '#635a52';
const ACTIVE = '#b83d2c';

type TabId = 'inicio' | 'carrito' | 'cuenta';

type Props = {
  active?: TabId | 'buscar';
};

function TabIcon({
  label,
  active,
  children,
}: {
  label: string;
  active: boolean;
  children: ReactNode;
}) {
  const color = active ? ACTIVE : MUTED;
  return (
    <div
      data-proto-action={label}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 44,
        height: 48,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        flexShrink: 0,
        cursor: 'pointer',
      }}
    >
      <div
        style={{
          width: 24,
          height: 24,
          overflow: 'visible',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {children}
      </div>
      <span
        style={{
          fontFamily: "'Inter', system-ui, sans-serif",
          color,
          whiteSpace: 'pre',
          fontSize: 10,
          fontWeight: active ? 700 : 500,
          lineHeight: '12px',
        }}
      >
        {label}
      </span>
    </div>
  );
}

/** Barra inferior Inicio / Carrito / Mi cuenta (sin Buscar; Carrito al centro). */
export function ClientBottomTabBar({ active = 'inicio' }: Props) {
  return (
    <div
      data-figma-id="505:1853"
      data-proto-fixed-tabbar="1"
      style={{
        background: '#ffffff',
        boxShadow: 'inset 0 1px 0 0 #ebe4dc',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        /* absolute en el phone-frame (pinClientTabBar clona/ancla).
           Evita fixed+transform que a veces estira un panel blanco sobre el contenido. */
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        top: 'auto',
        width: '100%',
        maxWidth: 402,
        height: 60,
        maxHeight: 60,
        zIndex: 60,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-around',
          padding: '6px 12px 8px',
          boxSizing: 'border-box',
          height: 60,
          flexShrink: 0,
        }}
      >
        <div data-guide="client-tab-inicio" style={{ flex: 1, minWidth: 0 }}>
          <TabIcon label="Inicio" active={active === 'inicio'}>
            <ClientHomeIcon size={20} color={active === 'inicio' ? ACTIVE : MUTED} />
          </TabIcon>
        </div>
        <div data-guide="client-cart" style={{ flex: 1, minWidth: 0 }}>
          <TabIcon label="Carrito" active={active === 'carrito'}>
            <ClientCartIconOutline size={20} color={active === 'carrito' ? ACTIVE : MUTED} />
          </TabIcon>
        </div>
        <div data-guide="client-account" style={{ flex: 1, minWidth: 0 }}>
          <TabIcon label="Mi cuenta" active={active === 'cuenta'}>
            <ClientUserIcon size={20} color={active === 'cuenta' ? ACTIVE : MUTED} />
          </TabIcon>
        </div>
      </div>
    </div>
  );
}

export default ClientBottomTabBar;
