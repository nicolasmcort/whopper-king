import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { showAuthToast } from '@/shared/auth/uiToast';
import { getAuthState } from '@/shared/auth/session';
import {
  hasValidDeliveryDraft,
  setDeliveryDraft,
} from '@/shared/checkout/deliveryDraft';
import { getDefaultAddress, splitAddrParts } from '@/shared/account/addresses';
import { ClientCartIconOutline } from '@/shared/components/ui/ClientCartIcon';
import { SoftImg } from '@/shared/components/ui/SoftImg';
import {
  getOrderNotifyState,
  labelForEstado,
  subscribeOrderNotify,
} from '@/shared/orders/orderNotify';
import { openAppGuide } from '@/shared/guide/guideContent';
import {
  ADDRESS_HINT,
  ADDRESS_PLACEHOLDER,
  validateColombianStreetAddress,
} from '@/shared/account/addressValidation';
import {
  getAccountContact,
  getNotifyChannel,
  saveAccountProfile,
  subscribeProfile,
} from '@/shared/account/profile';
import { VENUE } from '@/shared/venue';
import {
  ClientAlertIcon,
  ClientBagIcon,
  ClientBrebIcon,
  ClientBurgerIcon,
  ClientCardIcon,
  ClientCashIcon,
  ClientCheckIcon,
  ClientChevronRightIcon,
  ClientClockIcon,
  ClientDrinkCupIcon,
  ClientDrumstickIcon,
  ClientFacebookIcon,
  ClientGoogleIcon,
  ClientHeadsetIcon,
  ClientHeadphonesIcon,
  ClientHelpIcon,
  ClientHomeIcon,
  ClientInstagramIcon,
  ClientLunchIcon,
  ClientNequiIcon,
  ClientPinIcon,
  ClientScheduleIcon,
  ClientShieldIcon,
  ClientStoreIcon,
  ClientTrashIcon,
  ClientUserIcon,
  ClientUtensilsIcon,
  ClientWhatsAppIcon,
} from '@/shared/components/ui/ClientUiIcons';
import {
  addCartProduct,
  cartLimitMessage,
  cartTotals,
  cartUnitsRemaining,
  commitOrder,
  decItem,
  formatCOP,
  getCart,
  getOrderForSummary,
  getOrderTableNumber,
  getTableNumber,
  getTablePlateCode,
  hasTableAssigned,
  incItem,
  MAX_PER_PRODUCT,
  payScreenForCart,
  plateCodeForTable,
  removeItem,
  setFulfillment,
  setTableFromPlateCode,
  subscribeCart,
  type Fulfillment,
} from '@/features/cart/state/store';
import { clientTabFor } from '../responsive';
import {
  livePriceFor,
  useLiveMenu,
} from '@/shared/api/useLiveMenu';
import {
  buildOrderReceipt,
  orderSnapshotFromReceipt,
  readOrderReceipt,
} from '@/shared/orders/orderReceipt';
import {
  badgeForCategory,
  CATEGORIES,
  detailImageFor,
  FEATURED_IMG,
  presentationsFor,
  productByScreen,
  PRODUCTS,
  productsForScreen,
  RESTAURANT_LOGO,
  RESTAURANT_LOGO_LOCAL,
  type DeskCategory,
  type DeskPresentation,
} from './catalog';
import './desktop.css';

type NavFn = (id: string) => void;

type Props = {
  screenId: string;
  navigate: NavFn;
};

function useLiveCart() {
  const [cart, setCart] = useState(getCart);
  useEffect(() => subscribeCart(() => setCart(getCart())), []);
  return cart;
}

function useOrderNotify() {
  const [snap, setSnap] = useState(() => getOrderNotifyState());
  useEffect(
    () =>
      subscribeOrderNotify(() => {
        setSnap(getOrderNotifyState());
      }),
    [],
  );
  return { snap };
}

function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <img
      className="dk-logo"
      src={RESTAURANT_LOGO}
      alt=""
      width={size}
      height={size}
      onError={(e) => {
        const el = e.currentTarget;
        if (el.src !== RESTAURANT_LOGO_LOCAL) el.src = RESTAURANT_LOGO_LOCAL;
      }}
    />
  );
}

function openProduct(navigate: NavFn, productId: string, _screen?: string) {
  try {
    sessionStorage.setItem('dk-product', productId);
    sessionStorage.setItem('wk-product-id', productId);
  } catch {
    /* ignore */
  }
  navigate('producto-ficha');
}

function CatIcon({ icon, size = 22 }: { icon: DeskCategory['icon']; size?: number }) {
  const color = '#29241f';
  switch (icon) {
    case 'lunch':
      return <ClientLunchIcon size={size} color={color} />;
    case 'chicken':
    case 'meat':
    case 'fish':
      return <ClientDrumstickIcon size={size} color={color} />;
    case 'drink':
      return <ClientDrinkCupIcon size={size} color={color} />;
    default:
      return <ClientBurgerIcon size={size} color={color} />;
  }
}

function CategoryButtons({
  activeId,
  navigate,
}: {
  activeId?: string;
  navigate: NavFn;
}) {
  return (
    <div className="dk-cats" data-guide="client-categories">
      {CATEGORIES.map((c, idx) => (
        <button
          key={c.id}
          type="button"
          className={`dk-cat${c.id === activeId ? ' is-active' : ''}`}
          data-guide={idx === 0 ? 'client-cat-example' : undefined}
          onClick={() => navigate(c.id === 'menu-burgers' ? 'menu-burgers-00' : c.id)}
        >
          <span className="dk-cat__icon">
            <CatIcon icon={c.icon} />
          </span>
          <span className="dk-cat__label">{c.label}</span>
          <span className="dk-cat__hint">{c.hint}</span>
        </button>
      ))}
    </div>
  );
}

function PageHero({
  eyebrow,
  title,
  sub,
  actions,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <section className="dk-page-hero">
      {eyebrow ? <p className="dk-eyebrow">{eyebrow}</p> : null}
      <h1 className="dk-page-hero__title">{title}</h1>
      {sub ? <p className="dk-page-hero__sub">{sub}</p> : null}
      {actions ? <div className="dk-page-hero__actions">{actions}</div> : null}
    </section>
  );
}

function TopBar({ screenId, navigate }: Props) {
  const cart = useLiveCart();
  const { count } = cartTotals(cart.items, cart.fulfillment);
  const tab = clientTabFor(screenId);
  const ink = (on: boolean) => (on ? '#b83d2c' : '#29241f');

  return (
    <header className="dk-top">
      <button type="button" className="dk-brand" onClick={() => navigate('whopper-inicio')}>
        <BrandMark size={34} />
        <span className="dk-brand__text">
          <span className="dk-brand__name">Whopper King</span>
          <span className="dk-brand__tag">Pasto - Nariño</span>
        </span>
      </button>
      <nav className="dk-nav" aria-label="Principal">
        <button
          type="button"
          className={`dk-nav__btn${tab === 'inicio' ? ' is-active' : ''}`}
          onClick={() => navigate('whopper-inicio')}
        >
          <ClientHomeIcon size={18} color={ink(tab === 'inicio')} />
          Inicio
        </button>
        <button
          type="button"
          className={`dk-nav__btn${tab === 'menu' ? ' is-active' : ''}`}
          onClick={() => navigate('menu-burgers-00')}
        >
          <ClientBagIcon size={18} color={ink(tab === 'menu')} />
          Menú
        </button>
        <button
          type="button"
          className={`dk-nav__btn dk-nav__cart${tab === 'carrito' ? ' is-active' : ''}`}
          data-guide="client-cart"
          onClick={() => navigate('tu-carrito-local')}
        >
          <ClientCartIconOutline size={18} color={ink(tab === 'carrito')} />
          Carrito
          {count > 0 ? (
            <span className="dk-nav__badge">{count > 99 ? '99+' : count}</span>
          ) : null}
        </button>
        <button
          type="button"
          className="dk-nav__btn dk-nav__guide"
          data-proto-action="guia"
          data-guide="client-guide"
          aria-label="Guía de la app"
          onClick={() => openAppGuide('client')}
        >
          <ClientHelpIcon size={18} color="#29241f" />
          Guía
        </button>
        <button
          type="button"
          className={`dk-nav__btn${tab === 'cuenta' ? ' is-active' : ''}`}
          data-guide="client-account"
          onClick={() => navigate('mi-cuenta')}
        >
          <ClientUserIcon size={18} color={ink(tab === 'cuenta')} />
          Mi cuenta
        </button>
      </nav>
    </header>
  );
}

function Home({ navigate }: { navigate: NavFn }) {
  const featured = PRODUCTS[0];
  const highlights = PRODUCTS.filter((p) => p.category === 'menu-burgers').slice(0, 4);
  const { priceByName } = useLiveMenu();
  const featuredPrice = livePriceFor(priceByName, featured.name, featured.price);

  return (
    <>
      <section className="dk-hero" data-guide="client-categories">
        <div>
          <div className="dk-hero__kicker">
            <BrandMark size={72} />
            <div>
              <p className="dk-eyebrow">Barrio Las Cuadras - Pasto</p>
              <h1 className="dk-hero__title">Sabor a la parrilla, desde Pasto</h1>
            </div>
          </div>
          <p className="dk-hero__sub">
            Hamburguesas artesanales a la parrilla. Pide en el local, para llevar o a domicilio,
            del mismo menú que ya conoces.
          </p>
          <div className="dk-page-hero__actions">
            <button type="button" className="dk-btn" onClick={() => navigate('menu-burgers-00')}>
              Ver menú
            </button>
            <button
              type="button"
              className="dk-btn dk-btn--ghost"
              onClick={() => navigate('sobre-nosotros')}
            >
              Conócenos
            </button>
          </div>
        </div>
        <button
          type="button"
          className="dk-card dk-card--featured"
          data-guide="client-product-example"
          onClick={() => openProduct(navigate, featured.id, featured.screen)}
        >
          <SoftImg
            wrapClassName="dk-soft-img--card"
            className="dk-card__img"
            src={FEATURED_IMG}
            alt={featured.name}
            loading="eager"
            fetchPriority="high"
          />
          <div className="dk-card__body">
            <span className="dk-badge">Favorito</span>
            <span className="dk-card__name">{featured.name}</span>
            <span className="dk-card__desc">{featured.desc}</span>
            <span className="dk-card__price">{formatCOP(featuredPrice)}</span>
          </div>
        </button>
      </section>

      <div className="dk-section__head">
        <h2>¿Qué se te antoja hoy?</h2>
      </div>
      <CategoryButtons navigate={navigate} />

      <div className="dk-section__head">
        <h2>Enamórate de nuestra #1</h2>
        <button type="button" className="dk-link" onClick={() => navigate('menu-hamburguesas')}>
          Ver todos
        </button>
      </div>
      <div className="dk-grid">
        {highlights.map((p) => (
          <button
            key={p.id}
            type="button"
            className="dk-card"
            onClick={() => openProduct(navigate, p.id, p.screen)}
          >
            <SoftImg
              wrapClassName="dk-soft-img--card"
              className="dk-card__img"
              src={p.image}
              alt={p.name}
            />
            <div className="dk-card__body">
              <span className="dk-card__name">{p.name}</span>
              <span className="dk-card__desc">{p.desc}</span>
              <span className="dk-card__price">
                {formatCOP(livePriceFor(priceByName, p.name, p.price))}
              </span>
            </div>
          </button>
        ))}
      </div>
    </>
  );
}

