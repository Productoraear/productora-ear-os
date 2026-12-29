/**
 * SEATING PRINT SHEET — PLANO A4 + LISTA ALFABÉTICA DE MESAS
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component puro (sin `"use client"`): se pinta en el servidor y sólo se
 * materializa al imprimir (`hidden print:block`). Sin estado, sin JS, sin
 * botones. Lo que el operador entrega a la finca es exactamente esto.
 *
 * Decisiones de impresión:
 *   · Fondo BLANCO con tinta oscura. Un plano en negro OLED se convierte en un
 *     rectángulo de tóner ilegible en A4.
 *   · Las mesas se dibujan con la MISMA geometría (rotación incluida) que en
 *     pantalla, para que el montaje no cambie entre el móvil y el papel.
 *   · La lista de mesas va ORDENADA ALFABÉTICAMENTE y cada mesa lista a sus
 *     comensales por número de asiento. Ese es el orden que se pega en las
 *     tarjetas de sitio.
 *
 * Cero emojis, cero colores de acento gritones en papel (UNSLOP §4).
 * ════════════════════════════════════════════════════════════════════════════
 */

import React from 'react';
import {
  DIETARY_INFO,
  DIETARY_SUPPLEMENT_LABEL,
  DIETARY_TAGS,
  FIXTURE_SPEC,
  GUEST_TAG_STYLE,
  TABLE_METRICS,
  clampSeats,
  computeSeatPositions,
  effectiveMetrics,
  guestAtSeat,
  guestsOfTable,
  rotatedBounds,
  sortRenderablesByLayer,
  tallyDietary,
  tallyDietaryByTable,
  totalSeats,
  type DietaryTag,
  type FixtureKind,
  type SeatingPlan,
  type TableShape,
} from '@/lib/seating/seating-plan';

export interface SeatingPrintSheetProps {
  readonly plan: SeatingPlan;
  readonly shapeLabel: Readonly<Record<TableShape, string>>;
}

/** Escala de impresión: 1 m ⇒ 12 mm de papel (una mesa redonda de 1,8 m cabe). */
const PRINT_PX_PER_M = 12;
const PRINT_MARGIN_M = 1;

/** `true` si hay algo que imprimir. Evita una hoja A4 en blanco. */
export function hasPrintableContent(plan: SeatingPlan): boolean {
  return plan.tables.length > 0 || plan.fixtures.length > 0 || plan.guests.length > 0;
}

interface PrintFixtureBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

type PrintFixtureRenderer = (box: PrintFixtureBox) => React.ReactNode;

