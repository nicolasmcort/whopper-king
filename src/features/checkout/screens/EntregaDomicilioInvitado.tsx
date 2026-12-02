import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import {
  ADDRESS_HINT,
  ADDRESS_PLACEHOLDER,
  validateColombianStreetAddress,
} from '@/shared/account/addressValidation';
import { getDefaultAddress, splitAddrParts } from '@/shared/account/addresses';
import { getAccountContact } from '@/shared/account/profile';
import {
  setDeliveryDraft,
  type DeliveryDraft,
} from '@/shared/checkout/deliveryDraft';
import { getAuthState } from '@/shared/auth/session';
import { ClientBackIcon, ClientPinIcon } from '@/shared/components/ui/ClientUiIcons';
import { payScreenForCart } from '@/features/cart/state/store';
import { showAuthToast } from '@/shared/auth/uiToast';
import { navigateApp } from '@/shared/nav/navigateApp';
import { MSG } from '@/shared/ui/userMessages';

const BG = '#fffcf8';
const INK = '#29241f';
const MUTED = '#635a52';
const CORAL = '#b83d2c';

const fontInter: CSSProperties = {
  fontFamily: "'Inter', system-ui, sans-serif",
};
const fontManrope: CSSProperties = {
  fontFamily: "'Manrope', system-ui, sans-serif",
};

function Field({
  label,
  value,
  onChange,
  placeholder,
  required,
  invalid,
  hint,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  invalid?: boolean;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
      <span style={{ ...fontInter, fontSize: 16, fontWeight: 600, color: INK }}>
        {label}
        {required ? ' *' : ''}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required && !disabled}
        disabled={disabled}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          minHeight: 48,
          borderRadius: 12,
          border: invalid ? '1.5px solid #b83d2c' : '1px solid #e0bfb9',
          background: disabled ? '#f5efe7' : '#fff',
          padding: '12px 14px',
          ...fontInter,
          fontSize: 16,
          color: INK,
          outline: 'none',
          opacity: disabled ? 0.85 : 1,
        }}
      />
      {hint ? (
        <span
          style={{
            ...fontInter,
            fontSize: 16,
            color: invalid ? CORAL : MUTED,
            lineHeight: 1.35,
          }}
        >
          {hint}
        </span>
      ) : null}
    </label>
  );
}

function accountDeliveryDefaults() {
  const contact = getAccountContact();
  const { cliente } = getAuthState();
  const addr = getDefaultAddress();
  const parts = splitAddrParts(addr?.line || '');
  const detailParts = splitAddrParts(addr?.detail || '');
  return {
    nombre: (contact.nombre || cliente?.nombre || '').trim(),
    telefono: (contact.telefono || cliente?.telefono || '').trim(),
    direccion: parts[0] || '',
    barrio: parts.slice(1).join(' - ') || '',
    apartamento: detailParts[0] || '',
    indicaciones: detailParts.slice(1).join(' - ') || '',
    resumenDireccion: addr
      ? [addr.line, addr.detail].filter(Boolean).join(' · ')
      : '',
  };
}

