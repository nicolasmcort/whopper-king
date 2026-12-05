import React, { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import {
  getAddresses,
  getDefaultAddress,
  splitAddrParts,
  subscribeAddresses,
  type SavedAddress,
} from '@/shared/account/addresses';
import { getAccountContact, subscribeProfile } from '@/shared/account/profile';
import { performLogout } from '@/shared/auth/accountLifecycle';
import { getAuthState, subscribeAuth } from '@/shared/auth/session';
import { ClientBottomTabBar } from '@/shared/components/layout/ClientBottomTabBar';
import {
  ClientBagIcon,
  ClientChevronRightIcon,
  ClientHeadsetIcon,
  ClientHeadphonesIcon,
  ClientLogoutIcon,
  ClientPinIcon,
  ClientShieldIcon,
} from '@/shared/components/ui/ClientUiIcons';
import { navigateApp } from '@/shared/nav/navigateApp';
import { isVenueOpen, VENUE, VENUE_HOURS } from '@/shared/venue';

const CORAL = '#b83d2c';
const INK = '#29241f';
const MUTED = '#635a52';
const CREAM = '#fffcf8';
const LINE = '#ebe4dc';
const PILL = '#f5efe7';
const FONT = "'Inter', system-ui, sans-serif";

function formatAddressCount(n: number): string {
  if (n <= 0) return 'Ninguna guardada';
  if (n === 1) return '1 guardada';
  return `${n} guardadas`;
}

function formatDefaultTitle(addr: SavedAddress | undefined): string {
  if (!addr) return 'Sin dirección predeterminada';
  const street = splitAddrParts(addr.line)[0] || addr.line;
  return `${addr.name} - ${street}`;
}

function formatDefaultSubtitle(addr: SavedAddress | undefined): string {
  if (!addr) return 'Agrega una dirección para domicilios';
  const lineParts = splitAddrParts(addr.line);
  const detailParts = splitAddrParts(addr.detail);
  const barrio = lineParts.slice(1).join(' - ') || detailParts[0] || '';
  const place = barrio || 'Pasto';
  return place.toLowerCase().includes('pasto') ? place : `${place} - Pasto`;
}

function profileInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'WK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

const sectionTitle: CSSProperties = {
  fontFamily: FONT,
  fontSize: 16,
  fontWeight: 700,
  lineHeight: '24px',
  color: INK,
  margin: 0,
};

const eyebrow: CSSProperties = {
  fontFamily: FONT,
  fontSize: 12,
  fontWeight: 700,
  lineHeight: '16px',
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: CORAL,
  margin: 0,
};

const bodyStrong: CSSProperties = {
  fontFamily: FONT,
  fontSize: 14,
  fontWeight: 700,
  lineHeight: '20px',
  color: INK,
  margin: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
};

const bodyMuted: CSSProperties = {
  fontFamily: FONT,
  fontSize: 12,
  fontWeight: 400,
  lineHeight: '16px',
  color: MUTED,
  margin: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
};

const chipBtn: CSSProperties = {
  flex: '0 0 auto',
  minHeight: 44,
  minWidth: 44,
  padding: '0 14px',
  borderRadius: 8,
  background: '#faf5f0',
  boxShadow: `inset 0 0 0 1px ${LINE}`,
  border: 'none',
  fontFamily: FONT,
            fontSize: 14,
            fontWeight: 600,
  color: INK,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  boxSizing: 'border-box',
};

function IconBubble({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        width: 40,
        height: 40,
        flex: '0 0 40px',
        borderRadius: 9999,
        background: PILL,
        display: 'grid',
        placeItems: 'center',
      }}
    >
      {children}
          </div>
  );
}