const PRINT_FIXTURE_RENDERERS: Readonly<Record<FixtureKind, PrintFixtureRenderer>> = Object.freeze({
  dancefloor: ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.9} />
      <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} stroke="#a1a1aa" strokeWidth={0.5} />
      <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke="#a1a1aa" strokeWidth={0.5} />
    </>
  ),
  cakeTable: ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} rx={1.5} fill="none" stroke="#18181b" strokeWidth={0.8} strokeDasharray="3 2" />
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.max(2, Math.min(w, h) * 0.34)} fill="#ffffff" stroke="#18181b" strokeWidth={0.7} />
    </>
  ),
  bar: ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h * 0.72} rx={1.5} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.9} />
      <circle cx={x + w * 0.25} cy={y + h * 0.88} r={1.4} fill="none" stroke="#52525b" strokeWidth={0.6} />
      <circle cx={x + w * 0.5} cy={y + h * 0.88} r={1.4} fill="none" stroke="#52525b" strokeWidth={0.6} />
      <circle cx={x + w * 0.75} cy={y + h * 0.88} r={1.4} fill="none" stroke="#52525b" strokeWidth={0.6} />
    </>
  ),
  stage: ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#f4f4f5" stroke="#18181b" strokeWidth={1} />
      <rect x={x + w * 0.36} y={y + h - 3} width={w * 0.28} height={3} fill="#e4e4e7" stroke="#52525b" strokeWidth={0.5} />
    </>
  ),
  'tent-3x3': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#18181b" strokeWidth={0.9} />
      <line x1={x} y1={y} x2={x + w} y2={y + h} stroke="#71717a" strokeWidth={0.6} />
      <line x1={x + w} y1={y} x2={x} y2={y + h} stroke="#71717a" strokeWidth={0.6} />
    </>
  ),
  'tent-6x6': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#18181b" strokeWidth={1.1} />
      <line x1={x} y1={y} x2={x + w} y2={y + h} stroke="#71717a" strokeWidth={0.6} />
      <line x1={x + w} y1={y} x2={x} y2={y + h} stroke="#71717a" strokeWidth={0.6} />
    </>
  ),
  'chillout-sofa': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} rx={2} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.85} />
      <rect x={x + 1} y={y + 1} width={w - 2} height={h * 0.32} rx={1} fill="#e4e4e7" stroke="#52525b" strokeWidth={0.5} />
    </>
  ),
  'aisle-carpet': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="#fafafa" stroke="#18181b" strokeWidth={0.85} />
      <rect x={x + 2} y={y + 2} width={Math.max(1, w - 4)} height={Math.max(1, h - 4)} fill="none" stroke="#71717a" strokeWidth={0.5} strokeDasharray="3 2" />
    </>
  ),
  centerpiece: ({ x, y, w, h }) => (
    <>
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.42} fill="#ffffff" stroke="#18181b" strokeWidth={0.8} />
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.16} fill="#18181b" />
    </>
  ),
  'string-lights': ({ x, y, w, h }) => (
    <path
      d={`M ${x + 3} ${y + h * 0.5} Q ${x + w * 0.25} ${y + h * 0.16} ${x + w * 0.5} ${y + h * 0.5} T ${x + w - 3} ${y + h * 0.5}`}
      fill="none"
      stroke="#52525b"
      strokeWidth={0.85}
    />
  ),
  'bedouin-10x15': ({ x, y, w, h }) => (
    <path
      d={`M ${x} ${y} Q ${x + w / 2} ${y + h * 0.08} ${x + w} ${y} Q ${x + w * 0.92} ${y + h / 2} ${x + w} ${y + h} Q ${x + w / 2} ${y + h * 0.92} ${x} ${y + h} Q ${x + w * 0.08} ${y + h / 2} ${x} ${y} Z`}
      fill="none"
      stroke="#18181b"
      strokeWidth={0.9}
      strokeDasharray="4 2"
    />
  ),
  'bedouin-15x20': ({ x, y, w, h }) => (
    <path
      d={`M ${x} ${y} Q ${x + w / 2} ${y + h * 0.08} ${x + w} ${y} Q ${x + w * 0.92} ${y + h / 2} ${x + w} ${y + h} Q ${x + w / 2} ${y + h * 0.92} ${x} ${y + h} Q ${x + w * 0.08} ${y + h / 2} ${x} ${y} Z`}
      fill="none"
      stroke="#18181b"
      strokeWidth={1.05}
      strokeDasharray="4 2"
    />
  ),
  'tent-gable': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#18181b" strokeWidth={0.9} />
      <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} stroke="#18181b" strokeWidth={0.8} />
    </>
  ),
  pergola: ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#52525b" strokeWidth={0.9} strokeDasharray="4 2" />
      <line x1={x} y1={y + h * 0.33} x2={x + w} y2={y + h * 0.33} stroke="#71717a" strokeWidth={0.6} />
      <line x1={x} y1={y + h * 0.66} x2={x + w} y2={y + h * 0.66} stroke="#71717a" strokeWidth={0.6} />
    </>
  ),
  wall: ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} fill="#d4d4d8" stroke="#18181b" strokeWidth={1} />,
  'pillar-round': ({ x, y, w, h }) => (
    <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.42} fill="#e4e4e7" stroke="#18181b" strokeWidth={0.9} />
  ),
  'pillar-square': ({ x, y, w, h }) => (
    <>
      <rect x={x + 1} y={y + 1} width={Math.max(1, w - 2)} height={Math.max(1, h - 2)} fill="#e4e4e7" stroke="#18181b" strokeWidth={0.9} />
      <line x1={x + 1} y1={y + 1} x2={x + w - 1} y2={y + h - 1} stroke="#52525b" strokeWidth={0.5} />
    </>
  ),
  'door-swing': ({ x, y, w, h }) => {
    const r = Math.min(w, h) * 0.84;
    return (
      <>
        <line x1={x + w * 0.08} y1={y + h * 0.92} x2={x + w * 0.08} y2={y + h * 0.92 - r} stroke="#18181b" strokeWidth={1.1} />
        <path d={`M ${x + w * 0.08} ${y + h * 0.92 - r} A ${r} ${r} 0 0 1 ${x + w * 0.08 + r} ${y + h * 0.92}`} fill="none" stroke="#52525b" strokeWidth={0.7} strokeDasharray="2 2" />
      </>
    );
  },
  stairs: ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.85} />
      <line x1={x + w * 0.33} y1={y} x2={x + w * 0.33} y2={y + h} stroke="#52525b" strokeWidth={0.5} />
      <line x1={x + w * 0.66} y1={y} x2={x + w * 0.66} y2={y + h} stroke="#52525b" strokeWidth={0.5} />
    </>
  ),
  'stage-modular': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.9} />
      <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke="#71717a" strokeWidth={0.5} />
      <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} stroke="#71717a" strokeWidth={0.5} />
    </>
  ),
  'u-table': ({ x, y, w, h }) => (
    <path
      d={`M ${x} ${y} H ${x + w} V ${y + h} H ${x + w * 0.78} V ${y + h * 0.24} H ${x + w * 0.22} V ${y + h} H ${x} Z`}
      fill="#ffffff"
      stroke="#18181b"
      strokeWidth={0.95}
    />
  ),
  'oval-presidential': ({ x, y, w, h }) => (
    <rect x={x} y={y} width={w} height={h} rx={h / 2} ry={h / 2} fill="#ffffff" stroke="#18181b" strokeWidth={0.95} />
  ),
  'cocktail-table': ({ x, y, w, h }) => (
    <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.38} fill="#ffffff" stroke="#18181b" strokeWidth={0.85} />
  ),
  'bar-curved': ({ x, y, w, h }) => (
    <path
      d={`M ${x + w * 0.08} ${y + h * 0.76} Q ${x + w * 0.5} ${y + h * 0.06} ${x + w * 0.92} ${y + h * 0.76} L ${x + w * 0.8} ${y + h * 0.92} Q ${x + w * 0.5} ${y + h * 0.36} ${x + w * 0.2} ${y + h * 0.92} Z`}
      fill="#f4f4f5"
      stroke="#18181b"
      strokeWidth={0.85}
    />
  ),
  'mobile-bar': ({ x, y, w, h }) => (
    <rect x={x} y={y} width={w} height={h * 0.72} rx={2} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.85} />
  ),
  'chair-chiavari': ({ x, y, w, h }) => (
    <rect x={x + 1} y={y + 1} width={Math.max(1, w - 2)} height={Math.max(1, h - 2)} rx={1} fill="#ffffff" stroke="#18181b" strokeWidth={0.75} />
  ),
  'chair-crossback': ({ x, y, w, h }) => (
    <>
      <rect x={x + 1} y={y + 1} width={Math.max(1, w - 2)} height={Math.max(1, h - 2)} rx={1} fill="#ffffff" stroke="#18181b" strokeWidth={0.75} />
      <line x1={x + 1} y1={y + 1} x2={x + w - 1} y2={y + h - 1} stroke="#71717a" strokeWidth={0.45} />
    </>
  ),
  'chair-tiffany': ({ x, y, w, h }) => (
    <rect x={x + 1} y={y + 1} width={Math.max(1, w - 2)} height={Math.max(1, h - 2)} rx={w * 0.35} fill="#ffffff" stroke="#18181b" strokeWidth={0.75} />
  ),
  'chair-medallion': ({ x, y, w, h }) => (
    <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.38} fill="#ffffff" stroke="#18181b" strokeWidth={0.75} />
  ),
  'bench-rustic': ({ x, y, w, h }) => (
    <rect x={x} y={y + h * 0.15} width={w} height={h * 0.7} rx={1} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.8} />
  ),
  'arch-circle': ({ x, y, w, h }) => (
    <path d={`M ${x + w * 0.14} ${y + h * 0.8} A ${w * 0.36} ${h * 0.56} 0 0 1 ${x + w * 0.86} ${y + h * 0.8}`} fill="none" stroke="#18181b" strokeWidth={1.1} />
  ),
  'arch-hexagonal': ({ x, y, w, h }) => (
    <polyline points={`${x + w * 0.12},${y + h * 0.86} ${x + w * 0.24},${y + h * 0.26} ${x + w * 0.5},${y + h * 0.12} ${x + w * 0.76},${y + h * 0.26} ${x + w * 0.88},${y + h * 0.86}`} fill="none" stroke="#18181b" strokeWidth={1} />
  ),
  'arch-canopy': ({ x, y, w, h }) => (
    <rect x={x + 1} y={y + 1} width={Math.max(1, w - 2)} height={Math.max(1, h - 2)} fill="none" stroke="#18181b" strokeWidth={0.8} strokeDasharray="3 2" />
  ),
  'arch-floral': ({ x, y, w, h }) => (
    <rect x={x + w * 0.08} y={y + h * 0.18} width={w * 0.84} height={h * 0.24} rx={1} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.85} />
  ),
  'aisle-white': ({ x, y, w, h }) => (
    <rect x={x} y={y} width={w} height={h} fill="#ffffff" stroke="#52525b" strokeWidth={0.8} strokeDasharray="3 2" />
  ),
  'aisle-jute': ({ x, y, w, h }) => (
    <rect x={x} y={y} width={w} height={h} fill="#fafaf9" stroke="#71717a" strokeWidth={0.8} strokeDasharray="2 2" />
  ),
  'aisle-persian': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="#fafafa" stroke="#18181b" strokeWidth={0.85} />
      <polygon points={`${x + w / 2},${y + h * 0.36} ${x + w * 0.72},${y + h * 0.5} ${x + w / 2},${y + h * 0.64} ${x + w * 0.28},${y + h * 0.5}`} fill="none" stroke="#52525b" strokeWidth={0.6} />
    </>
  ),
  pedestal: ({ x, y, w, h }) => (
    <rect x={x + 1} y={y + 1} width={Math.max(1, w - 2)} height={Math.max(1, h - 2)} rx={1} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.8} />
  ),
  lectern: ({ x, y, w, h }) => (
    <rect x={x + w * 0.2} y={y + h * 0.16} width={w * 0.6} height={h * 0.68} rx={1} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.8} />
  ),
  'centerpiece-low': ({ x, y, w, h }) => (
    <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.4} fill="#ffffff" stroke="#18181b" strokeWidth={0.75} />
  ),
  'candelabra-tall': ({ x, y, w, h }) => (
    <>
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.38} fill="#ffffff" stroke="#18181b" strokeWidth={0.75} />
      <line x1={x + w * 0.2} y1={y + h / 2} x2={x + w * 0.8} y2={y + h / 2} stroke="#18181b" strokeWidth={0.6} />
    </>
  ),
  photocall: ({ x, y, w, h }) => (
    <rect x={x} y={y + h * 0.14} width={w} height={h * 0.34} rx={1} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.9} />
  ),
  'photobooth-360': ({ x, y, w, h }) => (
    <>
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.44} fill="none" stroke="#18181b" strokeWidth={0.8} strokeDasharray="3 2" />
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.24} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.8} />
    </>
  ),
  'cake-table': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#fafafa" stroke="#18181b" strokeWidth={0.85} />
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.max(2, Math.min(w, h) * 0.34)} fill="#ffffff" stroke="#18181b" strokeWidth={0.7} />
    </>
  ),
  'candy-bar': ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#fafafa" stroke="#18181b" strokeWidth={0.85} />,
  'jamon-corner': ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#fafafa" stroke="#18181b" strokeWidth={0.85} />,
  'cheese-buffet': ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#fafafa" stroke="#18181b" strokeWidth={0.85} />,
  'glitter-bar': ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#fafafa" stroke="#18181b" strokeWidth={0.85} />,
  'guestbook-table': ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#fafafa" stroke="#18181b" strokeWidth={0.85} />,
  'string-lights-zigzag': ({ x, y, w, h }) => (
    <polyline points={`${x + 2},${y + h * 0.2} ${x + w * 0.25},${y + h * 0.8} ${x + w * 0.5},${y + h * 0.2} ${x + w * 0.75},${y + h * 0.8} ${x + w - 2},${y + h * 0.2}`} fill="none" stroke="#52525b" strokeWidth={0.8} />
  ),
  'led-uplight': ({ x, y, w, h }) => (
    <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.4} fill="none" stroke="#18181b" strokeWidth={0.75} strokeDasharray="2 2" />
  ),
  'lighting-truss': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y + h * 0.22} width={w} height={h * 0.56} fill="none" stroke="#18181b" strokeWidth={0.9} />
      <line x1={x} y1={y + h * 0.22} x2={x + w} y2={y + h * 0.78} stroke="#71717a" strokeWidth={0.5} />
    </>
  ),
  'hanging-lamps': ({ x, y, w, h }) => (
    <>
      <line x1={x + w * 0.15} y1={y + h / 2} x2={x + w * 0.85} y2={y + h / 2} stroke="#71717a" strokeWidth={0.6} />
      <circle cx={x + w * 0.5} cy={y + h / 2} r={2} fill="#ffffff" stroke="#18181b" strokeWidth={0.7} />
    </>
  ),
  'wood-light-post': ({ x, y, w, h }) => (
    <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.4} fill="none" stroke="#18181b" strokeWidth={0.75} />
  ),
  'stage-dj': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.95} />
      <rect x={x + w * 0.28} y={y + h * 0.24} width={w * 0.44} height={h * 0.3} fill="#ffffff" stroke="#18181b" strokeWidth={0.65} />
    </>
  ),
  'sofa-chester': ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx={2} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.85} />,
  'sofa-pallet': ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx={1} fill="#fafafa" stroke="#18181b" strokeWidth={0.85} />,
  'coffee-table': ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx={1.5} fill="#ffffff" stroke="#18181b" strokeWidth={0.8} />,
  'olive-tree': ({ x, y, w, h }) => (
    <>
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.42} fill="#fafafa" stroke="#b85d38" strokeWidth={1.1} />
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.3} fill="#ffffff" stroke="#18181b" strokeWidth={0.7} strokeDasharray="3 2" />
    </>
  ),
  'hedge-planter': ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx={1} fill="#f4f4f5" stroke="#18181b" strokeWidth={0.85} />,
  'tent-transparent': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#18181b" strokeWidth={1} />
      <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} stroke="#18181b" strokeWidth={0.85} />
      <line x1={x + w * 0.33} y1={y} x2={x + w * 0.33} y2={y + h} stroke="#71717a" strokeWidth={0.5} />
      <line x1={x + w * 0.66} y1={y} x2={x + w * 0.66} y2={y + h} stroke="#71717a" strokeWidth={0.5} />
    </>
  ),
  'entry-portico': ({ x, y, w, h }) => (
    <>
      <rect x={x + w * 0.06} y={y + h * 0.2} width={w * 0.16} height={h * 0.6} fill="#e4e4e7" stroke="#18181b" strokeWidth={0.8} />
      <rect x={x + w * 0.78} y={y + h * 0.2} width={w * 0.16} height={h * 0.6} fill="#e4e4e7" stroke="#18181b" strokeWidth={0.8} />
      <path d={`M ${x + w * 0.14} ${y + h * 0.56} Q ${x + w * 0.5} ${y + h * 0.08} ${x + w * 0.86} ${y + h * 0.56}`} fill="none" stroke="#18181b" strokeWidth={1} />
    </>
  ),
  'masonry-wall': ({ x, y, w, h }) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="#d4d4d8" stroke="#18181b" strokeWidth={0.95} />
      <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} stroke="#52525b" strokeWidth={0.5} />
    </>
  ),
  'stone-column': ({ x, y, w, h }) => (
    <>
      <rect x={x + 1} y={y + 1} width={Math.max(1, w - 2)} height={Math.max(1, h - 2)} fill="#e4e4e7" stroke="#18181b" strokeWidth={0.9} />
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.3} fill="#ffffff" stroke="#18181b" strokeWidth={0.7} />
    </>
  ),
  'moving-head': ({ x, y, w, h }) => (
    <>
      <rect x={x + 1} y={y + 1} width={Math.max(1, w - 2)} height={Math.max(1, h - 2)} rx={1} fill="#fafafa" stroke="#18181b" strokeWidth={0.8} />
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.26} fill="#52525b" />
    </>
  ),
  'esparto-pouf': ({ x, y, w, h }) => (
    <>
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.42} fill="#fafaf9" stroke="#18181b" strokeWidth={0.85} />
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.24} fill="none" stroke="#71717a" strokeWidth={0.6} strokeDasharray="2 1" />
    </>
  ),
});

