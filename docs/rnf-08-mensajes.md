# RNF-08 — Mensajes de error (ISO 9241-110)

## Criterio
Cada mensaje de error al usuario indica **qué pasó** y **qué hacer**, en español sencillo.

## Implementación
- Catálogo central: `src/shared/ui/userMessages.ts` (`errorMsg` + `MSG`).
- Toasts: `src/shared/auth/uiToast.ts` (`role="alert"` / `status`, icono + texto).
- Cliente: auth (`mountAuth`), checkout (`submitOrder`, `EntregaDomicilioInvitado`), carrito (`cartLimitMessage`, `enhanceDom`, `ClientTableSelect`), perfil (`DatosCliente`).
- Admin/PC: `DesktopAdminApp` (entradas, pedidos, cierre, fichas técnicas).

## Verificación
Provocar validación vacía (login sin correo, domicilio sin dirección, entrada sin cantidad) y comprobar toast/campo con formato «qué pasó. qué hacer.».