function QuickCard({
  title,
  subtitle,
  icon,
  onClick,
  ariaLabel,
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  onClick?: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      data-proto-live-ui="1"
      onClick={onClick}
      style={{
        flex: '1 1 0',
                    minWidth: 0,
        minHeight: 64,
        margin: 0,
        border: 'none',
        background: PILL,
              borderRadius: 12,
        padding: '10px 12px',
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        cursor: onClick ? 'pointer' : 'default',
        textAlign: 'left',
      }}
    >
      <div
        style={{
          width: 40,
          height: 40,
          flex: '0 0 40px',
          borderRadius: 9999,
          background: '#fff',
          boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {icon}
                </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            fontFamily: FONT,
            fontSize: 14,
            fontWeight: 600,
            lineHeight: '18px',
            color: INK,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {title}
              </div>
        <div
          style={{
            fontFamily: FONT,
            fontSize: 12,
                      fontWeight: 400,
            lineHeight: '16px',
            color: MUTED,
            marginTop: 2,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {subtitle}
                </div>
              </div>
    </button>
  );
}

function InfoRow({
  icon,
  eyebrowText,
  title,
  lines,
  action,
}: {
  icon: ReactNode;
  eyebrowText?: string;
  title: string;
  lines: ReactNode[];
  action?: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 12,
        padding: '8px 0',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <IconBubble>{icon}</IconBubble>
      <div style={{ flex: 1, minWidth: 0 }}>
        {eyebrowText ? <p style={eyebrow}>{eyebrowText}</p> : null}
        <p style={{ ...bodyStrong, marginTop: eyebrowText ? 2 : 0 }}>{title}</p>
        {lines.map((line, i) => (
          <div key={i} style={{ marginTop: 2 }}>
            {line}
            </div>
        ))}
          </div>
      {action ? <div style={{ flex: '0 0 auto', alignSelf: 'center' }}>{action}</div> : null}
                </div>
  );
}

function NavRow({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        width: '100%',
        minHeight: 56,
        padding: '10px 0',
        border: 'none',
        background: 'transparent',
        cursor: onClick ? 'pointer' : 'default',
        textAlign: 'left',
        boxSizing: 'border-box',
      }}
    >
      <IconBubble>{icon}</IconBubble>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={bodyStrong}>{title}</p>
        <p style={{ ...bodyMuted, marginTop: 2 }}>{subtitle}</p>
              </div>
      <div
        style={{
          width: 44,
          height: 44,
          flex: '0 0 44px',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <ClientChevronRightIcon size={14} color={MUTED} />
            </div>
    </button>
  );
}

export function MiCuenta() {
  const openNow = useMemo(() => isVenueOpen(), []);
  const statusColor = openNow ? '#34745c' : '#b45309';
  const statusLabel = openNow ? 'Abierto' : 'Cerrado';

  const [contact, setContact] = useState(() => getAccountContact());
  const [authed, setAuthed] = useState(() => !!getAuthState().auth);
  useEffect(() => subscribeProfile(() => setContact(getAccountContact())), []);
  useEffect(() => {
    const sync = () => {
      setAuthed(!!getAuthState().auth);
      setContact(getAccountContact());
    };
    sync();
    return subscribeAuth(sync);
  }, []);

  useEffect(() => {
    if (!authed) navigateApp('login', true);
  }, [authed]);

  const [addresses, setAddresses] = useState<SavedAddress[]>(() => getAddresses());
  useEffect(() => subscribeAddresses(() => setAddresses(getAddresses())), []);

  const defaultAddr = useMemo(
    () => addresses.find((a) => a.isDefault) || getDefaultAddress() || addresses[0],
    [addresses],
  );
  const addressCountLabel = formatAddressCount(addresses.length);
  const defaultTitle = formatDefaultTitle(defaultAddr);
  const defaultSubtitle = formatDefaultSubtitle(defaultAddr);

  const goAddresses = () => navigateApp('mis-direcciones');

  if (!authed) return null;

  return (
    <div
      data-figma-id="342:2069"
      data-proto-live-ui="mi-cuenta"
      style={{
        position: 'relative',
        width: '100%',
        background: CREAM,
        boxSizing: 'border-box',
        /* El padding de la tab lo pone pinClientTabBar en phone-scroll; aquí solo un respiro. */
        paddingBottom: 8,
      }}
    >
        <div
          style={{
            width: '100%',
            maxWidth: 430,
            margin: '0 auto',
            padding: '10px 16px 4px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            gap: 0,
          }}
        >
          {/* Perfil */}
          <button
            type="button"
            data-proto-action="mis datos"
            onClick={() => navigateApp('mis-datos')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              width: '100%',
              minHeight: 72,
              padding: '8px 0 14px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                flex: '0 0 56px',
                borderRadius: 9999,
                background: PILL,
                display: 'grid',
                placeItems: 'center',
                fontFamily: FONT,
                fontSize: 20,
                fontWeight: 700,
                color: CORAL,
              }}
            >
              {profileInitials(contact.nombre || contact.correo)}
              </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontFamily: FONT,
                  fontSize: 18,
                      fontWeight: 700,
                  lineHeight: '26px',
                  color: INK,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {contact.nombre || 'Tu cuenta'}
                </div>
              <div
                style={{
                  fontFamily: FONT,
                  fontSize: 16,
                    fontWeight: 400,
                  lineHeight: '22px',
                  color: MUTED,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {contact.telefono || contact.correo || 'Completa tus datos'}
              </div>
            </div>
            <div
              style={{
                width: 44,
                height: 44,
                flex: '0 0 44px',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <ClientChevronRightIcon size={14} color={MUTED} />
            </div>
          </button>

          <div style={{ height: 1, background: LINE, margin: '0 -16px', width: 'calc(100% + 32px)' }} />

          {/* Accesos rápidos */}
          <section style={{ paddingTop: 12 }}>
            <h2 style={sectionTitle}>Accesos rápidos</h2>
            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              <QuickCard
                ariaLabel="Mis direcciones"
                title="Direcciones"
                subtitle={addressCountLabel}
                icon={<ClientPinIcon size={18} color={CORAL} />}
                onClick={goAddresses}
              />
              <QuickCard
                ariaLabel="Contacto"
                title="Contacto"
                subtitle="WhatsApp y tel."
                icon={<ClientHeadphonesIcon size={18} color={CORAL} />}
                onClick={() => navigateApp('contactos')}
              />
          </div>
          </section>

          <div style={{ height: 1, background: LINE, margin: '18px -16px 0', width: 'calc(100% + 32px)' }} />

          {/* Entrega */}
          <section style={{ paddingTop: 12 }}>
            <h2 style={sectionTitle}>Entrega</h2>
            <InfoRow
              icon={<ClientPinIcon size={18} color={CORAL} />}
              eyebrowText="Dirección predeterminada"
              title={defaultTitle}
              lines={[<p key="sub" style={bodyMuted}>{defaultSubtitle}</p>]}
              action={
                <button type="button" data-proto-live-ui="1" aria-label="Cambiar dirección" onClick={goAddresses} style={chipBtn}>
                  Cambiar
                </button>
              }
            />
            <div style={{ height: 1, background: LINE }} />
            <InfoRow
              icon={<ClientBagIcon size={18} color={CORAL} />}
              eyebrowText="Restaurante"
              title="Whopper King"
              lines={[
                <p key="loc" style={bodyMuted}>
                  Pasto, Nariño, Las Cuadras
                </p>,
                <p key="hours" style={{ ...bodyMuted, WebkitLineClamp: 3 }}>
                  <span style={{ color: statusColor, fontWeight: 600 }}>{statusLabel}</span>
                  <span>{` ${VENUE_HOURS.label}`}</span>
                </p>,
              ]}
              action={
                <a
                  href={VENUE.mapsPlace}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-proto-href={VENUE.mapsPlace}
                  aria-label="Cómo llegar al restaurante"
                  style={chipBtn}
                >
                  Cómo llegar
                </a>
              }
            />
          </section>

          <div style={{ height: 1, background: LINE, margin: '4px -16px 0', width: 'calc(100% + 32px)' }} />

          {/* Cuenta */}
          <section style={{ paddingTop: 12 }}>
            <h2 style={sectionTitle}>Cuenta</h2>
            <NavRow
              icon={<ClientShieldIcon size={18} color={CORAL} />}
              title="Privacidad y datos"
              subtitle="Política, descarga y eliminación de cuenta"
              onClick={() => navigateApp('privacidad')}
            />
            <div style={{ height: 1, background: LINE }} />
            <NavRow
              icon={<ClientHeadsetIcon size={18} color={CORAL} />}
              title="¿Tienes una PQRS?"
              subtitle="Haz envío de ella por acá"
              onClick={() => navigateApp('pqrs')}
            />
          </section>

          <div style={{ height: 1, background: LINE, margin: '4px -16px 0', width: 'calc(100% + 32px)' }} />

          <div
            style={{
              paddingTop: 2,
              paddingBottom: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <button
              type="button"
              data-proto-action="cerrar sesion"
              data-proto-live-ui="1"
              onClick={() => {
                performLogout();
                navigateApp('whopper-inicio', true);
              }}
              style={{
                margin: '0 auto 2px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                minHeight: 40,
                padding: '8px 20px',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontFamily: FONT,
                fontSize: 14,
                      fontWeight: 600,
                color: CORAL,
              }}
            >
              <ClientLogoutIcon size={16} color={CORAL} />
              Cerrar sesión
            </button>

            <p
              style={{
                margin: 0,
                textAlign: 'center',
                fontFamily: FONT,
                      fontSize: 12,
                lineHeight: '16px',
                color: MUTED,
              }}
            >
              Comida 100% hecha con amor.
            </p>
              </div>
            </div>
      <ClientBottomTabBar active="cuenta" />
            </div>
  );
}

export default MiCuenta;
