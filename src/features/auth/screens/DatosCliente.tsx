import { useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { ClientBackIcon } from '@/shared/components/ui/ClientUiIcons';
import {
  isValidGuestPhone,
  normalizeGuestPhone,
  readGuestProfile,
  saveGuestProfile,
} from '@/shared/account/guest';
import { getAccountContact, saveAccountProfile } from '@/shared/account/profile';
import { getAuthState } from '@/shared/auth/session';
import { showAuthToast } from '@/shared/auth/uiToast';
import { POST_AUTH_SCREEN } from '@/config/appRole';
import {
  consumeCheckoutResume,
  peekCheckoutResume,
} from '@/shared/checkout/checkoutResume';
import {
  HU001_NO_GUARDO,
  lookupClienteByTelefono,
} from '@/shared/api/clientApi';
import { MSG } from '@/shared/ui/userMessages';

function go(id: string, replace = false) {
  window.dispatchEvent(
    new CustomEvent('wk-navigate', { detail: { id, replace } }),
  );
}

/**
 * Paso de contacto: nombre (+ celular si es invitado / checkout).
 * Sirve para pedido sin cuenta y para completar perfil tras Google.
 */
export function DatosCliente() {
  const { auth, cliente } = getAuthState();
  const guest = readGuestProfile();
  const contact = getAccountContact();
  const checkoutResume = peekCheckoutResume();
  const requirePhone = !auth || !!checkoutResume;

  const initial = useMemo(() => {
    return {
      nombre:
        (contact.nombre || '').trim() ||
        (cliente?.nombre || '').trim() ||
        (guest?.nombre || '').trim() ||
        (auth?.email ? auth.email.split('@')[0] : '') ||
        '',
      telefono:
        (contact.telefono || '').trim() ||
        (cliente?.telefono || '').trim() ||
        (guest?.telefono || '').trim() ||
        '',
      direccion: (guest?.direccion || '').trim(),
      detalle: (guest?.detalle || '').trim(),
    };
  }, [auth?.email, cliente?.nombre, cliente?.telefono, contact.nombre, contact.telefono, guest?.detalle, guest?.direccion, guest?.nombre, guest?.telefono]);

  const [nombre, setNombre] = useState(initial.nombre);
  const [telefono, setTelefono] = useState(initial.telefono);
  const [direccion, setDireccion] = useState(initial.direccion);
  const [detalle, setDetalle] = useState(initial.detalle);
  const [busy, setBusy] = useState(false);
  const lookupDone = useRef('');

  const withAccount = !!auth;

  /** HU-001: si el teléfono ya está registrado, entran los datos guardados. */
  const tryLookupPhone = async (raw: string) => {
    const phone = normalizeGuestPhone(raw);
    if (!isValidGuestPhone(phone) || lookupDone.current === phone) return;
    try {
      const hit = await lookupClienteByTelefono(phone);
      if (!hit) return;
      lookupDone.current = phone;
      if (hit.nombre?.trim()) setNombre(hit.nombre.trim());
      if (hit.telefono?.trim()) setTelefono(hit.telefono.trim());
      const first = hit.direcciones?.[0];
      if (first) {
        const line = [first.direccion, first.barrio].filter(Boolean).join(' - ');
        const detail = [first.apartamento, first.indicacion_adicional]
          .filter(Boolean)
          .join(' - ');
        if (line) setDireccion(line);
        if (detail) setDetalle(detail);
      }
      showAuthToast('Encontramos tus datos con este celular', 'ok');
    } catch {
      /* red: no bloquear */
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;

    const name = nombre.trim();
    const phone = normalizeGuestPhone(telefono);
    if (!name) {
      showAuthToast(MSG.faltaNombre);
      return;
    }
    if (requirePhone && !isValidGuestPhone(phone)) {
      showAuthToast(MSG.faltaTelefono);
      return;
    }
    if (phone && !isValidGuestPhone(phone)) {
      showAuthToast(MSG.faltaTelefono);
      return;
    }

    setBusy(true);
    try {
      if (withAccount) {
        saveAccountProfile({
          nombre: name,
          telefono: phone,
          correo: contact.correo || auth?.email || '',
        });
        try {
          const { updateMyCliente, ensureClienteProfile } = await import(
            '@/shared/api/clientApi'
          );
          const { setCliente } = await import('@/shared/auth/session');
          const dirPayload = direccion.trim()
            ? {
                nombre: 'Domicilio',
                direccion: direccion.trim(),
                barrio: null as string | null,
                apartamento: null as string | null,
                indicacion_adicional: detalle.trim() || null,
              }
            : undefined;
          let me = cliente;
          if (!me?.id_cliente) {
            me = await ensureClienteProfile({
              nombre: name,
              telefono: phone || undefined,
              direccion: dirPayload,
            });
          } else {
            me = await updateMyCliente(me.id_cliente, {
              nombre: name,
              ...(phone ? { telefono: phone } : {}),
            });
            if (dirPayload) {
              const { createDireccion } = await import('@/shared/api/clientApi');
              await createDireccion({ ...dirPayload, predeterminado: true });
              me = await ensureClienteProfile({
                nombre: name,
                telefono: phone || undefined,
              });
            }
          }
          setCliente(me);
          const { pullDireccionesFromApi } = await import(
            '@/shared/account/addressSync'
          );
          await pullDireccionesFromApi();
        } catch (err) {
          console.warn('sync perfil', err);
          showAuthToast(
            err instanceof Error ? err.message : HU001_NO_GUARDO,
          );
          return;
        }
        if (direccion.trim()) {
          saveGuestProfile({
            nombre: name,
            telefono: phone,
            direccion: direccion.trim(),
            detalle: detalle.trim(),
          });
        }
        showAuthToast('Datos listos', 'ok');
      } else {
        saveGuestProfile({
          nombre: name,
          telefono: phone,
          direccion: direccion.trim(),
          detalle: detalle.trim(),
        });
        saveAccountProfile({
          nombre: name,
          telefono: phone,
          correo: '',
        });
        showAuthToast(
          checkoutResume
            ? 'Datos listos. Continúa con el pago.'
            : 'Puedes pedir sin cuenta. Crea una para guardar direcciones.',
          'ok',
        );
      }
      const resume = consumeCheckoutResume();
      go(resume || POST_AUTH_SCREEN, true);
    } finally {
      setBusy(false);
    }
  };

  const field: CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    border: '1px solid #e0bfb9',
    borderRadius: 12,
    background: '#ffffff',
    padding: '12px 14px',
    fontFamily: "'Manrope', system-ui, sans-serif",
    fontSize: 16,
    color: '#201d1d',
    outline: 'none',
  };

  const label: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    fontFamily: "'Manrope', system-ui, sans-serif",
    fontSize: 15,
    fontWeight: 500,
    color: '#6b635c',
  };

  const labelTitle: CSSProperties = {
    display: 'block',
    lineHeight: 1.3,
    fontWeight: 500,
    color: '#6b635c',
  };

  return (
    <div
      style={{
        position: 'relative',
        width: 402,
        minHeight: '100%',
        margin: '0 auto',
        background: '#fffcf8',
        boxShadow: '0px 25px 50px -12px rgba(0, 0, 0, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '16px 20px 4px',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          aria-label="Volver"
          onClick={() => go(checkoutResume || POST_AUTH_SCREEN, true)}
          style={{
            width: 44,
            height: 44,
            borderRadius: 999,
            border: '1px solid #e8ddd4',
            background: '#fff',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
            padding: 0,
            flexShrink: 0,
          }}
        >
          <ClientBackIcon size={18} color="#29241f" />
        </button>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontFamily: "'Manrope', system-ui, sans-serif",
              fontSize: 20,
              fontWeight: 800,
              color: '#201d1d',
              lineHeight: '26px',
            }}
          >
            {checkoutResume ? 'Datos para el domicilio' : 'Tus datos de contacto'}
          </div>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: '8px 24px 24px',
          flex: 1,
          minHeight: 0,
          boxSizing: 'border-box',
        }}
      >
        <label style={label}>
          <span style={labelTitle}>
            Nombre
            <span
              aria-hidden="true"
              style={{
                color: '#b83d2c',
                marginLeft: 3,
                fontWeight: 800,
              }}
            >
              *
            </span>
          </span>
          <input
            required
            value={nombre}
            onChange={(ev) => setNombre(ev.target.value)}
            autoComplete="name"
            placeholder="Ej: Laura Martínez"
            style={field}
          />
        </label>

        <label style={label}>
          <span style={labelTitle}>
            Celular (WhatsApp / SMS)
            {requirePhone ? (
              <span
                aria-hidden="true"
                style={{
                  color: '#b83d2c',
                  marginLeft: 3,
                  fontWeight: 800,
                }}
              >
                *
              </span>
            ) : null}
          </span>
          <input
            type="tel"
            inputMode="tel"
            required={requirePhone}
            value={telefono}
            onChange={(ev) => {
              lookupDone.current = '';
              setTelefono(ev.target.value);
            }}
            onBlur={() => {
              void tryLookupPhone(telefono);
            }}
            autoComplete="tel"
            placeholder="+57 300 123 4567"
            style={field}
          />
        </label>

        <label style={label}>
          <span style={labelTitle}>Dirección</span>
          <input
            value={direccion}
            onChange={(ev) => setDireccion(ev.target.value)}
            autoComplete="street-address"
            placeholder="Calle / barrio (si es domicilio)"
            style={field}
          />
        </label>
        <label style={label}>
          <span style={labelTitle}>Detalle</span>
          <input
            value={detalle}
            onChange={(ev) => setDetalle(ev.target.value)}
            placeholder="Apto, torre, referencias…"
            style={field}
          />
        </label>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <button
            type="submit"
            disabled={busy}
            style={{
              width: '100%',
              minHeight: 52,
              border: 'none',
              borderRadius: 14,
              background: '#b83d2c',
              color: '#fff',
              fontFamily: "'Manrope', system-ui, sans-serif",
              fontSize: 16,
              fontWeight: 800,
              cursor: busy ? 'wait' : 'pointer',
              boxShadow: '0px 6px 16px rgba(237, 96, 71, 0.35)',
            }}
          >
            {busy
              ? 'Guardando…'
              : checkoutResume
                ? 'Guardar y continuar al pago'
                : withAccount
                  ? 'Guardar y entrar'
                  : 'Continuar al menú'}
          </button>

          <button
            type="button"
            onClick={() => go(checkoutResume || POST_AUTH_SCREEN, true)}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#635a52',
              fontFamily: "'Manrope', system-ui, sans-serif",
              fontSize: 16,
              fontWeight: 600,
              cursor: 'pointer',
              padding: '4px 0',
            }}
          >
            {checkoutResume ? 'Volver al pago' : 'Ir al menú sin guardar'}
          </button>

          {!withAccount ? (
            <button
              type="button"
              onClick={() => go('registro')}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#b83d2c',
                fontFamily: "'Manrope', system-ui, sans-serif",
                fontSize: 16,
                fontWeight: 700,
                cursor: 'pointer',
                padding: '2px 0 0',
              }}
            >
              Prefiero crear una cuenta
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}

export default DatosCliente;
