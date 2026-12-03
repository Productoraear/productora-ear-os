'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * FIXTURE GLYPH — 66 GLIFOS CAD VECTORIALES (7 BIBLIOTECAS + 6 CAPAS)
 * ════════════════════════════════════════════════════════════════════════════
 * Vista cenital arquitectónica determinista para cada uno de los 66 `FixtureKind`.
 * Despacho por diccionario `Record<FixtureKind, Renderer>` (CC = 1, exhaustivo).
 * Sin emojis (INV-21). Muestra candado vectorial si `fixture.locked === true`.
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useId } from 'react';
import {
  FIXTURE_SPEC,
  resolveElementLayer,
  resolveFixtureHeightCm,
  type FixtureKind,
  type SeatingFixture,
} from '@/lib/seating/seating-plan';

export interface FixtureGlyphProps {
  readonly fixture: SeatingFixture;
  readonly metersToPx: number;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}

/** Acento plano por elemento (UNSLOP §4 · paleta OLED S-Class). */
export const FIXTURE_ACCENT: Readonly<Record<FixtureKind, string>> = Object.freeze({
  dancefloor: '#00E5FF',
  cakeTable: '#f4a1c0',
  bar: '#ecb613',
  stage: '#8b8bf5',
  'tent-3x3': '#d4b46a',
  'tent-6x6': '#d4b46a',
  'chillout-sofa': '#d6c7a9',
  'aisle-carpet': '#e87996',
  centerpiece: '#57d99a',
  'string-lights': '#facc15',
  'bedouin-10x15': '#d4b46a',
  'bedouin-15x20': '#d4b46a',
  'tent-gable': '#cbb078',
  pergola: '#ecb613',
  wall: '#a1a1aa',
  'pillar-round': '#cbd5e1',
  'pillar-square': '#cbd5e1',
  'door-swing': '#38bdf8',
  stairs: '#a1a1aa',
  'stage-modular': '#8b8bf5',
  'u-table': '#ecb613',
  'oval-presidential': '#ecb613',
  'cocktail-table': '#ecb613',
  'bar-curved': '#ecb613',
  'mobile-bar': '#ecb613',
  'chair-chiavari': '#e8c97a',
  'chair-crossback': '#c89f6d',
  'chair-tiffany': '#e2e8f0',
  'chair-medallion': '#d6c7a9',
  'bench-rustic': '#b5895a',
  'arch-circle': '#f4a1c0',
  'arch-hexagonal': '#f4a1c0',
  'arch-canopy': '#f4a1c0',
  'arch-floral': '#f4a1c0',
  'aisle-white': '#f4f1ea',
  'aisle-jute': '#c8a675',
  'aisle-persian': '#e87996',
  pedestal: '#e4d5b7',
  lectern: '#e4d5b7',
  'centerpiece-low': '#57d99a',
  'candelabra-tall': '#ecb613',
  photocall: '#00E5FF',
  'photobooth-360': '#00E5FF',
  'cake-table': '#f4a1c0',
  'candy-bar': '#f4a1c0',
  'jamon-corner': '#e07a5f',
  'cheese-buffet': '#f2cc8f',
  'glitter-bar': '#c084fc',
  'guestbook-table': '#e8c97a',
  'string-lights-zigzag': '#facc15',
  'led-uplight': '#38bdf8',
  'lighting-truss': '#38bdf8',
  'hanging-lamps': '#facc15',
  'wood-light-post': '#eab308',
  'stage-dj': '#8b8bf5',
  'sofa-chester': '#c9a679',
  'sofa-pallet': '#b89468',
  'coffee-table': '#d6c7a9',
  'olive-tree': '#57d99a',
  'hedge-planter': '#4ade80',
  'tent-transparent': '#bae6fd',
  'entry-portico': '#e4d5b7',
  'masonry-wall': '#b4aca0',
  'stone-column': '#d6cfc2',
  'moving-head': '#ecb613',
  'esparto-pouf': '#d9a962',
});

interface ArtContext {
  readonly w: number;
  readonly h: number;
  readonly accent: string;
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly patternId: string;
  readonly idPrefix: string;
}

type FixtureArtRenderer = (ctx: ArtContext) => React.ReactNode;

/** Redondeo determinista a 2 decimales para paridad SSR/Cliente en React 19. */
function r2(value: number): number {
  return Math.round(value * 100) / 100;
}

function renderDancefloor({ w, h, stroke, strokeWidth, patternId }: ArtContext): React.ReactNode {
  return <rect x={0} y={0} width={w} height={h} rx={3} fill={`url(#${patternId})`} stroke={stroke} strokeWidth={strokeWidth} />;
}

function renderCakeTable({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.max(4, Math.min(w, h) * 0.34);
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={4} fill="rgba(244,161,192,0.12)" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray="4 3" />
      <circle cx={cx} cy={cy} r={r} fill="rgba(244,161,192,0.22)" stroke={accent} strokeWidth={1.1} />
      <circle cx={cx} cy={cy} r={r * 0.6} fill="rgba(244,161,192,0.28)" stroke={accent} strokeWidth={0.9} />
      <circle cx={cx} cy={cy} r={r * 0.26} fill={accent} />
    </>
  );
}

function renderBar({ w, h, accent, stroke, strokeWidth, patternId }: ArtContext): React.ReactNode {
  const r = Math.max(2, Math.min(w, h) * 0.1);
  return (
    <>
      <rect x={0} y={0} width={w} height={h * 0.72} rx={3} fill={`url(#${patternId})`} stroke={stroke} strokeWidth={strokeWidth} />
      <line x1={3} y1={h * 0.26} x2={w - 3} y2={h * 0.26} stroke={accent} strokeWidth={0.8} strokeOpacity={0.7} />
      {[0.2, 0.4, 0.6, 0.8].map((t) => (
        <circle key={t} cx={w * t} cy={h * 0.88} r={r} fill="rgba(236,182,19,0.2)" stroke={accent} strokeWidth={0.9} />
      ))}
    </>
  );
}

