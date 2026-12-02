import React, { useEffect, useState } from 'react';
import {
  clearAddressForDelete,
  clearAddressForEdit,
  getAddresses,
  markAddressForDelete,
  markAddressForEdit,
  setDefaultAddress,
  subscribeAddresses,
  type SavedAddress,
} from '@/shared/account/addresses';
import {
  ClientBackIcon,
  ClientBriefcaseIcon,
  ClientEditIcon,
  ClientHomeIcon,
  ClientMoreVerticalIcon,
  ClientPinIcon,
  ClientStarIcon,
  ClientTrashIcon,
} from '@/shared/components/ui/ClientUiIcons';
import { navigateApp } from '@/shared/nav/navigateApp';

function AddressIcon({ kind }: { kind: SavedAddress['kind'] }) {
  if (kind === 'work') return <ClientBriefcaseIcon size={20} color="#b83d2c" />;
  return <ClientHomeIcon size={20} color="#b83d2c" />;
}

function AddressOptionsMenu({
  open,
  onToggle,
  onSetDefault,
  onDelete,
  isDefault,
}: {
  open: boolean;
  onToggle: () => void;
  onSetDefault: () => void;
  onDelete: () => void;
  isDefault: boolean;
}) {
  const itemRow: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '12px 14px',
    fontFamily: "'Inter', system-ui, sans-serif",
    fontSize: 16,
    fontWeight: 500,
    lineHeight: '18px',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
  };

  return (
    <div style={{ position: 'relative', flexShrink: 0 }} data-proto-live-ui="1">
      <div
        role="button"
        aria-label="Opciones de dirección"
        data-proto-live-ui="1"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggle();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          background: '#f5efe7',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          zIndex: 5,
        }}
      >
        <ClientMoreVerticalIcon size={16} color="#29241f" />
      </div>
      {open ? (
        <div
          data-proto-live-ui="1"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: 42,
            right: 0,
            minWidth: 220,
            background: '#ffffff',
            borderRadius: 12,
            boxShadow: '0 10px 28px rgba(41, 36, 31, 0.16)',
            overflow: 'hidden',
            zIndex: 40,
          }}
        >
          <div
            role="button"
            aria-label="Usar como predeterminada"
            onClick={(e) => {
              e.stopPropagation();
              onSetDefault();
            }}
            style={{
              ...itemRow,
              color: isDefault ? '#635a52' : '#29241f',
              opacity: isDefault ? 0.65 : 1,
            }}
          >
            <ClientStarIcon size={18} color={isDefault ? '#b83d2c' : '#29241f'} />
            <span>{isDefault ? 'Ya es predeterminada' : 'Usar como predeterminada'}</span>
          </div>
          <div style={{ height: 1, background: '#ebe4dc', margin: '0 12px' }} />
          <div
            role="button"
            aria-label="Eliminar dirección"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            style={{ ...itemRow, color: '#b83d2c' }}
          >
            <ClientTrashIcon size={16} color="#b83d2c" />
            <span>Eliminar</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AddressCard({
  address,
  menuOpen,
  onToggleMenu,
  onEdit,
  onSetDefault,
  onDelete,
}: {
  address: SavedAddress;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onEdit: () => void;
  onSetDefault: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      data-proto-live-ui="1"
      style={{
        boxShadow: 'inset 0 -1px 0 0 #ebe4dc',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 8,
        padding: '18px 0',
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      <div style={{ display: 'flex', gap: 14, minWidth: 0, flex: 1 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 16,
            background: '#f5efe7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <AddressIcon kind={address.kind} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              style={{
                fontFamily: "'Manrope', system-ui, sans-serif",
                fontWeight: 700,
                fontSize: 16,
                lineHeight: '24px',
                color: '#29241f',
              }}
            >
              {address.name}
            </span>
            {address.isDefault ? (
              <span
                style={{
                  background: '#fff1eb',
                  borderRadius: 9999,
                  padding: '2px 8px',
                  fontFamily: "'Manrope', system-ui, sans-serif",
                  fontWeight: 700,
                  fontSize: 16,
                  lineHeight: '16.5px',
                  color: '#b83d2c',
                  letterSpacing: '0.275px',
                }}
              >
                Predeterminada
              </span>
            ) : null}
          </div>
          <span
            style={{
              fontFamily: "'Inter', system-ui, sans-serif",
              fontWeight: 500,
              fontSize: 16,
              lineHeight: '19px',
              color: '#29241f',
              whiteSpace: 'pre-wrap',
            }}
          >
            {address.line}
          </span>
          {address.detail ? (
            <span
              style={{
                fontFamily: "'Inter', system-ui, sans-serif",
                fontWeight: 400,
                fontSize: 16,
                lineHeight: '16px',
                color: '#635a52',
                whiteSpace: 'pre-wrap',
              }}
            >
              {address.detail}
            </span>
          ) : null}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
        <div
          role="button"
          aria-label={`Editar ${address.name}`}
          data-proto-live-ui="1"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onEdit();
          }}
          style={{
            width: 44,
            height: 44,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <ClientEditIcon size={18} color="#635a52" />
        </div>
        <AddressOptionsMenu
          open={menuOpen}
          onToggle={onToggleMenu}
          onSetDefault={onSetDefault}
          onDelete={onDelete}
          isDefault={address.isDefault}
        />
      </div>
    </div>
  );
}

export function MisDireccionesWhopperKing() {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<SavedAddress[]>(() => getAddresses());

  useEffect(() => subscribeAddresses(() => setAddresses(getAddresses())), []);

  useEffect(() => {
    // Evita reabrir confirmar-elim si quedó basura en sessionStorage
    clearAddressForDelete();
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const close = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('[aria-label="Opciones de dirección"], [data-proto-live-ui="1"]')) return;
      setOpenMenu(null);
    };
    const id = window.setTimeout(() => window.addEventListener('click', close, true), 0);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('click', close, true);
    };
  }, [openMenu]);

  const addNew = () => {
    clearAddressForEdit();
    navigateApp('agregar-direccion');
  };

  return (
    <div
      data-proto-live-ui="1"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: '100%',
        background: '#fffcf8',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '16px 20px 0',
          boxSizing: 'border-box',
        }}
      >
        <div
          role="button"
          aria-label="Volver"
          data-proto-live-ui="1"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            clearAddressForDelete();
            navigateApp('mi-cuenta');
          }}
          style={{
            width: 44,
            height: 44,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <ClientBackIcon size={22} color="#29241f" />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontFamily: "'Manrope', system-ui, sans-serif",
              fontWeight: 800,
              fontSize: 22,
              lineHeight: '30px',
              letterSpacing: '-0.4px',
              color: '#29241f',
            }}
          >
            Mis direcciones
          </div>
          <div
            style={{
              fontFamily: "'Inter', system-ui, sans-serif",
              fontSize: 16,
              lineHeight: '18px',
              color: '#635a52',
              marginTop: 2,
            }}
          >
            Elige dónde quieres recibir tus domicilios.
          </div>
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 96,
          bottom: 84,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '8px 20px 16px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ boxShadow: 'inset 0 1px 0 0 #ebe4dc', paddingTop: 1 }}>
          {addresses.length === 0 ? (
            <p
              style={{
                fontFamily: "'Inter', system-ui, sans-serif",
                fontSize: 16,
                color: '#635a52',
                textAlign: 'center',
                padding: '32px 12px',
              }}
            >
              Aún no tienes direcciones guardadas.
            </p>
          ) : (
            addresses.map((addr) => (
              <AddressCard
                key={addr.id}
                address={addr}
                menuOpen={openMenu === addr.id}
                onToggleMenu={() =>
                  setOpenMenu((cur) => (cur === addr.id ? null : addr.id))
                }
                onEdit={() => {
                  markAddressForEdit(addr.id);
                  navigateApp('agregar-direccion');
                }}
                onSetDefault={() => {
                  setDefaultAddress(addr.id);
                  setOpenMenu(null);
                }}
                onDelete={() => {
                  markAddressForDelete(addr.id);
                  setOpenMenu(null);
                  navigateApp('confirmar-elim-direccion');
                }}
              />
            ))
          )}
        </div>

        <div
          style={{
            background: '#f5efe7',
            boxShadow: 'inset 0 0 0 1px rgba(235, 228, 220, 0.4)',
            borderRadius: 16,
            display: 'flex',
            gap: 12,
            padding: '16px 17px',
            marginTop: 16,
            boxSizing: 'border-box',
          }}
        >
          <ClientPinIcon size={20} color="#b83d2c" />
          <span
            style={{
              fontFamily: "'Inter', system-ui, sans-serif",
              fontSize: 16,
              lineHeight: '19.5px',
              color: '#635a52',
              flex: 1,
            }}
          >
            Por ahora solo hacemos domicilios en Pasto. Próximamente habilitaremos más zonas de
            cobertura.
          </span>
        </div>
      </div>

      <div
        style={{
          background:
            'linear-gradient(180deg, rgba(255, 252, 248, 0) 0%, rgba(255, 252, 248, 0.95) 18%, #fffcf8 100%)',
          display: 'flex',
          padding: '16px 20px 20px',
          boxSizing: 'border-box',
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 20,
        }}
      >
        <button
          type="button"
          data-proto-live-ui="1"
          aria-label="Agregar nueva dirección"
          onClick={addNew}
          style={{
            width: '100%',
            border: 'none',
            background: '#b83d2c',
            borderRadius: 12,
            height: 52,
            boxShadow: '0 4px 12px rgba(237, 96, 71, 0.25)',
            cursor: 'pointer',
            fontFamily: "'Manrope', system-ui, sans-serif",
            fontWeight: 800,
            fontSize: 16,
            color: '#ffffff',
          }}
        >
          + Agregar nueva dirección
        </button>
      </div>
    </div>
  );
}

export default MisDireccionesWhopperKing;
