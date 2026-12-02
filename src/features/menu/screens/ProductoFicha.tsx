import { useEffect, useMemo, useState } from 'react';
import {
  badgeForCategory,
  presentationsFor,
  PRODUCT_STORAGE_KEY,
  readStoredProductId,
  resolveProduct,
  type DeskPresentation,
  type DeskProduct,
} from '@/desktop/catalog';
import { addCartProduct, formatCOP } from '@/features/cart/state/store';
import { useLiveMenu } from '@/shared/api/useLiveMenu';
import { ClientBackIcon } from '@/shared/components/ui/ClientUiIcons';
import { QtyStepper } from '@/shared/components/ui/QtyStepper';

const CORAL = '#b83d2c';
const INK = '#29241f';
const MUTED = '#635a52';
const CREAM = '#fffcf8';
const BORDER = '#ebe4dc';
const PILL = '#f7ebe7';

function priceFor(
  product: DeskProduct,
  pres: DeskPresentation,
  menuItems: { nombre: string; precio: number }[],
): number {
  if (pres.apiName) {
    const hit = menuItems.find(
      (m) => m.nombre.trim().toLowerCase() === pres.apiName!.trim().toLowerCase(),
    );
    if (hit) return Number(hit.precio);
  }
  // Preferir precio del catálogo local si el API no trae el nombre exacto
  // (evita que «Whopper King» herede el precio de «Whopper»).
  const liveExact = menuItems.find(
    (m) => m.nombre.trim().toLowerCase() === product.name.trim().toLowerCase(),
  );
  const base = liveExact ? Number(liveExact.precio) : product.price;
  if (typeof pres.priceOffset === 'number') {
    return Math.max(0, Math.round(base + pres.priceOffset));
  }
  return pres.unitPrice || base;
}

function categoryLabel(category: string): string {
  switch (category) {
    case 'menu-pescado':
      return 'Pescado';
    case 'menu-pollo':
      return 'Pollo';
    case 'menu-carne':
      return 'Carne';
    case 'menu-almuerzo':
      return 'Almuerzos';
    case 'menu-bebidas':
      return 'Bebidas';
    default:
      return 'Hamburguesas';
  }
}

/**
 * Ficha viva de producto (móvil): presentaciones propias del plato
 * con cantidad independiente por cada opción.
 */
