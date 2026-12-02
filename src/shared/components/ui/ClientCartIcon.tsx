/** Ícono de carrito — SVG de diseño (viewBox 21×21, stroke 1.575). */
import type { CSSProperties } from 'react';

type Props = {
  size?: number;
  color?: string;
  style?: CSSProperties;
};

const svgStyle = (style?: CSSProperties): CSSProperties => ({
  display: 'block',
  flexShrink: 0,
  overflow: 'visible',
  ...style,
});

function CartPaths({ color }: { color: string }) {
  return (
    <>
      <path
        d="M6.125 18.375C6.125 18.8579 6.51707 19.25 7 19.25C7.48293 19.25 7.875 18.8579 7.875 18.375C7.875 17.8921 7.48293 17.5 7 17.5C6.51707 17.5 6.125 17.8921 6.125 18.375V18.375"
        stroke={color}
        strokeWidth={1.575}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.75 18.375C15.75 18.8579 16.1421 19.25 16.625 19.25C17.1079 19.25 17.5 18.8579 17.5 18.375C17.5 17.8921 17.1079 17.5 16.625 17.5C16.1421 17.5 15.75 17.8921 15.75 18.375V18.375"
        stroke={color}
        strokeWidth={1.575}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M1.7937 1.7937H3.5437L5.8712 12.6612C6.04732 13.4822 6.78174 14.0624 7.6212 14.0437H16.1787C16.9992 14.0424 17.7086 13.4712 17.885 12.67L19.3287 6.1687H4.47995"
        stroke={color}
        strokeWidth={1.575}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

/** Relleno/header. */
export function ClientCartIcon({ size = 21, color = '#29241f', style }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 21 21"
      fill="none"
      aria-hidden
      style={svgStyle(style)}
    >
      <CartPaths color={color} />
    </svg>
  );
}

/** Outline (nav inferior / desktop). */
export function ClientCartIconOutline({
  size = 20,
  color = '#635a52',
  style,
}: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 21 21"
      fill="none"
      aria-hidden
      style={svgStyle(style)}
    >
      <CartPaths color={color} />
    </svg>
  );
}
