'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * TABLE GLYPH — MESA ARQUITECTÓNICA CENITAL CON VAJILLA Y SILLERÍA ERGONÓMICA
 * ════════════════════════════════════════════════════════════════════════════
 * Renderizado cenital de plano arquitectónico de lujo (SVG interactivo):
 *   · Vajilla por comensal: bajoplato, servilleta plegada de lino orientada al
 *     centro de la mesa y 2 copas de cristal (agua + vino) con brillo sutil.
 *   · Mesas redondas: mantelería bordada, centro floral botánico y velas cálidas.
 *   · Mesas imperiales/rectangulares y presidenciales: camino floral longitudinal
 *     con centros florales detallados y velas cálidas.
 *   · Sillas cenitales ergonómicas (45 cm + 15 cm margen) rotadas mirando al
 *     centro de la mesa y diferenciadas por estilo (`chiavari`, `crossback`,
 *     `tiffany`, `medallion`, `rustic-bench`).
 *
 * Cero dependencias nuevas: SVG nativo + PointerEvents. Cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useId } from 'react';
import {
  DIETARY_INFO,
  ERGONOMIC_SEAT_CLEARANCE_M,
  ERGONOMIC_SEAT_WIDTH_M,
  GUEST_TAG_STYLE,
  TABLE_METRICS,
  clampSeats,
  computeSeatPositions,
  type ChairStyle,
  type DietaryTag,
  type SeatPoint,
  type SeatingGuest,
  type SeatingTable,
  type TableShape,
} from '@/lib/seating/seating-plan';

export interface TableGlyphProps {
  readonly table: SeatingTable;
  /** Píxeles por metro del tablero. */
  readonly metersToPx: number;
  readonly selected: boolean;
  /** Invitado sentado en cada índice de asiento (`null` = silla libre). */
  readonly occupants: readonly (SeatingGuest | null)[];
  readonly onSelect: (id: string) => void;
  readonly onSeatClick: (tableId: string, seatIndex: number) => void;
  /** Dietas especiales sentadas en esta mesa: cocina de un vistazo en el lienzo. */
  readonly dietary?: readonly DietaryTag[];
}

/** Color sobrio por dieta: un solo tono, sin degradado ni icono (UNSLOP §4). */
const DIETARY_HEX: Readonly<Record<DietaryTag, string>> = Object.freeze({
  celiaco: '#E8B34B',
  vegano: '#7FC28A',
  vegetariano: '#8FC27F',
  'sin-lactosa': '#C9A2D6',
  'alergia-marisco': '#7FB0D6',
  'alergia-frutos-secos': '#D69A7F',
  embarazada: '#9AB8C9',
  infantil: '#A8A29A',
  otro: '#8E8A80',
});

/** Redondeo determinista a 2 decimales para paridad SSR/Cliente en React 19 (cero drift 1-ULP). */
function r2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Radio de zona de silla en píxeles (referencia de viewBox). */
const SEAT_RADIUS_PX = 7;
/** Separación entre el borde de la mesa y el centro de su asiento. */
const SEAT_GAP_PX = 11;
/** Aire extra del viewBox para que ninguna silueta quede recortada. */
export const GLYPH_PAD_PX = SEAT_GAP_PX + SEAT_RADIUS_PX;

/**
 * Posición de cada asiento dentro del viewBox de la mesa (sin rotación).
 * Determinista y simétrico: admite estrictamente de 2 a 12 plazas en todas las
 * tipologías (`round`, `rectangular`, `presidential`), incluidos impares 5/7/9/11.
 */
export function seatPositions(
  shape: TableShape,
  seats: number,
  width: number,
  height: number,
): readonly SeatPoint[] {
  return computeSeatPositions(shape, seats, width, height, SEAT_GAP_PX);
}

interface SeatOrientation {
  /** Ángulo en grados para que la silla (respaldo en -y, frente en +y) mire a la mesa. */
  readonly rotDeg: number;
  /** Vector unitario desde la silla hacia el interior de la mesa. */
  readonly inX: number;
  readonly inY: number;
}

