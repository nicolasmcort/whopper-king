import { AtencionPqrsPage, FichasPage } from './DesktopAdminApp';
import { ConteoPage } from './ConteoPage';
import { CocinaPanel } from './CocinaPanel';
import { AdminMobileShell } from './AdminMobileShell';
import { navigateApp } from '@/shared/nav/navigateApp';
import { logout } from '@/shared/auth/session';

/** Pantallas del ☰ con el mismo marco móvil que Inventario (cabecera + tabs). */
export function AdminMobileAtencionPqrs() {
  return (
    <AdminMobileShell title="Atención PQRS">
      <AtencionPqrsPage />
    </AdminMobileShell>
  );
}

export function AdminMobileFichas() {
  return (
    <AdminMobileShell title="Fichas técnicas">
      <FichasPage navigate={(id) => navigateApp(id)} />
    </AdminMobileShell>
  );
}

export function AdminMobileConteo() {
  return (
    <AdminMobileShell title="Conteo">
      <ConteoPage navigate={(id) => navigateApp(id)} />
    </AdminMobileShell>
  );
}

export function AdminMobileCocina() {
  return (
    <AdminMobileShell title="Cocina">
      <CocinaPanel
        embedded
        navigate={(id) => navigateApp(id)}
        onLogout={() => {
          logout({ clearHostedUi: true, afterHash: '#/login' });
          navigateApp('login', true);
        }}
      />
    </AdminMobileShell>
  );
}
