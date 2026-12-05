/** Catálogo desktop — mismas fotos / platos del prototipo móvil. */

export type DeskProduct = {
  id: string;
  name: string;
  price: number;
  desc: string;
  image: string;
  screen: string;
  category: string;
};

/** Opción de «Elige tu presentación» en la ficha del plato. */
export type DeskPresentation = {
  id: string;
  label: string;
  hint: string;
  /** Precio absoluto de fallback (si no hay offset). */
  unitPrice: number;
  /** Suma/resta sobre el precio base del plato (API o catálogo). */
  priceOffset?: number;
  /** Nombre exacto en Neon/API cuando existe (combos). */
  apiName?: string;
};

export type DeskCategory = {
  id: string;
  label: string;
  hint: string;
  /** Clave de ícono en ClientUiIcons / desktop */
  icon: 'burger' | 'lunch' | 'chicken' | 'meat' | 'fish' | 'drink';
};

const A = (id: string) =>
  `${import.meta.env.BASE_URL}figma-assets/${id.replace(/\.(png|jpe?g)$/i, '.webp')}`;

/** Logo hamburguesa con pulgar (mismo asset del inicio móvil). */
export const RESTAURANT_LOGO = A('2cdb9c09-53d1-4add-b286-f23aace567d4.png');
/** Fallback local (login). */
export const RESTAURANT_LOGO_LOCAL = `${import.meta.env.BASE_URL}login-burger.png`;

/** Favorito del inicio. */
export const FEATURED_IMG = A('a86a1986-9af3-483e-8ba2-ce441b5ed50f.png');

export const IMG = {
  whopperKing: A('36330105-2074-4efd-8732-5a572d03abad.png'),
  whopper: A('8884a526-58b2-4917-8f19-975dad85c119.jpg'),
  whopperBbq: A('f7791f79-c84a-45a0-a434-55a1edc327b5.png'),
  whopperHawaiana: A('2db227dc-df21-4b1c-84ab-083318b48fa7.png'),
  cowBoy: A('946b68dc-15bd-4dd2-af2e-53fcd469024a.png'),
  polloMilanesa: A('740873da-9aeb-4c01-97ea-4b4630acd700.png'),
  cheeseWhopper: A('b8581c1e-ce7c-46c6-80c2-10052cd15920.jpg'),
  bigBoy: A('f043b93d-47c4-42b5-b1cb-9d7807232255.jpg'),
  whopperCriolla: A('3f7953b7-162b-4ecd-a9a1-9a1e9333e8f7.png'),
  todoTerreno: A('f5c487c3-364c-4d75-98ee-e687654c6255.png'),
  texana: A('83ad0840-e0a8-4d29-bf61-31af1a7a6cc0.png'),
  whopperDetail: A('5cdef993-0dbb-4774-9e93-d1809f98a59d.png'),
  almuerzoCarneSudada: A('d29a1361-2b1f-4d00-9fb3-31ed6e4741e0.png'),
  almuerzoCarneAsada: A('b127b9f2-8aff-47dc-aee2-579d8e1bedc0.png'),
  almuerzoHigadoAsado: A('9de96bf8-ad68-4ac9-933d-0bc581f58198.png'),
  almuerzoHigadoSudado: A('fca6296a-9355-43b6-9f37-24e1f12fab99.png'),
  chuletaCerdo: A('323ef4ca-31aa-4e44-8119-53f81f8b491d.png'),
  pescadoApanado: A('84c96fe1-9435-4deb-9423-8532bb338594.png'),
  almuerzoChuletaPollo: A('4a838ed4-08b8-4e42-a2e8-53c8c10a9549.png'),
  almuerzoBroster: A('b3cfbe26-08e4-445c-b306-d40a926de9b5.png'),
  almuerzoCordon: A('67a56330-3016-45c2-b88a-7a514441d377.png'),
  almuerzoTrucha: A('6ea21415-1721-4f04-9674-676f723031dd.png'),
  polloFamiliar: A('80082932-621a-4649-80a5-1e9c95b93d1b.png'),
  polloGrillet: A('5645e025-9a45-4a10-ab41-4929edd53dd7.png'),
  bandejaBroaster: A('25d0d48d-b673-4b9d-8761-d817e8d6258f.png'),
  arrozPollo: A('584a31d4-ea01-4005-b4b9-b0665921a4dc.png'),
  steakMixto: A('0bbd594b-e1d7-4028-bb33-455a522c1b50.png'),
  churrasco: A('8e989a88-e25f-4233-bb1e-908da8437e9a.png'),
  steakMixto2: A('a0e18d9a-7759-4b5e-a7a4-d5abd6be529b.png'),
  filetePescado: A('35e4203e-69b4-4d88-b32c-21f742406f31.png'),
  trucha: A('9197fbe9-d556-4049-bf87-85a6344b1c50.png'),
  jugos: A('11a87723-5aed-41c3-b502-ce9652811db2.png'),
  gaseosas: A('20d9701e-f21d-4ca1-a26f-80eabafdf17f.png'),
  cartWhopper: A('961948be-e1a8-485b-bc9d-b272387ae3a6.jpg'),
  cartTexana: A('787e0899-fa0d-4dd6-9659-85d325bcf7a8.jpg'),
} as const;