function computeSeatOrientation(
  shape: TableShape,
  seat: SeatPoint,
  boxW: number,
  boxH: number,
): SeatOrientation {
  if (shape === 'round') {
    const dx = seat.cx - boxW / 2;
    const dy = seat.cy - boxH / 2;
    const dist = Math.hypot(dx, dy) || 1;
    const radOut = Math.atan2(dy, dx);
    return {
      rotDeg: Math.round(((radOut * 180) / Math.PI + 90) * 10) / 10,
      inX: -dx / dist,
      inY: -dy / dist,
    };
  }
  if (seat.cy < 0) return { rotDeg: 0, inX: 0, inY: 1 };
  if (seat.cy > boxH) return { rotDeg: 180, inX: 0, inY: -1 };
  if (seat.cx < 0) return { rotDeg: 270, inX: 1, inY: 0 };
  return { rotDeg: 90, inX: -1, inY: 0 };
}

interface ChairArtworkProps {
  readonly style: ChairStyle;
  readonly chairW: number;
  readonly chairH: number;
  readonly occupiedHex: string | null;
  readonly selected: boolean;
}

/**
 * Silla cenital ergonómica (45 cm + 15 cm margen) en coordenadas locales:
 * respaldo hacia `-y` (exterior) y frente del cojín hacia `+y` (hacia la mesa).
 */
