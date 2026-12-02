import type { CSSProperties, ReactNode } from 'react';

const INK = '#29241f';
const PILL = '#f7ebe7';

/** Ancho fijo: 44 + 44 + 44 (hits + casilla numérica). */
export const QTY_STEPPER_WIDTH = 132;
/** RNF-03: área táctil mínima. */
const HIT = 44;
/** Círculo visual dentro del hit (no es el tamaño táctil). */
const KNOB = 30;
const NUM_SLOT = 44;

type QtyStepperProps = {
  value: number;
  onDec: () => void;
  onInc: () => void;
  decLabel?: string;
  incLabel?: string;
  /** Contenido del botón − (p. ej. ícono basura). Por defecto el signo −. */
  decContent?: ReactNode;
  /** Color del signo dentro del knob. */
  symbolColor?: string;
  /** Fondo de la píldora. */
  pillBg?: string;
  className?: string;
  'data-live-stepper'?: string;
};

/**
 * Stepper − N + :
 * - Hit de cada botón = 44×44 (RNF-03)
 * - Knob blanco más chico, dentro de la barra
 * - Ancho fijo (1–3 dígitos no estiran la píldora)
 */
export function QtyStepper({
  value,
  onDec,
  onInc,
  decLabel = 'Menos',
  incLabel = 'Más',
  decContent,
  symbolColor = INK,
  pillBg = PILL,
  className,
  'data-live-stepper': liveStepper,
}: QtyStepperProps) {
  return (
    <div
      className={className}
      data-live-stepper={liveStepper}
      style={{
        flex: `0 0 ${QTY_STEPPER_WIDTH}px`,
        width: QTY_STEPPER_WIDTH,
        minWidth: QTY_STEPPER_WIDTH,
        maxWidth: QTY_STEPPER_WIDTH,
        height: HIT,
        minHeight: HIT,
        background: pillBg,
        borderRadius: 999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 0,
        boxSizing: 'border-box',
        overflow: 'hidden',
        flexShrink: 0,
        alignSelf: 'center',
      }}
    >
      <button
        type="button"
        data-live-stepper-btn="1"
        aria-label={decLabel}
        onClick={(e) => {
          e.stopPropagation();
          onDec();
        }}
        style={hitBtn}
      >
        <span style={{ ...knobStyle, color: symbolColor }}>
          {decContent ?? <span style={symStyle}>−</span>}
        </span>
      </button>
      <span
        aria-live="polite"
        style={{
          flex: `0 0 ${NUM_SLOT}px`,
          width: NUM_SLOT,
          minWidth: NUM_SLOT,
          maxWidth: NUM_SLOT,
          textAlign: 'center',
          fontWeight: 800,
          fontSize: 16,
          color: INK,
          lineHeight: 1,
          fontVariantNumeric: 'tabular-nums',
          fontFeatureSettings: '"tnum"',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
        }}
      >
        {value}
      </span>
      <button
        type="button"
        data-live-stepper-btn="1"
        aria-label={incLabel}
        onClick={(e) => {
          e.stopPropagation();
          onInc();
        }}
        style={hitBtn}
      >
        <span style={{ ...knobStyle, color: symbolColor }}>
          <span style={symStyle}>+</span>
        </span>
      </button>
    </div>
  );
}

const hitBtn: CSSProperties = {
  width: HIT,
  height: HIT,
  minWidth: HIT,
  maxWidth: HIT,
  minHeight: HIT,
  border: 'none',
  borderRadius: 999,
  background: 'transparent',
  cursor: 'pointer',
  display: 'grid',
  placeItems: 'center',
  padding: 0,
  margin: 0,
  flex: `0 0 ${HIT}px`,
  boxSizing: 'border-box',
  appearance: 'none',
  WebkitAppearance: 'none',
};

const knobStyle: CSSProperties = {
  width: KNOB,
  height: KNOB,
  borderRadius: '50%',
  background: '#fff',
  display: 'grid',
  placeItems: 'center',
  boxShadow: '0 0 0 1px rgba(41, 36, 31, 0.08)',
  boxSizing: 'border-box',
  pointerEvents: 'none',
};

const symStyle: CSSProperties = {
  fontSize: 16,
  fontWeight: 700,
  lineHeight: 1,
  display: 'block',
};