export function ProductoFicha() {
  const { items: menuItems } = useLiveMenu();
  const [productId, setProductId] = useState(() => readStoredProductId());
  const product = useMemo(() => resolveProduct(productId) ?? resolveProduct('whopper'), [productId]);
  const presentations = useMemo(
    () => (product ? presentationsFor(product) : []),
    [product],
  );
  const [qtys, setQtys] = useState<Record<string, number>>({});

  useEffect(() => {
    const sync = () => setProductId(readStoredProductId());
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('wk-product-change', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('wk-product-change', sync);
    };
  }, []);

  useEffect(() => {
    if (!product) return;
    const next: Record<string, number> = {};
    presentationsFor(product).forEach((p, i) => {
      next[p.id] = i === 0 ? 1 : 0;
    });
    setQtys(next);
  }, [product?.id]);

  if (!product) {
    return (
      <div style={{ padding: 24, fontFamily: "'Manrope', system-ui, sans-serif" }}>
        <p>Producto no encontrado</p>
      </div>
    );
  }

  const lines = presentations.map((p) => ({
    pres: p,
    qty: qtys[p.id] || 0,
    unit: priceFor(product, p, menuItems),
  }));
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const totalPay = lines.reduce((s, l) => s + l.qty * l.unit, 0);

  const setQty = (id: string, next: number) => {
    setQtys((prev) => ({ ...prev, [id]: Math.max(0, next) }));
  };

  const addToCart = () => {
    lines.forEach(({ pres, qty, unit }) => {
      if (qty <= 0) return;
      addCartProduct(
        {
          id: `${product.id}-${pres.id}`,
          name: product.name,
          variant: pres.label,
          unitPrice: unit,
          image: product.image,
          apiName: pres.apiName || product.name,
        },
        qty,
      );
    });
    window.location.hash = '#/tu-carrito-local';
  };

  return (
    <div
      data-proto-product-ficha="1"
      data-proto-live-ui="product"
      style={{
        minHeight: '100%',
        background: CREAM,
        fontFamily: "'Manrope', system-ui, sans-serif",
        color: INK,
        boxSizing: 'border-box',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        pointerEvents: 'auto',
        /* Espacio bajo el CTA fijo (~74px) + aire para la última card */
        paddingBottom: 120,
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '10px 16px',
          flexShrink: 0,
          background: CREAM,
        }}
      >
        <button
          type="button"
          data-proto-action="volver"
          aria-label="Volver"
          style={{
            width: 44,
            height: 44,
            minWidth: 44,
            minHeight: 44,
            borderRadius: 999,
            border: `1px solid ${BORDER}`,
            background: '#fff',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
          }}
        >
          <ClientBackIcon size={20} color="#29241f" />
        </button>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 16 }}>{categoryLabel(product.category)}</div>
          <div style={{ color: MUTED, fontSize: 16 }}>Detalle del producto</div>
        </div>
      </header>

      <div style={{ padding: '0 16px 4px', flexShrink: 0 }}>
        <div
          style={{
            position: 'relative',
            borderRadius: 16,
            overflow: 'hidden',
            background: '#fff',
            border: `1px solid ${BORDER}`,
            height: 140,
            maxHeight: '22vh',
          }}
        >
          <img
            src={product.image}
            alt={product.name}
            loading="eager"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
            }}
          />
          <span
            style={{
              position: 'absolute',
              top: 12,
              left: 12,
              background: CORAL,
              color: '#fff',
              fontSize: 16,
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: 999,
            }}
          >
            {badgeForCategory(product.category)}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: 12,
            marginTop: 16,
          }}
        >
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
            {product.name}
          </h1>
          <strong style={{ color: CORAL, fontSize: 20, whiteSpace: 'nowrap' }}>
            {formatCOP(priceFor(product, presentations[0], menuItems))}
          </strong>
        </div>
        <p style={{ margin: '8px 0 0', color: MUTED, fontSize: 16, lineHeight: 1.45 }}>
          {product.desc}
        </p>
      </div>

      <section
        style={{
          padding: '12px 16px 28px',
          flex: '1 1 auto',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Elige tu presentación</h2>
        </div>
        <p style={{ margin: '4px 0 14px', color: MUTED, fontSize: 16, lineHeight: 1.35 }}>
          Indica cuántas quieres de cada opción.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {lines.map(({ pres, qty, unit }) => {
            const active = qty > 0;
            return (
              <div
                key={pres.id}
                data-live-option="1"
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  padding: '16px 14px',
                  borderRadius: 18,
                  border: `1.5px solid ${active ? CORAL : BORDER}`,
                  background: active ? '#fff1eb' : '#fff',
                  boxSizing: 'border-box',
                  minHeight: 88,
                }}
              >
                <div style={{ minWidth: 0, flex: '1 1 auto', paddingRight: 4 }}>
                  <div style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.25 }}>
                    {pres.label}
                  </div>
                  <div
                    style={{
                      color: MUTED,
                      fontSize: 14,
                      marginTop: 4,
                      lineHeight: 1.3,
                    }}
                  >
                    {pres.hint}
                  </div>
                  <strong
                    style={{
                      display: 'block',
                      marginTop: 10,
                      fontSize: 20,
                      lineHeight: 1.2,
                      color: active ? CORAL : INK,
                    }}
                  >
                    {formatCOP(unit)}
                  </strong>
                </div>
                <QtyStepper
                  data-live-stepper="1"
                  value={qty}
                  pillBg={PILL}
                  decLabel={`Quitar ${pres.label}`}
                  incLabel={`Agregar ${pres.label}`}
                  onDec={() => setQty(pres.id, qty - 1)}
                  onInc={() => setQty(pres.id, qty + 1)}
                />
              </div>
            );
          })}
        </div>
      </section>

      {/*
        Fixed dentro del contenedor con CSS zoom (el sticky se recorta ~12px bajo el
        viewport en móvil fill). El zoom del scaler crea containing block para fixed.
      */}
      <div
        style={{
          marginTop: 'auto',
          flexShrink: 0,
          padding: '10px 16px calc(14px + env(safe-area-inset-bottom, 0px))',
          background: CREAM,
          borderTop: `1px solid ${BORDER}`,
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 8,
          pointerEvents: 'auto',
          boxSizing: 'border-box',
        }}
      >
        <button
          type="button"
          data-proto-live-cta="1"
          disabled={totalQty <= 0}
          onClick={(e) => {
            e.stopPropagation();
            addToCart();
          }}
          style={{
            width: '100%',
            height: 50,
            border: 'none',
            borderRadius: 999,
            background: totalQty <= 0 ? '#d9cfc7' : CORAL,
            color: '#fff',
            fontWeight: 800,
            fontSize: 20,
            cursor: totalQty <= 0 ? 'not-allowed' : 'pointer',
            fontFamily: 'inherit',
            position: 'relative',
            zIndex: 2,
          }}
        >
          {totalQty <= 0
            ? 'Elige al menos una'
            : `Agregar ${totalQty} - ${formatCOP(totalPay)}`}
        </button>
      </div>

      {/* clave usada por enhanceDom / otras pantallas */}
      <span hidden data-product-storage={PRODUCT_STORAGE_KEY} />
    </div>
  );
}

export default ProductoFicha;