export const CATEGORIES: DeskCategory[] = [
  {
    id: 'menu-burgers',
    label: 'Whoppers',
    hint: 'Clásicas a la parrilla, combos y ediciones de la casa',
    icon: 'burger',
  },
  {
    id: 'menu-almuerzo',
    label: 'Almuerzos y menús',
    hint: 'Platos del día con proteína, guarnición y bebida',
    icon: 'lunch',
  },
  {
    id: 'menu-pollo',
    label: 'Pollo',
    hint: 'Grillé, familiar y milanesas para compartir',
    icon: 'chicken',
  },
  {
    id: 'menu-carne',
    label: 'Carne',
    hint: 'Cortes y mixes a la brasa',
    icon: 'meat',
  },
  {
    id: 'menu-pescado',
    label: 'Pescado',
    hint: 'Filetes y trucha fresca',
    icon: 'fish',
  },
  {
    id: 'menu-bebidas',
    label: 'Bebidas',
    hint: 'Gaseosas, jugos y acompañamientos',
    icon: 'drink',
  },
];

/** Favoritos del menú (paridad con pestaña «Los Favoritos» en celular). */
export const FAVORITE_PRODUCT_IDS = [
  'whopper-king',
  'whopper',
  'cow-boy',
  'todo-terreno',
] as const;