function ErgonomicChairArtwork({ style, chairW, chairH, occupiedHex, selected }: ChairArtworkProps) {
  const hw = chairW / 2;
  const hh = chairH / 2;
  const opacity = selected ? 1 : 0.92;

  if (style === 'rustic-bench') {
    const bw = chairW * 1.32;
    const bh = chairH * 0.68;
    const stroke = occupiedHex ?? '#c89a64';
    const fill = occupiedHex !== null ? `${occupiedHex}33` : '#47311d';
    return (
      <g opacity={opacity}>
        <rect
          x={-bw / 2}
          y={-bh / 2}
          width={bw}
          height={bh}
          rx={1.8}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.1}
        />
        <line
          x1={-bw / 2 + 1.5}
          y1={0}
          x2={bw / 2 - 1.5}
          y2={0}
          stroke={occupiedHex ?? '#a37544'}
          strokeWidth={0.65}
          strokeOpacity={0.75}
        />
        <line
          x1={-bw * 0.34}
          y1={-bh / 2}
          x2={-bw * 0.34}
          y2={bh / 2}
          stroke={occupiedHex ?? '#d6ab77'}
          strokeWidth={0.8}
        />
        <line
          x1={bw * 0.34}
          y1={-bh / 2}
          x2={bw * 0.34}
          y2={bh / 2}
          stroke={occupiedHex ?? '#d6ab77'}
          strokeWidth={0.8}
        />
      </g>
    );
  }

  if (style === 'medallion') {
    const stroke = occupiedHex ?? '#d6c7a9';
    const cushionFill = occupiedHex !== null ? `${occupiedHex}30` : '#2d2720';
    return (
      <g opacity={opacity}>
        {/* Respaldo ovalado curvo clásico */}
        <path
          d={`M ${-hw * 0.88} ${-hh * 0.35} Q 0 ${-hh * 1.28} ${hw * 0.88} ${-hh * 0.35}`}
          fill="none"
          stroke={occupiedHex ?? '#e4d5b7'}
          strokeWidth={2.1}
          strokeLinecap="round"
        />
        <path
          d={`M ${-hw * 0.62} ${-hh * 0.52} Q 0 ${-hh * 1.05} ${hw * 0.62} ${-hh * 0.52}`}
          fill="none"
          stroke="#ecb613"
          strokeWidth={0.7}
          strokeOpacity={0.75}
        />
        {/* Cojín ovalado acolchado */}
        <ellipse
          cx={0}
          cy={hh * 0.14}
          rx={hw * 0.84}
          ry={hh * 0.72}
          fill={cushionFill}
          stroke={stroke}
          strokeWidth={1.05}
        />
        <ellipse
          cx={0}
          cy={hh * 0.14}
          rx={hw * 0.56}
          ry={hh * 0.44}
          fill="none"
          stroke={stroke}
          strokeWidth={0.45}
          strokeOpacity={0.5}
        />
      </g>
    );
  }

  if (style === 'tiffany') {
    const stroke = occupiedHex ?? '#e2e8f0';
    const cushionFill = occupiedHex !== null ? `${occupiedHex}2b` : 'rgba(226,232,240,0.16)';
    return (
      <g opacity={opacity}>
        {/* Respaldo curvo translúcido de cristal */}
        <path
          d={`M ${-hw * 0.92} ${-hh * 0.42} Q 0 ${-hh * 1.22} ${hw * 0.92} ${-hh * 0.42}`}
          fill="none"
          stroke="rgba(241,245,249,0.72)"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <path
          d={`M ${-hw * 0.78} ${-hh * 0.52} Q 0 ${-hh * 1.08} ${hw * 0.78} ${-hh * 0.52}`}
          fill="none"
          stroke="#ffffff"
          strokeWidth={0.65}
          strokeOpacity={0.65}
        />
        {/* Asiento translúcido con bisel de cristal */}
        <rect
          x={-hw * 0.84}
          y={-hh * 0.55}
          width={chairW * 0.84}
          height={chairH * 1.15}
          rx={hw * 0.45}
          fill={cushionFill}
          stroke={stroke}
          strokeWidth={1.05}
        />
        <line
          x1={-hw * 0.48}
          y1={hh * 0.25}
          x2={hw * 0.48}
          y2={hh * 0.25}
          stroke="#ffffff"
          strokeWidth={0.55}
          strokeOpacity={0.45}
        />
      </g>
    );
  }

  if (style === 'crossback') {
    const woodStroke = occupiedHex ?? '#c89f6d';
    const cushionFill = occupiedHex !== null ? `${occupiedHex}30` : '#352417';
    return (
      <g opacity={opacity}>
        {/* Arco trasero de madera curvada */}
        <path
          d={`M ${-hw * 0.96} ${-hh * 0.25} Q 0 ${-hh * 1.26} ${hw * 0.96} ${-hh * 0.25}`}
          fill="none"
          stroke="#c89f6d"
          strokeWidth={2.3}
          strokeLinecap="round"
        />
        <path
          d={`M ${-hw * 0.8} ${-hh * 0.35} Q 0 ${-hh * 1.04} ${hw * 0.8} ${-hh * 0.35}`}
          fill="none"
          stroke="#7c5230"
          strokeWidth={0.75}
        />
        {/* Cojín acolchado de lino sobre bastidor de madera cálida */}
        <rect
          x={-hw * 0.84}
          y={-hh * 0.5}
          width={chairW * 0.84}
          height={chairH * 1.1}
          rx={3}
          fill={cushionFill}
          stroke={woodStroke}
          strokeWidth={1.05}
        />
        {/* Detalle sutil de cruceta trasera */}
        <line x1={-hw * 0.56} y1={-hh * 0.5} x2={-hw * 0.32} y2={-hh * 0.82} stroke="#c89f6d" strokeWidth={0.85} />
        <line x1={hw * 0.56} y1={-hh * 0.5} x2={hw * 0.32} y2={-hh * 0.82} stroke="#c89f6d" strokeWidth={0.85} />
      </g>
    );
  }

  // Estilo por defecto: Chiavari (respaldo curvo + barras/remates dorados + cojín acolchado)
  const chiavariStroke = occupiedHex ?? '#d4af37';
  const cushionFill = occupiedHex !== null ? `${occupiedHex}33` : '#262119';
  return (
    <g opacity={opacity}>
      {/* Respaldo curvo Chiavari dorado */}
      <path
        d={`M ${-hw * 0.9} ${-hh * 0.45} Q 0 ${-hh * 1.16} ${hw * 0.9} ${-hh * 0.45}`}
        fill="none"
        stroke="#ecb613"
        strokeWidth={2.0}
        strokeLinecap="round"
      />
      {/* Cojín acolchado visto desde arriba */}
      <rect
        x={-hw * 0.82}
        y={-hh * 0.48}
        width={chairW * 0.82}
        height={chairH * 1.08}
        rx={2.6}
        fill={cushionFill}
        stroke={chiavariStroke}
        strokeWidth={1.05}
      />
      <rect
        x={-hw * 0.6}
        y={-hh * 0.28}
        width={chairW * 0.6}
        height={chairH * 0.68}
        rx={1.5}
        fill="none"
        stroke="rgba(244,241,234,0.28)"
        strokeWidth={0.5}
      />
      {/* Barras/remates verticales dorados vistos desde arriba */}
      {[-0.78, -0.32, 0.32, 0.78].map((t) => (
        <circle
          key={t}
          cx={hw * t}
          cy={-hh * (Math.abs(t) > 0.5 ? 0.58 : 0.76)}
          r={1.05}
          fill="#f7cb45"
          stroke="#78560a"
          strokeWidth={0.35}
        />
      ))}
    </g>
  );
}

