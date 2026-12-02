import { useEffect, useState, type CSSProperties } from 'react';
import { isAdminApp } from '@/config/appRole';
import {
  flushCorrectionQueue,
  queuedCorrectionCount,
  subscribeCorrectionQueue,
} from '@/shared/offline/correctionQueue';
import { useOnlineStatus } from '@/shared/offline/useOnlineStatus';

const baseStyle: CSSProperties = {
  position: 'sticky',
  top: 0,
  zIndex: 40,
  padding: '10px 14px',
  fontFamily: "'Manrope', system-ui, sans-serif",
  fontSize: 16,
  fontWeight: 600,
  lineHeight: 1.35,
  textAlign: 'center',
};

export function OfflineBanner() {
  const online = useOnlineStatus();
  const [pending, setPending] = useState(0);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdminApp) return;
    let cancelled = false;
    const refresh = () => {
      void queuedCorrectionCount().then((n) => {
        if (!cancelled) setPending(n);
      });
    };
    refresh();
    return subscribeCorrectionQueue(refresh);
  }, []);

  useEffect(() => {
    if (!isAdminApp || !online) return;
    let cancelled = false;
    void (async () => {
      const { ok, fail } = await flushCorrectionQueue();
      if (cancelled) return;
      if (ok > 0) {
        setSyncNote(
          ok === 1
            ? 'Se envió 1 corrección guardada sin conexión.'
            : `Se enviaron ${ok} correcciones guardadas sin conexión.`,
        );
        window.setTimeout(() => setSyncNote(null), 5000);
      } else if (fail > 0) {
        setSyncNote('Algunas correcciones no se pudieron enviar. Revisa la sesión.');
        window.setTimeout(() => setSyncNote(null), 6000);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [online]);

  if (online && !syncNote && pending === 0) return null;

  if (!online) {
    return (
      <div
        role="status"
        style={{
          ...baseStyle,
          background: isAdminApp ? '#2457c5' : '#5c4a3d',
          color: '#fffcf8',
        }}
      >
        {isAdminApp
          ? pending > 0
            ? `Sin internet. Hay ${pending} corrección(es) en cola; se enviarán al volver.`
            : 'Sin internet. Puedes seguir en el panel; las correcciones se guardan y se envían al volver.'
          : 'Sin internet. Puedes ver el menú guardado; para pedir o pagar necesitas conexión.'}
      </div>
    );
  }

  if (syncNote) {
    return (
      <div
        role="status"
        style={{
          ...baseStyle,
          background: '#1f7a4c',
          color: '#fffcf8',
        }}
      >
        {syncNote}
      </div>
    );
  }

  if (isAdminApp && pending > 0) {
    return (
      <div
        role="status"
        style={{
          ...baseStyle,
          background: '#8a5a00',
          color: '#fffcf8',
        }}
      >
        Hay {pending} corrección(es) pendientes de enviar.
      </div>
    );
  }

  return null;
}
