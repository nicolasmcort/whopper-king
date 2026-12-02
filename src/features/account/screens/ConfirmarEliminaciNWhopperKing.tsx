import React, { useState } from 'react';
import {
  clearAddressForDelete,
  deleteAddress,
  peekAddressForDelete,
} from '@/shared/account/addresses';
import { ClientAlertIcon } from '@/shared/components/ui/ClientUiIcons';
import { navigateApp } from '@/shared/nav/navigateApp';

export function ConfirmarEliminaciNWhopperKing() {
  const [deleteId] = useState(() => peekAddressForDelete());

  const goBack = () => {
    clearAddressForDelete();
    // replace: no dejar esta pantalla en el historial
    navigateApp('mis-direcciones', true);
  };

  const confirmDelete = () => {
    if (deleteId) {
      deleteAddress(deleteId);
      void import('@/shared/account/addressSync').then((m) =>
        m.deleteSavedAddressRemote(deleteId),
      );
    }
    clearAddressForDelete();
    navigateApp('mis-direcciones', true);
  };

  return (
    <div
      data-proto-live-ui="1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="elim-dir-title"
      style={{
        position: 'relative',
        zIndex: 2,
        background: '#fffcf8',
        borderRadius: '24px 24px 0 0',
        boxShadow: '0 -12px 40px rgba(0, 0, 0, 0.18)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '14px 24px 28px',
        boxSizing: 'border-box',
        width: '100%',
        maxWidth: 420,
        margin: '0 auto',
        gap: 16,
      }}
    >
        <div
          style={{
            width: 40,
            height: 4,
            borderRadius: 9999,
            background: '#d1c7bd',
            flexShrink: 0,
          }}
        />

        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 9999,
            background: '#f5efe7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <ClientAlertIcon size={28} color="#b83d2c" />
        </div>

        <h2
          id="elim-dir-title"
          style={{
            margin: 0,
            fontFamily: "'Manrope', system-ui, sans-serif",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: '-0.55px',
            lineHeight: '30px',
            color: '#29241f',
            textAlign: 'center',
          }}
        >
          ¿Eliminar la dirección?
        </h2>

        <p
          style={{
            margin: 0,
            fontFamily: "'Inter', system-ui, sans-serif",
            fontSize: 16,
            lineHeight: '22px',
            color: '#635a52',
            textAlign: 'center',
            maxWidth: 290,
          }}
        >
          ¿Estás seguro de eliminar la dirección? Esta acción no se puede deshacer.
        </p>

        <button
          type="button"
          data-proto-live-ui="1"
          aria-label="Sí, eliminar"
          onClick={confirmDelete}
          style={{
            width: '100%',
            border: 'none',
            background: '#b83d2c',
            borderRadius: 16,
            minHeight: 52,
            padding: '14px 16px',
            boxSizing: 'border-box',
            cursor: 'pointer',
            fontFamily: "'Manrope', system-ui, sans-serif",
            fontSize: 16,
            fontWeight: 700,
            color: '#ffffff',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
          }}
        >
          Sí, eliminar
        </button>

        <button
          type="button"
          data-proto-live-ui="1"
          aria-label="Cancelar"
          onClick={goBack}
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            minHeight: 44,
            padding: '10px 16px',
            boxSizing: 'border-box',
            cursor: 'pointer',
            fontFamily: "'Inter', system-ui, sans-serif",
            fontSize: 16,
            fontWeight: 500,
            color: '#635a52',
          }}
        >
          Cancelar
        </button>
    </div>
  );
}

export default ConfirmarEliminaciNWhopperKing;