interface PlaceSettingProps {
  readonly x: number;
  readonly y: number;
  readonly rotDeg: number;
  readonly plateR: number;
}

/**
 * Montaje de puesto de comensal visto desde arriba:
 * bajoplato metálico + plato de porcelana + servilleta plegada de lino orientada
 * hacia el centro de la mesa + 2 copas de cristal (agua y vino).
 */
function LuxuryPlaceSetting({ x, y, rotDeg, plateR }: PlaceSettingProps) {
  const pr = r2(plateR);
  const napW = r2(Math.max(2.2, pr * 0.54));
  const napH = r2(Math.max(4.6, pr * 1.18));
  const waterR = r2(Math.max(1.2, pr * 0.26));
  const wineR = r2(Math.max(0.95, pr * 0.2));

  return (
    <g transform={`translate(${r2(x)} ${r2(y)}) rotate(${r2(rotDeg)})`} className="pointer-events-none">
      {/* Bajoplato dorado/champagne */}
      <circle
        cx={0}
        cy={0}
        r={pr}
        fill="rgba(244,241,234,0.08)"
        stroke="rgba(236,182,19,0.52)"
        strokeWidth={0.7}
      />
      {/* Plato llano interior */}
      <circle
        cx={0}
        cy={0}
        r={r2(pr * 0.72)}
        fill="rgba(244,241,234,0.16)"
        stroke="rgba(244,241,234,0.34)"
        strokeWidth={0.5}
      />
      {/* Servilleta plegada de lino orientada hacia el centro de la mesa (+y) */}
      <rect
        x={r2(-napW / 2)}
        y={r2(-napH / 2)}
        width={napW}
        height={napH}
        rx={0.65}
        fill="#ebe5d8"
        fillOpacity={0.76}
        stroke="rgba(236,182,19,0.45)"
        strokeWidth={0.4}
      />
      <line
        x1={r2(-napW / 2 + 0.4)}
        y1={r2(napH * 0.14)}
        x2={r2(napW / 2 - 0.4)}
        y2={r2(napH * 0.14)}
        stroke="rgba(161,134,76,0.65)"
        strokeWidth={0.4}
      />
      {/* Copa de agua (derecha superior del comensal: -x, +y) */}
      <circle
        cx={r2(-pr * 0.8)}
        cy={r2(pr * 0.84)}
        r={waterR}
        fill="rgba(210,235,250,0.20)"
        stroke="rgba(218,238,252,0.72)"
        strokeWidth={0.55}
      />
      <circle cx={r2(-pr * 0.8 - waterR * 0.25)} cy={r2(pr * 0.84 - waterR * 0.25)} r={0.4} fill="#ffffff" fillOpacity={0.78} />
      {/* Copa de vino (sutil junto a la de agua) */}
      <circle
        cx={r2(-pr * 1.24)}
        cy={r2(pr * 0.5)}
        r={wineR}
        fill="rgba(210,235,250,0.16)"
        stroke="rgba(218,238,252,0.62)"
        strokeWidth={0.5}
      />
      <circle cx={r2(-pr * 1.24 - wineR * 0.22)} cy={r2(pr * 0.5 - wineR * 0.22)} r={0.35} fill="#ffffff" fillOpacity={0.7} />
    </g>
  );
}

