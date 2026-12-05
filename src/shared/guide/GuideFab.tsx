import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { isAdminApp, isClientApp } from '@/config/appRole';
import {
  openAppGuide,
  pageGuideFor,
  resolvePageGuideKey,
  screenHasHeaderGuide,
  type GuideAudience,
} from './guideContent';
import './app-guide.css';

function currentScreenId(): string {
  return (location.hash || '').replace(/^#\/?/, '') || 'whopper-inicio';
}

function fabHost(): HTMLElement {
  // Admin móvil: dentro del phone-frame para que el scale no deje el ? a media pantalla.
  if (isAdminApp) {
    const frame = document.querySelector<HTMLElement>('.app-shell--admin .phone-frame');
    if (frame) return frame;
  }
  return document.body;
}

/**
 * Botón ? flotante en pantallas sin guía en el header.
 * Abre la guía contextual de la página (tips del flujo actual).
 */
export function GuideFab() {
  const [screen, setScreen] = useState(currentScreenId);
  const [guideOpen, setGuideOpen] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const onHash = () => setScreen(currentScreenId());
    const onGuide = (e: Event) => {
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

  useEffect(() => {
    const tick = () => {
      setGuideOpen(!!document.querySelector('.wk-guide-overlay'));
      setHost(fabHost());
    };
    tick();
    const id = window.setInterval(tick, 400);
    return () => window.clearInterval(id);
  }, [screen]);

  if (typeof document === 'undefined' || guideOpen || !host) return null;

  const audience: GuideAudience = isAdminApp ? 'admin' : 'client';
  if (isClientApp && screenHasHeaderGuide(screen)) return null;
  const page = pageGuideFor(audience, screen);
  if (!page) return null;

  const onClick = () => {
    openAppGuide({ audience, page: resolvePageGuideKey(screen) });
  };

  return createPortal(
    <button
      type="button"
      className="wk-guide-fab"
      data-audience={audience}
      data-proto-live-ui="1"
      aria-label="Guía de esta pantalla"
      title="Guía"
      onClick={onClick}
    >
      ?
    </button>,
    host,
  );
}

export default GuideFab;
