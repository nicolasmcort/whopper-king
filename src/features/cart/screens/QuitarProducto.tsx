import { ClientTrashIcon } from '@/shared/components/ui/ClientUiIcons';

/** Sheet inferior: confirmar quitar producto del carrito (scrim lo pone App). */
export function QuitarProducto() {
  return (
    <div
      data-figma-id="369:2325"
      data-proto-live-ui="1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quitar-producto-title"
      style={{
        width: '100%',
        maxWidth: 420,
        margin: '0 auto',
        background: '#fffcf8',
        borderRadius: '24px 24px 0 0',
        boxShadow: '0 -12px 40px rgba(0, 0, 0, 0.18)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '14px 24px 28px',
        boxSizing: 'border-box',
        gap: 0,
      }}
    >
      <div
        style={{
          width: 40,
          height: 4,
          background: '#d1c7bd',
          borderRadius: 9999,
          flexShrink: 0,
          marginBottom: 16,
        }}
      />
      <div
        style={{
          width: 64,
          height: 64,
          background: '#f5efe7',
          borderRadius: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          marginBottom: 16,
        }}
      >
        <ClientTrashIcon size={24} color="#b83d2c" />
      </div>
      <span
        id="quitar-producto-title"
        data-figma-id="375:458"
        style={{
          fontFamily: "'Manrope', system-ui, sans-serif",
          color: '#29241f',
          fontSize: 22,
          fontWeight: 800,
          lineHeight: '30px',
          letterSpacing: '-0.55px',
          textAlign: 'center',
          marginBottom: 8,
        }}
      >
        ¿Quitar este producto?
      </span>
      <span
        data-figma-id="375:461"
        style={{
          fontFamily: "'Inter', system-ui, sans-serif",
          color: '#635a52',
          fontSize: 16,
          fontWeight: 400,
          lineHeight: '22px',
          textAlign: 'center',
          marginBottom: 24,
          maxWidth: 290,
        }}
      >
        Se quitará el producto de tu carrito.
      </span>
      <div
        data-figma-id="375:462"
        data-proto-action="si, eliminar"
        role="button"
        tabIndex={0}
        style={{
          background: '#b83d2c',
          borderRadius: 16,
          minHeight: 52,
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          flexShrink: 0,
          marginBottom: 8,
        }}
      >
        <span
          style={{
            fontFamily: "'Manrope', system-ui, sans-serif",
            color: '#ffffff',
            fontSize: 16,
            fontWeight: 700,
            lineHeight: '24px',
          }}
        >
          Sí, eliminar
        </span>
      </div>
      <div
        data-figma-id="375:465"
        data-proto-action="cancelar"
        role="button"
        tabIndex={0}
        style={{
          minHeight: 44,
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontFamily: "'Inter', system-ui, sans-serif",
            color: '#635a52',
            fontSize: 16,
            fontWeight: 500,
            lineHeight: '22px',
          }}
        >
          Cancelar
        </span>
      </div>
    </div>
  );
}

export default QuitarProducto;
