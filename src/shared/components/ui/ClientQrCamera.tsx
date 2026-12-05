import { useEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  extractPlateCode,
  plateCodeForTable,
  setTableFromPlateCode,
  tableNumberFromPlateCode,
} from '@/features/cart/state/store';
import { showAuthToast } from '@/shared/auth/uiToast';

const BRAND = '#b83d2c';

type CamStatus =
  | 'idle'
  | 'requesting'
  | 'live'
  | 'denied'
  | 'unavailable'
  | 'secure';

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

function getBarcodeDetector(): BarcodeDetectorLike | null {
  const Ctor = (
    window as unknown as {
      BarcodeDetector?: new (opts?: { formats: string[] }) => BarcodeDetectorLike;
    }
  ).BarcodeDetector;
  if (!Ctor) return null;
  try {
    return new Ctor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}

function statusMessage(status: CamStatus): string {
  switch (status) {
    case 'requesting':
      return 'Pidiendo acceso a la cámara…';
    case 'live':
      return '';
    case 'denied':
      return 'Sin permiso de cámara. Puedes escribir el código abajo.';
    case 'unavailable':
      return 'No hay cámara disponible en este dispositivo.';
    case 'secure':
      return 'La cámara requiere HTTPS o localhost.';
    default:
      return '';
  }
}

/** Preview reutilizable (móvil Figma / escritorio). */
export function QrCameraPreview({
  onCodeDetected,
  rounded = 24,
  minHeight = 196,
  fillStage = false,
}: {
  onCodeDetected?: (raw: string) => void;
  rounded?: number;
  minHeight?: number;
  /** Sin marco interno: el video llena el contenedor (guía Figma aparte). */
  fillStage?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CamStatus>('idle');
  const detectedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let detector: BarcodeDetectorLike | null = null;

    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      const v = videoRef.current;
      if (v) v.srcObject = null;
    };

    const tickDetect = async () => {
      if (cancelled || detectedRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !detector) {
        raf = requestAnimationFrame(() => {
          void tickDetect();
        });
        return;
      }
      try {
        const codes = await detector.detect(video);
        for (const c of codes) {
          const raw = (c.rawValue || '').trim();
          if (!raw) continue;
          // Acepta código corto (WK-01), legado (WK-M01-A7K2) o URL/texto que lo contenga
          const direct = tableNumberFromPlateCode(raw);
          const code =
            direct != null
              ? plateCodeForTable(direct)
              : extractPlateCode(raw) || '';
          if (code && setTableFromPlateCode(code)) {
            detectedRef.current = true;
            onCodeDetected?.(code);
            showAuthToast(`QR leído: mesa asociada (${code})`);
            break;
          }
        }
      } catch {
        /* frame skip */
      }
      if (!cancelled && !detectedRef.current) {
        raf = requestAnimationFrame(() => {
          void tickDetect();
        });
      }
    };

    const start = async () => {
      if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        setStatus('secure');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('unavailable');
        return;
      }
      setStatus('requesting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        setStatus('live');
        detector = getBarcodeDetector();
        if (detector) {
          raf = requestAnimationFrame(() => {
            void tickDetect();
          });
        }
      } catch (err) {
        const name = (err as DOMException)?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('denied');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setStatus('unavailable');
        } else {
          setStatus('unavailable');
        }
      }
    };

    void start();
    return () => {
      cancelled = true;
      stop();
    };
  }, [onCodeDetected]);

  const live = status === 'live';
  const msg = statusMessage(status);

  return (
    <div
      data-proto-qr-camera="1"
      style={{
        position: 'relative',
        width: '100%',
        minHeight,
        height: '100%',
        borderRadius: fillStage ? 0 : rounded,
        overflow: 'hidden',
        background: '#1a1410',
        boxShadow: fillStage
          ? undefined
          : 'inset 0 0 0 1px rgba(255,255,255,0.08)',
      }}
    >
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-label="Vista previa de la cámara para escanear QR"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: live ? 1 : 0.35,
          background: '#0d0a08',
        }}
      />
      {/* Esquinas internas solo en preview embebido (escritorio); en móvil
          el marco cuadrado Figma ya marca el área de apuntado. */}
      {!fillStage ? (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 10,
            borderRadius: Math.max(8, rounded - 8),
            boxShadow: `inset 0 0 0 1.5px ${live ? BRAND : 'rgba(255,255,255,0.25)'}`,
            pointerEvents: 'none',
          }}
        />
      ) : null}
      {/* Solo estado (sin badge «EN VIVO»): pide permiso o error */}
      {msg && status !== 'live' ? (
        <div
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            // En fillStage el sheet tapa el borde inferior: mensaje al centro del marco
            ...(fillStage
              ? { top: '58%', transform: 'translateY(-50%)', bottom: 'auto' }
              : { bottom: 12 }),
            padding: '8px 12px',
            borderRadius: 10,
            background: 'rgba(0,0,0,0.72)',
            color: '#faf8f5',
            fontFamily: "'Inter', system-ui, sans-serif",
            fontSize: 15,
            fontWeight: 500,
            lineHeight: 1.35,
            textAlign: 'center',
            zIndex: 2,
            pointerEvents: 'none',
          }}
        >
          {msg}
        </div>
      ) : null}
    </div>
  );
}

