import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react';
import { isImageWarm, warmImage } from '@/shared/media/imageCache';
import { preferWebp, toWebpUrl } from '@/shared/media/preferWebp';

type SoftImgProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'onLoad' | 'onError'> & {
  wrapClassName?: string;
  fetchPriority?: 'high' | 'low' | 'auto';
};

/**
 * Shimmer + WebP + caché en memoria. Heroes: loading="eager" fetchPriority="high".
 */
export function SoftImg({
  src,
  alt = '',
  className,
  wrapClassName,
  fetchPriority,
  loading = 'lazy',
  ...rest
}: SoftImgProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const resolved = src ? preferWebp(src) : '';
  const [currentSrc, setCurrentSrc] = useState(resolved);
  const [loaded, setLoaded] = useState(() => !!(resolved && isImageWarm(resolved)));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!src) {
      setCurrentSrc('');
      setLoaded(false);
      return;
    }
    const next = preferWebp(src);
    setCurrentSrc(next);
    if (isImageWarm(next) || isImageWarm(src)) {
      setLoaded(true);
      return;
    }
    setLoaded(false);
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) {
      void warmImage(src);
      setLoaded(true);
      return;
    }
    if (loading === 'eager') {
      let cancelled = false;
      void warmImage(src).then((u) => {
        if (cancelled) return;
        setCurrentSrc(u);
        setLoaded(true);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [src, loading]);

  return (
    <span
      className={`dk-soft-img${loaded ? ' is-loaded' : ''}${failed ? ' is-failed' : ''}${
        wrapClassName ? ` ${wrapClassName}` : ''
      }`}
    >
      {!loaded && !failed ? <span className="dk-soft-img__shimmer" aria-hidden /> : null}
      {currentSrc && !failed ? (
        <img
          {...rest}
          ref={imgRef}
          src={currentSrc}
          alt={alt}
          className={className}
          decoding="async"
          loading={loading}
          fetchPriority={fetchPriority ?? (loading === 'eager' ? 'high' : 'auto')}
          onLoad={() => {
            if (src) void warmImage(src);
            setLoaded(true);
          }}
          onError={() => {
            if (src && currentSrc !== src && currentSrc === toWebpUrl(src)) {
              setCurrentSrc(src);
              return;
            }
            setFailed(true);
            setLoaded(false);
          }}
        />
      ) : null}
      {failed ? <span className="dk-soft-img__fallback" aria-hidden /> : null}
    </span>
  );
}
