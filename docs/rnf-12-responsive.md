# RNF-12 — Responsive celular + PC

## Criterio
La UI usable en viewport móvil (~402×874 marco) y escritorio (≥1024px) sin cortar CTAs críticos ni tab bar.

## Implementación
- Cliente móvil: `App.tsx` + `phone-frame` / `phone-scroll`; tab bar `ClientBottomTabBar` `position: fixed` + `paddingBottom` en scroll.
- Cliente/admin PC: `DesktopClientApp` / `DesktopAdminApp` + `desktop.css` / `responsive.ts`.
- Puertos típicos: Vite móvil `5173`, desktop `5174`.

## Checklist QA
- [ ] Tab bar pegada al fondo del viewport (móvil).
- [ ] Textos de menú/cuenta sin overflow horizontal.
- [ ] Steppers qty ≥44×44 y legibles con 2 dígitos.
- [ ] Formularios admin legibles a 1280px y 1440px.
