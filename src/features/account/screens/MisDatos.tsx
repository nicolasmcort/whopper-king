import React, { useEffect, useState } from 'react';
import {
  getAccountContact,
  getNotifyChannel,
  saveAccountProfile,
  subscribeProfile,
} from '@/shared/account/profile';
import { HU001_FALTA, HU001_NO_GUARDO, updateMyCliente } from '@/shared/api/clientApi';
import { getAuthState, setCliente } from '@/shared/auth/session';
import { showAuthToast } from '@/shared/auth/uiToast';
import { ClientBackIcon, ClientShieldIcon } from '@/shared/components/ui/ClientUiIcons';
import { navigateApp } from '@/shared/nav/navigateApp';

const BG = '#fffcf8';
const INK = '#29241f';
const MUTED = '#635a52';
const CORAL = '#b83d2c';
const LINE = '#ebe4dc';
const FIELD_BG = '#ffffff';

const fontManrope: React.CSSProperties = {
  fontFamily: "'Manrope', system-ui, sans-serif",
};
const fontInter: React.CSSProperties = {
  fontFamily: "'Inter', system-ui, sans-serif",
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'WK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function FieldShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-proto-field-shell="1"
      style={{
        background: FIELD_BG,
        borderRadius: 12,
        boxShadow: 'inset 0 0 0 1px #ebe4dc',
        minHeight: 48,
        display: 'flex',
        alignItems: 'center',
        padding: '0 16px',
        boxSizing: 'border-box',
        width: '100%',
  minWidth: 0,
        position: 'relative',
      }}
    >
      {children}
    </div>
  );
}

export function MisDatos() {
  const [nombre, setNombre] = useState(() => getAccountContact().nombre);
  const [telefono, setTelefono] = useState(() => getAccountContact().telefono);
  const [correo, setCorreo] = useState(() => getAccountContact().correo);

  useEffect(() => {
    return subscribeProfile(() => {
      const c = getAccountContact();
      setNombre(c.nombre);
      setTelefono(c.telefono);
      setCorreo(c.correo);
    });
  }, []);

  const avatar = initials(nombre);

  const onSave = async (e?: React.MouseEvent | React.FormEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    const name = nombre.trim();
    const phone = telefono.trim();
    if (!name || phone.replace(/\D/g, '').length < 7) {
      showAuthToast(HU001_FALTA);
      return;
    }
    saveAccountProfile({
      nombre: name,
      telefono: phone,
      correo,
      notify: getNotifyChannel(),
    });
    const { cliente } = getAuthState();
    if (cliente?.id_cliente) {
      try {
        const me = await updateMyCliente(cliente.id_cliente, {
          nombre: name,
          telefono: phone,
          correo: correo.trim() || undefined,
        });
        setCliente(me);
      } catch (err) {
        showAuthToast(err instanceof Error ? err.message : HU001_NO_GUARDO);
        return;
      }
    }
    showAuthToast('Cambios aplicados', 'ok');
    navigateApp('mi-cuenta');
  };

  const inputStyle: React.CSSProperties = {
    ...fontInter,
    flex: 1,
      minWidth: 0,
    width: '100%',
    border: 'none',
    outline: 'none',
    background: 'transparent',
    fontSize: 16,
    fontWeight: 400,
    color: INK,
    padding: '12px 0',
    margin: 0,
  };

  return (
    <div
      data-proto-live-ui="mis-datos"
      style={{
        background: BG,
        width: '100%',
        minHeight: '100%',
        ...fontInter,
        color: INK,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '12px 20px 4px',
          boxSizing: 'border-box',
          height: 52,
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          aria-label="Volver"
          data-proto-action="volver"
          onClick={() => navigateApp('mi-cuenta')}
          style={{
            width: 44,
            height: 44,
            border: 'none',
            background: 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
          }}
        >
          <ClientBackIcon size={20} color={INK} />
        </button>
        <span
          style={{
            ...fontManrope,
                fontSize: 22,
            fontWeight: 700,
            letterSpacing: '-0.4px',
            lineHeight: '30px',
          }}
        >
          Mis datos
            </span>
      </div>

      <form
        data-proto-live-ui="mis-datos-form"
        onSubmit={onSave}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px 20px 28px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0 4px' }}>
          <div
            style={{
              width: 80,
              height: 80,
                borderRadius: 40,
              background: '#f5efe7',
              boxShadow: 'inset 0 0 0 3px #fff1eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              style={{
                ...fontManrope,
                color: CORAL,
                fontSize: 28,
                fontWeight: 700,
                lineHeight: '36px',
              }}
            >
              {avatar}
              </span>
          </div>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ ...fontInter, fontSize: 15, fontWeight: 500, color: MUTED }}>
            Nombre completo
                </span>
          <FieldShell>
            <input
              className="proto-field"
              name="nombre"
              autoComplete="name"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              aria-label="Nombre completo"
              style={inputStyle}
            />
          </FieldShell>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ ...fontInter, fontSize: 15, fontWeight: 500, color: MUTED }}>Celular</span>
          <FieldShell>
            <input
              className="proto-field"
              name="telefono"
              type="tel"
              autoComplete="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              aria-label="Celular"
              style={inputStyle}
            />
          </FieldShell>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ ...fontInter, fontSize: 15, fontWeight: 500, color: MUTED }}>Correo</span>
          <FieldShell>
            <input
              className="proto-field"
              name="correo"
              type="email"
              autoComplete="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              aria-label="Correo"
              style={inputStyle}
            />
          </FieldShell>
        </label>

        <div style={{ height: 1, background: LINE }} />

        <div
          style={{
            background: '#f5efe7',
            borderRadius: 12,
            padding: '14px 16px 14px 48px',
            position: 'relative',
            boxSizing: 'border-box',
          }}
        >
          <span style={{ position: 'absolute', left: 15, top: 16 }}>
            <ClientShieldIcon size={20} color={CORAL} />
          </span>
          <p
            style={{
              margin: 0,
              ...fontInter,
              fontSize: 16,
              lineHeight: '19px',
              color: MUTED,
            }}
          >
            Solo usamos tu nombre y celular para gestionar tus pedidos.{' '}
            <button
              type="button"
              data-proto-action="privacidad"
              onClick={() => navigateApp('privacidad')}
              style={{
                border: 'none',
                background: 'none',
                padding: 0,
                color: CORAL,
                fontWeight: 600,
                cursor: 'pointer',
                font: 'inherit',
              }}
            >
              Ver política de datos
            </button>
          </p>
        </div>

        <button
          type="submit"
          data-proto-live-ui="1"
          style={{
            width: '100%',
            minHeight: 48,
            border: 'none',
            borderRadius: 12,
            background: CORAL,
            color: '#ffffff',
            ...fontManrope,
              fontSize: 16,
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 6px 16px rgba(237, 96, 71, 0.35)',
          }}
        >
          Guardar cambios
        </button>
      </form>
    </div>
  );
}

export default MisDatos;
