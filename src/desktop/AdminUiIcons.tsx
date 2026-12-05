/** Iconografía del panel admin (PC) — trazo azul de marca. */
import type { CSSProperties, ReactNode } from 'react';

export const ADMIN_INK = '#2457c5';

type Props = {
  size?: number;
  color?: string;
  style?: CSSProperties;
};

const base = (
  size: number,
  style: CSSProperties | undefined,
  children: ReactNode,
  viewBox = '0 0 24 24',
) => (
  <svg
    width={size}
    height={size}
    viewBox={viewBox}
    fill="none"
    aria-hidden
    style={{ display: 'block', flexShrink: 0, ...style }}
  >
    {children}
  </svg>
);

function stroke(color: string) {
  return {
    stroke: color,
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
}

export function AdminInventoryIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M3.5 8.5 12 4l8.5 4.5v9L12 22l-8.5-4.5v-9Z" {...stroke(color)} />
      <path d="M12 12v10M3.5 8.5 12 12l8.5-3.5" {...stroke(color)} />
    </>,
  );
}

export function AdminHistoryIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.2-5.6" {...stroke(color)} />
      <path d="M3.5 4.5v4h4M12 8v5l3.5 2" {...stroke(color)} />
    </>,
  );
}

export function AdminRecipeIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M7 3.5h8.5A2.5 2.5 0 0 1 18 6v14.5H7A2.5 2.5 0 0 1 4.5 18V6A2.5 2.5 0 0 1 7 3.5Z" {...stroke(color)} />
      <path d="M8.5 8h7M8.5 12h7M8.5 16h4" {...stroke(color)} />
    </>,
  );
}

export function AdminCountIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M5 4.5h14v15H5z" {...stroke(color)} />
      <path d="M8 9h3M8 13h8M8 17h6" {...stroke(color)} />
      <path d="M15.5 7.5 17 9l2.5-3" {...stroke(color)} />
    </>,
  );
}

export function AdminStatsIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M4.5 19.5h15" {...stroke(color)} />
      <path d="M7 16.5v-5M12 16.5V7M17 16.5v-8" {...stroke(color)} />
    </>,
  );
}

export function AdminSupportIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M5 13.5v-2a7 7 0 0 1 14 0v2" {...stroke(color)} />
      <path d="M5 13.5a2 2 0 0 0-2 2V17a2 2 0 0 0 2 2h1.5v-5.5H5ZM19 13.5h-1.5V19H19a2 2 0 0 0 2-2v-1.5a2 2 0 0 0-2-2Z" {...stroke(color)} />
    </>,
  );
}

export function AdminKitchenIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M5 10.5h14v2.5a7 7 0 0 1-14 0V10.5Z" {...stroke(color)} />
      <path d="M8 10.5V5.5M12 10.5V4M16 10.5V5.5" {...stroke(color)} />
    </>,
  );
}

export function AdminPlusIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M12 5v14M5 12h14" {...stroke(color)} />
    </>,
  );
}

export function AdminDownloadIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M12 4.5v10M8 11l4 4 4-4" {...stroke(color)} />
      <path d="M5 18.5h14" {...stroke(color)} />
    </>,
  );
}

export function AdminUploadIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M12 14.5V4.5M8 8l4-4 4 4" {...stroke(color)} />
      <path d="M5 18.5h14" {...stroke(color)} />
    </>,
  );
}

export function AdminAlertBoxIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M12 4.5 21 19.5H3L12 4.5Z" {...stroke(color)} />
      <path d="M12 10v4M12 16.5h.01" {...stroke(color)} />
    </>,
  );
}

export function AdminCalendarIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M5 6.5h14v13H5z" {...stroke(color)} />
      <path d="M5 10.5h14M9 4.5v4M15 4.5v4" {...stroke(color)} />
    </>,
  );
}

export function AdminLogoutIcon({ size = 18, color = ADMIN_INK, style }: Props) {
  return base(
    size,
    style,
    <>
      <path d="M10 5.5H6.5A2 2 0 0 0 4.5 7.5v9a2 2 0 0 0 2 2H10" {...stroke(color)} />
      <path d="M14 12H8.5M14 12l-2.5-2.5M14 12l-2.5 2.5" {...stroke(color)} />
    </>,
  );
}