export const PRODUCTS: DeskProduct[] = [
  {
    id: 'whopper-king',
    name: 'Whopper King',
    price: 21400,
    desc: 'Hamburguesa gigante - Ensalada de huevo - Papas - Anillos de cebolla',
    image: IMG.whopperKing,
    screen: 'personaliza-whopper',
    category: 'menu-burgers',
  },
  {
    id: 'whopper',
    name: 'Whopper',
    price: 10400,
    desc: '150 gr de res - Lechuga - Tomate - Pepino',
    image: IMG.whopper,
    screen: 'personaliza-whopper',
    category: 'menu-burgers',
  },
  {
    id: 'whopper-bbq',
    name: 'Whopper BBQ',
    price: 17400,
    desc: 'Tocineta - Queso doble crema - Salsa BBQ',
    image: IMG.whopperBbq,
    screen: 'personaliza-whopper',
    category: 'menu-burgers',
  },
  {
    id: 'whopper-hawaiana',
    name: 'Whopper Hawaiana',
    price: 19000,
    desc: 'Jamón - Queso - Tocineta',
    image: IMG.whopperHawaiana,
    screen: 'personaliza-whopper',
    category: 'menu-burgers',
  },
  {
    id: 'cow-boy',
    name: 'Cow Boy',
    price: 30000,
    desc: 'Cubierta con frijoles - Carne de res - Salsas de la casa',
    image: IMG.cowBoy,
    screen: 'personaliza-whopper',
    category: 'menu-burgers',
  },
  {
    id: 'pollo-milanesa',
    name: 'Whopper Pollo Milanesa',
    price: 15000,
    desc: 'Pollo apanado - Ensalada de verduras',
    image: IMG.polloMilanesa,
    screen: 'personaliza-whopper',
    category: 'menu-burgers',
  },
  {
    id: 'cheese-whopper',
    name: 'Cheese Whopper',
    price: 11600,
    desc: '150 gr de res - Queso doble crema',
    image: IMG.cheeseWhopper,
    screen: 'personaliza-whopper',
    category: 'menu-burgers',
  },
  {
    id: 'big-boy',
    name: 'Big Boy',
    price: 20000,
    desc: 'Pollo apanado - Ensalada de verduras',
    image: IMG.bigBoy,
    screen: 'personaliza-whopper',
    category: 'menu-burgers',
  },
  {
    id: 'whopper-criolla',
    name: 'Whopper Criolla',
    price: 18000,
    desc: '150 gr de res - Queso doble crema - Toque criollo',
    image: IMG.whopperCriolla,
    screen: 'personaliza-whopper',
    category: 'menu-burgers',
  },
  {
    id: 'todo-terreno',
    name: 'Todo Terreno Especial',
    price: 31900,
    desc: '150 gr de res - 140 gr de pollo - Jamón',
    image: IMG.todoTerreno,
    screen: 'desc-texana',
    category: 'menu-burgers',
  },
  {
    id: 'texana',
    name: 'Texana Especial',
    price: 23500,
    desc: 'Todo terreno especial - Picante suave',
    image: IMG.texana,
    screen: 'desc-texana',
    category: 'menu-burgers',
  },
  {
    id: 'alm-carne-sudada',
    name: 'Almuerzo Carne Sudada',
    price: 14500,
    desc: 'Arroz - Papa - Bebida - Principio - Sopa - Ensalada',
    image: IMG.almuerzoCarneSudada,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'alm-carne-asada',
    name: 'Almuerzo Carne Asada',
    price: 14500,
    desc: 'Arroz - Papa - Bebida - Principio - Sopa - Ensalada',
    image: IMG.almuerzoCarneAsada,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'alm-higado-asado',
    name: 'Almuerzo Hígado Asado',
    price: 14500,
    desc: 'Arroz - Papa - Bebida - Principio - Sopa - Ensalada',
    image: IMG.almuerzoHigadoAsado,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'alm-higado-sudado',
    name: 'Almuerzo Hígado Sudado',
    price: 14500,
    desc: 'Arroz - Papa - Bebida - Principio - Sopa - Ensalada',
    image: IMG.almuerzoHigadoSudado,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'alm-chuleta-cerdo',
    name: 'Chuleta de Cerdo',
    price: 14500,
    desc: 'Chuleta apanada - Arroz - Papa - Bebida - Sopa',
    image: IMG.chuletaCerdo,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'alm-pescado',
    name: 'Pescado Apanado',
    price: 14500,
    desc: 'Basa apanada - Arroz - Papa - Bebida - Sopa',
    image: IMG.pescadoApanado,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'alm-chuleta-pollo',
    name: 'Almuerzo Chuleta Pollo',
    price: 14500,
    desc: 'Chuleta de pollo - Arroz - Papa - Bebida - Sopa',
    image: IMG.almuerzoChuletaPollo,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'alm-broster',
    name: 'Almuerzo Pollo Broster',
    price: 14500,
    desc: 'Pollo broster - Arroz - Papa - Bebida - Sopa',
    image: IMG.almuerzoBroster,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'alm-cordon',
    name: 'Almuerzo Cordon Bleu',
    price: 18000,
    desc: 'Cordon bleu - Arroz - Papa - Bebida - Sopa',
    image: IMG.almuerzoCordon,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'alm-trucha',
    name: 'Almuerzo Trucha',
    price: 18000,
    desc: 'Trucha frita - Arroz - Papa - Bebida - Sopa',
    image: IMG.almuerzoTrucha,
    screen: 'personaliza-whopper',
    category: 'menu-almuerzo',
  },
  {
    id: 'pollo-familiar',
    name: 'Pollo Familiar',
    price: 58000,
    desc: 'Pollo familiar - Papas fritas',
    image: IMG.polloFamiliar,
    screen: 'personaliza-whopper',
    category: 'menu-pollo',
  },
  {
    id: 'pollo-grillet',
    name: 'Pollo Grillet o Chuleta',
    price: 29000,
    desc: 'Papas fritas - Arroz - Ensalada',
    image: IMG.polloGrillet,
    screen: 'personaliza-whopper',
    category: 'menu-pollo',
  },
  {
    id: 'bandeja-broaster',
    name: 'Bandeja Broaster',
    price: 20000,
    desc: 'Dos presas - Ensalada - Arroz - Papa francesa',
    image: IMG.bandejaBroaster,
    screen: 'personaliza-whopper',
    category: 'menu-pollo',
  },
  {
    id: 'arroz-pollo',
    name: 'Arroz con Pollo',
    price: 24000,
    desc: 'Papas fritas - Rodajas de tomate',
    image: IMG.arrozPollo,
    screen: 'personaliza-whopper',
    category: 'menu-pollo',
  },
  {
    id: 'steak-mixto-1',
    name: 'Steak Mixto 1',
    price: 22100,
    desc: 'Carne de res - Pollo a la plancha',
    image: IMG.steakMixto,
    screen: 'personaliza-whopper',
    category: 'menu-carne',
  },
  {
    id: 'churrasco',
    name: 'Churrasco',
    price: 30700,
    desc: 'Carne - Acompañamientos de la casa',
    image: IMG.churrasco,
    screen: 'personaliza-whopper',
    category: 'menu-carne',
  },
  {
    id: 'steak-mixto-2',
    name: 'Steak Mixto 2',
    price: 22100,
    desc: 'Carne de res - Cerdo a la plancha',
    image: IMG.steakMixto2,
    screen: 'personaliza-whopper',
    category: 'menu-carne',
  },
  {
    id: 'filete-pescado',
    name: 'Filete Pescado',
    price: 30700,
    desc: 'Basa apanada - Salsa tártara - Arroz - Papa - Ensalada',
    image: IMG.filetePescado,
    screen: 'personaliza-whopper',
    category: 'menu-pescado',
  },
  {
    id: 'trucha-arcoiris',
    name: 'Trucha Arco Iris',
    price: 30000,
    desc: 'Apanada o frita - Salsa tártara - Arroz - Papa - Ensalada',
    image: IMG.trucha,
    screen: 'personaliza-whopper',
    category: 'menu-pescado',
  },
  {
    id: 'jugos',
    name: 'Jugos en Agua',
    price: 6500,
    desc: 'Mora - Mango - Fresa - Maracuyá',
    image: IMG.jugos,
    screen: 'personaliza-whopper',
    category: 'menu-bebidas',
  },
  {
    id: 'gaseosas',
    name: 'Gaseosas 300 c.c',
    price: 3000,
    desc: 'Postobón - Coca-Cola - Sprite - Colombiana',
    image: IMG.gaseosas,
    screen: 'personaliza-whopper',
    category: 'menu-bebidas',
  },
];