function PlanDiagram({ plan, shapeLabel }: SeatingPrintSheetProps) {
  const tableNumberById = new Map<string, number>();
  plan.tables.forEach((table, idx) => tableNumberById.set(table.id, idx + 1));
  const renderables = sortRenderablesByLayer(plan);

  const tableExtents = plan.tables.map((table) => {
    const bounds = rotatedBounds(effectiveMetrics(table), table.rotation);
    return { right: table.x + bounds.width, bottom: table.y + bounds.height };
  });
  const fixtureExtents = plan.fixtures.map((fixture) => {
    const spec = FIXTURE_SPEC[fixture.kind];
    const bounds = rotatedBounds(
      { width: spec.width * fixture.scale, height: spec.height * fixture.scale },
      fixture.rotation,
    );
    return { right: fixture.x + bounds.width, bottom: fixture.y + bounds.height };
  });

  const widthM = Math.max(8, ...tableExtents.map((extent) => extent.right), ...fixtureExtents.map((e) => e.right)) + PRINT_MARGIN_M;
  const heightM = Math.max(6, ...tableExtents.map((extent) => extent.bottom), ...fixtureExtents.map((e) => e.bottom)) + PRINT_MARGIN_M;
  const svgW = Math.round(widthM * PRINT_PX_PER_M);
  const svgH = Math.round(heightM * PRINT_PX_PER_M);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${svgW} ${svgH}`}
      width="100%"
      role="img"
      aria-label={`Plano de mesas de ${plan.eventName || 'el evento'}`}
      className="max-h-[150mm] w-full"
    >
      <rect width={svgW} height={svgH} fill="#ffffff" />
      {/* Rejilla métrica tenue: se ve la escala real del salón. */}
      {Array.from({ length: Math.ceil(widthM) }, (_u, index) => (
        <line
          key={`v${index}`}
          x1={index * PRINT_PX_PER_M}
          y1={0}
          x2={index * PRINT_PX_PER_M}
          y2={svgH}
          stroke="#e4e4e7"
          strokeWidth={0.5}
        />
      ))}
      {Array.from({ length: Math.ceil(heightM) }, (_u, index) => (
        <line
          key={`h${index}`}
          x1={0}
          y1={index * PRINT_PX_PER_M}
          x2={svgW}
          y2={index * PRINT_PX_PER_M}
          stroke="#e4e4e7"
          strokeWidth={0.5}
        />
      ))}

      {renderables.map((entry) => {
        if (entry.kind === 'fixture') {
          const fixture = entry.element;
          const spec = FIXTURE_SPEC[fixture.kind];
          const w = spec.width * fixture.scale * PRINT_PX_PER_M;
          const h = spec.height * fixture.scale * PRINT_PX_PER_M;
          const x = fixture.x * PRINT_PX_PER_M;
          const y = fixture.y * PRINT_PX_PER_M;
          const renderer = PRINT_FIXTURE_RENDERERS[fixture.kind];
          return (
            <g key={fixture.id} data-layer={entry.layer}>
              <g transform={`rotate(${fixture.rotation} ${x + w / 2} ${y + h / 2})`}>
                {renderer({ x, y, w, h })}
              </g>
              <text x={x + w / 2} y={y + h / 2 + 3} textAnchor="middle" fontSize={5.5} fill="#27272a" fontFamily="monospace">
                {fixture.label.length > 18 ? `${fixture.label.slice(0, 17)}…` : fixture.label}
              </text>
            </g>
          );
        }

        const table = entry.element;
        const tableNumber = tableNumberById.get(table.id) ?? 1;
        const metrics = TABLE_METRICS[table.shape];
        const clampedSeats = clampSeats(table.shape, table.seats);
        const w = metrics.width * table.scale * PRINT_PX_PER_M;
        const h = metrics.height * table.scale * PRINT_PX_PER_M;
        const x = table.x * PRINT_PX_PER_M;
        const y = table.y * PRINT_PX_PER_M;
        const cx = x + w / 2;
        const cy = y + h / 2;
        const occupants = Array.from({ length: clampedSeats }, (_unused, seatIdx) =>
          guestAtSeat(plan, table.id, seatIdx),
        );
        const occupied = occupants.filter((guest) => guest !== null).length;
        const seatCoords = computeSeatPositions(table.shape, clampedSeats, w, h, 3.2);
        const tableDietary = Array.from(
          new Set(occupants.flatMap((guest) => (guest?.dietary ?? []) as readonly DietaryTag[])),
        );
        return (
          <g key={table.id} data-layer={entry.layer}>
            <g transform={`rotate(${table.rotation} ${cx} ${cy})`}>
              {table.shape === 'round' ? (
                <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} fill="#ffffff" stroke="#18181b" strokeWidth={1.25} />
              ) : (
                <rect x={x} y={y} width={w} height={h} rx={2} fill="#ffffff" stroke="#18181b" strokeWidth={1.25} />
              )}
              {seatCoords.map((pt, seatIdx) => {
                const guest = occupants[seatIdx] ?? null;
                return (
                  <circle
                    key={`${table.id}-s-${seatIdx}`}
                    cx={x + pt.cx}
                    cy={y + pt.cy}
                    r={1.9}
                    fill={guest !== null ? '#fef3c7' : '#ffffff'}
                    stroke={guest !== null ? '#18181b' : '#71717a'}
                    strokeWidth={0.6}
                  />
                );
              })}
            </g>
            <text x={cx} y={cy - 1.5} textAnchor="middle" fontSize={5.5} fontWeight={700} fill="#18181b" fontFamily="monospace">
              #{tableNumber} {table.label.length > 13 ? `${table.label.slice(0, 12)}…` : table.label}
            </text>
            <text x={cx} y={cy + 4.5} textAnchor="middle" fontSize={4.8} fill="#52525b" fontFamily="monospace">
              {shapeLabel[table.shape]} · {occupied}/{clampedSeats}
            </text>
            {tableDietary.length > 0 ? (
              <text x={cx} y={cy + 9.5} textAnchor="middle" fontSize={4.2} fontWeight={700} fill="#92400e" fontFamily="monospace">
                [{tableDietary.map((tag) => DIETARY_INFO[tag].badge).join(',')}]
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/** Lista alfabética de mesas con numeración, tipología, ocupación y comensales por asiento. */
function TableIndex({ plan, shapeLabel }: SeatingPrintSheetProps) {
  const indexById = new Map<string, number>();
  plan.tables.forEach((table, idx) => indexById.set(table.id, idx + 1));
  const tables = [...plan.tables].sort((left, right) => left.label.localeCompare(right.label, 'es'));
  return (
    <table className="w-full border-collapse text-[9px] leading-snug text-black">
      <thead>
        <tr className="border-b border-black text-left">
          <th className="py-1 pr-2 font-bold uppercase tracking-wider">N.º</th>
          <th className="py-1 pr-2 font-bold uppercase tracking-wider">Mesa</th>
          <th className="py-1 pr-2 font-bold uppercase tracking-wider">Tipo</th>
          <th className="py-1 pr-2 text-right font-bold uppercase tracking-wider">Ocupación</th>
          <th className="py-1 font-bold uppercase tracking-wider">Comensales (por asiento)</th>
        </tr>
      </thead>
      <tbody>
        {tables.map((table) => {
          const guests = guestsOfTable(plan, table.id);
          const clampedSeats = clampSeats(table.shape, table.seats);
          return (
            <tr key={table.id} className="border-b border-neutral-300 align-top">
              <td className="py-1 pr-2 font-mono font-bold">#{indexById.get(table.id) ?? 0}</td>
              <td className="py-1 pr-2 font-mono font-bold">{table.label}</td>
              <td className="py-1 pr-2">{shapeLabel[table.shape]}</td>
              <td className="py-1 pr-2 text-right font-mono">
                {guests.length}/{clampedSeats}
              </td>
              <td className="py-1">
                {guests.length === 0 ? (
                  <span className="italic text-neutral-700">sin asignar</span>
                ) : (
                  guests
                    .map((guest) => {
                      const rsvp = guest.rsvp === 'confirmed' ? '' : ' (p)';
                      const diet =
                        guest.dietary && guest.dietary.length > 0
                          ? ` [${guest.dietary.map((d) => DIETARY_INFO[d].badge).join(',')}]`
                          : '';
                      const notes =
                        guest.dietaryNotes && guest.dietaryNotes.trim().length > 0
                          ? ` (${guest.dietaryNotes.trim()})`
                          : '';
                      return `${(guest.seatIndex ?? 0) + 1}. ${guest.name}${rsvp}${diet}${notes}`;
                    })
                    .join(' · ')
                )}
              </td>
            </tr>
          );
        })}
        {tables.length === 0 ? (
          <tr>
            <td colSpan={5} className="py-2 italic text-neutral-700">
              El plano no tiene mesas.
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}

/** Resumen de cocina: las 9 restricciones dietéticas y alérgenos a 0,00 € para sala y cocina. */
function KitchenDietaryTable({ plan }: { readonly plan: SeatingPlan }) {
  const dietaryTally = tallyDietary(plan);
  const totalSpecial = DIETARY_TAGS.reduce((acc, tag) => acc + dietaryTally[tag], 0);
  const byTable = tallyDietaryByTable(plan);

  return (
    <section className="mt-6 border-t border-black pt-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-black">
          Resumen de Cocina · {DIETARY_TAGS.length} Dietas, Alérgenos y Menús Especiales ({totalSpecial})
        </h2>
        <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-neutral-800">
          Suplemento: {DIETARY_SUPPLEMENT_LABEL} (incluido)
        </span>
      </div>
      <table className="w-full border-collapse text-[9px] leading-snug text-black">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1 pr-2 font-bold uppercase tracking-wider">Tipo de Menú / Alérgeno</th>
            <th className="py-1 pr-2 font-bold uppercase tracking-wider">Código</th>
            <th className="py-1 pr-2 text-right font-bold uppercase tracking-wider">Total</th>
            <th className="py-1 pr-2 text-right font-bold uppercase tracking-wider">Suplemento</th>
            <th className="py-1 font-bold uppercase tracking-wider">Distribución por Mesa</th>
          </tr>
        </thead>
        <tbody>
          {DIETARY_TAGS.map((tag) => {
            const count = dietaryTally[tag];
            const tableList: string[] = [];
            for (const table of plan.tables) {
              const tableCount = byTable[table.id]?.[tag] ?? 0;
              if (tableCount > 0) {
                tableList.push(`${table.label} (${tableCount})`);
              }
            }
            const distribution =
              count === 0
                ? 'Sin incidencia (0)'
                : tableList.length > 0
                  ? tableList.join(' · ')
                  : 'Sin mesa asignada';
            return (
              <tr key={tag} className="border-b border-neutral-300">
                <td className="py-1 pr-2 font-bold">{DIETARY_INFO[tag].label}</td>
                <td className="py-1 pr-2 font-mono font-bold">[{DIETARY_INFO[tag].badge}]</td>
                <td className="py-1 pr-2 text-right font-mono font-bold">{count}</td>
                <td className="py-1 pr-2 text-right font-mono font-bold">{DIETARY_SUPPLEMENT_LABEL}</td>
                <td className="py-1">{distribution}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1.5 text-[9px] text-neutral-800">
        Todas las restricciones dietéticas y alérgenos ({DIETARY_TAGS.length} categorías) se gestionan para sala y
        cocina con suplemento {DIETARY_SUPPLEMENT_LABEL}.
      </p>
    </section>
  );
}

/** Invitados que aún no tienen mesa: la lista que el operador debe cerrar. */
function UnseatedList({ plan }: { readonly plan: SeatingPlan }) {
  const unseated = plan.guests.filter((guest) => guest.tableId === null);
  if (unseated.length === 0) return null;
  return (
    <section className="mt-4">
      <h3 className="text-[10px] font-bold uppercase tracking-wider text-black">
        Sin mesa asignada ({unseated.length})
      </h3>
      <p className="mt-1 text-[10px] leading-snug text-neutral-800">
        {unseated.map((guest) => `${guest.name} (${GUEST_TAG_STYLE[guest.tag].label})`).join(' · ')}
      </p>
    </section>
  );
}

/**
 * Hoja imprimible completa. `hidden print:block` la mantiene fuera del flujo
 * en pantalla (cero CLS) y la hace aparecer sólo en el diálogo de impresión.
 */
export default function SeatingPrintSheet({ plan, shapeLabel }: SeatingPrintSheetProps) {
  if (!hasPrintableContent(plan)) return null;
  const tally = plan.guests.length;
  const seated = plan.guests.filter((guest) => guest.tableId !== null && guest.seatIndex !== null).length;
  const seats = totalSeats(plan);

  return (
    <div className="seating-print-sheet hidden bg-white p-8 text-black print:block">
      <header className="mb-4 border-b-2 border-black pb-2">
        <h2 className="font-sans text-xl font-bold tracking-[-0.02em]">
          Plano de mesas · {plan.eventName || 'Evento sin nombre'}
        </h2>
        <p className="mt-1 text-[10px] tracking-wider text-neutral-800">
          {plan.tables.length} mesas · {seated}/{seats} plazas ocupadas · {plan.pax} pax previstos · {tally} invitados
          anotados · {plan.fixtures.length} zonas · Dietas y alérgenos: {DIETARY_SUPPLEMENT_LABEL}
        </p>
      </header>

      <PlanDiagram plan={plan} shapeLabel={shapeLabel} />

      <section className="mt-6">
        <h2 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-black">
          Lista alfabética de mesas
        </h2>
        <TableIndex plan={plan} shapeLabel={shapeLabel} />
      </section>

      <KitchenDietaryTable plan={plan} />

      <UnseatedList plan={plan} />

      <footer className="mt-6 border-t border-neutral-400 pt-2 text-[10px] tracking-wider text-neutral-800">
        Productora EAR · plano organizativo, no cotiza · escala 1 m = 12 mm
      </footer>
    </div>
  );
}