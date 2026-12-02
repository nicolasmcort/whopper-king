import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { isAdminApp, isClientApp } from '@/config/appRole';
import {
  openAppGuide,
  pageGuideFor,
  screenHasHeaderGuide,
  type GuideAudience,
} from './guideContent';
import './app-guide.css';

function currentScreenId(): string {
  return (location.hash || '').replace(/^#\/?/, '') || 'whopper-inicio';
}

/**
 * Botón ? flotante en pantallas sin guía en el header.
 * Abre la guía contextual de la página (tips del flujo actual).
 */
export function GuideFab() {
  const [screen, setScreen] = useState(currentScreenId);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const onHash = () => setScreen(currentScreenId());
    const onGuide = (e: Event) => {
      // Si el host abre, ocultamos el FAB debajo del overlay
      setGuideOpen(true);
      void e;
    };
    const onGuideClose = () => setGuideOpen(false);
    window.addEventListener('hashchange', onHash);
    window.addEventListener('wk-open-guide', onGuide);
    window.addEventListener('wk-guide-closed', onGuideClose);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('wk-open-guide', onGuide);
      window.removeEventListener('wk-guide-closed', onGuideClose);
    };
  }, []);

  // Sync: si no hay overlay, el FAB puede mostrarse
  useEffect(() => {
    const tick = () => {
      setGuideOpen(!!document.querySelector('.wk-guide-overlay'));
    };
    const id = window.setInterval(tick, 400);
    return () => window.clearInterval(id);
  }, []);

  if (typeof document === 'undefined' || guideOpen) return null;

  const audience: GuideAudience = isAdminApp ? 'admin' : 'client';
  // Inicio: el ? del header abre el catálogo general. Menús/login/etc. sin tips → sin FAB.
  if (isClientApp && screenHasHeaderGuide(screen)) return null;
  const page = pageGuideFor(audience, screen);
  if (!page) return null;

  const onClick = () => {
    openAppGuide({ audience, page: screen });
  };

  return createPortal(
    <button
      type="button"
      className="wk-guide-fab"
      data-proto-live-ui="1"
      aria-label="Guía de esta pantalla"
      title="Guía"
      onClick={onClick}
    >
      ?
    </button>,
    document.body,
  );
}

export default GuideFab;