export function productsForScreen(screenId: string): DeskProduct[] {
  if (screenId === 'menu' || screenId === 'menu-burgers-00' || screenId === 'menu-hamburguesas') {
    return PRODUCTS.filter((p) => p.category === 'menu-burgers');
  }
  if (screenId === 'menu-favoritos') {
    return FAVORITE_PRODUCT_IDS.map((id) => PRODUCTS.find((p) => p.id === id)).filter(
      (p): p is DeskProduct => !!p,
    );
  }
  return PRODUCTS.filter((p) => p.category === screenId);
}

export function productByScreen(screenId: string): DeskProduct | undefined {
  const exact = PRODUCTS.find((p) => p.screen === screenId);
  if (exact) return exact;
  if (screenId.includes('texana') || screenId.includes('terreno')) {
    return PRODUCTS.find((p) => p.id === 'texana') ?? PRODUCTS.find((p) => p.id === 'todo-terreno');
  }
  if (screenId.startsWith('personaliza-whopper') || screenId === 'producto-ficha') {
    return PRODUCTS.find((p) => p.id === 'whopper');
  }
  return undefined;
}

const NAME_ALIASES: Record<string, string> = {
  'filete pescado': 'filete-pescado',
  'chesse whopper': 'cheese-whopper',
  'cheese whopper': 'cheese-whopper',
  'trucha arcoiris': 'trucha-arcoiris',
  'truca arcoiris': 'trucha-arcoiris',
  'jugos': 'jugos',
  'jugos en agua': 'jugos',
  'gaseosas': 'gaseosas',
  'gaseosas 300 c.c': 'gaseosas',
  'gaseosas 300 cc': 'gaseosas',
};