function MenuPage({ screenId, navigate }: Props) {
  const isBurgersArea =
    screenId === 'menu-burgers' ||
    screenId === 'menu-burgers-00' ||
    screenId === 'menu-hamburguesas' ||
    screenId === 'menu-favoritos' ||
    screenId === 'menu';
  const burgerTab: 'hamburguesas' | 'favoritos' =
    screenId === 'menu-favoritos' || screenId === 'menu-burgers' ? 'favoritos' : 'hamburguesas';
  const catalogScreen =
    isBurgersArea && burgerTab === 'favoritos'
      ? 'menu-favoritos'
      : isBurgersArea
        ? 'menu-burgers-00'
        : screenId;
  const items = productsForScreen(catalogScreen);
  const activeCat =
    CATEGORIES.find((c) => c.id === (isBurgersArea ? 'menu-burgers' : screenId)) ?? CATEGORIES[0];
  const { loading, error, priceByName } = useLiveMenu();

  return (
    <>
      <PageHero
        eyebrow="Carta"
        title={activeCat.label}
        sub={activeCat.hint}
      />
      {loading ? (
        <p className="dk-hint">Cargando precios del menú…</p>
      ) : error ? (
        <p className="dk-hint">Menú local (servidor no disponible: {error}).</p>
      ) : null}
      <CategoryButtons activeId={activeCat.id} navigate={navigate} />
      {isBurgersArea ? (
        <div className="dk-menu-tabs" role="tablist" aria-label="Secciones de Whoppers">
          <button
            type="button"
            role="tab"
            aria-selected={burgerTab === 'hamburguesas'}
            className={`dk-menu-tabs__btn${burgerTab === 'hamburguesas' ? ' is-active' : ''}`}
            onClick={() => navigate('menu-burgers-00')}
          >
            Hamburguesas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={burgerTab === 'favoritos'}
            className={`dk-menu-tabs__btn${burgerTab === 'favoritos' ? ' is-active' : ''}`}
            onClick={() => navigate('menu-favoritos')}
          >
            Los Favoritos
          </button>
        </div>
      ) : null}
      {items.length === 0 ? (
        <div className="dk-empty-card">
          <h3>Pronto más platos</h3>
          <p>Esta categoría se está armando. Mientras tanto, prueba nuestras Whoppers.</p>
          <button type="button" className="dk-btn" onClick={() => navigate('menu-burgers-00')}>
            Ver hamburguesas
          </button>
        </div>
      ) : (
        <div className="dk-grid">
          {items.map((p) => {
            const price = livePriceFor(priceByName, p.name, p.price);
            return (
              <button
                key={p.id}
                type="button"
                className="dk-card"
                onClick={() => openProduct(navigate, p.id, p.screen)}
              >
                <SoftImg
                  wrapClassName="dk-soft-img--card"
                  className="dk-card__img"
                  src={p.image}
                  alt={p.name}
                />
                <div className="dk-card__body">
                  <span className="dk-card__name">{p.name}</span>
                  <span className="dk-card__desc">{p.desc}</span>
                  <span className="dk-card__price">{formatCOP(price)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function priceForPresentation(
  productPrice: number,
  productName: string,
  pres: DeskPresentation,
  menuItems: { nombre: string; precio: number }[],
): number {
  if (pres.apiName) {
    const byApi = menuItems.find(
      (m) => m.nombre.trim().toLowerCase() === pres.apiName!.trim().toLowerCase(),
    );
    if (byApi) return Number(byApi.precio);
  }
  const liveBase = menuItems.find(
    (m) => m.nombre.trim().toLowerCase() === productName.trim().toLowerCase(),
  );
  const base = liveBase ? Number(liveBase.precio) : productPrice;
  if (typeof pres.priceOffset === 'number') {
    return Math.max(0, Math.round(base + pres.priceOffset));
  }
  return pres.unitPrice || base;
}

function ProductPage({ screenId, navigate }: Props) {
  const storedId =
    typeof sessionStorage !== 'undefined'
      ? sessionStorage.getItem('dk-product') || sessionStorage.getItem('wk-product-id')
      : null;
  const product =
    (storedId ? PRODUCTS.find((p) => p.id === storedId) : undefined) || productByScreen(screenId);
  const { items: menuItems } = useLiveMenu();
  const presentations = useMemo(
    () => (product ? presentationsFor(product) : []),
    [product],
  );
  const [qtys, setQtys] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!product) return;
    const next: Record<string, number> = {};
    presentationsFor(product).forEach((p, i) => {
      next[p.id] = i === 0 ? 1 : 0;
    });
    setQtys(next);
  }, [product?.id]);

  if (!product || presentations.length === 0) {
    return (
      <div className="dk-empty-card">
        <h3>Producto no encontrado</h3>
        <button type="button" className="dk-btn" onClick={() => navigate('menu-burgers-00')}>
          Ir al menú
        </button>
      </div>
    );
  }

  const lines = presentations.map((v) => ({
    pres: v,
    qty: qtys[v.id] || 0,
    unit: priceForPresentation(product.price, product.name, v, menuItems),
  }));
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const totalPay = lines.reduce((s, l) => s + l.qty * l.unit, 0);
  const leadPrice = lines.find((l) => l.qty > 0)?.unit ?? lines[0].unit;
  const backCat =
    product.category === 'menu-burgers' ? 'menu-burgers-00' : product.category || 'menu-burgers-00';
  const setQty = (id: string, next: number) => {
    const safe = Math.max(0, next);
    const current = qtys[id] || 0;
    if (safe <= current) {
      setQtys((prev) => ({ ...prev, [id]: safe }));
      return;
    }
    const lineId = `${product.id}-${id}`;
    const alreadyInCart = getCart().items.find((i) => i.id === lineId)?.qty ?? 0;
    const otherPicker = Object.entries(qtys).reduce(
      (s, [k, v]) => s + (k === id ? 0 : v || 0),
      0,
    );
    const orderCap = Math.max(0, cartUnitsRemaining() + current - otherPicker);
    const productCap = Math.max(0, MAX_PER_PRODUCT - alreadyInCart);
    const capped = Math.min(safe, productCap, orderCap);
    if (capped < safe) {
      showAuthToast(
        cartLimitMessage(productCap <= orderCap ? 'product' : 'order'),
      );
    }
    setQtys((prev) => ({ ...prev, [id]: capped }));
  };

  return (
    <div className="dk-product">
      <div className="dk-product__media">
        <SoftImg
          wrapClassName="dk-soft-img--hero"
          src={
            product.category === 'menu-burgers' || product.id === 'texana'
              ? detailImageFor(screenId, product.image)
              : product.image
          }
          alt={product.name}
          loading="eager"
        />
        <span className="dk-badge dk-badge--on-media">{badgeForCategory(product.category)}</span>
      </div>
      <div className="dk-product__info">
        <button type="button" className="dk-link" onClick={() => navigate(backCat)}>
          ← Volver al menú
        </button>
        <h1>{product.name}</h1>
        <p className="dk-product__desc">{product.desc}</p>
        <p className="dk-product__price-lead">{formatCOP(leadPrice)}</p>

        <h3 className="dk-label">Elige tu presentación</h3>
        <p className="dk-product__desc" style={{ marginTop: -4 }}>
          Indica cuántas quieres de cada opción.
        </p>
        <div className="dk-variants">
          {lines.map(({ pres: v, qty, unit }) => (
            <div
              key={v.id}
              className={`dk-variant${qty > 0 ? ' is-active' : ''}`}
              style={{ cursor: 'default' }}
            >
              <span>
                <strong>{v.label}</strong>
                <small>{v.hint}</small>
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                <strong>{formatCOP(unit)}</strong>
                <div className="dk-qty" style={{ margin: 0 }}>
                  <button
                    type="button"
                    aria-label={`Quitar ${v.label}`}
                    onClick={() => setQty(v.id, qty - 1)}
                  >
                    −
                  </button>
                  <strong>{qty}</strong>
                  <button
                    type="button"
                    aria-label={`Agregar ${v.label}`}
                    onClick={() => setQty(v.id, qty + 1)}
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="dk-btn dk-btn--block"
          disabled={totalQty <= 0}
          onClick={() => {
            let blocked: 'order' | 'product' | null = null;
            lines.forEach(({ pres, qty, unit }) => {
              if (qty <= 0) return;
              const limit = addCartProduct(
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
              if (limit !== 'ok') blocked = limit;
            });
            if (blocked) showAuthToast(cartLimitMessage(blocked));
            navigate('tu-carrito-local');
          }}
        >
          {totalQty <= 0
            ? 'Elige al menos una'
            : `Agregar ${totalQty} - ${formatCOP(totalPay)}`}
        </button>
      </div>
    </div>
  );
}

function CartPage({ navigate }: { navigate: NavFn }) {
  const cart = useLiveCart();
  const { subtotal, delivery, total, count } = cartTotals(cart.items, cart.fulfillment);
  const table = getTableNumber();

  return (
    <>
      <PageHero
        eyebrow="Pedido"
        title="Tu carrito"
        sub="Revisa cantidades, elige local, para llevar o domicilio y continúa al pago."
      />
      <div className="dk-split">
        <div className="dk-panel">
          <div className="dk-pill-row">
            <button
              type="button"
              className={`dk-pill${cart.fulfillment === 'local' ? ' is-active' : ''}`}
              data-guide="client-fulfill-example"
              onClick={() => setFulfillment('local' as Fulfillment)}
            >
              En el local
            </button>
            <button
              type="button"
              className={`dk-pill${cart.fulfillment === 'para_llevar' ? ' is-active' : ''}`}
              onClick={() => setFulfillment('para_llevar')}
            >
              Para llevar
            </button>
            <button
              type="button"
              className={`dk-pill${cart.fulfillment === 'domicilio' ? ' is-active' : ''}`}
              onClick={() => setFulfillment('domicilio')}
            >
              A domicilio
            </button>
          </div>

          {cart.fulfillment === 'local' ? (
            <p className="dk-hint">
              Al continuar ingresarás el código de la placa de tu mesa.
              {table >= 1 ? ` Mesa actual: ${table}.` : ''}
            </p>
          ) : cart.fulfillment === 'para_llevar' ? (
            <p className="dk-hint">Recoges en el local - sin mesa ni envío.</p>
          ) : (
            <p className="dk-hint">Domicilio en Las Cuadras y alrededores - {formatCOP(4000)} de envío.</p>
          )}

          {cart.items.length === 0 ? (
            <div className="dk-empty-card dk-empty-card--inset">
              <h3>Tu carrito está vacío</h3>
              <p>Agrega algo del menú para continuar.</p>
              <button type="button" className="dk-btn" onClick={() => navigate('menu-burgers-00')}>
                Ver menú
              </button>
            </div>
          ) : (
            cart.items.map((item) => (
              <div key={item.id} className="dk-line-item">
                <SoftImg wrapClassName="dk-soft-img--thumb" src={item.image} alt="" />
                <div>
                  <strong>
                    {item.name} - {item.variant}
                  </strong>
                  <div className="dk-qty-wrap" style={{ margin: '8px 0 0' }}>
                    <div className="dk-qty" style={{ margin: 0 }}>
                      <button type="button" onClick={() => decItem(item.id)}>
                        −
                      </button>
                      <span>{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const limit = incItem(item.id);
                          if (limit !== 'ok') {
                            showAuthToast(cartLimitMessage(limit));
                          }
                        }}
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      className="dk-qty__remove"
                      aria-label="Quitar"
                      onClick={() => removeItem(item.id)}
                    >
                      <ClientTrashIcon size={16} />
                    </button>
                  </div>
                </div>
                <strong>{formatCOP(item.unitPrice * item.qty)}</strong>
              </div>
            ))
          )}
        </div>

        <aside className="dk-panel dk-panel--sticky">
          <h2>Resumen</h2>
          <div className="dk-totals">
            <div className="dk-totals__row">
              <span>{count} productos</span>
              <span>{formatCOP(subtotal)}</span>
            </div>
            {cart.fulfillment === 'domicilio' ? (
              <div className="dk-totals__row">
                <span>Domicilio</span>
                <span>{formatCOP(delivery)}</span>
              </div>
            ) : cart.fulfillment === 'para_llevar' ? (
              <div className="dk-totals__row">
                <span>Para llevar</span>
                <span>Sin envío</span>
              </div>
            ) : (
              <div className="dk-totals__row">
                <span>Mesa {table}</span>
                <span>Sin envío</span>
              </div>
            )}
            <div className="dk-totals__row dk-totals__row--total">
              <span>Total</span>
              <span>{formatCOP(total)}</span>
            </div>
          </div>
          <button
            type="button"
            className="dk-btn dk-btn--block"
            disabled={cart.items.length === 0}
            onClick={() => {
              if (cart.fulfillment === 'local') {
                navigate('escaneo-qr');
                return;
              }
              if (cart.fulfillment === 'domicilio' && !hasValidDeliveryDraft()) {
                navigate('entrega-domicilio');
                return;
              }
              navigate(payScreenForCart('nequi'));
            }}
          >
            Continuar
          </button>
          <button
            type="button"
            className="dk-btn dk-btn--soft dk-btn--block"
            style={{ marginTop: 10 }}
            onClick={() => navigate('menu-burgers-00')}
          >
            Añadir algo más
          </button>
        </aside>
      </div>
    </>
  );
}

function QrPage({ navigate }: { navigate: NavFn }) {
  const cart = useLiveCart();
  const table = cart.tableNumber;
  const demo = plateCodeForTable(1);
  const [code, setCode] = useState(() => getTablePlateCode() || '');
  const [error, setError] = useState('');

  const applyCode = (raw = code) => {
    const ok = setTableFromPlateCode(raw);
    if (!ok) {
      setError('Código no válido. Revisa el texto impreso en la placa de la mesa.');
      return false;
    }
    setError('');
    setCode(getTablePlateCode());
    return true;
  };

  return (
    <div className="dk-center-stage">
      <div className="dk-panel dk-panel--narrow dk-panel--center">
        <p className="dk-eyebrow">En el local</p>
        <h1>Código de tu mesa</h1>
        <p>
          Escribe el <strong>código de la placa</strong> que aparece en tu mesa (por ejemplo{' '}
          {demo}).
        </p>

        <div className="dk-qr-manual" style={{ marginTop: 18 }}>
          <label className="dk-qr-manual__label">
            Código de la placa
            <input
              autoComplete="off"
              spellCheck={false}
              autoFocus
              value={code}
              onChange={(e) => {
                const next = e.target.value.toUpperCase();
                setCode(next);
                setError('');
                if (setTableFromPlateCode(next)) setError('');
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (!applyCode()) return;
                navigate(payScreenForCart('nequi'));
              }}
              placeholder={`Ej. ${demo}`}
              aria-label="Código de la placa de la mesa"
            />
          </label>
          {hasTableAssigned() ? (
            <p className="dk-hint" style={{ marginTop: 10, marginBottom: 0 }}>
              Mesa {table}
            </p>
          ) : null}
          {error ? <p className="dk-qr-manual__error">{error}</p> : null}
        </div>

        <button
          type="button"
          className="dk-btn dk-btn--block"
          style={{ marginTop: 14 }}
          onClick={() => {
            if (!applyCode()) return;
            navigate(payScreenForCart('nequi'));
          }}
        >
          {hasTableAssigned() ? `Continuar con la mesa ${table}` : 'Continuar'}
        </button>
        <button
          type="button"
          className="dk-btn dk-btn--ghost dk-btn--block"
          style={{ marginTop: 10 }}
          onClick={() => navigate('tu-carrito-local')}
        >
          Volver al carrito
        </button>
      </div>
    </div>
  );
}

function PayPage({ screenId, navigate }: Props) {
  const cart = useLiveCart();
  const { total, count } = cartTotals(cart.items, cart.fulfillment);
  const methods = (
    [
      {
        id: 'nequi',
        label: 'Nequi',
        hint: 'Paga desde tu app Nequi',
        icon: <ClientNequiIcon size={22} color="#b83d2c" />,
      },
      {
        id: 'breb',
        label: 'Bre-B',
        hint: 'Transferencia con tu llave Bre-B',
        icon: <ClientBrebIcon size={22} color="#b83d2c" />,
      },
      {
        id: 'efectivo',
        label: 'Efectivo',
        hint: 'Paga al recibir o en caja',
        icon: <ClientCashIcon size={22} color="#b83d2c" />,
      },
      {
        id: 'tarjeta',
        label: 'Tarjeta',
        hint: 'Débito o crédito',
        icon: <ClientCardIcon size={22} color="#b83d2c" />,
      },
    ] as const
  ).filter((m) => cart.fulfillment !== 'domicilio' || m.id !== 'tarjeta');
  const active = methods.find((m) => screenId.endsWith(`-${m.id}`)) ?? methods[0];
  const [busy, setBusy] = useState(false);
  const canConfirm =
    count > 0 &&
    (cart.fulfillment !== 'local' || hasTableAssigned()) &&
    (cart.fulfillment !== 'domicilio' || hasValidDeliveryDraft());

  const confirmOrder = async () => {
    if (busy || !canConfirm) {
      if (count === 0) showAuthToast('Agrega algo al carrito para continuar.');
      else if (cart.fulfillment === 'local' && !hasTableAssigned()) {
        showAuthToast('Ingresa el código de tu mesa antes de pagar.');
      } else if (cart.fulfillment === 'domicilio' && !hasValidDeliveryDraft()) {
        showAuthToast('Completa la dirección de entrega.');
      }
      return;
    }
    if (cart.fulfillment === 'domicilio') {
      const { needsGuestOrderContact } = await import(
        '@/shared/checkout/guestOrderContact'
      );
      if (needsGuestOrderContact('domicilio')) {
        showAuthToast('Completa nombre, celular y dirección de entrega.');
        navigate('entrega-domicilio');
        return;
      }
    }
    setBusy(true);
    try {
      const { submitCartOrder, mapPagoScreenToMetodo } = await import(
        '@/shared/api/submitOrder'
      );
      const metodo =
        mapPagoScreenToMetodo(screenId) ||
        (active.id === 'tarjeta' ? 'en_linea' : active.id);
      const id = await submitCartOrder({ metodoPago: metodo });
      if (id == null) return;
      commitOrder();
      navigate(
        cart.fulfillment === 'domicilio'
          ? 'pedido-enviado-domicilio'
          : 'pedido-enviado-local',
      );
    } finally {
      setBusy(false);
    }
  };

  const fulfillEyebrow =
    cart.fulfillment === 'domicilio'
      ? 'A domicilio'
      : cart.fulfillment === 'para_llevar'
        ? 'Para llevar'
        : 'En el local';

  return (
    <>
      <PageHero
        eyebrow={fulfillEyebrow}
        title="Elige cómo pagar"
        sub={`Total a pagar: ${formatCOP(total)} - ${count} productos`}
      />
      <div className="dk-split">
        <div className="dk-pay-grid">
          {methods.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`dk-pay-card${m.id === active.id ? ' is-active' : ''}`}
              data-guide={m.id === 'nequi' ? 'client-pay-example' : undefined}
              data-proto-pay-method={m.id}
              onClick={() => navigate(payScreenForCart(m.id))}
            >
              <span className="dk-pay-card__icon">{m.icon}</span>
              <strong>{m.label}</strong>
              <span>{m.hint}</span>
            </button>
          ))}
        </div>
        <aside className="dk-panel dk-panel--sticky">
          <h2>Confirmar</h2>
          <p className="dk-hint">Método: {active.label}</p>
          <div className="dk-totals">
            <div className="dk-totals__row dk-totals__row--total">
              <span>Total</span>
              <span>{formatCOP(total)}</span>
            </div>
          </div>
          <button
            type="button"
            className="dk-btn dk-btn--block"
            disabled={busy || !canConfirm}
            onClick={() => void confirmOrder()}
          >
            {busy ? 'Enviando pedido…' : 'Confirmar pedido'}
          </button>
          <button
            type="button"
            className="dk-btn dk-btn--ghost dk-btn--block"
            style={{ marginTop: 10 }}
            onClick={() => navigate('tu-carrito-local')}
          >
            Volver al carrito
          </button>
        </aside>
      </div>
    </>
  );
}

function OrderSuccessPage({ screenId, navigate }: Props) {
  const liveOrder = getOrderForSummary();
  const receiptFallback =
    !liveOrder.items.length
      ? buildOrderReceipt() || readOrderReceipt()
      : null;
  const order =
    liveOrder.items.length > 0
      ? liveOrder
      : receiptFallback?.items.length
        ? orderSnapshotFromReceipt(receiptFallback)
        : liveOrder;
  const isDom = screenId.includes('domicilio') || order.fulfillment === 'domicilio';
  const isEfectivo = /efectivo/i.test(screenId);
  const { snap } = useOrderNotify();
  const estadoLabel = snap.pedidoId
    ? labelForEstado(snap.estado || 'recibido')
    : 'Sin pedido';
  const confirmado =
    !!snap.estado &&
    ['confirmado', 'en_cocina', 'listo', 'en_camino', 'entregado'].includes(snap.estado);

  const preparing =
    !!snap.estado &&
    ['en_cocina', 'listo', 'en_camino', 'entregado'].includes(snap.estado);

  const statusCopy = preparing
    ? `Estado actual: ${estadoLabel}. Te avisamos en pantalla cuando cambie.`
    : confirmado
      ? `Estado actual: ${estadoLabel}. La cocina arranca con el pago confirmado.`
      : isEfectivo && !isDom
        ? 'Acércate a caja para pagar. Cuando se confirme el pago, empezamos a prepararlo.'
        : isDom
          ? 'Tu pedido quedó registrado. Lo preparamos y el domiciliario te llama al llegar.'
          : getOrderTableNumber() >= 1
            ? `Tu pedido quedó registrado. Lo preparamos apenas se confirme el pago. Te lo llevamos a la Mesa ${getOrderTableNumber()}.`
            : 'Tu pedido quedó registrado. Lo preparamos apenas se confirme el pago.';
  // Sin menciones a «Avisos (campana)» / seguir mirando el menú.

  return (
    <div className="dk-center-stage">
      <div className="dk-panel dk-panel--narrow">
        <div className="dk-success-mark" aria-hidden>
          <ClientCheckIcon size={28} color="#ffffff" />
        </div>
        <h1>
          {preparing
            ? '¡Pedido en preparación!'
            : isEfectivo && !isDom
              ? 'Pedido registrado'
              : '¡Pedido recibido!'}
        </h1>
        <p>{statusCopy}</p>
        {snap.pedidoId ? (
          <div className="dk-order-track" data-guide="client-order-status">
            <span className="dk-order-track__label">Seguimiento</span>
            <strong className="dk-order-track__estado">{estadoLabel}</strong>
            <span className="dk-order-track__meta">
              Pedido {snap.numero || `#${snap.pedidoId}`}
            </span>
          </div>
        ) : null}
        <div className="dk-totals" style={{ textAlign: 'left', margin: '20px 0' }}>
          {order.items.map((i) => (
            <div key={i.id} className="dk-totals__row">
              <span>
                {i.qty}× {i.name} - {i.variant}
              </span>
              <span>{formatCOP(i.unitPrice * i.qty)}</span>
            </div>
          ))}
          {order.delivery > 0 ? (
            <div className="dk-totals__row">
              <span>Domicilio</span>
              <span>{formatCOP(order.delivery)}</span>
            </div>
          ) : null}
          <div className="dk-totals__row dk-totals__row--total">
            <span>Total</span>
            <span>{formatCOP(order.total)}</span>
          </div>
        </div>
        <div className="dk-actions-row" style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
          <button
            type="button"
            className="dk-btn dk-btn--ghost dk-btn--block"
            style={{ flex: 1 }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void import('@/shared/orders/orderReceipt').then(async (m) => {
                try {
                  const ok = await m.downloadOrderReceiptPdf();
                  showAuthToast(
                    ok
                      ? 'PDF del comprobante descargado'
                      : 'No hay comprobante para descargar',
                    ok ? 'ok' : 'err',
                  );
                } catch {
                  showAuthToast('No se pudo generar el PDF');
                }
              });
            }}
          >
            Descargar PDF
          </button>
          <button
            type="button"
            className="dk-btn dk-btn--ghost dk-btn--block"
            style={{ flex: 1 }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void import('@/shared/orders/orderReceipt').then(async (m) => {
                try {
                  const ok = await m.downloadOrderReceiptImage();
                  showAuthToast(
                    ok
                      ? 'Imagen del comprobante descargada'
                      : 'No hay comprobante para descargar',
                    ok ? 'ok' : 'err',
                  );
                } catch {
                  showAuthToast('No se pudo generar la imagen');
                }
              });
            }}
          >
            Descargar imagen
          </button>
        </div>
        <button
          type="button"
          className="dk-btn dk-btn--block"
          onClick={() => navigate('whopper-inicio')}
        >
          Finalizar
        </button>
      </div>
    </div>
  );
}

function AccountPage({ navigate }: { navigate: NavFn }) {
  const [contact, setContact] = useState(() => getAccountContact());
  const [authed, setAuthed] = useState(false);
  useEffect(() => subscribeProfile(() => setContact(getAccountContact())), []);
  useEffect(() => {
    let unsub = () => {};
    void import('@/shared/auth/session').then(({ getAuthState, subscribeAuth }) => {
      const sync = () => {
        setAuthed(!!getAuthState().auth);
        setContact(getAccountContact());
      };
      sync();
      unsub = subscribeAuth(sync);
    });
    return () => unsub();
  }, []);

  const links = [
    {
      id: 'mis-datos',
      label: 'Mis datos',
      hint: 'Nombre, correo y teléfono',
      icon: <ClientUserIcon size={20} color="#b83d2c" />,
    },
    {
      id: 'mis-direcciones',
      label: 'Mis direcciones',
      hint: 'Domicilios guardados',
      icon: <ClientPinIcon size={20} color="#b83d2c" />,
    },
    {
      id: 'privacidad',
      label: 'Privacidad y datos',
      hint: 'Tratamiento de información',
      icon: <ClientShieldIcon size={20} color="#b83d2c" />,
    },
    {
      id: 'contactos',
      label: 'Contactos',
      hint: 'WhatsApp, teléfono y horarios',
      icon: <ClientHeadphonesIcon size={20} color="#b83d2c" />,
    },
    {
      id: 'pqrs',
      label: 'PQRS',
      hint: 'Peticiones, quejas y reclamos',
      icon: <ClientHeadsetIcon size={20} color="#b83d2c" />,
    },
  ];

  return (
    <>
      <PageHero
        eyebrow="Perfil"
        title="Mi cuenta"
        sub="Gestiona tu información, direcciones y canales de contacto con Whopper King."
      />
      <div className="dk-account-grid">
        <div className="dk-profile-card">
          <BrandMark size={56} />
          <div>
            <strong>{contact.nombre || 'Tu cuenta'}</strong>
            <p>{contact.telefono || contact.correo || 'Completa tus datos'}</p>
          </div>
          <button
            type="button"
            className="dk-btn dk-btn--soft"
            onClick={() => {
              if (!authed) {
                navigate('login');
                return;
              }
              void import('@/shared/auth/accountLifecycle').then((m) => {
                // clearHostedUi via iframe en performLogout; no salir de la SPA
                m.performLogout();
                navigate('whopper-inicio');
              });
            }}
          >
            {authed ? 'Cerrar sesión' : 'Iniciar sesión'}
          </button>
          <button
            type="button"
            className="dk-btn dk-btn--ghost"
            style={{ marginTop: 8 }}
            onClick={() => navigate('datos-cliente')}
          >
            Completar datos de contacto
          </button>
        </div>
        <div className="dk-feature-list">
          {links.map((l) => (
            <button key={l.id} type="button" className="dk-feature-row" onClick={() => navigate(l.id)}>
              <span className="dk-feature-row__lead">
                <span className="dk-feature-row__icon">{l.icon}</span>
                <span>
                  <strong>{l.label}</strong>
                  <small>{l.hint}</small>
                </span>
              </span>
              <ClientChevronRightIcon size={12} />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function MisDatosPage({ navigate }: { navigate: NavFn }) {
  const initial = getAccountContact();
  const [nombre, setNombre] = useState(initial.nombre);
  const [correo, setCorreo] = useState(initial.correo);
  const [tel, setTel] = useState(initial.telefono);
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next = saveAccountProfile({
      nombre,
      telefono: tel,
      correo,
      notify: getNotifyChannel(),
    });
    try {
      const { getAuthState, setCliente } = await import('@/shared/auth/session');
      const { updateMyCliente } = await import('@/shared/api/clientApi');
      const { cliente } = getAuthState();
      if (cliente?.id_cliente) {
        const updated = await updateMyCliente(cliente.id_cliente, {
          nombre: next.nombre,
          telefono: next.telefono,
          correo: next.correo,
        });
        setCliente(updated);
      }
      showAuthToast('Cambios aplicados', 'ok');
    } catch (err) {
      console.warn(err);
      showAuthToast('Guardado local; no se pudo sincronizar con el servidor.');
    }
    navigate('mi-cuenta');
  };
  return (
    <>
      <PageHero
        eyebrow="Cuenta"
        title="Mis datos"
        sub="Actualiza tu información de contacto para pedidos."
        actions={
          <button type="button" className="dk-link" onClick={() => navigate('mi-cuenta')}>
            ← Mi cuenta
          </button>
        }
      />
      <form className="dk-panel dk-form" onSubmit={onSubmit}>
        <label>
          Nombre completo
          <input name="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label>
          Correo
          <input
            name="correo"
            type="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
        </label>
        <label>
          Teléfono
          <input name="tel" value={tel} onChange={(e) => setTel(e.target.value)} />
        </label>
        <button type="submit" className="dk-btn">
          Guardar cambios
        </button>
      </form>
    </>
  );
}

function DireccionesPage({ screenId, navigate }: Props) {
  const isAdd = screenId === 'agregar-direccion';
  const [saved, setSaved] = useState(false);
  const [dirErr, setDirErr] = useState('');

  if (isAdd) {
    return (
      <>
        <PageHero
          eyebrow="Domicilio"
          title="Agregar dirección"
          sub="Guarda un punto de entrega para pedidos a domicilio."
          actions={
            <button type="button" className="dk-link" onClick={() => navigate('mis-direcciones')}>
              ← Mis direcciones
            </button>
          }
        />
        <form
          className="dk-panel dk-form"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const dir = String(fd.get('dir') || '');
            const check = validateColombianStreetAddress(dir);
            if (!check.ok) {
              setDirErr(check.message);
              setSaved(false);
              return;
            }
            setDirErr('');
            setSaved(true);
            setTimeout(() => navigate('mis-direcciones'), 600);
          }}
        >
          <label>
            Alias *
            <input name="alias" placeholder="Casa, Trabajo…" required />
          </label>
          <label>
            Dirección *
            <input
              name="dir"
              placeholder={ADDRESS_PLACEHOLDER}
              required
              aria-invalid={!!dirErr}
              onChange={() => setDirErr('')}
            />
            <small style={{ color: dirErr ? '#a50d0d' : undefined }}>{dirErr || ADDRESS_HINT}</small>
          </label>
          <label>
            Barrio / referencia *
            <input name="ref" placeholder="Las Cuadras, cerca al parque…" required />
          </label>
          {saved ? <p className="dk-toast">Dirección guardada.</p> : null}
          <button type="submit" className="dk-btn">
            Guardar dirección
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <PageHero
        eyebrow="Domicilio"
        title="Mis direcciones"
        sub="Elige o agrega dónde quieres recibir tu pedido."
        actions={
          <>
            <button type="button" className="dk-link" onClick={() => navigate('mi-cuenta')}>
              ← Mi cuenta
            </button>
            <button type="button" className="dk-btn" onClick={() => navigate('agregar-direccion')}>
              Agregar dirección
            </button>
          </>
        }
      />
      <div className="dk-addr-grid">
        {[
          { alias: 'Casa', detail: 'Cra 25 # 18-40 - Las Cuadras' },
          { alias: 'Universidad', detail: 'Campus Torobajo - Portería principal' },
        ].map((a) => (
          <div key={a.alias} className="dk-addr-card">
            <strong>{a.alias}</strong>
            <p>{a.detail}</p>
            <span className="dk-badge">Guardada</span>
          </div>
        ))}
      </div>
    </>
  );
}

function PrivacidadPage({ navigate }: { navigate: NavFn }) {
  const { auth, cliente } = getAuthState();
  const [consentFecha, setConsentFecha] = useState<string | null>(
    cliente?.consentimiento_fecha || null,
  );
  const [busy, setBusy] = useState<'export' | 'consent' | null>(null);

  const formatFecha = (iso?: string | null) => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleString('es-CO', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return iso;
    }
  };

  const onExport = async () => {
    if (!auth) {
      showAuthToast('Inicia sesión para exportar tus datos.');
      navigate('login');
      return;
    }
    setBusy('export');
    try {
      const { exportMyClienteData, downloadClienteExportJson } = await import(
        '@/shared/api/clientApi'
      );
      const data = await exportMyClienteData();
      downloadClienteExportJson(data);
      if (data.autorizacion?.consentimiento_fecha) {
        setConsentFecha(data.autorizacion.consentimiento_fecha);
      }
      showAuthToast('Descarga lista', 'ok');
    } catch (e) {
      showAuthToast(e instanceof Error ? e.message : 'No se pudo exportar.');
    } finally {
      setBusy(null);
    }
  };

  const onConsent = async () => {
    if (!auth) {
      showAuthToast('Inicia sesión para registrar la autorización.');
      navigate('login');
      return;
    }
    setBusy('consent');
    try {
      const { recordClienteConsentimiento } = await import('@/shared/api/clientApi');
      const { storePrivacyConsent } = await import('@/shared/auth/privacyConsent');
      const { setCliente } = await import('@/shared/auth/session');
      const next = await recordClienteConsentimiento();
      setCliente(next);
      storePrivacyConsent();
      setConsentFecha(next.consentimiento_fecha || null);
      showAuthToast('Autorización guardada', 'ok');
    } catch (e) {
      showAuthToast(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHero
        eyebrow="Legal"
        title="Privacidad y datos"
        sub="Cómo usamos tu información en Whopper King Las Cuadras."
        actions={
          <button type="button" className="dk-link" onClick={() => navigate('mi-cuenta')}>
            ← Mi cuenta
          </button>
        }
      />
      <div className="dk-prose">
        <article className="dk-panel dk-privacy-banner">
          <div className="dk-privacy-banner__icon" aria-hidden>
            <ClientShieldIcon size={22} color="#b83d2c" />
          </div>
          <div>
            <h2>Tus datos son tuyos</h2>
            <p>
              Solo guardamos tu nombre, tu celular y tus direcciones para gestionar tus pedidos.
              Nunca guardamos datos de tarjetas.
            </p>
          </div>
        </article>

        <article className="dk-panel">
          <h2>Política y tratamiento de datos</h2>
          <p>
            En cumplimiento de la Ley 1581 de 2012 y el Decreto 1377 de 2013, Whopper King recolecta
            y almacena únicamente los datos indispensables para procesar, facturar y despachar tus
            pedidos a domicilio.
          </p>
        </article>

        <article className="dk-panel">
          <h2>Finalidad del tratamiento</h2>
          <ul>
            <li>Identificación y registro de clientes para gestión de pedidos.</li>
            <li>
              Envío de notificaciones operativas del estado de entrega vía WhatsApp o SMS.
            </li>
            <li>
              No comercializamos, cedemos ni compartimos tu información personal con terceros ni
              entidades financieras.
            </li>
          </ul>
        </article>

        <article className="dk-panel" data-guide="privacy-rights">
          <h2>Ejercicio de derechos (ARCO)</h2>
          <p>
            Como titular puedes conocer, actualizar, rectificar y solicitar la supresión de tus
            datos o revocar esta autorización en cualquier momento mediante solicitud escrita
            radicada al correo oficial de atención.
          </p>
          <p style={{ marginTop: 8, color: '#635a52' }}>
            {consentFecha
              ? `Autorización registrada: ${formatFecha(consentFecha)}`
              : auth
                ? 'Aún no hay autorización con fecha en el servidor.'
                : 'Inicia sesión para ver o registrar tu autorización.'}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            <button
              type="button"
              className="dk-btn"
              disabled={busy !== null}
              onClick={() => void onExport()}
            >
              {busy === 'export' ? 'Exportando…' : 'Descargar mis datos (JSON)'}
            </button>
            <button
              type="button"
              className="dk-btn dk-btn--soft"
              disabled={busy !== null}
              onClick={() => void onConsent()}
            >
              {busy === 'consent' ? 'Guardando…' : 'Registrar / confirmar autorización'}
            </button>
            <button
              type="button"
              className="dk-btn dk-btn--ghost"
              onClick={() => navigate('mis-datos')}
            >
              Consultar / corregir en Mis datos
            </button>
          </div>
        </article>

        <article className="dk-panel">
          <p className="dk-eyebrow" style={{ marginBottom: 6 }}>
            Responsable de tus datos
          </p>
          <p>
            Whopper King Las Cuadras - NIT 000.000.000-0 -
            <br />
            datos@whopperking.co
          </p>
        </article>

        <article className="dk-panel dk-privacy-delete">
          <div className="dk-privacy-delete__head">
            <ClientAlertIcon size={16} color="#b83d2c" />
            <h2>Supresión definitiva de información</h2>
          </div>
          {auth ? (
            <>
              <p>
                Al confirmar, se eliminan ahora tu cuenta Cognito y el perfil asociado en Whopper
                King. Esta acción es irreversible.
              </p>
              <button
                type="button"
                className="dk-btn dk-btn--block"
                style={{ marginTop: 12 }}
                onClick={() => {
                  if (!window.confirm('¿Eliminar tu cuenta ahora? No se puede deshacer.')) return;
                  void import('@/shared/auth/accountLifecycle').then(async (m) => {
                    const ok = await m.performDeleteAccount();
                    if (ok) navigate('whopper-inicio');
                  });
                }}
              >
                <ClientTrashIcon size={18} color="#ffffff" />
                Eliminar mi cuenta
              </button>
            </>
          ) : (
            <>
              <p>
                Para eliminar tu cuenta debes iniciar sesión. Desde aquí solo puedes leer la
                política de tratamiento de datos.
              </p>
              <button
                type="button"
                className="dk-btn dk-btn--block"
                style={{ marginTop: 12 }}
                onClick={() => navigate('login')}
              >
                Iniciar sesión
              </button>
            </>
          )}
        </article>
      </div>
    </>
  );
}

function ContactosPage({ navigate }: { navigate: NavFn }) {
  return (
    <>
      <PageHero
        eyebrow="Estamos cerca"
        title="Contactos"
        sub="Escríbenos, llámanos o pásate por el local en Las Cuadras."
      />
      <div className="dk-contact-grid">
        <a className="dk-contact-card" href={VENUE.whatsapp} target="_blank" rel="noreferrer">
          <ClientWhatsAppIcon size={40} />
          <strong>WhatsApp</strong>
          <span>{VENUE.phoneDisplay}</span>
          <small>Respuesta rápida para pedidos</small>
        </a>
        <a className="dk-contact-card" href={VENUE.phoneTel}>
          <ClientHeadphonesIcon size={28} />
          <strong>Llamada</strong>
          <span>{VENUE.phoneDisplay}</span>
          <small>Lun–Dom 11:00 AM – 9:30 PM</small>
        </a>
        <div className="dk-contact-card">
          <ClientScheduleIcon size={28} />
          <strong>Horario</strong>
          <span>11:00 AM – 9:30 PM</span>
          <small>Todos los días</small>
        </div>
        <a
          className="dk-contact-card dk-contact-card--map"
          href={VENUE.mapsPlace}
          target="_blank"
          rel="noreferrer"
        >
          <ClientPinIcon size={28} />
          <strong>Ubicación</strong>
          <span>{VENUE.addressLine}</span>
          <small>{VENUE.cityLine} - Abrir en Maps</small>
        </a>
      </div>
      <div className="dk-panel" style={{ marginTop: 16, overflow: 'hidden', padding: 0 }}>
        <iframe
          title={`Mapa ${VENUE.name}`}
          src={VENUE.mapsEmbed}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          style={{ display: 'block', width: '100%', height: 280, border: 0 }}
        />
      </div>
    </>
  );
}

function PqrsPage({ screenId, navigate }: Props) {
  const [tipo, setTipo] = useState('Petición');
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [usarCuenta, setUsarCuenta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [radicado, setRadicado] = useState<string | null>(null);

  if (screenId === 'pqrs-confirmacion' || screenId === 'pqrs-radicacion' || radicado) {
    return (
      <div className="dk-center-stage">
        <div className="dk-panel dk-panel--narrow dk-panel--center">
          <div className="dk-success-mark" aria-hidden>
            <ClientCheckIcon size={28} color="#ffffff" />
          </div>
          <h1>PQRS radicada</h1>
          <p>
            Hemos recibido tu solicitud. El plazo de respuesta es de 15 días hábiles (Ley de
            PQR). Te avisaremos a tu correo y WhatsApp.
          </p>
          {radicado ? (
            <p style={{ marginTop: 12, fontWeight: 700 }}>
              Radicado: <span data-guide="pqrs-radicado">{radicado}</span>
            </p>
          ) : null}
          <button type="button" className="dk-btn dk-btn--block" onClick={() => navigate('mi-cuenta')}>
            Volver a Mi cuenta
          </button>
        </div>
      </div>
    );
  }

  const applyAccountContact = (checked: boolean) => {
    setUsarCuenta(checked);
    if (!checked) return;
    const contact = getAccountContact();
    setNombre(contact.nombre);
    setCorreo(contact.correo);
    setTelefono(contact.telefono);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!getAuthState().auth) {
      showAuthToast('Inicia sesión para radicar una PQRS con número de radicado.');
      navigate('login');
      return;
    }
    setEnviando(true);
    try {
      const { createPqrs } = await import('@/shared/api/pqrsApi');
      const tipoApi =
        tipo === 'Queja'
          ? 'queja'
          : tipo === 'Reclamo'
            ? 'reclamo'
            : tipo === 'Sugerencia'
              ? 'sugerencia'
              : 'peticion';
      const out = await createPqrs({
        tipo: tipoApi,
        descripcion: `${mensaje.trim()}\n\n— Contacto: ${nombre.trim()} | ${correo.trim()} | ${telefono.trim()}`,
      });
      setRadicado(out.num_radicado);
      showAuthToast('PQRS radicada', 'ok');
    } catch (err) {
      showAuthToast(err instanceof Error ? err.message : 'No se pudo radicar la PQRS.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <PageHero
        eyebrow="Atención"
        title="PQRS"
        sub="Peticiones, quejas, reclamos o sugerencias. Plazo de respuesta: 15 días hábiles."
        actions={
          <button type="button" className="dk-link" onClick={() => navigate('mi-cuenta')}>
            ← Mi cuenta
          </button>
        }
      />
      <form className="dk-panel dk-form" onSubmit={(e) => void onSubmit(e)}>
        <label>
          Tipo
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {['Petición', 'Queja', 'Reclamo', 'Sugerencia'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="dk-consent">
          <input
            type="checkbox"
            checked={usarCuenta}
            onChange={(e) => applyAccountContact(e.target.checked)}
          />
          <span>Usar mis datos (nombre, correo y teléfono)</span>
        </label>
        <label>
          Nombre
          <input
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            readOnly={usarCuenta}
            placeholder="Tu nombre"
          />
        </label>
        <label>
          Correo
          <input
            type="email"
            required
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            readOnly={usarCuenta}
            placeholder="tu@correo.com"
          />
        </label>
        <label>
          Teléfono / WhatsApp
          <input
            required
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            readOnly={usarCuenta}
            placeholder="323…"
          />
        </label>
        <label>
          Mensaje
          <textarea
            required
            rows={5}
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            placeholder={`Cuéntanos tu ${tipo.toLowerCase()}…`}
            minLength={5}
          />
        </label>
        <button type="submit" className="dk-btn" disabled={enviando}>
          {enviando ? 'Radicando…' : 'Enviar PQRS'}
        </button>
      </form>
    </>
  );
}

function EntregaDomicilioDesktopPage({ navigate }: { navigate: NavFn }) {
  const loggedIn = !!getAuthState().auth;
  const contact = getAccountContact();
  const { cliente } = getAuthState();
  const addr = getDefaultAddress();
  const lineParts = splitAddrParts(addr?.line || '');
  const detailParts = splitAddrParts(addr?.detail || '');
  const defaults = {
    nombre: (contact.nombre || cliente?.nombre || '').trim(),
    telefono: (contact.telefono || cliente?.telefono || '').trim(),
    direccion: lineParts[0] || '',
    barrio: lineParts.slice(1).join(' - ') || '',
    apartamento: detailParts[0] || '',
    indicaciones: detailParts.slice(1).join(' - ') || '',
    resumen: addr ? [addr.line, addr.detail].filter(Boolean).join(' - ') : '',
  };

  const [useAccountInfo, setUseAccountInfo] = useState(
    () => loggedIn && Boolean(defaults.nombre && defaults.telefono),
  );
  const [contactoNombre, setContactoNombre] = useState('');
  const [contactoTelefono, setContactoTelefono] = useState('');
  const [direccion, setDireccion] = useState('');
  const [barrio, setBarrio] = useState('');
  const [apartamento, setApartamento] = useState('');
  const [indicaciones, setIndicaciones] = useState('');
  const [dirErr, setDirErr] = useState('');

  const showManual = !loggedIn || !useAccountInfo;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (loggedIn && useAccountInfo) {
      if (!defaults.nombre || defaults.telefono.replace(/\D/g, '').length < 7) {
        showAuthToast('Completa nombre y celular, o desmarca la casilla.');
        return;
      }
      if (!defaults.direccion) {
        showAuthToast('Falta una dirección en tu cuenta.');
        return;
      }
      setDeliveryDraft({
        useAccountInfo: true,
        contactoNombre: defaults.nombre,
        contactoTelefono: defaults.telefono,
        direccion: defaults.direccion,
        barrio: defaults.barrio,
        apartamento: defaults.apartamento,
        indicaciones: defaults.indicaciones,
      });
      showAuthToast('Usaremos los datos de tu cuenta', 'ok');
      navigate(payScreenForCart('nequi'));
      return;
    }
    const name = contactoNombre.trim();
    const phone = contactoTelefono.trim();
    if (!name || phone.replace(/\D/g, '').length < 7) {
      showAuthToast('Falta el nombre o el teléfono.');
      return;
    }
    if (!direccion.trim()) {
      showAuthToast('Completa la dirección para este domicilio.');
      return;
    }
    const check = validateColombianStreetAddress(direccion);
    if (!check.ok) {
      setDirErr(check.message);
      showAuthToast(check.message);
      return;
    }
    setDeliveryDraft({
      useAccountInfo: false,
      contactoNombre: name,
      contactoTelefono: phone,
      direccion: direccion.trim(),
      barrio: barrio.trim(),
      apartamento: apartamento.trim(),
      indicaciones: indicaciones.trim(),
    });
    showAuthToast('Datos de esta entrega listos', 'ok');
    navigate(payScreenForCart('nequi'));
  };

  return (
    <>
      <PageHero
        eyebrow="Pedido a domicilio"
        title="¿A dónde lo enviamos?"
        sub="Estos datos son solo para este pedido y no se guardan en el navegador."
        actions={
          <button type="button" className="dk-link" onClick={() => navigate('tu-carrito-local')}>
            ← Carrito
          </button>
        }
      />
      <form className="dk-panel dk-form dk-form--wide" onSubmit={onSubmit}>
        {loggedIn ? (
          <label className="dk-consent" style={{ alignItems: 'flex-start' }}>
            <input
              type="checkbox"
              checked={useAccountInfo}
              onChange={(e) => {
                setUseAccountInfo(e.target.checked);
                if (!e.target.checked) {
                  setContactoNombre('');
                  setContactoTelefono('');
                  setDireccion('');
                  setBarrio('');
                  setApartamento('');
                  setIndicaciones('');
                }
              }}
            />
            <span>
              <strong>Usar la información de mi cuenta</strong>
              <br />
              <small style={{ color: 'var(--dk-muted)' }}>
                Desmárcala si quieres pedir con otros datos (otra persona u otra dirección).
              </small>
            </span>
          </label>
        ) : null}

        {loggedIn && useAccountInfo ? (
          <div className="dk-hint" style={{ background: '#f5efe7', padding: 14, borderRadius: 12 }}>
            <strong>
              {defaults.nombre || '—'} - {defaults.telefono || 'Sin celular'}
            </strong>
            <p style={{ margin: '6px 0 0' }}>{defaults.resumen || 'Sin dirección guardada'}</p>
          </div>
        ) : null}

        {showManual ? (
          <>
            <div className="dk-form-row">
              <label>
                Nombre
                <input
                  required
                  value={contactoNombre}
                  onChange={(e) => setContactoNombre(e.target.value)}
                  placeholder="Ej: Laura Martínez"
                />
              </label>
              <label>
                Celular
                <input
                  required
                  type="tel"
                  value={contactoTelefono}
                  onChange={(e) => setContactoTelefono(e.target.value)}
                  placeholder="+57 300 123 4567"
                />
              </label>
            </div>
            <div className="dk-form-row">
              <label>
                Dirección
                <input
                  required
                  value={direccion}
                  onChange={(e) => {
                    setDireccion(e.target.value);
                    const check = validateColombianStreetAddress(e.target.value);
                    setDirErr(e.target.value.trim() && !check.ok ? check.message : '');
                  }}
                  placeholder={ADDRESS_PLACEHOLDER}
                />
                {dirErr ? <small style={{ color: '#b83d2c' }}>{dirErr}</small> : (
                  <small style={{ color: 'var(--dk-muted)' }}>{ADDRESS_HINT}</small>
                )}
              </label>
              <label>
                Barrio (opcional)
                <input
                  value={barrio}
                  onChange={(e) => setBarrio(e.target.value)}
                  placeholder="Ej: Las Cuadras"
                />
              </label>
            </div>
            <div className="dk-form-row">
              <label>
                Apartamento, torre o conjunto
                <input
                  value={apartamento}
                  onChange={(e) => setApartamento(e.target.value)}
                  placeholder="Ej: Apto 302, Torre B"
                />
              </label>
              <label>
                Indicaciones para el domiciliario
                <textarea
                  rows={3}
                  value={indicaciones}
                  onChange={(e) => setIndicaciones(e.target.value)}
                  placeholder="Ej: Casa esquinera de rejas negras"
                />
              </label>
            </div>
          </>
        ) : null}

        <p className="dk-hint">Ciudad: Pasto, Nariño — por ahora solo domicilios en Pasto.</p>
        <button type="submit" className="dk-btn">
          Continuar al pago
        </button>
      </form>
    </>
  );
}

function ContactDetailsPage({ navigate }: { navigate: NavFn }) {
  const { auth, cliente } = getAuthState();
  const contact = getAccountContact();
  const withAccount = !!auth;
  const checkoutResume = (() => {
    try {
      return (sessionStorage.getItem('wk-checkout-resume-v1') || '').trim() || null;
    } catch {
      return null;
    }
  })();
  const requirePhone = !withAccount || !!checkoutResume;
  const [nombre, setNombre] = useState(
    () =>
      (contact.nombre || '').trim() ||
      (cliente?.nombre || '').trim() ||
      (auth?.email ? auth.email.split('@')[0] : '') ||
      '',
  );
  const [telefono, setTelefono] = useState(
    () => (contact.telefono || '').trim() || (cliente?.telefono || '').trim() || '',
  );
  const [direccion, setDireccion] = useState('');
  const [detalle, setDetalle] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const { isValidGuestPhone, normalizeGuestPhone, saveGuestProfile } = await import(
      '@/shared/account/guest'
    );
    const { HU001_NO_GUARDO } = await import('@/shared/api/clientApi');
    const { POST_AUTH_SCREEN } = await import('@/config/appRole');
    const { consumeCheckoutResume } = await import(
      '@/shared/checkout/checkoutResume'
    );
    const name = nombre.trim();
    const phone = normalizeGuestPhone(telefono);
    if (!name) {
      showAuthToast('Falta el nombre.');
      return;
    }
    if (requirePhone && !isValidGuestPhone(phone)) {
      showAuthToast('Indica un celular con al menos 7 dígitos.');
      return;
    }
    if (phone && !isValidGuestPhone(phone)) {
      showAuthToast('Si indicas celular, usa al menos 7 dígitos.');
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
          const { setCliente, getAuthState } = await import('@/shared/auth/session');
          const dirPayload = direccion.trim()
            ? {
                nombre: 'Domicilio',
                direccion: direccion.trim(),
                barrio: null as string | null,
                apartamento: null as string | null,
                indicacion_adicional: detalle.trim() || null,
              }
            : undefined;
          let me = getAuthState().cliente;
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
          const { pullDireccionesFromApi } = await import('@/shared/account/addressSync');
          await pullDireccionesFromApi();
        } catch (err) {
          showAuthToast(err instanceof Error ? err.message : HU001_NO_GUARDO);
          return;
        }
        showAuthToast('Datos listos', 'ok');
      } else {
        saveGuestProfile({
          nombre: name,
          telefono: phone,
          direccion: direccion.trim(),
          detalle: detalle.trim(),
        });
        saveAccountProfile({ nombre: name, telefono: phone, correo: '' });
        showAuthToast(
          checkoutResume
            ? 'Datos listos. Continúa con el pago.'
            : 'Puedes pedir sin cuenta. Crea una para guardar direcciones.',
          'ok',
        );
      }
      const resume = consumeCheckoutResume();
      navigate(resume || POST_AUTH_SCREEN);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHero
        title={
          checkoutResume ? 'Datos para el domicilio' : 'Tus datos de contacto'
        }
        actions={
          <button
            type="button"
            className="dk-link"
            onClick={() => navigate(checkoutResume || 'whopper-inicio')}
          >
            ← Volver
          </button>
        }
      />
      <form className="dk-panel dk-form dk-form--wide" onSubmit={onSubmit}>
        <div className="dk-form-row">
          <label>
            <span>
              Nombre<span className="dk-req" aria-hidden="true">
                {' '}
                *
              </span>
            </span>
            <input
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              autoComplete="name"
              placeholder="Ej: Laura Martínez"
            />
          </label>
          <label>
            <span>
              Celular (WhatsApp / SMS)
              {requirePhone ? (
                <span className="dk-req" aria-hidden="true">
                  {' '}
                  *
                </span>
              ) : null}
            </span>
            <input
              type="tel"
              required={requirePhone}
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              autoComplete="tel"
              placeholder="+57 300 123 4567"
            />
          </label>
        </div>
        <div className="dk-form-row">
          <label>
            Dirección
            <input
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              autoComplete="street-address"
              placeholder={ADDRESS_PLACEHOLDER}
            />
          </label>
          <label>
            Detalle
            <input
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              placeholder="Apto, torre, referencias…"
            />
          </label>
        </div>
        <button type="submit" className="dk-btn" disabled={busy}>
          {busy
            ? 'Guardando…'
            : checkoutResume
              ? 'Guardar y continuar al pago'
              : withAccount
                ? 'Guardar y entrar'
                : 'Continuar al menú'}
        </button>
        {!withAccount ? (
          <button
            type="button"
            className="dk-link"
            onClick={() => navigate('registro')}
            style={{ alignSelf: 'flex-start' }}
          >
            Prefiero crear una cuenta
          </button>
        ) : null}
      </form>
    </>
  );
}

function AuthPage({ screenId, navigate }: Props) {
  const isLogin = screenId === 'login';
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [confirmCode, setConfirmCode] = useState('');

  const finishAfterAuth = async (
    session: import('@/shared/auth/cognito').AuthSession,
    nombre: string,
    telefono: string,
    opts?: { register?: boolean },
  ) => {
    const { setAuth } = await import('@/shared/auth/session');
    const { hydrateClienteProfile, needsContactPhone } = await import(
      '@/shared/auth/accountLifecycle'
    );
    const { POST_AUTH_SCREEN, PROFILE_SETUP_SCREEN } = await import('@/config/appRole');
    setAuth(session);
    if (opts?.register) {
      const { storePrivacyConsent } = await import('@/shared/auth/privacyConsent');
      storePrivacyConsent();
    }
    const cliente = await hydrateClienteProfile(session, {
      nombre: nombre || 'Cliente',
      ...(telefono ? { telefono } : {}),
    });
    showAuthToast(opts?.register ? '¡Cuenta creada!' : '¡Bienvenido!', 'ok');
    // Tras login (Google/correo): ir al home. Solo pedir datos en registro
    // nuevo sin celular; cuentas existentes no deben verse interrumpidas.
    const askContact =
      !!opts?.register && needsContactPhone(cliente?.telefono || telefono);
    navigate(askContact ? PROFILE_SETUP_SCREEN : POST_AUTH_SCREEN);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const email = String(fd.get('correo') || '').trim();
    const password = String(fd.get('pass') || '');
    const nombre = String(fd.get('nombre') || '').trim();
    const telefono = String(fd.get('telefono') || '')
      .replace(/[^\d+]/g, '')
      .trim();

    if (!isLogin && !consent) {
      showAuthToast('Debes autorizar el tratamiento de datos (Ley 1581).');
      return;
    }
    if (!isLogin && telefono.replace(/\D/g, '').length < 7) {
      showAuthToast('Indica un teléfono válido (mín. 7 dígitos).');
      return;
    }
    if (!isLogin && password.length < 8) {
      showAuthToast('La contraseña debe tener mínimo 8 caracteres, con mayúscula, minúscula y número.');
      return;
    }

    setBusy(true);
    try {
      const { confirmSignUp, signIn, signUp } = await import('@/shared/auth/cognito');

      // Confirmación pendiente (registro o login con cuenta sin confirmar)
      if (pendingEmail) {
        const code = confirmCode.trim() || String(fd.get('codigo') || '').trim();
        if (!code) {
          showAuthToast('Escribe el código que llegó a tu correo.');
          return;
        }
        await confirmSignUp(pendingEmail, code);
        const session = await signIn(pendingEmail, password);
        setPendingEmail(null);
        setConfirmCode('');
        await finishAfterAuth(
          session,
          nombre || pendingEmail.split('@')[0] || 'Cliente',
          telefono,
          { register: !isLogin },
        );
        return;
      }

      if (isLogin) {
        try {
          const session = await signIn(email, password);
          await finishAfterAuth(session, email.split('@')[0] || 'Cliente', '');
          return;
        } catch (loginErr) {
          const code = (loginErr as { code?: string; name?: string }).code
            || (loginErr as { name?: string }).name
            || '';
          if (code === 'UserNotConfirmedException') {
            setPendingEmail(email);
            showAuthToast('Confirma tu correo con el código que te enviamos.', 'ok');
            return;
          }
          throw loginErr;
        }
      }

      const result = await signUp({
        email,
        password,
        name: nombre || email.split('@')[0],
      });
      if (!result.userConfirmed) {
        setPendingEmail(email);
        showAuthToast('Te enviamos un código al correo. Escríbelo abajo para activar la cuenta.', 'ok');
        return;
      }
      const session = await signIn(email, password);
      await finishAfterAuth(session, nombre || email.split('@')[0] || 'Cliente', telefono, {
        register: true,
      });
    } catch (err) {
      const code = (err as { code?: string; name?: string }).code
        || (err as { name?: string }).name
        || '';
      if (code === 'UsernameExistsException' && !isLogin) {
        setPendingEmail(email);
        showAuthToast(
          'Ese correo ya está registrado. Si no lo confirmaste, escribe el código del correo aquí.',
          'ok',
        );
        return;
      }
      const { mapCognitoError } = await import('@/shared/auth/cognito');
      showAuthToast(mapCognitoError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dk-center-stage">
      <form className="dk-panel dk-panel--narrow dk-form" onSubmit={onSubmit}>
        <div className="dk-auth-logo">
          <BrandMark size={140} />
        </div>
        <p className="dk-eyebrow">Cuenta</p>
        <h1>{isLogin ? 'Iniciar sesión' : 'Crear cuenta'}</h1>
        <p className="dk-hint">
          {isLogin
            ? 'Entra para ver tus datos, direcciones y pedidos.'
            : 'Regístrate para agilizar tus próximos pedidos.'}
        </p>
        {!isLogin ? (
          <label>
            Nombre completo
            <input required name="nombre" autoComplete="name" placeholder="Ej: Laura Martínez" />
          </label>
        ) : null}
        <label>
          Correo
          <input type="email" required name="correo" autoComplete="username" />
        </label>
        {!isLogin ? (
          <label>
            Teléfono / WhatsApp
            <input
              required
              name="telefono"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="+57 300 000 0000"
            />
          </label>
        ) : null}
        <label>
          Contraseña
          <input
            type="password"
            required
            name="pass"
            minLength={8}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
          />
        </label>
        {!isLogin ? (
          <p className="dk-hint" style={{ marginTop: -4 }}>
            Mínimo 8 caracteres, con mayúscula, minúscula y número.
          </p>
        ) : null}
        {pendingEmail ? (
          <label>
            Código de verificación
            <input
              name="codigo"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Código del correo"
              value={confirmCode}
              onChange={(ev) => setConfirmCode(ev.target.value)}
              required
            />
            <span className="dk-hint" style={{ fontWeight: 500 }}>
              Enviado a {pendingEmail}
            </span>
          </label>
        ) : null}
        {!isLogin ? (
          <label className="dk-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(ev) => setConsent(ev.target.checked)}
              required
            />
            <span>
              Autorizo el tratamiento de mis datos personales (Ley 1581 de 2012) para
              pedidos y atención.{' '}
              <button
                type="button"
                className="dk-link"
                onClick={() => navigate('privacidad')}
              >
                Ver política
              </button>
            </span>
          </label>
        ) : (
          <p className="dk-hint dk-hint--privacy">
            Al continuar aceptas nuestra{' '}
            <button
              type="button"
              className="dk-link"
              onClick={() => navigate('privacidad')}
            >
              política de tratamiento de datos
            </button>
            .
          </p>
        )}
        <button type="submit" className="dk-btn dk-btn--block" disabled={busy}>
          {busy ? 'Espera…' : isLogin ? 'Iniciar sesión' : 'Registrarme'}
        </button>
        <button
          type="button"
          className="dk-btn dk-btn--google dk-btn--block"
          style={{ marginTop: 10 }}
          disabled={busy || (!isLogin && !consent)}
          onClick={() => {
            if (!isLogin && !consent) {
              showAuthToast('Marca la autorización de datos para continuar con Google.');
              return;
            }
            void import('@/shared/auth/googleOAuth')
              .then((m) => m.startGoogleSignIn())
              .catch(() => showAuthToast('No se pudo abrir Google. Intenta de nuevo.'));
          }}
        >
          <ClientGoogleIcon size={18} />
          Continuar con Google
        </button>
        <button
          type="button"
          className="dk-btn dk-btn--ghost dk-btn--block"
          style={{ marginTop: 10 }}
          onClick={() => navigate(isLogin ? 'registro' : 'login')}
        >
          {isLogin ? '¿No tienes cuenta? Regístrate aquí' : 'Ya tengo cuenta'}
        </button>
      </form>
    </div>
  );
}

function AboutPage({ navigate }: { navigate: NavFn }) {
  return (
    <div className="dk-about">
      <section className="dk-about__hero">
        <p className="dk-eyebrow">Nuestra historia</p>
        <h1 className="dk-hero__title">El sabor artesanal hecho con pasión</h1>
        <p className="dk-hero__sub dk-about__lead">
          Hamburguesas colosales, ingredientes frescos de granja y recetas secretas que despiertan
          tus antojos.
        </p>
        <div className="dk-page-hero__actions">
          <button type="button" className="dk-btn" onClick={() => navigate('menu-burgers-00')}>
            Ordenar ahora
          </button>
          <button type="button" className="dk-btn dk-btn--ghost" onClick={() => navigate('contactos')}>
            Ver contactos
          </button>
        </div>
      </section>

      <div className="dk-about-stats dk-about-stats--row">
        <div>
          <ClientClockIcon size={18} />
          <strong>11:00–21:30</strong>
          <span>Horario diario</span>
        </div>
        <div>
          <ClientPinIcon size={18} />
          <strong>Las Cuadras</strong>
          <span>Pasto, Nariño</span>
        </div>
        <div>
          <ClientStoreIcon size={18} />
          <strong>Local + domicilio</strong>
          <span>Mismo menú</span>
        </div>
      </div>

      <div className="dk-split dk-split--about">
        <article className="dk-panel">
          <h2>Nacidos de la pasión por las hamburguesas colosales</h2>
          <p>
            Comenzamos con un pequeño asador y un gran sueño: devolverle la dignidad a la comida
            rápida con ingredientes 100% reales. Cada receta ha sido perfeccionada durante años
            para ofrecer una mordida jugosa, balanceada y memorable.
          </p>
          <ul className="dk-about-pillars">
            <li>
              <strong>Carne Angus 100% de calidad</strong>
              <span>Cortes premium madurados, molidos cada mañana sin aditivos ni preservantes.</span>
            </li>
            <li>
              <strong>Pan brioche artesanal</strong>
              <span>Horneado diariamente con mantequilla pura, suave como nube y tostado al fuego.</span>
            </li>
            <li>
              <strong>Salsas secretas de la casa</strong>
              <span>Emulsiones caseras, reducciones de frutas exóticas y ahumados de leña natural.</span>
            </li>
          </ul>
        </article>
        <article className="dk-panel">
          <h2>Redes</h2>
          <div className="dk-feature-list">
            <a className="dk-feature-row" href="https://wa.me/573235073227" target="_blank" rel="noreferrer">
              <span className="dk-feature-row__lead">
                <ClientWhatsAppIcon size={28} />
                <span>
                  <strong>WhatsApp</strong>
                  <small>+57 323 5073227</small>
                </span>
              </span>
            </a>
            <a
              className="dk-feature-row"
              href={VENUE.instagram}
              target="_blank"
              rel="noreferrer"
            >
              <span className="dk-feature-row__lead">
                <ClientInstagramIcon size={22} />
                <span>
                  <strong>Instagram</strong>
                  <small>{VENUE.instagramHandle}</small>
                </span>
              </span>
            </a>
            <a
              className="dk-feature-row"
              href={VENUE.facebook}
              target="_blank"
              rel="noreferrer"
            >
              <span className="dk-feature-row__lead">
                <ClientFacebookIcon size={22} />
                <span>
                  <strong>Facebook</strong>
                  <small>{VENUE.facebookLabel}</small>
                </span>
              </span>
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}

function UnavailablePage({ navigate }: { navigate: NavFn }) {
  return (
    <div className="dk-center-stage">
      <div className="dk-panel dk-panel--narrow dk-panel--center">
        <p className="dk-eyebrow">Pronto</p>
        <h1>Función no disponible</h1>
        <p>La búsqueda avanzada llegará en una próxima versión del prototipo.</p>
        <button type="button" className="dk-btn dk-btn--block" onClick={() => navigate('whopper-inicio')}>
          Volver al inicio
        </button>
      </div>
    </div>
  );
}

function PageBody({ screenId, navigate }: Props) {
  if (screenId === 'whopper-inicio' || screenId === 'whopper-inicio-na') {
    return <Home navigate={navigate} />;
  }
  if (screenId.startsWith('menu') || screenId === 'menu') {
    return <MenuPage screenId={screenId} navigate={navigate} />;
  }
  if (
    screenId === 'producto-ficha' ||
    screenId.startsWith('personaliza') ||
    screenId === 'desc-texana'
  ) {
    return <ProductPage screenId={screenId} navigate={navigate} />;
  }
  if (screenId.includes('carrito')) {
    return <CartPage navigate={navigate} />;
  }
  if (screenId === 'escaneo-qr') {
    return <QrPage navigate={navigate} />;
  }
  if (screenId.startsWith('pago-')) {
    return <PayPage screenId={screenId} navigate={navigate} />;
  }
  if (screenId.startsWith('pedido-')) {
    return <OrderSuccessPage screenId={screenId} navigate={navigate} />;
  }
  if (screenId === 'sobre-nosotros') return <AboutPage navigate={navigate} />;
  if (screenId === 'contactos') return <ContactosPage navigate={navigate} />;
  if (screenId === 'mi-cuenta') return <AccountPage navigate={navigate} />;
  if (screenId === 'mis-datos') return <MisDatosPage navigate={navigate} />;
  if (screenId === 'mis-direcciones' || screenId === 'agregar-direccion') {
    return <DireccionesPage screenId={screenId} navigate={navigate} />;
  }
  if (screenId === 'privacidad') return <PrivacidadPage navigate={navigate} />;
  if (screenId.startsWith('pqrs')) return <PqrsPage screenId={screenId} navigate={navigate} />;
  if (screenId === 'login' || screenId === 'registro') {
    return <AuthPage screenId={screenId} navigate={navigate} />;
  }
  if (screenId === 'datos-cliente') {
    return <ContactDetailsPage navigate={navigate} />;
  }
  if (screenId === 'entrega-domicilio') {
    return <EntregaDomicilioDesktopPage navigate={navigate} />;
  }
  if (screenId === 'no-disponible') return <UnavailablePage navigate={navigate} />;
  return <Home navigate={navigate} />;
}

/** UI de escritorio del cliente — layout web completo, mismas rutas/funciones. */
export function DesktopClientApp({ screenId, navigate }: Props) {
  return (
    <div className="dk">
      <TopBar screenId={screenId} navigate={navigate} />
      <main className="dk-main">
        <PageBody screenId={screenId} navigate={navigate} />
      </main>
      <footer className="dk-footer">
        <span className="dk-footer__brand">
          <BrandMark size={28} />
          <span>© 2026 Whopper King - Pasto, Nariño</span>
        </span>
        <div style={{ display: 'flex', gap: 16 }}>
          <button type="button" onClick={() => navigate('privacidad')}>
            Política de datos
          </button>
          <button type="button" onClick={() => navigate('sobre-nosotros')}>
            Conócenos
          </button>
          <button type="button" onClick={() => navigate('contactos')}>
            Contactos
          </button>
        </div>
      </footer>
    </div>
  );
}

export default DesktopClientApp;