interface FloralClusterProps {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

function FloralCluster({ cx: rawCx, cy: rawCy, r: rawR }: FloralClusterProps) {
  const cx = r2(rawCx);
  const cy = r2(rawCy);
  const r = r2(rawR);
  return (
    <g className="pointer-events-none">
      {/* Hojas botánicas de eucalipto / olivo */}
      {[0, 60, 120, 180, 240, 300].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const lx = r2(cx + Math.cos(rad) * r * 0.72);
        const ly = r2(cy + Math.sin(rad) * r * 0.72);
        return (
          <ellipse
            key={deg}
            cx={lx}
            cy={ly}
            rx={r2(r * 0.44)}
            ry={r2(r * 0.24)}
            transform={`rotate(${deg} ${lx} ${ly})`}
            fill="#4f7a5b"
            fillOpacity={0.85}
          />
        );
      })}
      {/* Pétalos de flores en marfil y dorado cálido */}
      <circle cx={cx} cy={cy} r={r2(r * 0.62)} fill="#6b5134" fillOpacity={0.9} />
      <circle cx={r2(cx - r * 0.24)} cy={r2(cy - r * 0.16)} r={r2(r * 0.28)} fill="#f4f1ea" fillOpacity={0.92} />
      <circle cx={r2(cx + r * 0.26)} cy={r2(cy - r * 0.12)} r={r2(r * 0.26)} fill="#f4e2c2" fillOpacity={0.92} />
      <circle cx={cx} cy={r2(cy + r * 0.24)} r={r2(r * 0.28)} fill="#f4f1ea" fillOpacity={0.9} />
      <circle cx={cx} cy={cy} r={r2(r * 0.22)} fill="#ecb613" />
    </g>
  );
}

interface WarmCandleProps {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly glowFilterId: string;
}

function WarmCandle({ cx: rawCx, cy: rawCy, r: rawR, glowFilterId }: WarmCandleProps) {
  const cx = r2(rawCx);
  const cy = r2(rawCy);
  const r = r2(rawR);
  return (
    <g className="pointer-events-none">
      <circle cx={cx} cy={cy} r={r2(r * 2.8)} fill="#ecb613" fillOpacity={0.38} filter={`url(#${glowFilterId})`} />
      <circle cx={cx} cy={cy} r={r} fill="#f4efe3" stroke="rgba(236,182,19,0.65)" strokeWidth={0.45} />
      <circle cx={cx} cy={cy} r={r2(r * 0.48)} fill="#fef08a" />
    </g>
  );
}