/** HU-002: datos de esta entrega (no se guardan en el navegador). */
export function EntregaDomicilioInvitado() {
  const loggedIn = !!getAuthState().auth;
  const defaults = useMemo(() => accountDeliveryDefaults(), []);

  const [useAccountInfo, setUseAccountInfo] = useState(
    () => loggedIn && Boolean(defaults.nombre && defaults.telefono),
  );
  const [contactoNombre, setContactoNombre] = useState('');
  const [contactoTelefono, setContactoTelefono] = useState('');
  const [direccion, setDireccion] = useState('');
  const [barrio, setBarrio] = useState('');
  const [apartamento, setApartamento] = useState('');
  const [indicaciones, setIndicaciones] = useState('');
  const [dirError, setDirError] = useState('');
  const [error, setError] = useState('');

  const showManualFields = !loggedIn || !useAccountInfo;

  const onDireccionChange = (v: string) => {
    setDireccion(v);
    setError('');
    if (!v.trim()) {
      setDirError('');
      return;
    }
    const check = validateColombianStreetAddress(v);
    setDirError(check.ok ? '' : check.message);
  };

  const onToggleAccount = (checked: boolean) => {
    setUseAccountInfo(checked);
    setError('');
    setDirError('');
    if (!checked) {
      // Empezar en blanco como invitado (otra persona / otra dirección)
      setContactoNombre('');
      setContactoTelefono('');
      setDireccion('');
      setBarrio('');
      setApartamento('');
      setIndicaciones('');
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();

    if (loggedIn && useAccountInfo) {
      if (!defaults.nombre || defaults.telefono.replace(/\D/g, '').length < 7) {
        setError(MSG.completaNombreCelular);
        showAuthToast(MSG.completaNombreCelular);
        return;
      }
      if (!defaults.direccion) {
        setError(MSG.faltaDireccionCuenta);
        showAuthToast(MSG.faltaDireccionCuenta);
        return;
      }
      const draft: DeliveryDraft = {
        useAccountInfo: true,
        contactoNombre: defaults.nombre,
        contactoTelefono: defaults.telefono,
        direccion: defaults.direccion,
        barrio: defaults.barrio,
        apartamento: defaults.apartamento,
        indicaciones: defaults.indicaciones,
      };
      setDeliveryDraft(draft);
      showAuthToast('Usaremos los datos de tu cuenta', 'ok');
      navigateApp(payScreenForCart('nequi'), true);
      return;
    }

    const name = contactoNombre.trim();
    const phone = contactoTelefono.trim();
    if (!name || phone.replace(/\D/g, '').length < 7) {
      setError(MSG.faltaNombreTelefono);
      showAuthToast(MSG.faltaNombreTelefono);
      return;
    }
    if (!direccion.trim()) {
      setError(MSG.faltaDireccionEntrega);
      return;
    }
    const streetCheck = validateColombianStreetAddress(direccion);
    if (!streetCheck.ok) {
      setDirError(streetCheck.message);
      setError(streetCheck.message);
      return;
    }

    const draft: DeliveryDraft = {
      useAccountInfo: false,
      contactoNombre: name,
      contactoTelefono: phone,
      direccion: direccion.trim(),
      barrio: barrio.trim(),
      apartamento: apartamento.trim(),
      indicaciones: indicaciones.trim(),
    };
    setDeliveryDraft(draft);
    showAuthToast('Datos de esta entrega listos', 'ok');
    navigateApp(payScreenForCart('nequi'), true);
  };

  return (
    <div
      data-proto-live-ui="entrega-domicilio"
      style={{
        position: 'relative',
        width: '100%',
        minHeight: '100%',
        background: BG,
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
          padding: '16px 20px 8px',
        }}
      >
        <button
          type="button"
          aria-label="Volver"
          onClick={() => navigateApp('tu-carrito-local', true)}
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
          }}
        >
          <ClientBackIcon size={18} color={INK} />
        </button>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              ...fontManrope,
              fontSize: 16,
              fontWeight: 700,
              color: CORAL,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
            }}
          >
            Pedido a domicilio
          </div>
          <div
            style={{
              ...fontManrope,
              fontSize: 20,
              fontWeight: 800,
              color: INK,
              lineHeight: '26px',
            }}
          >
            ¿A dónde lo enviamos?
          </div>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px 20px 28px',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          boxSizing: 'border-box',
        }}
      >
        <p style={{ margin: 0, ...fontInter, fontSize: 16, lineHeight: '20px', color: MUTED }}>
          Estos datos son <strong>solo para este pedido</strong> y no se guardan en el navegador.
        </p>

        {loggedIn ? (
          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              padding: '14px 16px',
              borderRadius: 12,
              background: useAccountInfo ? '#fff1eb' : '#fff',
              boxShadow: useAccountInfo
                ? `inset 0 0 0 1.5px ${CORAL}`
                : 'inset 0 0 0 1px #e0bfb9',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={useAccountInfo}
              onChange={(e) => onToggleAccount(e.target.checked)}
              style={{
                width: 20,
                height: 20,
                marginTop: 2,
                flexShrink: 0,
                accentColor: CORAL,
              }}
            />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <span style={{ ...fontInter, fontSize: 16, fontWeight: 700, color: INK }}>
                Usar la información de mi cuenta
              </span>
              <span style={{ ...fontInter, fontSize: 16, lineHeight: '18px', color: MUTED }}>
                Nombre, celular y dirección guardados. Desmárcala si quieres pedir con otros datos
                (otra persona u otra dirección).
              </span>
            </span>
          </label>
        ) : null}

        {loggedIn && useAccountInfo ? (
          <div
            style={{
              background: '#f5efe7',
              borderRadius: 12,
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span style={{ ...fontInter, fontSize: 16, fontWeight: 700, color: MUTED }}>
              Resumen de tu cuenta
            </span>
            <span style={{ ...fontInter, fontSize: 16, color: INK }}>
              {defaults.nombre || '—'} · {defaults.telefono || 'Sin celular'}
            </span>
            <span style={{ ...fontInter, fontSize: 16, color: INK, lineHeight: '20px' }}>
              {defaults.resumenDireccion || 'Sin dirección guardada'}
            </span>
          </div>
        ) : null}

        {showManualFields ? (
          <>
            <Field
              label="Nombre"
              value={contactoNombre}
              onChange={(v) => {
                setContactoNombre(v);
                setError('');
              }}
              placeholder="Ej: Laura Martínez"
              required
            />
            <Field
              label="Celular"
              value={contactoTelefono}
              onChange={(v) => {
                setContactoTelefono(v);
                setError('');
              }}
              placeholder="+57 300 123 4567"
              required
            />

            <div style={{ height: 1, background: '#efe6de' }} />

            <Field
              label="Dirección"
              value={direccion}
              onChange={onDireccionChange}
              placeholder={ADDRESS_PLACEHOLDER}
              required
              invalid={!!dirError}
              hint={dirError || ADDRESS_HINT}
            />
            <Field
              label="Barrio"
              value={barrio}
              onChange={(v) => {
                setBarrio(v);
                setError('');
              }}
              placeholder="Ej: Las Cuadras"
            />
            <Field
              label="Apartamento, torre o conjunto"
              value={apartamento}
              onChange={setApartamento}
              placeholder="Ej: Apto 302, Torre B"
            />

            <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ ...fontInter, fontSize: 16, fontWeight: 600, color: INK }}>
                Indicaciones para el domiciliario
              </span>
              <textarea
                value={indicaciones}
                onChange={(e) => setIndicaciones(e.target.value)}
                rows={3}
                placeholder="Ej: Casa esquinera de rejas negras"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  borderRadius: 12,
                  border: '1px solid #e0bfb9',
                  background: '#fff',
                  padding: '12px 14px',
                  ...fontInter,
                  fontSize: 16,
                  color: INK,
                  resize: 'none',
                  outline: 'none',
                }}
              />
            </label>
          </>
        ) : null}

        <div
          style={{
            background: '#f5efe7',
            borderRadius: 12,
            display: 'flex',
            padding: '14px 16px',
            gap: 12,
            alignItems: 'flex-start',
          }}
        >
          <ClientPinIcon size={20} color={CORAL} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <span style={{ ...fontInter, fontSize: 16, fontWeight: 600, color: INK }}>
              Ciudad: Pasto, Nariño
            </span>
            <span style={{ ...fontInter, fontSize: 16, color: MUTED }}>
              Por ahora solo hacemos domicilios en Pasto.
            </span>
          </div>
        </div>

        {error ? (
          <p style={{ margin: 0, ...fontInter, fontSize: 16, color: CORAL }}>{error}</p>
        ) : null}

        <button
          type="submit"
          style={{
            width: '100%',
            minHeight: 52,
            border: 'none',
            borderRadius: 14,
            background: CORAL,
            color: '#fff',
            ...fontManrope,
            fontSize: 16,
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 6px 16px rgba(237, 96, 71, 0.35)',
          }}
        >
          Continuar al pago
        </button>
      </form>
    </div>
  );
}

export default EntregaDomicilioInvitado;