/** Resuelve un plato por id o por título visible en el menú Figma. */
export function resolveProduct(ref: string | null | undefined): DeskProduct | undefined {
  if (!ref) return undefined;
  const raw = ref.trim();
  if (!raw) return undefined;
  const byId = PRODUCTS.find((p) => p.id === raw);
  if (byId) return byId;
  const fold = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  /** «Menú Carne Asada» y «Almuerzo Carne Asada» → mismo núcleo. */
  const dishCore = (s: string) =>
    fold(s)
      .replace(/^(menu|almuerzo|almuerzos)\s+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  const key = fold(raw);
  const core = dishCore(raw);
  const aliasId = NAME_ALIASES[key] || NAME_ALIASES[core];
  if (aliasId) return PRODUCTS.find((p) => p.id === aliasId);
  const exact = PRODUCTS.find((p) => fold(p.name) === key);
  if (exact) return exact;
  if (core.length >= 3) {
    const byCore = PRODUCTS.find((p) => dishCore(p.name) === core);
    if (byCore) return byCore;
  }
  // Preferir el nombre más largo que coincida (evita «Whopper King» → «Whopper»)
  let best: DeskProduct | undefined;
  let bestLen = 0;
  for (const p of PRODUCTS) {
    const n = fold(p.name);
    const nc = dishCore(p.name);
    const hit =
      key.includes(n) ||
      n.includes(key) ||
      (core.length >= 3 && (core.includes(nc) || nc.includes(core)));
    if (!hit) continue;
    const score = Math.max(n.length, nc.length);
    if (score > bestLen) {
      best = p;
      bestLen = score;
    }
  }
  return best;
}

export const PRODUCT_STORAGE_KEY = 'wk-product-id';

export function readStoredProductId(): string | null {
  try {
    return sessionStorage.getItem(PRODUCT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeProductId(id: string) {
  try {
    sessionStorage.setItem(PRODUCT_STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
}

/** Imagen grande de detalle según pantalla. */
export function detailImageFor(screenId: string, fallback: string): string {
  if (screenId.includes('texana')) return IMG.texana;
  if (screenId.startsWith('personaliza-whopper')) return IMG.whopperDetail;
  return fallback;
}

function offs(
  id: string,
  label: string,
  hint: string,
  base: number,
  priceOffset = 0,
  apiName?: string,
): DeskPresentation {
  return {
    id,
    label,
    hint,
    unitPrice: Math.max(0, base + priceOffset),
    priceOffset,
    apiName,
  };
}

/**
 * Presentaciones por plato (no reutiliza siempre Sencilla/Mini/Maxi de hamburguesa).
 * Los precios base se recalculan en UI con el menú vivo cuando hay match.
 */
export function presentationsFor(product: DeskProduct): DeskPresentation[] {
  const p = product.price;

  if (product.id === 'whopper-king') {
    return [
      offs('sencilla', 'Sencilla', 'Solo la hamburguesa', p, 0, 'Whopper King'),
      offs('mini', 'Mini Combo', '+ papas + bebida', p, 14500, 'Mini Combo Whopper King'),
      offs('maxi', 'Maxi Combo', '+ papas grandes + bebida', p, 19500, 'Maxi Combo Whopper King'),
    ];
  }
  if (product.id === 'whopper') {
    return [
      offs('sencilla', 'Sencilla', 'Solo la hamburguesa', p, 0, 'Whopper'),
      offs('mini', 'Mini Combo', '+ papas + bebida', p, 14500, 'Mini Combo Whopper'),
      offs('maxi', 'Maxi Combo', '+ papas grandes + bebida', p, 19500, 'Maxi Combo Whopper'),
    ];
  }
  if (product.id === 'texana') {
    return [
      offs('sencilla', 'Sencilla', 'Solo la hamburguesa', p, 0, 'Texana Especial'),
      offs('mini', 'Mini Combo', '+ papas + bebida', p, 7000, 'Mini Combo Texana'),
      offs('maxi', 'Maxi Combo', '+ papas grandes + bebida', p, 12000, 'Maxi Combo Texana'),
    ];
  }
  if (product.category === 'menu-burgers') {
    return [
      offs('sencilla', 'Sencilla', 'Solo la hamburguesa', p, 0, product.name),
      offs('con-papas', 'Con papas', '+ porción de papas', p, 4500),
      offs('combo', 'Combo casa', '+ papas + gaseosa 300 ml', p, 7500),
    ];
  }

  if (product.category === 'menu-almuerzo') {
    return [
      offs('completo', 'Completo', 'Con sopa, principio y bebida', p, 0, product.name),
      offs('sin-sopa', 'Sin sopa', 'Plato + principio + bebida', p, -1500),
      offs('solo-plato', 'Solo plato', 'Proteína y acompañamientos', p, -3500),
    ];
  }

  if (product.id === 'pollo-familiar') {
    return [
      offs('entero', 'Pollo entero', 'Familiar + papas', p, 0, product.name),
      offs('medio', 'Medio pollo', 'Mitad + papas', p, Math.round(p * -0.45)),
      offs('presas', '8 presas', 'Solo presas, sin papas', p, Math.round(p * -0.3)),
    ];
  }
  if (product.id === 'pollo-grillet') {
    return [
      offs('grillet', 'Grillet', 'Pollo a la plancha + guarnición', p, 0, product.name),
      offs('chuleta', 'Chuleta', 'Chuleta de pollo + guarnición', p, 0),
      offs('combo', 'Con bebida', '+ gaseosa 300 ml', p, 3000),
    ];
  }
  if (product.id === 'bandeja-broaster') {
    return [
      offs('dos', '2 presas', 'Bandeja clásica', p, 0, product.name),
      offs('tres', '3 presas', '+ 1 presa extra', p, 5000),
      offs('mega', 'Mega bandeja', '4 presas + papas extra', p, 10000),
    ];
  }
  if (product.id === 'arroz-pollo') {
    return [
      offs('normal', 'Normal', 'Porción individual', p, 0, product.name),
      offs('grande', 'Grande', 'Para compartir', p, 6000),
      offs('combo', 'Con gaseosa', '+ gaseosa 300 ml', p, 3000),
    ];
  }
  if (product.category === 'menu-pollo') {
    return [
      offs('normal', 'Normal', 'Porción de la carta', p, 0, product.name),
      offs('extra', 'Extra papas', '+ porción de papas', p, 4500),
      offs('combo', 'Combo bebida', '+ gaseosa 300 ml', p, 3000),
    ];
  }

  if (product.category === 'menu-carne') {
    return [
      offs('punto', 'Término 3/4', 'Jugosa, punto casa', p, 0, product.name),
      offs('medio', 'Término medio', 'Más cocida al centro', p, 0),
      offs('combo', 'Con bebida', '+ gaseosa 300 ml', p, 3000),
    ];
  }

  if (product.id === 'trucha-arcoiris' || product.id === 'alm-trucha') {
    return [
      offs('apanada', 'Apanada', 'Crujiente + salsa tártara', p, 0, product.name),
      offs('frita', 'Frita', 'Trucha frita al estilo casa', p, 0),
      offs('ajillo', 'Al ajillo', 'Con ajo y limón', p, 2000),
    ];
  }
  if (product.id === 'filete-pescado' || product.id === 'alm-pescado') {
    return [
      offs('apanado', 'Apanado', 'Basa apanada + tártara', p, 0, product.name),
      offs('plancha', 'A la plancha', 'Más ligero, sin apanar', p, 0),
      offs('combo', 'Con bebida', '+ gaseosa 300 ml', p, 3000),
    ];
  }
  if (product.category === 'menu-pescado') {
    return [
      offs('normal', 'De la casa', 'Preparación clásica', p, 0, product.name),
      offs('limon', 'Con limón extra', 'Más cítrico', p, 1000),
      offs('combo', 'Con bebida', '+ gaseosa 300 ml', p, 3000),
    ];
  }

  if (product.id === 'jugos') {
    return [
      offs('mora', 'Mora', 'En agua - vaso', p, 0, product.name),
      offs('mango', 'Mango', 'En agua - vaso', p, 0),
      offs('maracuya', 'Maracuyá', 'En agua - vaso', p, 0),
    ];
  }
  if (product.id === 'gaseosas') {
    return [
      offs('postobon', 'Postobón', '300 c.c.', p, 0, product.name),
      offs('coca', 'Coca-Cola', '300 c.c.', p, 0),
      offs('sprite', 'Sprite', '300 c.c.', p, 0),
      offs('colombiana', 'Colombiana', '300 c.c.', p, 0),
    ];
  }
  if (product.category === 'menu-bebidas') {
    return [
      offs('vaso', 'Vaso', 'Porción individual', p, 0, product.name),
      offs('jarra', 'Jarra', 'Para compartir', p, 8000),
    ];
  }

  return [offs('normal', 'Normal', 'Porción de la carta', p, 0, product.name)];
}

export function badgeForCategory(category: string): string {
  switch (category) {
    case 'menu-pescado':
      return 'Del mar';
    case 'menu-pollo':
      return 'Pollo';
    case 'menu-carne':
      return 'A la parrilla';
    case 'menu-almuerzo':
      return 'Menú del día';
    case 'menu-bebidas':
      return 'Bebida';
    default:
      return 'A la parrilla';
  }
}