export default function TableGlyph({
  table,
  metersToPx,
  selected,
  occupants,
  onSelect,
  onSeatClick,
  dietary = [],
}: TableGlyphProps) {
  const uid = useId().replace(/:/g, '');
  const shadowId = `table-shadow-${uid}`;
  const gradId = `table-grad-${uid}`;
  const linId = `table-lin-${uid}`;
  const candleGlowId = `table-candle-${uid}`;

  const metrics = TABLE_METRICS[table.shape];
  const boxW = Math.round(metrics.width * table.scale * metersToPx);
  const boxH = Math.round(metrics.height * table.scale * metersToPx);
  const viewW = boxW + GLYPH_PAD_PX * 2;
  const viewH = boxH + GLYPH_PAD_PX * 2;
  const clampedSeats = clampSeats(table.shape, table.seats);
  const seats = seatPositions(table.shape, clampedSeats, boxW, boxH);
  const chairStyle: ChairStyle = table.chairStyle ?? 'chiavari';

  // Dimensionamiento ergonómico real: 45 cm de silla + 15 cm de holgura lateral (0,60 m pitch).
  const ergonomicPitchRatio = ERGONOMIC_SEAT_WIDTH_M / (ERGONOMIC_SEAT_WIDTH_M + ERGONOMIC_SEAT_CLEARANCE_M);
  const chairW = Math.max(11.5, Math.min(17.5, Math.round(ERGONOMIC_SEAT_WIDTH_M * metersToPx * ergonomicPitchRatio * 10) / 10));
  const chairH = Math.round(chairW * 0.82 * 10) / 10;

  const plateInset =
    table.shape === 'round'
      ? Math.max(5.5, Math.min(12.5, Math.min(boxW, boxH) * 0.135))
      : Math.max(4.8, Math.min(9.5, boxH * 0.22));
  const plateR =
    table.shape === 'round'
      ? Math.max(3.1, Math.min(5.8, Math.min(boxW, boxH) * 0.068))
      : Math.max(2.8, Math.min(4.8, boxH * 0.12));

  const occupied = occupants.filter((guest) => guest !== null).length;
  const stroke = selected ? '#ecb613' : 'rgba(236,182,19,0.55)';
  const labelRoom = boxW / 9;
  const tableNumber = table.label.match(/\d+/)?.[0] ?? null;

  const runnerFloralRatios =
    table.shape === 'presidential' ? [0.16, 0.33, 0.5, 0.67, 0.84] : [0.24, 0.5, 0.76];
  const runnerCandleRatios =
    table.shape === 'presidential' ? [0.245, 0.415, 0.585, 0.755] : [0.37, 0.63];

  return (
    <svg
      viewBox={`${-GLYPH_PAD_PX} ${-GLYPH_PAD_PX} ${viewW} ${viewH}`}
      width={viewW}
      height={viewH}
      className="overflow-visible"
      role="group"
      data-chair-style={chairStyle}
      aria-label={`${table.label}: ${table.seats} plazas, giro ${table.rotation} grados, escala ${table.scale}`}
    >
      <g transform={`rotate(${table.rotation} ${boxW / 2} ${boxH / 2})`}>
        {/* Definiciones de material: sombra proyectada, caída de luz radial/lineal y brillo de velas */}
        <defs>
          <filter id={shadowId} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="#000000" floodOpacity="0.55" />
          </filter>
          <filter id={candleGlowId} x="-250%" y="-250%" width="600%" height="600%">
            <feGaussianBlur stdDeviation="2.2" />
          </filter>
          <radialGradient id={gradId} cx="50%" cy="40%" r="78%">
            <stop offset="0%" stopColor="#3d3627" />
            <stop offset="58%" stopColor="#2b261b" />
            <stop offset="100%" stopColor="#1b1710" />
          </radialGradient>
          <linearGradient id={linId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#353129" />
            <stop offset="100%" stopColor="#1c1913" />
          </linearGradient>
        </defs>

        {/* 1. Oclusión ambiental: sombra proyectada real del tablero */}
        {table.shape === 'round' ? (
          <ellipse
            cx={boxW / 2}
            cy={boxH / 2}
            rx={boxW / 2}
            ry={boxH / 2}
            fill="#000000"
            opacity={0.6}
            filter={`url(#${shadowId})`}
          />
        ) : (
          <rect
            x={0}
            y={0}
            width={boxW}
            height={boxH}
            rx={table.shape === 'presidential' ? 2 : 5}
            fill="#000000"
            opacity={0.6}
            filter={`url(#${shadowId})`}
          />
        )}

        {/* 2. Superficie principal con material (lino nupcial, no alambre) */}
        {table.shape === 'round' ? (
          <ellipse
            cx={boxW / 2}
            cy={boxH / 2}
            rx={boxW / 2}
            ry={boxH / 2}
            fill={`url(#${gradId})`}
            stroke={stroke}
            strokeWidth={1.5}
          />
        ) : (
          <rect
            x={0}
            y={0}
            width={boxW}
            height={boxH}
            rx={table.shape === 'presidential' ? 2 : 5}
            fill={`url(#${linId})`}
            stroke={stroke}
            strokeWidth={1.5}
          />
        )}

        {/* 3. Detalle de mantelería, camino floral longitudinal y velas cálidas */}
        {table.shape === 'round' ? (
          <>
            {/* Borde interior de mantelería bordada */}
            <ellipse
              cx={boxW / 2}
              cy={boxH / 2}
              rx={boxW * 0.44}
              ry={boxH * 0.44}
              fill="rgba(244,241,234,0.04)"
              stroke="rgba(236,182,19,0.32)"
              strokeWidth={0.7}
              strokeDasharray="2 2"
            />
            {/* Centro floral botánico detallado */}
            <FloralCluster cx={r2(boxW / 2)} cy={r2(boxH / 2)} r={r2(Math.max(4.5, Math.min(boxW, boxH) * 0.085))} />
            {/* 3 velas cálidas rodeando el centro floral */}
            {[0, 120, 240].map((deg) => {
              const rad = ((deg - 30) * Math.PI) / 180;
              const vr = r2(Math.max(7.5, Math.min(boxW, boxH) * 0.145));
              return (
                <WarmCandle
                  key={`rc-${deg}`}
                  cx={r2(boxW / 2 + Math.cos(rad) * vr)}
                  cy={r2(boxH / 2 + Math.sin(rad) * vr)}
                  r={1.6}
                  glowFilterId={candleGlowId}
                />
              );
            })}
          </>
        ) : (
          <>
            {/* Camino floral longitudinal (runner de lino a lo largo del eje principal) */}
            <rect
              x={boxW * 0.08}
              y={boxH * 0.35}
              width={boxW * 0.84}
              height={boxH * 0.3}
              rx={2}
              fill="rgba(244,241,234,0.06)"
              stroke="rgba(236,182,19,0.28)"
              strokeWidth={0.6}
            />
            {/* Guirnalda botánica continua a lo largo del camino */}
            <path
              d={`M ${boxW * 0.12} ${boxH / 2} Q ${boxW * 0.3} ${boxH * 0.42} ${boxW * 0.5} ${boxH / 2} T ${boxW * 0.88} ${boxH / 2}`}
              fill="none"
              stroke="#5b8a67"
              strokeWidth={1.1}
              strokeOpacity={0.7}
            />
            {/* Centros florales detallados distribuidos en el camino longitudinal */}
            {runnerFloralRatios.map((ratio) => (
              <FloralCluster
                key={`rf-${ratio}`}
                cx={r2(boxW * ratio)}
                cy={r2(boxH / 2)}
                r={r2(Math.max(3.2, Math.min(5.5, boxH * 0.125)))}
              />
            ))}
            {/* Velas cálidas intercaladas en el camino floral */}
            {runnerCandleRatios.map((ratio) => (
              <WarmCandle
                key={`rc-${ratio}`}
                cx={r2(boxW * ratio)}
                cy={r2(boxH / 2)}
                r={1.45}
                glowFilterId={candleGlowId}
              />
            ))}
          </>
        )}

        {/* 4. Puestos individuales de vajilla (bajoplato + servilleta de lino + 2 copas) */}
        {seats.map((seat, index) => {
          const orient = computeSeatOrientation(table.shape, seat, boxW, boxH);
          const placeX = Math.round((seat.cx + orient.inX * (SEAT_GAP_PX + plateInset)) * 10) / 10;
          const placeY = Math.round((seat.cy + orient.inY * (SEAT_GAP_PX + plateInset)) * 10) / 10;
          return (
            <LuxuryPlaceSetting
              key={`setting-${index}`}
              x={placeX}
              y={placeY}
              rotDeg={orient.rotDeg}
              plateR={plateR}
            />
          );
        })}

        {/* 5. Halo cálido de selección (encendido dorado, no borde frío) */}
        {selected ? (
          <>
            {table.shape === 'round' ? (
              <ellipse
                cx={boxW / 2}
                cy={boxH / 2}
                rx={boxW / 2 + 5}
                ry={boxH / 2 + 5}
                fill="none"
                stroke="#ecb613"
                strokeWidth={2}
                strokeOpacity={0.95}
              />
            ) : (
              <rect
                x={-5}
                y={-5}
                width={boxW + 10}
                height={boxH + 10}
                rx={table.shape === 'presidential' ? 6 : 9}
                fill="none"
                stroke="#ecb613"
                strokeWidth={2}
                strokeOpacity={0.95}
              />
            )}
            <ellipse
              cx={boxW / 2}
              cy={boxH / 2}
              rx={boxW / 2 + 12}
              ry={boxH / 2 + 12}
              fill="rgba(236,182,19,0.08)"
              stroke="none"
            />
          </>
        ) : null}

        {/* 6. Sillas cenitales ergonómicas (45 cm + 15 cm margen), rotadas mirando a la mesa */}
        {seats.map((seat, index) => {
          const guest = occupants[index] ?? null;
          const occupiedHex = guest === null ? null : GUEST_TAG_STYLE[guest.tag].hex;
          const orient = computeSeatOrientation(table.shape, seat, boxW, boxH);
          return (
            <g key={`seat-${index}`}>
              <g transform={`translate(${seat.cx} ${seat.cy}) rotate(${orient.rotDeg})`}>
                <ErgonomicChairArtwork
                  style={chairStyle}
                  chairW={chairW}
                  chairH={chairH}
                  occupiedHex={occupiedHex}
                  selected={selected}
                />
              </g>
              <text
                x={seat.cx}
                y={seat.cy + 2.1}
                textAnchor="middle"
                fontSize={6.2}
                fontWeight={700}
                fill={guest === null ? '#C9C4B8' : '#F4F1EA'}
                className="pointer-events-none tabular-nums"
              >
                {index + 1}
              </text>
              {selected ? (
                <circle
                  cx={seat.cx}
                  cy={seat.cy}
                  r={SEAT_RADIUS_PX + 4}
                  fill="transparent"
                  className="cursor-pointer"
                  onPointerDown={(event) => {
                    // Se corta la propagación para que apuntar a una silla no
                    // inicie un arrastre de la mesa entera.
                    event.stopPropagation();
                    onSeatClick(table.id, index);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSeatClick(table.id, index);
                    }
                  }}
                  aria-label={
                    guest === null
                      ? `Asiento ${index + 1} de ${table.label}: libre`
                      : `Asiento ${index + 1} de ${table.label}: ${guest.name}`
                  }
                />
              ) : null}
            </g>
          );
        })}

        {/* Superficie de arrastre: cubre la mesa, por debajo de las sillas interactivas. */}
        <rect
          x={0}
          y={0}
          width={boxW}
          height={boxH}
          fill="transparent"
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={() => onSelect(table.id)}
          role="presentation"
        />
      </g>

      {/* Etiqueta FUERA del grupo rotado: nunca se ladea, siempre legible. */}
      <text
        x={boxW / 2}
        y={boxH / 2 - 2}
        textAnchor="middle"
        className="pointer-events-none"
        fontSize={Math.max(9, Math.min(13, labelRoom))}
        fontWeight={800}
        fill="#F4F1EA"
      >
        {tableNumber !== null ? `Mesa ${tableNumber}` : table.label.length > 14 ? `${table.label.slice(0, 13)}…` : table.label}
      </text>
      {/* Aforo estricto y ocupación real: la cifra que usa la brigada de sala. */}
      <text
        x={boxW / 2}
        y={boxH / 2 + 10}
        textAnchor="middle"
        className="pointer-events-none tabular-nums"
        fontSize={Math.max(7, Math.min(9, labelRoom))}
        fill="#ecb613"
      >
        {clampedSeats} pax, {occupied} sentados
      </text>

      {/* Badges de cocina: dietas especiales de esta mesa, en columna a la izquierda. */}
      {dietary.length > 0
        ? dietary.slice(0, 4).map((tag, index) => (
            <g key={`diet-${tag}`} className="pointer-events-none">
              <rect
                x={2}
                y={2 + index * 12}
                width={14}
                height={11}
                rx={2}
                fill={DIETARY_HEX[tag]}
                fillOpacity={0.16}
                stroke={DIETARY_HEX[tag]}
                strokeWidth={0.75}
              />
              <text
                x={9}
                y={10.5 + index * 12}
                textAnchor="middle"
                fontSize={7}
                fontWeight={700}
                fill={DIETARY_HEX[tag]}
              >
                {DIETARY_INFO[tag].badge}
              </text>
            </g>
          ))
        : null}
    </svg>
  );
}