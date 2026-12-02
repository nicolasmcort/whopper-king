# RNF-27 — Cierre de sesión por inactividad (15 min)

## Qué pide
En equipos compartidos (caja / admin), cerrar la sesión tras 15 minutos sin actividad.

## Qué hay
- Módulo `src/shared/auth/idleTimeout.ts`, montado solo en el build admin desde `App.tsx`.
- Escucha pointer/teclado/touch/scroll/mousemove y `visibilitychange`.
- Al cumplirse el tiempo: `logout()`, toast explicativo y navegación a `#/login`.
- No aplica al build cliente (el pedido del móvil no es “equipo compartido” del RNF).

## Cómo probar
1. Entrar al panel admin con sesión.
2. En consola: forzar el timer no hace falta en QA formal; basta dejar el panel 15 min sin tocar.
3. Debe aparecer el aviso y la pantalla de login.