const camMountedAttr = 'data-proto-qr-camera-mounted';

/**
 * Inyecta la cámara a pantalla casi completa en escaneo QR.
 * El video llena el área superior (646:2338); el marco naranja queda
 * solo como guía de apuntado encima.
 */
export function mountQrCamera(
  root: HTMLElement,
  onCodeDetected?: (raw: string) => void,
): () => void {
  const stage =
    (root.querySelector('[data-figma-id="646:2338"]') as HTMLElement | null) ||
    (root.querySelector('[data-figma-id="646:2336"]') as HTMLElement | null);
  const viewfinder = root.querySelector(
    '[data-figma-id="646:2350"]',
  ) as HTMLElement | null;
  const frameBox = root.querySelector(
    '[data-figma-id="646:2344"]',
  ) as HTMLElement | null;
  const frame = root.querySelector(
    '[data-figma-id="646:2345"]',
  ) as HTMLElement | null;
  const hostParent = stage || viewfinder || frame;
  if (!hostParent) return () => {};

  if (hostParent.getAttribute(camMountedAttr) === '1') return () => {};
  hostParent.setAttribute(camMountedAttr, '1');

  const restored: Array<{ el: HTMLElement; props: string[] }> = [];
  const remember = (el: HTMLElement, prop: string) => {
    let entry = restored.find((r) => r.el === el);
    if (!entry) {
      entry = { el, props: [] };
      restored.push(entry);
    }
    if (!entry.props.includes(prop)) entry.props.push(prop);
  };

  // Placeholder redondeado del viewfinder: se oculta (queda solo el marco cuadrado)
  if (viewfinder) {
    Array.from(viewfinder.children).forEach((child) => {
      const el = child as HTMLElement;
      remember(el, 'display');
      el.style.setProperty('display', 'none', 'important');
    });
    remember(viewfinder, 'background');
    remember(viewfinder, 'backdrop-filter');
    remember(viewfinder, 'box-shadow');
    remember(viewfinder, 'border-radius');
    viewfinder.style.background = 'transparent';
    viewfinder.style.backdropFilter = 'none';
    viewfinder.style.boxShadow = 'none';
    viewfinder.style.borderRadius = '0';
  }

  hostParent.style.position = hostParent.style.position || 'relative';
  hostParent.style.overflow = 'hidden';
  hostParent.style.background = '#0d0a08';

  const host = document.createElement('div');
  host.setAttribute('data-proto-qr-camera', 'host');
  host.style.cssText = [
    'position:absolute',
    'inset:0',
    'width:100%',
    'height:100%',
    'z-index:0',
  ].join(';');
  hostParent.insertBefore(host, hostParent.firstChild);

  // Título y tip encima del video
  const title = root.querySelector(
    '[data-figma-id="646:2339"]',
  ) as HTMLElement | null;
  const tip = root.querySelector(
    '[data-figma-id="646:2341"]',
  ) as HTMLElement | null;
  [title, tip].forEach((el) => {
    if (!el) return;
    remember(el, 'z-index');
    remember(el, 'text-shadow');
    el.style.zIndex = '3';
    el.style.textShadow = '0 1px 8px rgba(0,0,0,0.65)';
  });

  // Marco cuadrado naranja Figma encima del feed (sin velo circular extra)
  if (frameBox) {
    remember(frameBox, 'z-index');
    remember(frameBox, 'pointer-events');
    frameBox.style.zIndex = '2';
    frameBox.style.pointerEvents = 'none';
  }
  if (frame) {
    remember(frame, 'z-index');
    frame.style.zIndex = '2';
  }

  const reactRoot: Root = createRoot(host);
  reactRoot.render(
    <QrCameraPreview
      rounded={0}
      minHeight={280}
      fillStage
      onCodeDetected={onCodeDetected}
    />,
  );

  return () => {
    reactRoot.unmount();
    host.remove();
    hostParent.removeAttribute(camMountedAttr);
    restored.forEach(({ el, props }) => {
      props.forEach((p) => el.style.removeProperty(p));
    });
  };
}
