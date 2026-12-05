import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export type Screen = {
  id: string;
  name: string;
  Component: ComponentType | LazyExoticComponent<ComponentType>;
};

function ScreenLoadError({ name }: { name: string }) {
  return (
    <div
      style={{
        display: 'grid',
        placeItems: 'center',
        gap: 12,
        minHeight: '40vh',
        padding: 24,
        textAlign: 'center',
        fontFamily: "'Manrope', system-ui, sans-serif",
        color: '#29241f',
      }}
    >
      <strong>No se pudo cargar la pantalla</strong>
      <span style={{ color: '#635a52', fontSize: 16 }}>
        {name}. Revisa tu conexión e intenta otra vez.
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        style={{
          border: 'none',
          borderRadius: 12,
          padding: '10px 16px',
          background: '#b83d2c',
          color: '#fff',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        Recargar
      </button>
    </div>
  );
}

/** Lazy named-export → default para React.lazy (con timeout para no quedar en blanco). */
function L<M extends Record<string, ComponentType>>(
  loader: () => Promise<M>,
  name: keyof M & string,
): LazyExoticComponent<ComponentType> {
  return lazy(async (): Promise<{ default: ComponentType }> => {
    try {
      const mod = await Promise.race([
        loader(),
        new Promise<never>((_, reject) => {
          window.setTimeout(
            () => reject(new Error(`Timeout cargando ${name}`)),
            15_000,
          );
        }),
      ]);
      const Comp = mod[name];
      if (!Comp) throw new Error(`Export faltante: ${name}`);
      return { default: Comp };
    } catch (err) {
      console.error(err);
      const Fallback: ComponentType = () => <ScreenLoadError name={name} />;
      return { default: Fallback };
    }
  });
}

const Frame01Inventario = L(
  () => import('@/features/admin-inventory/screens/Frame01Inventario'),
  'Frame01Inventario',
);
const Frame02DetalleCarneDeRes = L(
  () => import('@/features/admin-inventory/screens/Frame02DetalleCarneDeRes'),
  'Frame02DetalleCarneDeRes',
);
const Frame03AgregarExistentePredeterminado = L(
  () => import('@/features/admin-inventory/screens/Frame03AgregarExistentePredeterminado'),
  'Frame03AgregarExistentePredeterminado',
);
const Frame04AgregarNuevoProducto = L(
  () => import('@/features/admin-inventory/screens/Frame04AgregarNuevoProducto'),
  'Frame04AgregarNuevoProducto',
);
const Frame05HistorialMovimientos = L(
  () => import('@/features/admin-inventory/screens/Frame05HistorialMovimientos'),
  'Frame05HistorialMovimientos',
);
const Frame06HistorialPedidos = L(
  () => import('@/features/admin-orders/screens/Frame06HistorialPedidos'),
  'Frame06HistorialPedidos',
);
const Frame07EditarMovimientoMOV184 = L(
  () => import('@/features/admin-inventory/screens/Frame07EditarMovimientoMOV184'),
  'Frame07EditarMovimientoMOV184',
);
const Frame08ConfirmarCorrecciNMOV184 = L(
  () => import('@/features/admin-inventory/screens/Frame08ConfirmarCorrecciNMOV184'),
  'Frame08ConfirmarCorrecciNMOV184',
);
const Frame09EditarPedidoPED1048 = L(
  () => import('@/features/admin-orders/screens/Frame09EditarPedidoPED1048'),
  'Frame09EditarPedidoPED1048',
);
const Frame10ConfirmarCambiosPED1048 = L(
  () => import('@/features/admin-orders/screens/Frame10ConfirmarCambiosPED1048'),
  'Frame10ConfirmarCambiosPED1048',
);
const Frame11PedidoAAdirProducto = L(
  () => import('@/features/admin-orders/screens/Frame11PedidoAAdirProducto'),
  'Frame11PedidoAAdirProducto',
);
const Frame12PedidoProductoQuitadoBorrador = L(
  () => import('@/features/admin-orders/screens/Frame12PedidoProductoQuitadoBorrador'),
  'Frame12PedidoProductoQuitadoBorrador',
);
const Frame13PedidoProductoAAdidoBorrador = L(
  () => import('@/features/admin-orders/screens/Frame13PedidoProductoAAdidoBorrador'),
  'Frame13PedidoProductoAAdidoBorrador',
);
const Frame15HistorialRegistroEliminado = L(
  () => import('@/features/admin-inventory/screens/Frame15HistorialRegistroEliminado'),
  'Frame15HistorialRegistroEliminado',
);
const Frame1NMerosDelNegocio = L(
  () => import('@/features/admin-stats/screens/Frame1NMerosDelNegocio'),
  'Frame1NMerosDelNegocio',
);
const Frame2VentasYUtilidadPorCanal = L(
  () => import('@/features/admin-stats/screens/Frame2VentasYUtilidadPorCanal'),
  'Frame2VentasYUtilidadPorCanal',
);
const Frame3PlatosInsumosYUtilidad = L(
  () => import('@/features/admin-stats/screens/Frame3PlatosInsumosYUtilidad'),
  'Frame3PlatosInsumosYUtilidad',
);
const Frame16FuncionalidadNoImplementada = L(
  () => import('@/features/admin-inventory/screens/Frame16FuncionalidadNoImplementada'),
  'Frame16FuncionalidadNoImplementada',
);
const AjusteMOV184 = L(
  () => import('@/features/admin-inventory/screens/AjusteMOV184'),
  'AjusteMOV184',
);
const AjustePED1048 = L(
  () => import('@/features/admin-orders/screens/AjustePED1048'),
  'AjustePED1048',
);
const ConfirmarEliminaciNNuevaPropuesta = L(
  () => import('@/features/admin-inventory/screens/ConfirmarEliminaciNNuevaPropuesta'),
  'ConfirmarEliminaciNNuevaPropuesta',
);
const EliminaciNMOV184 = L(
  () => import('@/features/admin-inventory/screens/EliminaciNMOV184'),
  'EliminaciNMOV184',
);

const WHOPPERINICIO = L(
  () => import('@/features/home/screens/WHOPPERINICIO'),
  'WHOPPERINICIO',
);
const WHOPPERINICIOFuncionNoRealizada = L(
  () => import('@/features/home/screens/WHOPPERINICIOFuncionNoRealizada'),
  'WHOPPERINICIOFuncionNoRealizada',
);
const FuncionNoDisponible = L(
  () => import('@/features/home/screens/FuncionNoDisponible'),
  'FuncionNoDisponible',
);
const IniciarSesionNueva = L(
  () => import('@/features/auth/screens/IniciarSesionNueva'),
  'IniciarSesionNueva',
);
const RegistroDeCuenta = L(
  () => import('@/features/auth/screens/RegistroDeCuenta'),
  'RegistroDeCuenta',
);
const SmsTelefono = L(
  () => import('@/features/auth/screens/SmsTelefono'),
  'SmsTelefono',
);
const DatosCliente = L(
  () => import('@/features/auth/screens/DatosCliente'),
  'DatosCliente',
);
const EntregaDomicilioInvitado = L(
  () => import('@/features/checkout/screens/EntregaDomicilioInvitado'),
  'EntregaDomicilioInvitado',
);
const CorreoCambiar = L(
  () => import('@/features/auth/screens/CorreoCambiar'),
  'CorreoCambiar',
);
const RecuperarContrasena = L(
  () => import('@/features/auth/screens/RecuperarContrasena'),
  'RecuperarContrasena',
);
const Contactos = L(() => import('@/features/home/screens/Contactos'), 'Contactos');
const MiCuenta = L(() => import('@/features/account/screens/MiCuenta'), 'MiCuenta');
const MisDatos = L(() => import('@/features/account/screens/MisDatos'), 'MisDatos');
const MisDireccionesWhopperKing = L(
  () => import('@/features/account/screens/MisDireccionesWhopperKing'),
  'MisDireccionesWhopperKing',
);
const AgregarDirecciN = L(
  () => import('@/features/account/screens/AgregarDirecciN'),
  'AgregarDirecciN',
);
const ConfirmarEliminaciNWhopperKing = L(
  () => import('@/features/account/screens/ConfirmarEliminaciNWhopperKing'),
  'ConfirmarEliminaciNWhopperKing',
);
const PrivacidadYDatos = L(
  () => import('@/features/account/screens/PrivacidadYDatos'),
  'PrivacidadYDatos',
);
const EliminaciNDeCuenta = L(
  () => import('@/features/account/screens/EliminaciNDeCuenta'),
  'EliminaciNDeCuenta',
);
const MenWhopperKing = L(
  () => import('@/features/menu/screens/MenWhopperKing'),
  'MenWhopperKing',
);
const AlmuerzoWhopperKing = L(
  () => import('@/features/menu/screens/AlmuerzoWhopperKing'),
  'AlmuerzoWhopperKing',
);
const BurgersWhopperKing = L(
  () => import('@/features/menu/screens/BurgersWhopperKing'),
  'BurgersWhopperKing',
);
const BurgersWhopperKing00 = L(
  () => import('@/features/menu/screens/BurgersWhopperKing00'),
  'BurgersWhopperKing00',
);
const PolloWhopperKing = L(
  () => import('@/features/menu/screens/PolloWhopperKing'),
  'PolloWhopperKing',
);
const CarneWhopperKing = L(
  () => import('@/features/menu/screens/CarneWhopperKing'),
  'CarneWhopperKing',
);
const PescadoWhopperKing = L(
  () => import('@/features/menu/screens/PescadoWhopperKing'),
  'PescadoWhopperKing',
);
const BebidasWhoperKing = L(
  () => import('@/features/menu/screens/BebidasWhoperKing'),
  'BebidasWhoperKing',
);
const CarritoLocal = L(
  () => import('@/features/cart/screens/CarritoLocal'),
  'CarritoLocal',
);
const CarritoDomicilio = L(
  () => import('@/features/cart/screens/CarritoDomicilio'),
  'CarritoDomicilio',
);
const TuCarritoLocal = L(
  () => import('@/features/cart/screens/TuCarritoLocal'),
  'TuCarritoLocal',
);
const CarritoNoFunciona = L(
  () => import('@/features/cart/screens/CarritoNoFunciona'),
  'CarritoNoFunciona',
);
const PantallaDeEscaneoDeQR = L(
  () => import('@/features/checkout/screens/PantallaDeEscaneoDeQR'),
  'PantallaDeEscaneoDeQR',
);
const PedidoEnviadoLocal = L(
  () => import('@/features/checkout/screens/PedidoEnviadoLocal'),
  'PedidoEnviadoLocal',
);
const PedidoEnviadoDomicilio = L(
  () => import('@/features/checkout/screens/PedidoEnviadoDomicilio'),
  'PedidoEnviadoDomicilio',
);
const PedidoExitosoLocal = L(
  () => import('@/features/checkout/screens/PedidoExitosoLocal'),
  'PedidoExitosoLocal',
);
const FalloEnElPago = L(
  () => import('@/features/checkout/screens/FalloEnElPago'),
  'FalloEnElPago',
);
const QuitarProducto = L(
  () => import('@/features/cart/screens/QuitarProducto'),
  'QuitarProducto',
);
const SobreNosotros = L(
  () => import('@/features/home/screens/SobreNosotros'),
  'SobreNosotros',
);
const PQRS = L(() => import('@/features/pqrs/screens/PQRS'), 'PQRS');
const PQRSConfirmacion = L(
  () => import('@/features/pqrs/screens/PQRSConfirmacion'),
  'PQRSConfirmacion',
);
const PQRSRadicacion = L(
  () => import('@/features/pqrs/screens/PQRSRadicacion'),
  'PQRSRadicacion',
);
const ProductoFicha = L(
  () => import('@/features/menu/screens/ProductoFicha'),
  'ProductoFicha',
);
const EligeCMoPagarADomicilioBreB = L(
  () => import('@/features/checkout/screens/EligeCMoPagarADomicilioBreB'),
  'EligeCMoPagarADomicilioBreB',
);
const EligeCMoPagarADomicilioEfectivo = L(
  () => import('@/features/checkout/screens/EligeCMoPagarADomicilioEfectivo'),
  'EligeCMoPagarADomicilioEfectivo',
);
const EligeCMoPagarADomicilioNequi = L(
  () => import('@/features/checkout/screens/EligeCMoPagarADomicilioNequi'),
  'EligeCMoPagarADomicilioNequi',
);
const EligeCMoPagarADomicilioTarjeta = L(
  () => import('@/features/checkout/screens/EligeCMoPagarADomicilioTarjeta'),
  'EligeCMoPagarADomicilioTarjeta',
);
const EligeCMoPagarEnElLocalBreB = L(
  () => import('@/features/checkout/screens/EligeCMoPagarEnElLocalBreB'),
  'EligeCMoPagarEnElLocalBreB',
);
const EligeCMoPagarEnElLocalEfectivo = L(
  () => import('@/features/checkout/screens/EligeCMoPagarEnElLocalEfectivo'),
  'EligeCMoPagarEnElLocalEfectivo',
);
const EligeCMoPagarEnElLocalNequi = L(
  () => import('@/features/checkout/screens/EligeCMoPagarEnElLocalNequi'),
  'EligeCMoPagarEnElLocalNequi',
);
const EligeCMoPagarEnElLocalTarjeta = L(
  () => import('@/features/checkout/screens/EligeCMoPagarEnElLocalTarjeta'),
  'EligeCMoPagarEnElLocalTarjeta',
);

export const screens: Screen[] = [
  { id: 'inventario', name: '01 - Inventario', Component: Frame01Inventario },
  { id: 'detalle-carne', name: '02 - Detalle - Carne de res', Component: Frame02DetalleCarneDeRes },
  {
    id: 'agregar-existente',
    name: '03 - Agregar - Existente',
    Component: Frame03AgregarExistentePredeterminado,
  },
  {
    id: 'agregar-nuevo',
    name: '04 - Agregar - Nuevo producto',
    Component: Frame04AgregarNuevoProducto,
  },
  {
    id: 'historial-movimientos',
    name: '05 - Historial - Movimientos',
    Component: Frame05HistorialMovimientos,
  },
  {
    id: 'historial-pedidos',
    name: '06 - Historial - Pedidos',
    Component: Frame06HistorialPedidos,
  },
  {
    id: 'editar-movimiento',
    name: '07 - Editar movimiento - MOV-184',
    Component: Frame07EditarMovimientoMOV184,
  },
  {
    id: 'confirmar-correccion',
    name: '08 - Confirmar corrección - MOV-184',
    Component: Frame08ConfirmarCorrecciNMOV184,
  },
  {
    id: 'editar-pedido',
    name: '09 - Editar pedido - PED-1048',
    Component: Frame09EditarPedidoPED1048,
  },
  {
    id: 'confirmar-pedido',
    name: '10 - Confirmar cambios - PED-1048',
    Component: Frame10ConfirmarCambiosPED1048,
  },
  {
    id: 'pedido-anadir',
    name: '11 - Pedido - Añadir producto',
    Component: Frame11PedidoAAdirProducto,
  },
  {
    id: 'pedido-quitado',
    name: '12 - Pedido - Producto quitado',
    Component: Frame12PedidoProductoQuitadoBorrador,
  },
  {
    id: 'pedido-anadido',
    name: '13 - Pedido - Producto añadido',
    Component: Frame13PedidoProductoAAdidoBorrador,
  },
  {
    id: 'registro-eliminado',
    name: '15 - Historial - Registro eliminado',
    Component: Frame15HistorialRegistroEliminado,
  },
  {
    id: 'numeros-negocio',
    name: 'Estadísticas - Números del negocio',
    Component: Frame1NMerosDelNegocio,
  },
  {
    id: 'ventas-canal',
    name: 'Estadísticas - Ventas por canal',
    Component: Frame2VentasYUtilidadPorCanal,
  },
  {
    id: 'platos-insumos',
    name: 'Estadísticas - Platos e insumos',
    Component: Frame3PlatosInsumosYUtilidad,
  },
  {
    id: 'fichas-tecnicas',
    name: 'Fichas técnicas',
    // Móvil: shell tipo Inventario; desktop: DesktopAdminApp.
    Component: L(
      () => import('@/desktop/AdminMobileExtraScreens'),
      'AdminMobileFichas',
    ),
  },
  {
    id: 'cocina',
    name: 'Cocina - Producción y merma',
    // Móvil: shell tipo Inventario; desktop: CocinaPanel vía DesktopAdminApp.
    Component: L(
      () => import('@/desktop/AdminMobileExtraScreens'),
      'AdminMobileCocina',
    ),
  },
  {
    id: 'conteo-semana',
    name: 'Conteo semanal',
    Component: L(
      () => import('@/desktop/AdminMobileExtraScreens'),
      'AdminMobileConteo',
    ),
  },
  {
    id: 'atencion-pqrs',
    name: 'Atención - PQRS',
    Component: L(
      () => import('@/desktop/AdminMobileExtraScreens'),
      'AdminMobileAtencionPqrs',
    ),
  },
  {
    id: 'no-implementada',
    name: '16 - Funcionalidad no implementada',
    Component: Frame16FuncionalidadNoImplementada,
  },
  { id: 'ajuste-mov-184', name: 'Ajuste - MOV-184', Component: AjusteMOV184 },
  { id: 'ajuste-ped-1048', name: 'Ajuste - PED-1048', Component: AjustePED1048 },
  {
    id: 'confirmar-eliminacion',
    name: 'Confirmar eliminación',
    Component: ConfirmarEliminaciNNuevaPropuesta,
  },
  { id: 'eliminacion-mov-184', name: 'Eliminación - MOV-184', Component: EliminaciNMOV184 },
  { id: 'whopper-inicio', name: '[Cliente] WHOPPER INICIO', Component: WHOPPERINICIO },
  {
    id: 'whopper-inicio-na',
    name: '[Cliente] WHOPPER INICIO - funcion no realizada',
    Component: WHOPPERINICIOFuncionNoRealizada,
  },
  { id: 'no-disponible', name: '[Cliente] Función no disponible', Component: FuncionNoDisponible },
  // Buscar retirado: cualquier hash viejo muestra «no disponible»
  { id: 'buscar', name: '[Cliente] Buscar (retirado)', Component: FuncionNoDisponible },
  { id: 'login', name: '[Cliente] Iniciar sesion - nueva', Component: IniciarSesionNueva },
  { id: 'registro', name: '[Cliente] Registro de cuenta', Component: RegistroDeCuenta },
  { id: 'datos-cliente', name: '[Cliente] Datos de contacto', Component: DatosCliente },
  {
    id: 'entrega-domicilio',
    name: '[Cliente] Entrega domicilio (invitado)',
    Component: EntregaDomicilioInvitado,
  },
  { id: 'sms-telefono', name: '[Cliente] sms telefono', Component: SmsTelefono },
  { id: 'correo-cambiar', name: '[Cliente] correo cambiar', Component: CorreoCambiar },
  {
    id: 'recuperar-contrasena',
    name: '[Cliente] Recuperar contraseña',
    Component: RecuperarContrasena,
  },
  { id: 'contactos', name: '[Cliente] Contactos', Component: Contactos },
  { id: 'mi-cuenta', name: '[Cliente] Mi cuenta', Component: MiCuenta },
  { id: 'mis-datos', name: '[Cliente] Mis datos', Component: MisDatos },
  {
    id: 'mis-direcciones',
    name: '[Cliente] Mis direcciones - Whopper King',
    Component: MisDireccionesWhopperKing,
  },
  { id: 'agregar-direccion', name: '[Cliente] Agregar dirección', Component: AgregarDirecciN },
  {
    id: 'confirmar-elim-direccion',
    name: '[Cliente] Confirmar eliminación - Whopper King',
    Component: ConfirmarEliminaciNWhopperKing,
  },
  { id: 'privacidad', name: '[Cliente] Privacidad y datos', Component: PrivacidadYDatos },
  { id: 'elim-cuenta', name: '[Cliente] Eliminación de cuenta', Component: EliminaciNDeCuenta },
  { id: 'menu', name: '[Cliente] Menú- Whopper King', Component: MenWhopperKing },
  { id: 'menu-almuerzo', name: '[Cliente] Almuerzo- Whopper King', Component: AlmuerzoWhopperKing },
  { id: 'menu-burgers', name: '[Cliente] Burgers - Whopper King', Component: BurgersWhopperKing },
  {
    id: 'menu-favoritos',
    name: '[Cliente] Los Favoritos - Whopper King',
    // Misma UI Figma que Favoritos; en desktop nativo MenuPage filtra FAVORITE_PRODUCT_IDS
    Component: BurgersWhopperKing,
  },
  {
    id: 'menu-burgers-00',
    name: '[Cliente] Burgers - Whopper King 00',
    Component: BurgersWhopperKing00,
  },
  { id: 'menu-pollo', name: '[Cliente] Pollo- Whopper King', Component: PolloWhopperKing },
  { id: 'menu-carne', name: '[Cliente] Carne - Whopper King', Component: CarneWhopperKing },
  { id: 'menu-pescado', name: '[Cliente] Pescado- Whopper King', Component: PescadoWhopperKing },
  { id: 'menu-bebidas', name: '[Cliente] Bebidas Whoper King', Component: BebidasWhoperKing },
  { id: 'carrito-local', name: '[Cliente] Carrito local', Component: CarritoLocal },
  { id: 'carrito-domicilio', name: '[Cliente] Carrito domicilio', Component: CarritoDomicilio },
  { id: 'tu-carrito-local', name: '[Cliente] Tu carrito local', Component: TuCarritoLocal },
  {
    id: 'tu-carrito-domicilio',
    name: '[Cliente] Tu carrito - A domicilio',
    // Misma UI viva que local; el modo domicilio vive en el store
    Component: TuCarritoLocal,
  },
  { id: 'carrito-na', name: '[Cliente] Carrito No funciona', Component: CarritoNoFunciona },
  {
    id: 'escaneo-qr',
    name: '[Cliente] Pantalla de escaneo de QR',
    Component: PantallaDeEscaneoDeQR,
  },
  {
    id: 'pedido-enviado-local',
    name: '[Cliente] Pedido Enviado - Local',
    Component: PedidoEnviadoLocal,
  },
  {
    id: 'pedido-enviado-domicilio',
    name: '[Cliente] Pedido Enviado - Domicilio',
    Component: PedidoEnviadoDomicilio,
  },
  {
    id: 'pedido-exitoso-local',
    name: '[Cliente] Pedido Exitoso Local',
    Component: PedidoExitosoLocal,
  },
  { id: 'fallo-pago', name: '[Cliente] Fallo en el pago', Component: FalloEnElPago },
  { id: 'quitar-producto-cliente', name: '[Cliente] Quitar Producto', Component: QuitarProducto },
  { id: 'sobre-nosotros', name: '[Cliente] Sobre Nosotros', Component: SobreNosotros },
  { id: 'pqrs', name: '[Cliente] PQRS', Component: PQRS },
  { id: 'pqrs-confirmacion', name: '[Cliente] PQRS Confirmacion', Component: PQRSConfirmacion },
  { id: 'pqrs-radicacion', name: '[Cliente] PQRS Radicacion', Component: PQRSRadicacion },
  { id: 'producto-ficha', name: '[Cliente] Ficha de producto', Component: ProductoFicha },
  { id: 'desc-texana', name: '[Cliente] Descripción Texana', Component: ProductoFicha },
  {
    id: 'personaliza-whopper',
    name: '[Cliente] Whopper - Personaliza tu pedido',
    Component: ProductoFicha,
  },
  {
    id: 'personaliza-whopper-mini',
    name: '[Cliente] Whopper - Mini Combo - Personaliza tu pedido',
    Component: ProductoFicha,
  },
  {
    id: 'personaliza-whopper-maxi',
    name: '[Cliente] Whopper - Maxi Combo - Personaliza tu pedido',
    Component: ProductoFicha,
  },
  {
    id: 'personaliza-texana-maxi',
    name: '[Cliente] Texana Especial - Maxi Combo - Personaliza tu pedido',
    Component: ProductoFicha,
  },
  {
    id: 'personaliza-texana-mini',
    name: '[Cliente] Texana Especial - Mini Combo - Personaliza tu pedido',
    Component: ProductoFicha,
  },
  {
    id: 'pago-dom-breb',
    name: '[Cliente] Elige cómo pagar - A domicilio  - Bre-B',
    Component: EligeCMoPagarADomicilioBreB,
  },
  {
    id: 'pago-dom-efectivo',
    name: '[Cliente] Elige cómo pagar - A domicilio - Efectivo',
    Component: EligeCMoPagarADomicilioEfectivo,
  },
  {
    id: 'pago-dom-nequi',
    name: '[Cliente] Elige cómo pagar - A domicilio - Nequi',
    Component: EligeCMoPagarADomicilioNequi,
  },
  {
    id: 'pago-dom-tarjeta',
    name: '[Cliente] Elige cómo pagar - A domicilio - Tarjeta',
    Component: EligeCMoPagarADomicilioTarjeta,
  },
  {
    id: 'pago-local-breb',
    name: '[Cliente] Elige cómo pagar - En el local - Bre-B',
    Component: EligeCMoPagarEnElLocalBreB,
  },
  {
    id: 'pago-local-efectivo',
    name: '[Cliente] Elige cómo pagar - En el local - Efectivo',
    Component: EligeCMoPagarEnElLocalEfectivo,
  },
  {
    id: 'pago-local-nequi',
    name: '[Cliente] Elige cómo pagar - En el local - Nequi',
    Component: EligeCMoPagarEnElLocalNequi,
  },
  {
    id: 'pago-local-tarjeta',
    name: '[Cliente] Elige cómo pagar - En el local - Tarjeta',
    Component: EligeCMoPagarEnElLocalTarjeta,
  },
  { id: 'menu-hamburguesas', name: '[Cliente] Menu de Hamburguesas', Component: BurgersWhopperKing },
];

export const screenById = Object.fromEntries(screens.map((s) => [s.id, s])) as Record<
  string,
  Screen
>;

/** Precarga el home de la build actual (evita flash Suspense al abrir). */
export function preloadHomeScreen(role: 'client' | 'admin') {
  if (role === 'admin') {
    void import('@/features/auth/screens/IniciarSesionNueva');
    return;
  }
  void import('@/features/home/screens/WHOPPERINICIO');
  void import('@/features/auth/screens/IniciarSesionNueva');
}
