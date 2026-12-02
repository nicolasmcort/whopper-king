/** Datos del local — mismos en móvil y desktop. */
const MAPS_QUERY =
  'Calle+20+%2331C-38,+Las+Cuadras,+Pasto,+Nari%C3%B1o,+Colombia';

/** Horario diario (America/Bogota): 11:00 – 21:30. */
export const VENUE_HOURS = {
  openMin: 11 * 60,
  closeMin: 21 * 60 + 30,
  label: 'Hoy ( 11:00 a. m. – 9:30 p. m. )',
} as const;

export function bogotaMinutesNow(now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return hour * 60 + minute;
}

/** true si el local está abierto ahora (Bogotá). */
export function isVenueOpen(now = new Date()): boolean {
  const m = bogotaMinutesNow(now);
  return m >= VENUE_HOURS.openMin && m < VENUE_HOURS.closeMin;
}

/** URL pública del menú (HU-002: el pedido se arma en la app, no en el chat). */
export function appMenuUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    if (/localhost|127\.0\.0\.1|pages\.dev|sslip\.io/i.test(origin)) {
      return `${origin}/?from=whatsapp#menu`;
    }
  }
  return 'https://whopper-king.pages.dev/?from=whatsapp#menu';
}

/** WhatsApp con texto que incluye el enlace al menú. */
export function whatsappMenuShareUrl(): string {
  const text = `Hola, quiero ver el menú y pedir desde la app: ${appMenuUrl()}`;
  return `https://wa.me/573235073227?text=${encodeURIComponent(text)}`;
}

export const VENUE = {
  name: 'Whopper King Las Cuadras',
  addressLine: 'Calle 20 #31C-38, Las Cuadras',
  cityLine: 'Sector gastronómico Las Cuadras - Pasto',
  phoneDisplay: '+57 323 5073227',
  phoneTel: 'tel:+573235073227',
  /** Preferir whatsappMenuShareUrl() para pedir (enlace al menú). */
  whatsapp: 'https://wa.me/573235073227',
  instagram: 'https://www.instagram.com/whopperkingpasto?fqnt=MXc1bmg5cGlyaHo3aw==',
  instagramHandle: '@whopperkingpasto',
  facebook: 'https://www.facebook.com/profile.php?id=100007113828465',
  facebookLabel: 'Whopper King Pasto',
  /** Abrir el punto del local en Google Maps (sin ruta). */
  mapsPlace: `https://www.google.com/maps/search/?api=1&query=${MAPS_QUERY}`,
  /** @deprecated alias — mismo que mapsPlace */
  mapsDirections: `https://www.google.com/maps/search/?api=1&query=${MAPS_QUERY}`,
  /** Embed del punto (sin API key). */
  mapsEmbed: `https://maps.google.com/maps?q=${MAPS_QUERY}&z=17&hl=es&output=embed`,
} as const;