function renderMobileBar({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const r = Math.max(2, Math.min(w, h) * 0.1);
  return (
    <>
      <rect x={2} y={2} width={w - 4} height={h * 0.68} rx={4} fill="rgba(236,182,19,0.14)" stroke={stroke} strokeWidth={strokeWidth} />
      <rect x={6} y={5} width={Math.max(4, w - 12)} height={h * 0.24} rx={1.5} fill="rgba(236,182,19,0.25)" stroke={accent} strokeWidth={0.8} />
      {[0.25, 0.5, 0.75].map((t) => (
        <circle key={t} cx={w * t} cy={h * 0.86} r={r} fill="none" stroke={accent} strokeWidth={0.9} />
      ))}
    </>
  );
}

function renderBarCurved({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  return (
    <>
      <path
        d={`M ${w * 0.08} ${h * 0.76} Q ${w * 0.5} ${h * 0.04} ${w * 0.92} ${h * 0.76} L ${w * 0.8} ${h * 0.92} Q ${w * 0.5} ${h * 0.36} ${w * 0.2} ${h * 0.92} Z`}
        fill="rgba(236,182,19,0.16)"
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      {[0.22, 0.4, 0.6, 0.78].map((t) => (
        <circle key={t} cx={w * t} cy={h * 0.2 + Math.abs(t - 0.5) * h * 0.65} r={Math.max(2, h * 0.08)} fill="none" stroke={accent} strokeWidth={0.9} />
      ))}
    </>
  );
}

function renderStage({ w, h, accent, stroke, strokeWidth, patternId }: ArtContext): React.ReactNode {
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={3} fill={`url(#${patternId})`} stroke={stroke} strokeWidth={strokeWidth} />
      <rect x={w * 0.36} y={h - 5} width={w * 0.28} height={5} fill="rgba(139,139,245,0.35)" stroke={accent} strokeWidth={0.8} />
    </>
  );
}

function renderStageModular({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={2} fill="rgba(139,139,245,0.10)" stroke={stroke} strokeWidth={strokeWidth} />
      <line x1={w / 2} y1={0} x2={w / 2} y2={h} stroke={accent} strokeWidth={0.8} strokeOpacity={0.6} />
      <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={accent} strokeWidth={0.8} strokeOpacity={0.6} />
      <rect x={w * 0.38} y={h - 6} width={w * 0.24} height={6} fill="rgba(139,139,245,0.3)" stroke={accent} strokeWidth={0.8} />
    </>
  );
}

function renderStageDj({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const dw = w * 0.44;
  const dh = h * 0.3;
  const dx = (w - dw) / 2;
  const dy = h * 0.24;
  const pr = Math.max(2.5, Math.min(dw * 0.16, dh * 0.34));
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={4} fill="rgba(139,139,245,0.12)" stroke={stroke} strokeWidth={strokeWidth} />
      <rect x={dx} y={dy} width={dw} height={dh} rx={2} fill="rgba(139,139,245,0.26)" stroke={accent} strokeWidth={1.1} />
      <circle cx={dx + dw * 0.3} cy={dy + dh / 2} r={pr} fill="none" stroke="#ffffff" strokeWidth={0.9} />
      <circle cx={dx + dw * 0.7} cy={dy + dh / 2} r={pr} fill="none" stroke="#ffffff" strokeWidth={0.9} />
      <polygon points={`${w * 0.08},${h * 0.76} ${w * 0.2},${h * 0.64} ${w * 0.2},${h * 0.88}`} fill="rgba(139,139,245,0.4)" stroke={accent} strokeWidth={0.9} />
      <polygon points={`${w * 0.92},${h * 0.76} ${w * 0.8},${h * 0.64} ${w * 0.8},${h * 0.88}`} fill="rgba(139,139,245,0.4)" stroke={accent} strokeWidth={0.9} />
    </>
  );
}

function renderBedouin(poles: number): FixtureArtRenderer {
  return ({ w, h, accent, stroke, strokeWidth }: ArtContext) => (
    <>
      <path
        d={`M ${w * 0.04} ${h * 0.04} Q ${w * 0.5} ${h * 0.1} ${w * 0.96} ${h * 0.04} Q ${w * 0.9} ${h * 0.5} ${w * 0.96} ${h * 0.96} Q ${w * 0.5} ${h * 0.9} ${w * 0.04} ${h * 0.96} Q ${w * 0.1} ${h * 0.5} ${w * 0.04} ${h * 0.04} Z`}
        fill="rgba(212,180,106,0.08)"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray="6 3"
      />
      {Array.from({ length: poles }, (_u, idx) => {
        const py = ((idx + 1) / (poles + 1)) * h;
        return (
          <g key={idx}>
            <line x1={w * 0.12} y1={py} x2={w * 0.88} y2={py} stroke={accent} strokeWidth={0.7} strokeOpacity={0.45} />
            <circle cx={w * 0.35} cy={py} r={2.5} fill={accent} />
            <circle cx={w * 0.65} cy={py} r={2.5} fill={accent} />
          </g>
        );
      })}
    </>
  );
}

function renderTentGable({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  return (
    <>
      {/* Sombra proyectada del volumen */}
      <rect x={1.5} y={2} width={w} height={h} rx={2} fill="rgba(0,0,0,0.42)" filter={`url(#${idPrefix}-shadow)`} />
      {/* Tejido elástico tensado translúcido a dos aguas */}
      <rect x={0} y={0} width={w} height={h} rx={2} fill="rgba(203,176,120,0.16)" stroke={stroke} strokeWidth={strokeWidth} />
      {/* Luz interior filtrando por la lona */}
      <rect x={0} y={0} width={w} height={h} rx={2} fill={`url(#${idPrefix}-tent-glow)`} />
      <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={accent} strokeWidth={1.4} />
      {[0.2, 0.4, 0.6, 0.8].map((t) => (
        <line key={t} x1={w * t} y1={0} x2={w * t} y2={h} stroke={accent} strokeWidth={0.75} strokeOpacity={0.5} />
      ))}
      {/* Vientos de amarre perimetrales */}
      {[
        [0, 0],
        [w, 0],
        [0, h],
        [w, h],
      ].map(([px, py]) => (
        <line
          key={`${px}-${py}`}
          x1={px}
          y1={py}
          x2={px + (px === 0 ? -3 : 3)}
          y2={py + (py === 0 ? -3 : 3)}
          stroke="#ffffff"
          strokeWidth={0.7}
          strokeOpacity={0.45}
        />
      ))}
    </>
  );
}

function renderTent(detailed: boolean): FixtureArtRenderer {
  return ({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext) => (
    <>
      {/* Sombra proyectada del volumen */}
      <rect x={1.5} y={2} width={w} height={h} rx={2} fill="rgba(0,0,0,0.42)" filter={`url(#${idPrefix}-shadow)`} />
      {/* Tejido elástico tensado translúcido (opacidad 0.85: la lona deja pasar la luz) */}
      <rect x={0} y={0} width={w} height={h} rx={2} fill="rgba(212,180,106,0.15)" stroke={stroke} strokeWidth={strokeWidth} />
      {/* Luz cálida interior filtrando por la lona */}
      <rect x={0} y={0} width={w} height={h} rx={2} fill={`url(#${idPrefix}-tent-glow)`} />
      <line x1={0} y1={0} x2={w} y2={h} stroke={accent} strokeWidth={1} strokeOpacity={0.7} />
      <line x1={w} y1={0} x2={0} y2={h} stroke={accent} strokeWidth={1} strokeOpacity={0.7} />
      {detailed ? (
        <>
          <line x1={w / 2} y1={0} x2={w / 2} y2={h} stroke={accent} strokeWidth={0.75} strokeDasharray="3 3" strokeOpacity={0.6} />
          <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={accent} strokeWidth={0.75} strokeDasharray="3 3" strokeOpacity={0.6} />
        </>
      ) : null}
      <circle cx={w / 2} cy={h / 2} r={Math.max(2.5, Math.min(w, h) * 0.05)} fill={accent} />
      {/* Vientos de amarre perimetrales */}
      {[
        [0, 0],
        [w, 0],
        [0, h],
        [w, h],
      ].map(([px, py]) => (
        <line
          key={`${px}-${py}`}
          x1={px}
          y1={py}
          x2={px + (px === 0 ? -3 : 3)}
          y2={py + (py === 0 ? -3 : 3)}
          stroke="#ffffff"
          strokeWidth={0.7}
          strokeOpacity={0.45}
        />
      ))}
    </>
  );
}

function renderPergola({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const post = Math.max(3, Math.min(w, h) * 0.07);
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={2} fill="rgba(236,182,19,0.05)" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray="6 3" />
      {[1, 2, 3, 4, 5].map((i) => (
        <line key={i} x1={2} y1={(i / 6) * h} x2={w - 2} y2={(i / 6) * h} stroke={accent} strokeWidth={1} strokeOpacity={0.55} />
      ))}
      <rect x={0} y={0} width={post} height={post} fill={accent} />
      <rect x={w - post} y={0} width={post} height={post} fill={accent} />
      <rect x={0} y={h - post} width={post} height={post} fill={accent} />
      <rect x={w - post} y={h - post} width={post} height={post} fill={accent} />
    </>
  );
}

function renderWall({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  return (
    <>
      <rect x={0} y={0} width={w} height={h} fill="rgba(161,161,170,0.32)" stroke={stroke} strokeWidth={strokeWidth} />
      <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={accent} strokeWidth={0.8} strokeDasharray="4 3" />
    </>
  );
}

function renderPillarRound({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.42;
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill="rgba(203,213,225,0.28)" stroke={stroke} strokeWidth={strokeWidth} />
      <line x1={cx - r * 0.6} y1={cy} x2={cx + r * 0.6} y2={cy} stroke={accent} strokeWidth={0.9} />
      <line x1={cx} y1={cy - r * 0.6} x2={cx} y2={cy + r * 0.6} stroke={accent} strokeWidth={0.9} />
    </>
  );
}

function renderPillarSquare({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const pad = Math.min(w, h) * 0.1;
  return (
    <>
      <rect x={pad} y={pad} width={w - pad * 2} height={h - pad * 2} fill="rgba(203,213,225,0.28)" stroke={stroke} strokeWidth={strokeWidth} />
      <line x1={pad} y1={pad} x2={w - pad} y2={h - pad} stroke={accent} strokeWidth={0.9} />
      <line x1={w - pad} y1={pad} x2={pad} y2={h - pad} stroke={accent} strokeWidth={0.9} />
    </>
  );
}

function renderDoorSwing({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const r = Math.min(w, h) * 0.84;
  return (
    <>
      <line x1={w * 0.08} y1={h * 0.92} x2={w * 0.08} y2={h * 0.92 - r} stroke={stroke} strokeWidth={strokeWidth * 1.3} />
      <path d={`M ${w * 0.08} ${h * 0.92 - r} A ${r} ${r} 0 0 1 ${w * 0.08 + r} ${h * 0.92}`} fill="rgba(56,189,248,0.08)" stroke={accent} strokeWidth={1.1} strokeDasharray="3 2" />
      <line x1={w * 0.08} y1={h * 0.92} x2={w * 0.08 + r} y2={h * 0.92} stroke={accent} strokeWidth={0.8} strokeOpacity={0.5} />
    </>
  );
}

function renderStairs({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={1.5} fill="rgba(161,161,170,0.12)" stroke={stroke} strokeWidth={strokeWidth} />
      {[1, 2, 3, 4, 5].map((i) => (
        <line key={i} x1={(i / 6) * w} y1={0} x2={(i / 6) * w} y2={h} stroke={accent} strokeWidth={0.9} />
      ))}
      <line x1={w * 0.14} y1={h / 2} x2={w * 0.86} y2={h / 2} stroke="#ffffff" strokeWidth={1} />
      <polyline points={`${w * 0.76},${h * 0.36} ${w * 0.86},${h / 2} ${w * 0.76},${h * 0.64}`} fill="none" stroke="#ffffff" strokeWidth={1} />
    </>
  );
}

function renderUTable({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const armW = w * 0.22;
  const topH = h * 0.24;
  return (
    <>
      <path
        d={`M 0 0 H ${w} V ${h} H ${w - armW} V ${topH} H ${armW} V ${h} H 0 Z`}
        fill="rgba(236,182,19,0.15)"
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      {[0.2, 0.4, 0.6, 0.8].map((t) => (
        <circle key={t} cx={w * t} cy={-3} r={2.2} fill="none" stroke={accent} strokeWidth={0.8} />
      ))}
    </>
  );
}

function renderOvalPresidential({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const ry = h / 2;
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={ry} ry={ry} fill="rgba(236,182,19,0.15)" stroke={stroke} strokeWidth={strokeWidth} />
      {[0.18, 0.34, 0.5, 0.66, 0.82].map((t) => (
        <circle key={t} cx={w * t} cy={-3} r={2.2} fill="rgba(236,182,19,0.3)" stroke={accent} strokeWidth={0.8} />
      ))}
    </>
  );
}

function renderCocktailTable({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.36;
  const gR = Math.max(1.8, r * 0.18);
  const off = r * 1.18;
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill="rgba(236,182,19,0.16)" stroke={stroke} strokeWidth={strokeWidth} />
      <circle cx={cx} cy={cy} r={r * 0.36} fill="none" stroke={accent} strokeWidth={0.9} strokeDasharray="2 2" />
      <circle cx={cx} cy={cy - off} r={gR} fill="none" stroke={accent} strokeWidth={0.9} />
      <circle cx={cx + off} cy={cy} r={gR} fill="none" stroke={accent} strokeWidth={0.9} />
      <circle cx={cx} cy={cy + off} r={gR} fill="none" stroke={accent} strokeWidth={0.9} />
      <circle cx={cx - off} cy={cy} r={gR} fill="none" stroke={accent} strokeWidth={0.9} />
    </>
  );
}

function renderChair(variant: 'chiavari' | 'crossback' | 'tiffany' | 'medallion'): FixtureArtRenderer {
  return ({ w, h, accent, stroke, strokeWidth }: ArtContext) => {
    const pad = Math.min(w, h) * 0.14;
    const sw = w - pad * 2;
    const sh = h - pad * 2;
    if (variant === 'medallion') {
      return (
        <>
          <circle cx={w / 2} cy={h * 0.56} r={Math.min(sw, sh) * 0.42} fill="rgba(214,199,169,0.2)" stroke={stroke} strokeWidth={strokeWidth} />
          <path d={`M ${pad} ${h * 0.24} Q ${w / 2} ${h * 0.04} ${w - pad} ${h * 0.24}`} fill="none" stroke={accent} strokeWidth={strokeWidth * 1.3} />
        </>
      );
    }
    return (
      <>
        <rect x={pad} y={pad + sh * 0.14} width={sw} height={sh * 0.86} rx={variant === 'tiffany' ? sw * 0.35 : 3} fill="rgba(232,201,122,0.15)" stroke={stroke} strokeWidth={strokeWidth} />
        <rect x={pad} y={pad} width={sw} height={sh * 0.22} rx={1.5} fill={accent} fillOpacity={0.55} />
        {variant === 'crossback' ? (
          <>
            <line x1={pad} y1={pad + sh * 0.22} x2={w - pad} y2={h - pad} stroke={accent} strokeWidth={0.8} strokeOpacity={0.65} />
            <line x1={w - pad} y1={pad + sh * 0.22} x2={pad} y2={h - pad} stroke={accent} strokeWidth={0.8} strokeOpacity={0.65} />
          </>
        ) : null}
      </>
    );
  };
}

function renderBenchRustic({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  return (
    <>
      <rect x={0} y={h * 0.15} width={w} height={h * 0.7} rx={2} fill="rgba(181,137,90,0.22)" stroke={stroke} strokeWidth={strokeWidth} />
      <line x1={2} y1={h * 0.5} x2={w - 2} y2={h * 0.5} stroke={accent} strokeWidth={0.85} />
      <line x1={w * 0.16} y1={h * 0.15} x2={w * 0.16} y2={h * 0.85} stroke={accent} strokeWidth={1.1} />
      <line x1={w * 0.84} y1={h * 0.15} x2={w * 0.84} y2={h * 0.85} stroke={accent} strokeWidth={1.1} />
    </>
  );
}

function renderArchCircle({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const cy = h * 0.56;
  const r = Math.max(4, Math.min(w * 0.36, h * 0.48));
  return (
    <>
      <rect x={w * 0.08} y={h * 0.62} width={w * 0.14} height={h * 0.28} rx={2} fill="rgba(244,161,192,0.3)" stroke={stroke} strokeWidth={strokeWidth * 0.8} />
      <rect x={w * 0.78} y={h * 0.62} width={w * 0.14} height={h * 0.28} rx={2} fill="rgba(244,161,192,0.3)" stroke={stroke} strokeWidth={strokeWidth * 0.8} />
      <path d={`M ${w * 0.15} ${cy + r * 0.4} A ${w * 0.35} ${h * 0.52} 0 0 1 ${w * 0.85} ${cy + r * 0.4}`} fill="none" stroke={stroke} strokeWidth={strokeWidth * 1.4} />
      <circle cx={w * 0.5} cy={h * 0.2} r={Math.max(3, h * 0.12)} fill={accent} fillOpacity={0.85} />
    </>
  );
}

function renderArchHexagonal({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  return (
    <>
      <polyline
        points={`${w * 0.12},${h * 0.86} ${w * 0.24},${h * 0.26} ${w * 0.5},${h * 0.12} ${w * 0.76},${h * 0.26} ${w * 0.88},${h * 0.86}`}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth * 1.3}
      />
      <circle cx={w * 0.24} cy={h * 0.26} r={Math.max(2.5, h * 0.11)} fill={accent} />
      <circle cx={w * 0.76} cy={h * 0.26} r={Math.max(2.5, h * 0.11)} fill={accent} />
    </>
  );
}

function renderArchCanopy({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const p = Math.max(3, Math.min(w, h) * 0.1);
  return (
    <>
      <rect x={2} y={2} width={w - 4} height={h - 4} fill="rgba(244,161,192,0.08)" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray="4 3" />
      <line x1={2} y1={2} x2={w - 2} y2={h - 2} stroke={accent} strokeWidth={0.8} strokeOpacity={0.55} />
      <line x1={w - 2} y1={2} x2={2} y2={h - 2} stroke={accent} strokeWidth={0.8} strokeOpacity={0.55} />
      <circle cx={4} cy={4} r={p * 0.6} fill={accent} />
      <circle cx={w - 4} cy={4} r={p * 0.6} fill={accent} />
      <circle cx={4} cy={h - 4} r={p * 0.6} fill={accent} />
      <circle cx={w - 4} cy={h - 4} r={p * 0.6} fill={accent} />
    </>
  );
}

function renderArchFloral({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const pw = Math.max(4, w * 0.12);
  return (
    <>
      <rect x={w * 0.06} y={h * 0.24} width={pw} height={h * 0.62} rx={2} fill="rgba(244,161,192,0.24)" stroke={stroke} strokeWidth={strokeWidth * 0.9} />
      <rect x={w * 0.94 - pw} y={h * 0.24} width={pw} height={h * 0.62} rx={2} fill="rgba(244,161,192,0.24)" stroke={stroke} strokeWidth={strokeWidth * 0.9} />
      <rect x={w * 0.06} y={h * 0.16} width={w * 0.88} height={h * 0.22} rx={3} fill="rgba(244,161,192,0.18)" stroke={stroke} strokeWidth={strokeWidth} />
      {[0.2, 0.35, 0.5, 0.65, 0.8].map((t) => (
        <circle key={t} cx={w * t} cy={h * 0.27} r={Math.max(2.2, h * 0.09)} fill={accent} fillOpacity={0.75} />
      ))}
    </>
  );
}

function renderAisle(style: 'white' | 'jute' | 'persian'): FixtureArtRenderer {
  const fillMap = {
    white: 'rgba(244,241,234,0.16)',
    jute: 'rgba(200,166,117,0.18)',
    persian: 'rgba(232,121,150,0.18)',
  };
  return ({ w, h, accent, stroke, strokeWidth }: ArtContext) => {
    const inset = Math.max(3, Math.min(w, h) * 0.12);
    return (
      <>
        <rect x={0} y={0} width={w} height={h} rx={2} fill={fillMap[style]} stroke={stroke} strokeWidth={strokeWidth} />
        <rect x={inset} y={inset} width={Math.max(2, w - inset * 2)} height={Math.max(2, h - inset * 2)} fill="none" stroke={style === 'white' ? '#ecb613' : accent} strokeWidth={0.9} strokeDasharray={style === 'jute' ? '2 2' : '4 3'} />
        {style === 'persian' ? (
          <polygon points={`${w / 2},${h * 0.36} ${w * 0.72},${h * 0.5} ${w / 2},${h * 0.64} ${w * 0.28},${h * 0.5}`} fill="rgba(236,182,19,0.22)" stroke="#ecb613" strokeWidth={0.9} />
        ) : (
          <line x1={w / 2} y1={inset} x2={w / 2} y2={h - inset} stroke={accent} strokeWidth={0.7} strokeOpacity={0.5} />
        )}
      </>
    );
  };
}

function renderPedestal({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const pad = Math.min(w, h) * 0.14;
  return (
    <>
      <rect x={pad} y={pad} width={w - pad * 2} height={h - pad * 2} rx={2} fill="rgba(228,213,183,0.16)" stroke={stroke} strokeWidth={strokeWidth} />
      <circle cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.22} fill="rgba(244,161,192,0.35)" stroke={accent} strokeWidth={0.9} />
    </>
  );
}

function renderCenterpiece({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.max(4, Math.min(w, h) * 0.4);
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill="rgba(87,217,154,0.16)" stroke={stroke} strokeWidth={strokeWidth} />
      {[0, 60, 120, 180, 240, 300].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return <circle key={deg} cx={r2(cx + Math.cos(rad) * r * 0.5)} cy={r2(cy + Math.sin(rad) * r * 0.5)} r={r2(r * 0.24)} fill="rgba(87,217,154,0.28)" stroke={accent} strokeWidth={0.8} />;
      })}
      <circle cx={cx} cy={cy} r={r * 0.22} fill="#ecb613" />
    </>
  );
}

function renderCandelabra({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.max(4, Math.min(w, h) * 0.38);
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill="rgba(236,182,19,0.10)" stroke={stroke} strokeWidth={strokeWidth} />
      <line x1={cx - r * 0.72} y1={cy} x2={cx + r * 0.72} y2={cy} stroke={accent} strokeWidth={1} />
      <line x1={cx} y1={cy - r * 0.72} x2={cx} y2={cy + r * 0.72} stroke={accent} strokeWidth={1} />
      {[
        [cx, cy],
        [cx - r * 0.72, cy],
        [cx + r * 0.72, cy],
        [cx, cy - r * 0.72],
        [cx, cy + r * 0.72],
      ].map(([px, py], idx) => (
        <circle key={idx} cx={px} cy={py} r={Math.max(1.8, r * 0.16)} fill="#fef08a" stroke={accent} strokeWidth={0.7} />
      ))}
    </>
  );
}

function renderLectern({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  return (
    <>
      <rect x={w * 0.2} y={h * 0.14} width={w * 0.6} height={h * 0.72} rx={3} fill="rgba(228,213,183,0.16)" stroke={stroke} strokeWidth={strokeWidth} />
      <polygon points={`${w * 0.14},${h * 0.22} ${w * 0.86},${h * 0.22} ${w * 0.76},${h * 0.64} ${w * 0.24},${h * 0.64}`} fill="rgba(228,213,183,0.28)" stroke={accent} strokeWidth={1} />
      <line x1={w * 0.5} y1={h * 0.26} x2={w * 0.5} y2={h * 0.08} stroke="#ffffff" strokeWidth={1.1} />
    </>
  );
}

function renderPhotocall({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  return (
    <>
      <rect x={0} y={h * 0.12} width={w} height={h * 0.34} rx={2} fill="rgba(0,229,255,0.20)" stroke={stroke} strokeWidth={strokeWidth} />
      <rect x={w * 0.12} y={h * 0.46} width={w * 0.08} height={h * 0.22} fill={accent} fillOpacity={0.65} />
      <rect x={w * 0.8} y={h * 0.46} width={w * 0.08} height={h * 0.22} fill={accent} fillOpacity={0.65} />
      <circle cx={w * 0.5} cy={h * 0.72} r={Math.max(2.5, h * 0.12)} fill="none" stroke={accent} strokeWidth={1.1} />
    </>
  );
}

function renderPhotobooth360({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.44;
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill="rgba(0,229,255,0.09)" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray="5 3" />
      <circle cx={cx} cy={cy} r={r * 0.58} fill="rgba(0,229,255,0.22)" stroke={accent} strokeWidth={1.2} />
      <line x1={cx} y1={cy} x2={cx + r * 0.86} y2={cy - r * 0.34} stroke="#ffffff" strokeWidth={1.3} />
      <circle cx={cx + r * 0.86} cy={cy - r * 0.34} r={Math.max(2.5, r * 0.12)} fill={accent} />
    </>
  );
}

function renderCandyBar({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const jr = Math.max(2.2, Math.min(w * 0.06, h * 0.17));
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={4} fill="rgba(244,161,192,0.14)" stroke={stroke} strokeWidth={strokeWidth} />
      {[0.2, 0.35, 0.5, 0.65, 0.8].map((t) => (
        <circle key={t} cx={w * t} cy={h * 0.52} r={jr} fill="rgba(244,161,192,0.34)" stroke={accent} strokeWidth={0.9} />
      ))}
    </>
  );
}

function renderJamonCorner({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={4} fill="rgba(224,122,95,0.14)" stroke={stroke} strokeWidth={strokeWidth} />
      <rect x={w * 0.14} y={h * 0.32} width={w * 0.42} height={h * 0.36} rx={2} fill="rgba(224,122,95,0.3)" stroke={accent} strokeWidth={1} />
      <line x1={w * 0.18} y1={h * 0.5} x2={w * 0.52} y2={h * 0.5} stroke="#ffffff" strokeWidth={1.1} />
      <circle cx={w * 0.76} cy={h * 0.5} r={Math.max(3, Math.min(w, h) * 0.2)} fill="none" stroke={accent} strokeWidth={1} />
    </>
  );
}

function renderCheeseBuffet({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const r = Math.max(3, Math.min(w * 0.12, h * 0.26));
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={4} fill="rgba(242,204,143,0.14)" stroke={stroke} strokeWidth={strokeWidth} />
      <circle cx={w * 0.28} cy={h * 0.5} r={r} fill="rgba(242,204,143,0.32)" stroke={accent} strokeWidth={0.9} />
      <circle cx={w * 0.54} cy={h * 0.5} r={r * 0.82} fill="rgba(242,204,143,0.28)" stroke={accent} strokeWidth={0.9} />
      <rect x={w * 0.7} y={h * 0.28} width={w * 0.2} height={h * 0.44} rx={2} fill="rgba(242,204,143,0.24)" stroke={accent} strokeWidth={0.9} />
    </>
  );
}

function renderGlitterBar({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const r = Math.max(2.5, Math.min(w * 0.1, h * 0.22));
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={4} fill="rgba(192,132,252,0.14)" stroke={stroke} strokeWidth={strokeWidth} />
      {[0.25, 0.5, 0.75].map((t) => (
        <circle key={t} cx={w * t} cy={h * 0.45} r={r} fill="rgba(255,255,255,0.12)" stroke={accent} strokeWidth={1} />
      ))}
    </>
  );
}

function renderGuestbookTable({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const bw = w * 0.42;
  const bh = h * 0.48;
  const bx = (w - bw) / 2;
  const by = (h - bh) / 2;
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={4} fill="rgba(232,201,122,0.12)" stroke={stroke} strokeWidth={strokeWidth} />
      <rect x={bx} y={by} width={bw} height={bh} rx={1.5} fill="rgba(255,255,255,0.14)" stroke={accent} strokeWidth={1} />
      <line x1={w / 2} y1={by} x2={w / 2} y2={by + bh} stroke={accent} strokeWidth={0.9} />
    </>
  );
}

function renderStringLights({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const pr = Math.max(3, Math.min(w, h) * 0.14);
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={3} fill="rgba(250,204,21,0.04)" stroke={stroke} strokeWidth={strokeWidth * 0.75} strokeDasharray="3 4" />
      <path d={`M ${pr + 2} ${h * 0.5} Q ${w * 0.25} ${h * 0.18} ${w * 0.5} ${h * 0.5} T ${w - pr - 2} ${h * 0.5}`} fill="none" stroke={accent} strokeWidth={1.2} />
      {[0.18, 0.34, 0.5, 0.66, 0.82].map((t, idx) => (
        <g key={t}>
          {/* Halo cálido dorado: guirnalda encendida en la noche */}
          <circle cx={w * t} cy={idx % 2 === 0 ? h * 0.38 : h * 0.62} r={Math.max(5, h * 0.18)} fill="#ecb613" opacity={0.4} filter={`url(#${idPrefix}-halo)`} />
          <circle cx={w * t} cy={idx % 2 === 0 ? h * 0.38 : h * 0.62} r={Math.max(2, h * 0.09)} fill={accent} />
        </g>
      ))}
    </>
  );
}

function renderStringLightsZigzag({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const pts = `4,${h * 0.2} ${w * 0.25},${h * 0.8} ${w * 0.5},${h * 0.2} ${w * 0.75},${h * 0.8} ${w - 4},${h * 0.2}`;
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={3} fill="rgba(250,204,21,0.03)" stroke={stroke} strokeWidth={strokeWidth * 0.7} strokeDasharray="3 4" />
      <polyline points={pts} fill="none" stroke={accent} strokeWidth={1.2} />
      {[0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88].map((t, idx) => (
        <g key={t}>
          <circle cx={w * t} cy={idx % 2 === 0 ? h * 0.35 : h * 0.68} r={Math.max(5, Math.min(w, h) * 0.13)} fill="#ecb613" opacity={0.4} filter={`url(#${idPrefix}-halo)`} />
          <circle cx={w * t} cy={idx % 2 === 0 ? h * 0.35 : h * 0.68} r={Math.max(2, Math.min(w, h) * 0.06)} fill={accent} />
        </g>
      ))}
    </>
  );
}

function renderLedUplight({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.42;
  return (
    <>
      {/* Halo de luz emitida hacia el muro/árbol */}
      <circle cx={cx} cy={cy} r={Math.max(8, r * 1.6)} fill="#38bdf8" opacity={0.28} filter={`url(#${idPrefix}-halo)`} />
      <circle cx={cx} cy={cy} r={r} fill="rgba(56,189,248,0.14)" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray="2 2" />
      <circle cx={cx} cy={cy} r={r * 0.48} fill={accent} fillOpacity={0.75} />
    </>
  );
}

function renderLightingTruss({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const topY = h * 0.22;
  const botY = h * 0.78;
  const step = w / 6;
  const zigzag = [0, 1, 2, 3, 4, 5]
    .map((idx) => `M ${idx * step} ${topY} L ${(idx + 1) * step} ${botY} M ${idx * step} ${botY} L ${(idx + 1) * step} ${topY}`)
    .join(' ');
  return (
    <>
      <rect x={0} y={topY} width={w} height={botY - topY} fill="rgba(56,189,248,0.08)" stroke={stroke} strokeWidth={strokeWidth} />
      <path d={zigzag} stroke={accent} strokeWidth={0.85} strokeOpacity={0.75} fill="none" />
      {[0.18, 0.4, 0.6, 0.82].map((t) => (
        <circle key={t} cx={w * t} cy={h * 0.5} r={Math.max(2.4, h * 0.11)} fill={accent} stroke="#ffffff" strokeWidth={0.7} />
      ))}
    </>
  );
}

function renderHangingLamps({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const r = Math.max(3, Math.min(w * 0.12, h * 0.28));
  return (
    <>
      <line x1={w * 0.15} y1={h * 0.5} x2={w * 0.85} y2={h * 0.5} stroke={accent} strokeWidth={1} strokeDasharray="3 2" />
      {[0.2, 0.5, 0.8].map((t) => (
        <g key={t}>
          {/* Halo cálido de la lámpara colgante */}
          <circle cx={w * t} cy={h * 0.5} r={Math.max(6, r * 1.8)} fill="#facc15" opacity={0.35} filter={`url(#${idPrefix}-halo)`} />
          <circle cx={w * t} cy={h * 0.5} r={r} fill="rgba(250,204,21,0.18)" stroke={stroke} strokeWidth={strokeWidth} />
          <circle cx={w * t} cy={h * 0.5} r={r * 0.34} fill={accent} />
        </g>
      ))}
    </>
  );
}

function renderWoodLightPost({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.42;
  return (
    <>
      {/* Halo cálido de la catenaria de microbombillas */}
      <circle cx={cx} cy={cy} r={Math.max(8, r * 1.7)} fill="#eab308" opacity={0.32} filter={`url(#${idPrefix}-halo)`} />
      <circle cx={cx} cy={cy} r={r} fill="rgba(234,179,8,0.12)" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray="3 2" />
      <rect x={cx - r * 0.34} y={cy - r * 0.34} width={r * 0.68} height={r * 0.68} fill={accent} />
    </>
  );
}

function renderSofa(variant: 'generic' | 'chester' | 'pallet'): FixtureArtRenderer {
  return ({ w, h, accent, stroke, strokeWidth }: ArtContext) => {
    const bh = h * 0.3;
    const aw = w * 0.12;
    return (
      <>
        <rect x={0} y={0} width={w} height={h} rx={variant === 'pallet' ? 2 : 5} fill="rgba(214,199,169,0.14)" stroke={stroke} strokeWidth={strokeWidth} />
        <rect x={2} y={2} width={w - 4} height={bh} rx={2} fill="rgba(214,199,169,0.32)" stroke={accent} strokeWidth={0.9} />
        {variant !== 'pallet' ? (
          <>
            <rect x={2} y={bh} width={aw} height={h - bh - 2} rx={2} fill="rgba(214,199,169,0.24)" stroke={accent} strokeWidth={0.8} />
            <rect x={w - aw - 2} y={bh} width={aw} height={h - bh - 2} rx={2} fill="rgba(214,199,169,0.24)" stroke={accent} strokeWidth={0.8} />
          </>
        ) : (
          <line x1={2} y1={h * 0.66} x2={w - 2} y2={h * 0.66} stroke={accent} strokeWidth={0.8} strokeDasharray="4 2" />
        )}
        <line x1={w / 3} y1={bh + 2} x2={w / 3} y2={h - 2} stroke={accent} strokeWidth={0.8} strokeOpacity={0.65} />
        <line x1={(w * 2) / 3} y1={bh + 2} x2={(w * 2) / 3} y2={h - 2} stroke={accent} strokeWidth={0.8} strokeOpacity={0.65} />
        {variant === 'chester' ? (
          <>
            <circle cx={w * 0.25} cy={bh * 0.55} r={1.6} fill={accent} />
            <circle cx={w * 0.5} cy={bh * 0.55} r={1.6} fill={accent} />
            <circle cx={w * 0.75} cy={bh * 0.55} r={1.6} fill={accent} />
          </>
        ) : null}
      </>
    );
  };
}

function renderCoffeeTable({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const pad = Math.min(w, h) * 0.16;
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={4} fill="rgba(214,199,169,0.14)" stroke={stroke} strokeWidth={strokeWidth} />
      <rect x={pad} y={pad} width={w - pad * 2} height={h - pad * 2} rx={2} fill="none" stroke={accent} strokeWidth={0.85} />
    </>
  );
}

function renderOliveTree({ w, h, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.44;
  const potR = r * 0.86;
  return (
    <>
      {/* Sombra proyectada del macetón y la copa */}
      <circle cx={cx + 1} cy={cy + 1.5} r={potR} fill="rgba(0,0,0,0.42)" filter={`url(#${idPrefix}-shadow)`} />
      {/* Macetón de terracota (#b85d38) bien visible con borde moldeado y sustrato */}
      <circle cx={cx} cy={cy} r={potR} fill={`url(#${idPrefix}-terracotta)`} stroke="#d47b56" strokeWidth={strokeWidth * 0.95} />
      <circle cx={cx} cy={cy} r={potR * 0.8} fill="#3d281a" stroke="#8a4124" strokeWidth={1.1} />
      {/* Borde superior grueso de terracota (#b85d38) */}
      <circle cx={cx} cy={cy} r={potR * 0.9} fill="none" stroke="#b85d38" strokeWidth={Math.max(2, potR * 0.16)} />
      {/* Capa inferior de copa frondosa (verde olivo profundo) */}
      {[15, 85, 160, 235, 305].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <circle
            key={`deep-${deg}`}
            cx={r2(cx + Math.cos(rad) * r * 0.42)}
            cy={r2(cy + Math.sin(rad) * r * 0.42)}
            r={r2(r * 0.34)}
            fill="#2b5538"
            fillOpacity={0.92}
            stroke="#1e3d28"
            strokeWidth={0.6}
          />
        );
      })}
      {/* Capa intermedia de follaje verde plateado mediterráneo */}
      {[48, 122, 198, 272, 342].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <circle
            key={`mid-${deg}`}
            cx={r2(cx + Math.cos(rad) * r * 0.34)}
            cy={r2(cy + Math.sin(rad) * r * 0.34)}
            r={r2(r * 0.28)}
            fill="#4d825b"
            fillOpacity={0.9}
            stroke="#73ab82"
            strokeWidth={0.55}
          />
        );
      })}
      {/* Capa superior iluminada con brotes de olivo y borde de selección */}
      {[0, 90, 180, 270].map((deg) => {
        const rad = ((deg + 25) * Math.PI) / 180;
        return (
          <circle
            key={`top-${deg}`}
            cx={r2(cx + Math.cos(rad) * r * 0.2)}
            cy={r2(cy + Math.sin(rad) * r * 0.2)}
            r={r2(r * 0.19)}
            fill="#7cc290"
            fillOpacity={0.85}
          />
        );
      })}
      {/* Tronco nudoso central */}
      <circle cx={cx} cy={cy} r={r * 0.16} fill="#6b4e33" stroke="#9b7752" strokeWidth={0.7} />
      <circle cx={cx} cy={cy} r={potR} fill="none" stroke={stroke} strokeWidth={strokeWidth * 0.65} strokeDasharray="3 2" strokeOpacity={0.7} />
    </>
  );
}

function renderHedgePlanter({ w, h, accent, stroke, strokeWidth }: ArtContext): React.ReactNode {
  const r = Math.max(3, h * 0.34);
  return (
    <>
      <rect x={0} y={0} width={w} height={h} rx={3} fill="rgba(74,222,128,0.16)" stroke={stroke} strokeWidth={strokeWidth} />
      {[0.18, 0.39, 0.61, 0.82].map((t) => (
        <circle key={t} cx={w * t} cy={h / 2} r={r} fill="rgba(74,222,128,0.24)" stroke={accent} strokeWidth={0.85} />
      ))}
    </>
  );
}

function renderTentTransparent({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const post = Math.max(2.5, Math.min(w, h) * 0.045);
  return (
    <>
      {/* Sombra proyectada arquitectónica */}
      <rect x={1.8} y={2.4} width={w} height={h} rx={2} fill="rgba(0,0,0,0.44)" filter={`url(#${idPrefix}-shadow)`} />
      {/* Cubierta de cristal translúcido a dos aguas */}
      <rect x={0} y={0} width={w} height={h} rx={2} fill={`url(#${idPrefix}-glass)`} stroke={stroke} strokeWidth={strokeWidth} />
      {/* Reflejos diagonales especulares sobre el acristalamiento */}
      <polygon
        points={`${w * 0.08},0 ${w * 0.28},0 ${w * 0.08},${h * 0.45} 0,${h * 0.32}`}
        fill="rgba(255,255,255,0.16)"
      />
      <polygon
        points={`${w * 0.56},0 ${w * 0.72},0 ${w * 0.38},${h} ${w * 0.24},${h}`}
        fill="rgba(255,255,255,0.10)"
      />
      {/* Cumbrera principal a dos aguas */}
      <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke="#e0f2fe" strokeWidth={1.6} />
      {/* Pórticos transversales de aluminio y cruces de arriostramiento */}
      {[0.2, 0.4, 0.6, 0.8].map((t) => (
        <line key={t} x1={w * t} y1={0} x2={w * t} y2={h} stroke={accent} strokeWidth={0.85} strokeOpacity={0.72} />
      ))}
      <line x1={0} y1={0} x2={w * 0.2} y2={h / 2} stroke={accent} strokeWidth={0.6} strokeOpacity={0.45} strokeDasharray="2 2" />
      <line x1={w} y1={0} x2={w * 0.8} y2={h / 2} stroke={accent} strokeWidth={0.6} strokeOpacity={0.45} strokeDasharray="2 2" />
      <line x1={0} y1={h} x2={w * 0.2} y2={h / 2} stroke={accent} strokeWidth={0.6} strokeOpacity={0.45} strokeDasharray="2 2" />
      <line x1={w} y1={h} x2={w * 0.8} y2={h / 2} stroke={accent} strokeWidth={0.6} strokeOpacity={0.45} strokeDasharray="2 2" />
      {/* Placas de anclaje estructurales en las 4 esquinas */}
      <rect x={0} y={0} width={post} height={post} fill="#e0f2fe" />
      <rect x={w - post} y={0} width={post} height={post} fill="#e0f2fe" />
      <rect x={0} y={h - post} width={post} height={post} fill="#e0f2fe" />
      <rect x={w - post} y={h - post} width={post} height={post} fill="#e0f2fe" />
      {/* Vientos de amarre perimetrales con piquetas */}
      {[
        [0, 0, -4, -4],
        [w, 0, 4, -4],
        [0, h, -4, 4],
        [w, h, 4, 4],
        [w * 0.5, 0, 0, -4.5],
        [w * 0.5, h, 0, 4.5],
      ].map(([x1, y1, dx, dy], idx) => (
        <g key={idx}>
          <line x1={x1} y1={y1} x2={x1 + dx} y2={y1 + dy} stroke="#e0f2fe" strokeWidth={0.8} strokeOpacity={0.75} />
          <circle cx={x1 + dx} cy={y1 + dy} r={1.1} fill="#ecb613" />
        </g>
      ))}
    </>
  );
}

function renderEntryPortico({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const colW = Math.max(5, w * 0.16);
  const colH = Math.max(5, h * 0.58);
  const colY = (h - colH) / 2;
  return (
    <>
      <rect x={1.2} y={1.8} width={w} height={h} rx={3} fill="rgba(0,0,0,0.42)" filter={`url(#${idPrefix}-shadow)`} />
      {/* Basamento ceremonial de paso */}
      <rect x={w * 0.04} y={h * 0.14} width={w * 0.92} height={h * 0.72} rx={2} fill={`url(#${idPrefix}-stone)`} fillOpacity={0.32} stroke={stroke} strokeWidth={strokeWidth * 0.85} strokeDasharray="4 2" />
      {/* Arco ceremonial superior (dintel moldurado visto en planta) */}
      <path
        d={`M ${w * 0.14} ${h * 0.56} Q ${w * 0.5} ${h * 0.04} ${w * 0.86} ${h * 0.56}`}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth * 1.45}
      />
      <path
        d={`M ${w * 0.18} ${h * 0.64} Q ${w * 0.5} ${h * 0.2} ${w * 0.82} ${h * 0.64}`}
        fill="none"
        stroke={accent}
        strokeWidth={0.9}
        strokeOpacity={0.85}
      />
      {/* Clave dorada central del arco */}
      <rect x={w * 0.46} y={h * 0.14} width={w * 0.08} height={h * 0.24} rx={1} fill="#ecb613" stroke="#78560a" strokeWidth={0.6} />
      {/* Dos columnas laterales monumentales */}
      <rect x={w * 0.06} y={colY} width={colW} height={colH} rx={2} fill={`url(#${idPrefix}-stone)`} stroke={stroke} strokeWidth={strokeWidth} />
      <circle cx={w * 0.06 + colW / 2} cy={h / 2} r={Math.min(colW, colH) * 0.3} fill="none" stroke="#ecb613" strokeWidth={0.85} />
      <rect x={w * 0.94 - colW} y={colY} width={colW} height={colH} rx={2} fill={`url(#${idPrefix}-stone)`} stroke={stroke} strokeWidth={strokeWidth} />
      <circle cx={w * 0.94 - colW / 2} cy={h / 2} r={Math.min(colW, colH) * 0.3} fill="none" stroke="#ecb613" strokeWidth={0.85} />
    </>
  );
}

function renderMasonryWall({ w, h, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const courses = 6;
  const blockW = w / courses;
  const midY = h / 2;
  return (
    <>
      <rect x={1} y={1.5} width={w} height={h} rx={1} fill="rgba(0,0,0,0.45)" filter={`url(#${idPrefix}-shadow)`} />
      <rect x={0} y={0} width={w} height={h} rx={1} fill={`url(#${idPrefix}-stone)`} stroke={stroke} strokeWidth={strokeWidth} />
      {/* Hilada superior de sillares de piedra */}
      {Array.from({ length: courses }, (_u, i) => (
        <rect
          key={`top-${i}`}
          x={i * blockW + 0.6}
          y={0.8}
          width={Math.max(1, blockW - 1.2)}
          height={Math.max(1, midY - 1.2)}
          fill={i % 2 === 0 ? 'rgba(214,207,194,0.22)' : 'rgba(168,162,152,0.14)'}
          stroke="#4a463f"
          strokeWidth={0.65}
        />
      ))}
      {/* Hilada inferior a matajuntas (aparejo de mampostería) */}
      {Array.from({ length: courses + 1 }, (_u, i) => {
        const bx = Math.max(0.6, (i - 0.5) * blockW + 0.6);
        const right = Math.min(w - 0.6, (i + 0.5) * blockW - 0.6);
        const bw = right - bx;
        if (bw <= 0.8) return null;
        return (
          <rect
            key={`bot-${i}`}
            x={bx}
            y={midY + 0.4}
            width={bw}
            height={Math.max(1, h - midY - 1.2)}
            fill={i % 2 === 0 ? 'rgba(168,162,152,0.16)' : 'rgba(214,207,194,0.24)'}
            stroke="#4a463f"
            strokeWidth={0.65}
          />
        );
      })}
      {/* Línea central de albardilla */}
      <line x1={0} y1={midY} x2={w} y2={midY} stroke="#e7e1d5" strokeWidth={0.55} strokeOpacity={0.45} />
    </>
  );
}

function renderStoneColumn({ w, h, accent, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const pad = Math.min(w, h) * 0.08;
  const abacusPad = Math.min(w, h) * 0.16;
  const shaftR = Math.min(w, h) * 0.31;
  return (
    <>
      <rect x={pad + 1} y={pad + 1.5} width={w - pad * 2} height={h - pad * 2} rx={1.5} fill="rgba(0,0,0,0.45)" filter={`url(#${idPrefix}-shadow)`} />
      {/* Plinto cuadrado de sillería */}
      <rect x={pad} y={pad} width={w - pad * 2} height={h - pad * 2} rx={1.5} fill={`url(#${idPrefix}-stone)`} stroke={stroke} strokeWidth={strokeWidth} />
      {/* Ábaco cenital del capitel */}
      <rect x={abacusPad} y={abacusPad} width={w - abacusPad * 2} height={h - abacusPad * 2} rx={2} fill="rgba(235,230,220,0.16)" stroke={accent} strokeWidth={0.9} />
      {/* Fuste circular estriado visto en planta */}
      <circle cx={cx} cy={cy} r={shaftR} fill="rgba(214,207,194,0.32)" stroke="#f4f1ea" strokeWidth={0.95} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <line
            key={deg}
            x1={r2(cx + Math.cos(rad) * shaftR * 0.58)}
            y1={r2(cy + Math.sin(rad) * shaftR * 0.58)}
            x2={r2(cx + Math.cos(rad) * shaftR * 0.96)}
            y2={r2(cy + Math.sin(rad) * shaftR * 0.96)}
            stroke="#57534e"
            strokeWidth={0.75}
          />
        );
      })}
      {/* Rosetón cenital del capitel */}
      <circle cx={cx} cy={cy} r={shaftR * 0.4} fill="#b4aca0" stroke="#ecb613" strokeWidth={0.65} />
    </>
  );
}

function renderMovingHead({ w, h, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.34;
  return (
    <>
      {/* Haz cálido #ecb613 difuminado con feGaussianBlur */}
      <polygon
        points={`${cx - r * 0.35},${cy} ${cx + r * 0.35},${cy} ${cx + r * 2.1},${cy - r * 2.4} ${cx - r * 2.1},${cy - r * 2.4}`}
        fill={`url(#${idPrefix}-beam)`}
        opacity={0.72}
        filter={`url(#${idPrefix}-halo)`}
      />
      <circle cx={cx} cy={cy} r={Math.max(8, r * 1.9)} fill="#ecb613" opacity={0.34} filter={`url(#${idPrefix}-halo)`} />
      {/* Base de anclaje a truss + sombra */}
      <rect x={cx - r * 0.95} y={cy - r * 0.85} width={r * 1.9} height={r * 1.7} rx={2.5} fill="#14141a" stroke={stroke} strokeWidth={strokeWidth * 0.9} filter={`url(#${idPrefix}-shadow)`} />
      {/* Horquilla U lateral de cabeza móvil */}
      <rect x={cx - r * 1.05} y={cy - r * 0.42} width={r * 0.3} height={r * 0.84} rx={1} fill="#3f3f46" stroke="#ecb613" strokeWidth={0.65} />
      <rect x={cx + r * 0.75} y={cy - r * 0.42} width={r * 0.3} height={r * 0.84} rx={1} fill="#3f3f46" stroke="#ecb613" strokeWidth={0.65} />
      {/* Cabezal óptico LED circular */}
      <circle cx={cx} cy={cy} r={r * 0.68} fill="#272730" stroke="#ecb613" strokeWidth={1.1} />
      <circle cx={cx} cy={cy} r={r * 0.38} fill="#ecb613" />
      <circle cx={cx} cy={cy} r={r * 0.18} fill="#fef08a" />
    </>
  );
}

function renderEspartoPouf({ w, h, stroke, strokeWidth, idPrefix }: ArtContext): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.43;
  return (
    <>
      <circle cx={cx + 1} cy={cy + 1.5} r={r} fill="rgba(0,0,0,0.42)" filter={`url(#${idPrefix}-shadow)`} />
      {/* Base de fibra natural trenzada */}
      <circle cx={cx} cy={cy} r={r} fill={`url(#${idPrefix}-esparto)`} stroke={stroke} strokeWidth={strokeWidth} />
      {/* Anillos de trenzado concéntrico cálido */}
      <circle cx={cx} cy={cy} r={r * 0.82} fill="none" stroke="#8a5d29" strokeWidth={1.1} strokeDasharray="3.2 1.8" />
      <circle cx={cx} cy={cy} r={r * 0.62} fill="none" stroke="#f0d199" strokeWidth={0.95} strokeDasharray="2.6 1.8" strokeDashoffset="1.4" />
      <circle cx={cx} cy={cy} r={r * 0.42} fill="none" stroke="#8a5d29" strokeWidth={0.95} strokeDasharray="2.2 1.6" />
      <circle cx={cx} cy={cy} r={r * 0.22} fill="#e6c182" stroke="#8a5d29" strokeWidth={0.75} />
      {/* Costuras radiales del trenzado artesanal */}
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <line
            key={deg}
            x1={r2(cx + Math.cos(rad) * r * 0.25)}
            y1={r2(cy + Math.sin(rad) * r * 0.25)}
            x2={r2(cx + Math.cos(rad) * r * 0.94)}
            y2={r2(cy + Math.sin(rad) * r * 0.94)}
            stroke="#6e481e"
            strokeWidth={0.45}
            strokeOpacity={0.5}
          />
        );
      })}
    </>
  );
}

const FIXTURE_RENDERERS: Readonly<Record<FixtureKind, FixtureArtRenderer>> = Object.freeze({
  dancefloor: renderDancefloor,
  cakeTable: renderCakeTable,
  bar: renderBar,
  stage: renderStage,
  'tent-3x3': renderTent(false),
  'tent-6x6': renderTent(true),
  'chillout-sofa': renderSofa('generic'),
  'aisle-carpet': renderAisle('persian'),
  centerpiece: renderCenterpiece,
  'string-lights': renderStringLights,
  'bedouin-10x15': renderBedouin(2),
  'bedouin-15x20': renderBedouin(3),
  'tent-gable': renderTentGable,
  pergola: renderPergola,
  wall: renderWall,
  'pillar-round': renderPillarRound,
  'pillar-square': renderPillarSquare,
  'door-swing': renderDoorSwing,
  stairs: renderStairs,
  'stage-modular': renderStageModular,
  'u-table': renderUTable,
  'oval-presidential': renderOvalPresidential,
  'cocktail-table': renderCocktailTable,
  'bar-curved': renderBarCurved,
  'mobile-bar': renderMobileBar,
  'chair-chiavari': renderChair('chiavari'),
  'chair-crossback': renderChair('crossback'),
  'chair-tiffany': renderChair('tiffany'),
  'chair-medallion': renderChair('medallion'),
  'bench-rustic': renderBenchRustic,
  'arch-circle': renderArchCircle,
  'arch-hexagonal': renderArchHexagonal,
  'arch-canopy': renderArchCanopy,
  'arch-floral': renderArchFloral,
  'aisle-white': renderAisle('white'),
  'aisle-jute': renderAisle('jute'),
  'aisle-persian': renderAisle('persian'),
  pedestal: renderPedestal,
  lectern: renderLectern,
  'centerpiece-low': renderCenterpiece,
  'candelabra-tall': renderCandelabra,
  photocall: renderPhotocall,
  'photobooth-360': renderPhotobooth360,
  'cake-table': renderCakeTable,
  'candy-bar': renderCandyBar,
  'jamon-corner': renderJamonCorner,
  'cheese-buffet': renderCheeseBuffet,
  'glitter-bar': renderGlitterBar,
  'guestbook-table': renderGuestbookTable,
  'string-lights-zigzag': renderStringLightsZigzag,
  'led-uplight': renderLedUplight,
  'lighting-truss': renderLightingTruss,
  'hanging-lamps': renderHangingLamps,
  'wood-light-post': renderWoodLightPost,
  'stage-dj': renderStageDj,
  'sofa-chester': renderSofa('chester'),
  'sofa-pallet': renderSofa('pallet'),
  'coffee-table': renderCoffeeTable,
  'olive-tree': renderOliveTree,
  'hedge-planter': renderHedgePlanter,
  'tent-transparent': renderTentTransparent,
  'entry-portico': renderEntryPortico,
  'masonry-wall': renderMasonryWall,
  'stone-column': renderStoneColumn,
  'moving-head': renderMovingHead,
  'esparto-pouf': renderEspartoPouf,
});

function PatternDefs({ kind, patternId }: { readonly kind: FixtureKind; readonly patternId: string }) {
  if (kind === 'dancefloor') {
    return (
      <pattern id={patternId} width={8} height={8} patternUnits="userSpaceOnUse">
        <rect width={8} height={8} fill="rgba(0,229,255,0.10)" />
        <rect width={4} height={4} fill="rgba(0,229,255,0.22)" />
      </pattern>
    );
  }
  if (kind === 'stage') {
    return (
      <pattern id={patternId} width={6} height={6} patternUnits="userSpaceOnUse">
        <rect width={6} height={6} fill="rgba(139,139,245,0.10)" />
        <rect width={2} height={6} fill="rgba(139,139,245,0.30)" />
      </pattern>
    );
  }
  if (kind === 'bar') {
    return (
      <pattern id={patternId} width={6} height={6} patternUnits="userSpaceOnUse">
        <rect width={6} height={6} fill="rgba(236,182,19,0.10)" />
        <rect width={6} height={2} fill="rgba(236,182,19,0.30)" />
      </pattern>
    );
  }
  return null;
}

function FixtureSharedDefs({ idPrefix }: { readonly idPrefix: string }) {
  return (
    <>
      {/* Vanguardia cenital: sombra proyectada suave para estructuras y mobiliario */}
      <filter id={`${idPrefix}-shadow`} x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="2.5" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.52" />
      </filter>
      {/* Halo cálido difuminado para fuentes de luz (guirnaldas, uplights, cabezas móviles) */}
      <filter id={`${idPrefix}-halo`} x="-300%" y="-300%" width="700%" height="700%">
        <feGaussianBlur stdDeviation="3.2" />
      </filter>
      {/* Lona tensada: luz cálida interior filtrando por el tejido translúcido */}
      <radialGradient id={`${idPrefix}-tent-glow`} cx="50%" cy="45%" r="78%">
        <stop offset="0%" stopColor="#f7cb45" stopOpacity="0.30" />
        <stop offset="60%" stopColor="#d4b46a" stopOpacity="0.12" />
        <stop offset="100%" stopColor="#d4b46a" stopOpacity="0.04" />
      </radialGradient>
      {/* Carpa transparente: cristal arquitectónico translúcido */}
      <linearGradient id={`${idPrefix}-glass`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.26" />
        <stop offset="50%" stopColor="#bae6fd" stopOpacity="0.10" />
        <stop offset="100%" stopColor="#f8fafc" stopOpacity="0.20" />
      </linearGradient>
      {/* Sillería / mampostería: piedra natural cálida */}
      <linearGradient id={`${idPrefix}-stone`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#635d53" />
        <stop offset="55%" stopColor="#49443d" />
        <stop offset="100%" stopColor="#322f2a" />
      </linearGradient>
      {/* Cabeza móvil LED: haz cálido #ecb613 */}
      <linearGradient id={`${idPrefix}-beam`} x1="0.5" y1="1" x2="0.5" y2="0">
        <stop offset="0%" stopColor="#ecb613" stopOpacity="0.85" />
        <stop offset="55%" stopColor="#f7cb45" stopOpacity="0.35" />
        <stop offset="100%" stopColor="#ecb613" stopOpacity="0" />
      </linearGradient>
      {/* Puf de esparto: fibra natural trenzada */}
      <radialGradient id={`${idPrefix}-esparto`} cx="45%" cy="40%" r="70%">
        <stop offset="0%" stopColor="#e5be7d" />
        <stop offset="60%" stopColor="#c28e48" />
        <stop offset="100%" stopColor="#855b26" />
      </radialGradient>
      {/* Macetón de terracota (#b85d38) para olivos */}
      <radialGradient id={`${idPrefix}-terracotta`} cx="35%" cy="30%" r="75%">
        <stop offset="0%" stopColor="#d67852" />
        <stop offset="55%" stopColor="#b85d38" />
        <stop offset="100%" stopColor="#803c20" />
      </radialGradient>
    </>
  );
}

/** Miniatura SVG vectorial para las tarjetas de las 7 bibliotecas CAD. */
export function FixturePreviewSvg({
  kind,
  className = 'h-9 w-12',
}: {
  readonly kind: FixtureKind;
  readonly className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const patternId = `pat-${uid}`;
  const idPrefix = `prev-${uid}`;
  const spec = FIXTURE_SPEC[kind];
  const accent = FIXTURE_ACCENT[kind];
  const maxW = 44;
  const maxH = 30;
  const scale = Math.min(maxW / spec.width, maxH / spec.height);
  const w = Math.max(14, Math.round(spec.width * scale));
  const h = Math.max(10, Math.round(spec.height * scale));
  const ox = (48 - w) / 2;
  const oy = (36 - h) / 2;
  const renderer = FIXTURE_RENDERERS[kind];

  return (
    <svg viewBox="0 0 48 36" className={className} aria-hidden="true">
      <defs>
        <PatternDefs kind={kind} patternId={patternId} />
        <FixtureSharedDefs idPrefix={idPrefix} />
      </defs>
      <g transform={`translate(${ox} ${oy})`}>
        {renderer({ w, h, accent, stroke: accent, strokeWidth: 1.3, patternId, idPrefix })}
      </g>
    </svg>
  );
}

export default function FixtureGlyph({ fixture, metersToPx, selected, onSelect }: FixtureGlyphProps) {
  const spec = FIXTURE_SPEC[fixture.kind];
  const boxW = Math.max(24, Math.round(spec.width * fixture.scale * metersToPx));
  const boxH = Math.max(24, Math.round(spec.height * fixture.scale * metersToPx));
  const accent = FIXTURE_ACCENT[fixture.kind];
  const uid = useId().replace(/:/g, '');
  const patternId = `pat-${uid}`;
  const idPrefix = `fix-${uid}`;
  const layer = resolveElementLayer(fixture);
  const heightCm = resolveFixtureHeightCm(fixture);
  const renderer = FIXTURE_RENDERERS[fixture.kind];
  const locked = fixture.locked === true;

  return (
    <svg
      viewBox={`-4 -4 ${boxW + 8} ${boxH + 8}`}
      width={boxW + 8}
      height={boxH + 8}
      className="overflow-visible"
      role="group"
      data-layer={layer}
      data-locked={locked ? 'true' : 'false'}
      aria-label={`${fixture.label} (${Math.round(spec.width * fixture.scale * 10) / 10} × ${Math.round(spec.height * fixture.scale * 10) / 10} m · H ${heightCm} cm)`}
    >
      <defs>
        <PatternDefs kind={fixture.kind} patternId={patternId} />
        <FixtureSharedDefs idPrefix={idPrefix} />
      </defs>

      <g transform={`rotate(${fixture.rotation} ${boxW / 2} ${boxH / 2})`}>
        {renderer({
          w: boxW,
          h: boxH,
          accent,
          stroke: selected ? '#ffffff' : accent,
          strokeWidth: selected ? 2 : 1.5,
          patternId,
          idPrefix,
        })}
        <rect
          x={0}
          y={0}
          width={boxW}
          height={boxH}
          fill="transparent"
          className={locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'}
          onPointerDown={() => onSelect(fixture.id)}
          role="presentation"
        />
      </g>

      {locked ? (
        <g transform={`translate(${boxW - 10} 2)`} aria-hidden="true">
          <rect x={0} y={4} width={8} height={6} rx={1.5} fill="#07070a" stroke="#ecb613" strokeWidth={1} />
          <path d="M 2 4 V 2.5 A 2 2 0 0 1 6 2.5 V 4" fill="none" stroke="#ecb613" strokeWidth={1} />
        </g>
      ) : null}

      <text
        x={boxW / 2}
        y={boxH - 5}
        textAnchor="middle"
        className="pointer-events-none font-mono uppercase"
        fontSize={Math.max(7, Math.min(10, boxW / 14))}
        fill="#e4e4e7"
        letterSpacing="0.06em"
      >
        {fixture.label.length > 22 ? `${fixture.label.slice(0, 21)}…` : fixture.label}
      </text>
    </svg>
  );
}
