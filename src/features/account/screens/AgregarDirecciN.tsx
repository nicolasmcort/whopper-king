import React, { useEffect, useState } from 'react';
import {
  ADDR_SEP,
  splitAddrParts,
  takeAddressForEdit,
  upsertAddress,
  type SavedAddress,
} from '@/shared/account/addresses';
import {
  ADDRESS_HINT,
  ADDRESS_PLACEHOLDER,
  validateColombianStreetAddress,
} from '@/shared/account/addressValidation';
import {
  ClientBackIcon,
  ClientPinIcon,
} from '@/shared/components/ui/ClientUiIcons';
import { navigateApp } from '@/shared/nav/navigateApp';

const font_Inter: React.CSSProperties = {
  fontFamily: "'Inter', system-ui, sans-serif",
};

const labelStyle: React.CSSProperties = {
  ...font_Inter,
  color: '#29241f',
  fontSize: 16,
  lineHeight: '19.364px',
  fontWeight: 600,
  fontVariationSettings: '"wght" 600',
  marginBottom: 10,
};

const fieldShell: React.CSSProperties = {
  background: '#ffffff',
  boxShadow: 'inset 0 0 0 1px #ebe4dc',
  borderRadius: 12,
  padding: '0 17px',
  boxSizing: 'border-box',
  height: 48,
  display: 'flex',
  alignItems: 'center',
  alignSelf: 'stretch',
  width: '100%',
};

const inputStyle: React.CSSProperties = {
  ...font_Inter,
  width: '100%',
  border: 'none',
  outline: 'none',
  background: 'transparent',
  fontSize: 16,
  lineHeight: '17px',
  fontWeight: 400,
  color: '#29241f',
  padding: 0,
  margin: 0,
};

const placeholderColor = '#635a52';

