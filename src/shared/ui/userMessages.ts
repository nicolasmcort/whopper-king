/**
 * RNF-08 / RNF-09 (ISO 9241-110 + WCAG 3.3.1 / 3.3.3):
 * mensajes con qué pasó + qué hacer, en español sencillo.
 */

export function errorMsg(what: string, tip: string): string {
  const a = what.trim().replace(/\.+$/, '');
  const b = tip.trim().replace(/\.+$/, '');
  return `${a}. ${b}.`;
}

/** Catálogo reutilizable (cliente + admin). */
export const MSG = {
  faltaNombreTelefono: errorMsg(
    'Falta el nombre o el teléfono',
    'Complételos e intente de nuevo',
  ),
  faltaNombre: errorMsg('Falta el nombre', 'Escríbalo e intente de nuevo'),
  faltaTelefono: errorMsg(
    'El teléfono no es válido',
    'Use al menos 7 dígitos e intente de nuevo',
  ),
  noGuardoRegistro: errorMsg(
    'No se pudo guardar el registro',
    'Revise la conexión e intente de nuevo',
  ),
  noGuardoDatos: errorMsg(
    'No se pudieron guardar los datos',
    'Revise la conexión e intente de nuevo',
  ),
  noGuardo: errorMsg(
    'No se pudo guardar',
    'Revise la conexión e intente de nuevo',
  ),
  faltaCantidadFechaPrecio: errorMsg(
    'Faltan la cantidad, la fecha o el precio',
    'Complete esos campos e intente de nuevo',
  ),
  faltaInsumoCantidad: errorMsg(
    'Falta el insumo, la cantidad o la unidad',
    'Complete la fila e intente de nuevo',
  ),
  faltaMotivoAsume: errorMsg(
    'Falta el motivo o quién asume el costo',
    'Indíquelos e intente de nuevo',
  ),
  faltaConteoFisico: errorMsg(
    'Falta el conteo físico',
    'Anote las cantidades e intente de nuevo',
  ),
  noCargoVentasDia: errorMsg(
    'No se pudieron cargar las ventas de este día',
    'Revise la conexión o lea de nuevo Loyverse',
  ),
  noRegistroProduccion: errorMsg(
    'No se pudo registrar la producción',
    'Revise los datos e intente de nuevo',
  ),
  carritoVacio: errorMsg(
    'El carrito está vacío',
    'Añada al menos un plato para continuar',
  ),
  autorizarDatos: errorMsg(
    'Falta autorizar el tratamiento de datos',
    'Marque la casilla de la Ley 1581 para continuar',
  ),
  correoClave: errorMsg(
    'Faltan el correo o la contraseña',
    'La clave debe tener mínimo 8 caracteres',
  ),
  camposObligatoriosDir: errorMsg(
    'Faltan campos de la dirección',
    'Complete nombre, dirección y barrio',
  ),
  qrInvalido: errorMsg(
    'El código QR no es válido',
    'Revise el texto junto al QR de la mesa',
  ),
  sinConexionCola: errorMsg(
    'Sin conexión: la corrección quedó guardada',
    'Se enviará sola al volver internet',
  ),
  noCrearProducto: errorMsg(
    'No se pudo crear el producto',
    'Revise la conexión e intente de nuevo',
  ),
  noConfirmar: errorMsg(
    'No se pudo confirmar',
    'Revise la conexión e intente de nuevo',
  ),
  noCrearPedido: errorMsg(
    'No se pudo crear el pedido',
    'Revise la conexión e intente de nuevo',
  ),
  faltaDireccionDomicilio: errorMsg(
    'Falta la dirección de este domicilio',
    'Indíquela antes de enviar el pedido',
  ),
  faltaDireccionCuenta: errorMsg(
    'Falta una dirección en tu cuenta',
    'Desmarca la casilla y escribe la de este pedido',
  ),
  completaNombreCelular: errorMsg(
    'Faltan el nombre o el celular de la cuenta',
    'Complétalos aquí o desmarca la casilla',
  ),
  faltaDireccionEntrega: errorMsg(
    'Falta la dirección',
    'Escríbala para este domicilio',
  ),
  platoNoEnMenu: (label: string) =>
    errorMsg(
      `No encontramos «${label}» en el menú`,
      'Quita ese plato o elige otro del menú actual',
    ),
  anadePlato: errorMsg(
    'El carrito está vacío',
    'Añada al menos un plato para continuar',
  ),
  noCargoPedido: errorMsg(
    'No se pudo cargar el pedido',
    'Revise la conexión e intente de nuevo',
  ),
  noLeyoVentas: errorMsg(
    'No se pudieron leer las ventas',
    'Revise la conexión e intente de nuevo',
  ),
  noAbrioCierre: errorMsg(
    'No se pudo abrir el cierre',
    'Revise la conexión e intente de nuevo',
  ),
  noCerroDia: errorMsg(
    'No se pudo cerrar el día',
    'Revise la conexión e intente de nuevo',
  ),
  noCargoPlatos: errorMsg(
    'No se pudieron cargar los platos',
    'Revise la conexión e intente de nuevo',
  ),
  noCargoFicha: errorMsg(
    'No se pudo cargar la ficha',
    'Revise la conexión e intente de nuevo',
  ),
  noAbrioGoogle: errorMsg(
    'No se pudo abrir Google',
    'Revise la conexión e intente de nuevo',
  ),
  noCargoPqrs: errorMsg(
    'No se pudieron cargar las PQRS',
    'Revise la conexión e intente de nuevo',
  ),
  sinConexion: errorMsg(
    'No hay conexión con el servidor',
    'Revise internet o la API e intente de nuevo',
  ),
} as const;

/** Evita toasts crudos tipo «Failed to fetch» / TypeError de red. */
export function friendlyApiError(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  const raw = err.message.trim();
  const low = raw.toLowerCase();
  if (
    low === 'failed to fetch' ||
    low === 'networkerror when attempting to fetch resource.' ||
    low.includes('networkerror') ||
    low.includes('network request failed') ||
    low === 'load failed' ||
    low === 'fetch failed'
  ) {
    return MSG.sinConexion;
  }
  // Mensajes de API en inglés muy técnicos → fallback
  if (/^(typeerror|syntaxerror|aborterror)/i.test(raw)) return fallback;
  return raw.length > 160 ? fallback : raw;
}
