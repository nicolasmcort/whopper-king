import { useMemo, useState } from 'react';
import { PRODUCTS, type DeskProduct } from '@/desktop/catalog';
import { formatCOP } from '@/features/cart/state/store';
import { ClientBackIcon } from '@/shared/components/ui/ClientUiIcons';

const CORAL = '#b83d2c';
const INK = '#29241f';
const MUTED = '#635a52';
const CREAM = '#fffcf8';
const BORDER = '#ebe4dc';

function openProduct(product: DeskProduct) {
  try {
    sessionStorage.setItem('wk-product-id', product.id);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event('wk-product-change'));
  window.location.hash = '#/producto-ficha';
}

/**
 * Búsqueda de productos del menú (móvil).
 */
export function BuscarProductos() {
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();

  const results = useMemo(() => {
    if (!query) return PRODUCTS.slice(0, 12);
    return PRODUCTS.filter((p) => {
      const hay = `${p.name} ${p.desc} ${p.category}`.toLowerCase();
      return hay.includes(query);
    });
  }, [query]);

  return (
    <div
      data-proto-live-ui="buscar"
      style={{
        minHeight: '100%',
        background: CREAM,
        fontFamily: "'Manrope', system-ui, sans-serif",
        color: INK,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: 88,
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '10px 16px',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          data-proto-action="volver"
          aria-label="Volver"
          style={{
            width: 44,
            height: 44,
            borderRadius: 999,
            border: `1px solid ${BORDER}`,
            background: '#fff',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
          }}
        >
          <ClientBackIcon size={20} color={INK} />
        </button>
        <h1 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Buscar</h1>
      </header>

      <div style={{ padding: '0 16px 12px' }}>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: '#fff',
            border: `1px solid ${BORDER}`,
            borderRadius: 12,
            padding: '10px 14px',
            boxSizing: 'border-box',
          }}
        >
          <span style={{ color: MUTED, fontSize: 16 }} aria-hidden>
            ⌕
          </span>
          <input
            type="search"
            className="proto-field"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar producto…"
            aria-label="Buscar producto"
            autoFocus
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              font: 'inherit',
              fontSize: 16,
              color: INK,
              minWidth: 0,
            }}
          />
        </label>
      </div>

      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: '0 16px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {results.length === 0 ? (
          <li style={{ color: MUTED, fontSize: 16, padding: '12px 4px' }}>
            No hay productos para “{q.trim()}”.
          </li>
        ) : (
          results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => openProduct(p)}
                aria-label={`${p.name}, ${formatCOP(p.price)}`}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 10,
                  borderRadius: 14,
                  border: `1px solid ${BORDER}`,
                  background: '#fff',
                  cursor: 'pointer',
                  textAlign: 'left',
                  boxSizing: 'border-box',
                }}
              >
                <img
                  src={p.image}
                  alt=""
                  width={56}
                  height={56}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 12,
                    objectFit: 'cover',
                    flexShrink: 0,
                    background: '#f5efe7',
                  }}
                />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span
                    style={{
                      display: 'block',
                      fontWeight: 800,
                      fontSize: 16,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {p.name}
                  </span>
                  <span
                    style={{
                      display: 'block',
                      color: MUTED,
                      fontSize: 16,
                      marginTop: 2,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {p.desc}
                  </span>
                </span>
                <strong style={{ color: CORAL, fontSize: 20, flexShrink: 0 }}>
                  {formatCOP(p.price)}
                </strong>
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

export default BuscarProductos;