function Field({
  label,
  value,
  onChange,
  placeholder,
  required,
  hint,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  required?: boolean;
  hint?: string;
  invalid?: boolean;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignSelf: 'stretch', width: '100%' }}>
      <div style={labelStyle}>
        {label}
        {required ? (
          <span
            style={{ color: '#b83d2c', marginLeft: 4, userSelect: 'none' }}
            aria-hidden="true"
            data-proto-dead="1"
          >
            *
          </span>
        ) : null}
      </div>
      <div
        style={{
          ...fieldShell,
          boxShadow: invalid
            ? 'inset 0 0 0 1.5px #b83d2c'
            : fieldShell.boxShadow,
        }}
        data-proto-field-shell="1"
      >
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="proto-field"
          required={required}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          style={inputStyle}
        />
      </div>
      {hint ? (
        <span
          style={{
            ...font_Inter,
            marginTop: 8,
            fontSize: 16,
            lineHeight: '16px',
            color: invalid ? '#a50d0d' : '#635a52',
          }}
        >
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export function AgregarDirecciN() {
  const [editId, setEditId] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [direccion, setDireccion] = useState('');
  const [barrio, setBarrio] = useState('');
  const [apto, setApto] = useState('');
  const [indicaciones, setIndicaciones] = useState('');
  const [predeterminada, setPredeterminada] = useState(true);
  const [kind, setKind] = useState<SavedAddress['kind']>('home');
  const [error, setError] = useState('');
  const [dirError, setDirError] = useState('');

  useEffect(() => {
    const existing = takeAddressForEdit();
    if (!existing) return;
    setEditId(existing.id);
    setNombre(existing.name);
    const lineParts = splitAddrParts(existing.line);
    const detailParts = splitAddrParts(existing.detail);
    setDireccion(lineParts[0] || existing.line);
    setBarrio(lineParts.slice(1).join(ADDR_SEP) || '');
    setApto(detailParts[0] || '');
    setIndicaciones(detailParts.slice(1).join(ADDR_SEP) || '');
    setPredeterminada(existing.isDefault);
    setKind(existing.kind);
  }, []);

  const inferKind = (name: string, fallback: SavedAddress['kind']): SavedAddress['kind'] => {
    const n = name.trim().toLowerCase();
    if (/trabajo|oficina|office|work/.test(n)) return 'work';
    if (/casa|home|hogar/.test(n)) return 'home';
    return fallback || 'other';
  };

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

  const save = async (e?: React.MouseEvent | React.FormEvent) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (!nombre.trim() || !direccion.trim() || !barrio.trim()) {
      setError('Completa los campos obligatorios (nombre, dirección y barrio).');
      return;
    }
    const streetCheck = validateColombianStreetAddress(direccion);
    if (!streetCheck.ok) {
      setDirError(streetCheck.message);
      setError(streetCheck.message);
      return;
    }
    setError('');
    setDirError('');
    const line = [direccion.trim(), barrio.trim()].filter(Boolean).join(ADDR_SEP);
    const detail = [apto.trim(), indicaciones.trim()].filter(Boolean).join(ADDR_SEP);
    const id = editId || `dir-${Date.now()}`;
    const nextKind = editId ? kind : inferKind(nombre, kind);
    const local: SavedAddress = {
      id,
      name: nombre.trim(),
      line,
      detail: detail || '',
      kind: nextKind,
      isDefault: predeterminada,
    };
    upsertAddress(local);
    try {
      const { pushSavedAddress } = await import('@/shared/account/addressSync');
      await pushSavedAddress(local);
    } catch {
      /* local ya quedó; API best-effort */
    }
    navigateApp('mis-direcciones', true);
  };

  return (
    <div
      data-figma-id="342:1302"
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
        data-figma-id="342:1303"
        style={{
          display: 'flex',
          padding: '0 20px',
          boxSizing: 'border-box',
          alignItems: 'center',
          gap: 10,
          position: 'absolute',
          left: 0,
          top: 16,
          height: 48,
          right: 0,
          zIndex: 10,
        }}
      >
        <div
          data-figma-id="342:1305"
          role="button"
          aria-label="Volver"
          data-proto-live-ui="1"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            navigateApp('mis-direcciones', true);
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
          <span
            data-figma-id="342:1307"
            style={{
              color: '#29241f',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              fontFamily: "'Manrope', system-ui, sans-serif",
              fontSize: 22,
              fontWeight: 800,
              fontVariationSettings: '"wght" 800',
              lineHeight: '30px',
              letterSpacing: '-0.4px',
            }}
          >
            {editId ? 'Editar dirección' : 'Agregar dirección'}
          </span>
        </div>
      </div>

      <div
        data-figma-id="342:1308"
        style={{
          display: 'flex',
          flexDirection: 'column',
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '8px 20px 24px',
          boxSizing: 'border-box',
          gap: 24,
          position: 'absolute',
          left: 0,
          top: 72,
          right: 0,
          bottom: 84,
        }}
      >
        <Field
          label="Nombre de la dirección"
          value={nombre}
          onChange={(v) => {
            setNombre(v);
            setError('');
          }}
          placeholder="Ej: Casa"
          required
        />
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
          required
        />
        <Field
          label="Apartamento, torre o conjunto"
          value={apto}
          onChange={setApto}
          placeholder="Ej: Apto 302, Torre B"
        />

        <div style={{ display: 'flex', flexDirection: 'column', alignSelf: 'stretch', width: '100%' }}>
          <div style={labelStyle}>Indicaciones para el domiciliario</div>
          <div
            data-proto-field-shell="1"
            style={{
              ...fieldShell,
              height: 'auto',
              minHeight: 96,
              padding: '14px 17px',
              alignItems: 'flex-start',
            }}
          >
            <textarea
              className="proto-field"
              value={indicaciones}
              onChange={(e) => setIndicaciones(e.target.value)}
              placeholder="Ej: Casa esquinera de rejas negras, timbre de la izquierda"
              rows={3}
              style={{
                ...inputStyle,
                resize: 'none',
                lineHeight: '19.6px',
                minHeight: 68,
              }}
            />
          </div>
        </div>

        <div
          data-figma-id="342:1344"
          style={{
            background: '#f5efe7',
            borderRadius: 12,
            display: 'flex',
            padding: '14px 16px',
            boxSizing: 'border-box',
            gap: 12,
            alignItems: 'flex-start',
            alignSelf: 'stretch',
          }}
        >
          <div style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }}>
            <ClientPinIcon size={20} color="#b83d2c" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <span
              style={{
                ...font_Inter,
                color: '#29241f',
                fontSize: 16,
                lineHeight: '17px',
                fontWeight: 600,
                fontVariationSettings: '"wght" 600',
              }}
            >
              Ciudad: Pasto, Nariño
            </span>
            <span
              style={{
                ...font_Inter,
                color: '#635a52',
                fontSize: 16,
                lineHeight: '15.128px',
                fontWeight: 400,
              }}
            >
              Por ahora solo hacemos domicilios en Pasto.
            </span>
          </div>
        </div>

        <div
          data-figma-id="342:1354"
          style={{
            display: 'flex',
            padding: '6px 0 4px',
            boxSizing: 'border-box',
            alignItems: 'center',
            justifyContent: 'space-between',
            alignSelf: 'stretch',
            gap: 12,
          }}
        >
          <span
            style={{
              ...font_Inter,
              fontSize: 16,
              lineHeight: '19.364px',
              color: '#29241f',
              fontWeight: 500,
              fontVariationSettings: '"wght" 500',
            }}
          >
            Usar como dirección predeterminada
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={predeterminada}
            aria-label="Usar como dirección predeterminada"
            onClick={() => setPredeterminada((v) => !v)}
            style={{
              width: 48,
              height: 28,
              borderRadius: 28,
              border: 'none',
              padding: 3,
              boxSizing: 'border-box',
              background: predeterminada ? '#b83d2c' : '#d6cfc6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: predeterminada ? 'flex-end' : 'flex-start',
              cursor: 'pointer',
              flexShrink: 0,
              transition: 'background 0.15s ease',
            }}
          >
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                background: '#ffffff',
                filter: 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0.15))',
                display: 'block',
              }}
            />
          </button>
        </div>
      </div>

      <div
        data-figma-id="342:1372"
        style={{
          background:
            'linear-gradient(180deg, rgba(255, 252, 248, 0) 0%, rgba(255, 252, 248, 0.95) 18%, #fffcf8 100%)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          padding: '16px 20px 20px',
          boxSizing: 'border-box',
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 20,
        }}
      >
        {error ? (
          <span
            style={{
              ...font_Inter,
              fontSize: 16,
              fontWeight: 600,
              color: '#a50d0d',
              textAlign: 'center',
            }}
          >
            {error}
          </span>
        ) : null}
        <button
          type="button"
          data-figma-id="342:1373"
          aria-label="Guardar dirección"
          data-proto-live-ui="1"
          onClick={save}
          onPointerDown={(ev) => ev.stopPropagation()}
          style={{
            border: 'none',
            background: '#b83d2c',
            borderRadius: 12,
            boxShadow: '0 4px 12px rgba(237, 96, 71, 0.25)',
            height: 52,
            alignSelf: 'stretch',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: '#ffffff',
            fontFamily: "'Manrope', system-ui, sans-serif",
            fontSize: 16,
            fontWeight: 800,
            fontVariationSettings: '"wght" 800',
            lineHeight: '22px',
          }}
        >
          Guardar dirección
        </button>
      </div>

      <style>{`
        input::placeholder,
        textarea::placeholder {
          color: ${placeholderColor};
          opacity: 1;
        }
      `}</style>
    </div>
  );
}

export default AgregarDirecciN;
