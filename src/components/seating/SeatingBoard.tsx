'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEATING BOARD — LIENZO CAD 2D FIGMA-GRADE (6 CAPAS · SNAP · MARQUEE · PASILLOS)
 * ════════════════════════════════════════════════════════════════════════════
 *   · Renderizado estricto en 6 capas: floor -> structure -> furniture -> seating -> decor -> overhead.
 *   · Cuadrícula milimétrica conmutable: 10 cm, 25 cm, 50 cm y Libre (0 cm).
 *   · Selección múltiple por Shift+Clic y área de arrastre (marquee).
 *   · Movimiento en grupo, Alt+Arrastrar para duplicar, y respeto absoluto a `locked`.
 *   · Marcadores visuales de pasillo < 60 cm calculados por `auditCorridorClearances`.
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import {
  CHAIR_STYLE_LABEL,
  FLOOR_MATERIAL_SPECS,
  effectiveMetrics,
  fixtureMetrics,
  guestAtSeat,
  layerRank,
  rotatedBounds,
  snapMeters,
  sortRenderablesByLayer,
  type CorridorAuditResult,
  type DietaryTag,
  type FloorMaterial,
  type GridSnapCm,
  type SeatingPlan,
} from '@/lib/seating/seating-plan';
import FixtureGlyph from './FixtureGlyph';
import TableGlyph, { GLYPH_PAD_PX } from './TableGlyph';

/** Rejilla por defecto en metros (50 cm). */
export const SNAP_STEP_M = 0.5;
/** Densidad del tablero: píxeles por metro. */
export const METERS_TO_PX = 46;
/** Margen de respiro del lienzo, en metros. */
export const BOARD_PADDING_M = 2;
/** Alto mínimo reservado: geometría fija aunque el plano esté vacío (INV-18). */
const BOARD_MIN_HEIGHT_PX = 440;
/** Umbral de arrastre en píxeles: por debajo, el gesto es un clic. */
const DRAG_THRESHOLD_PX = 4;

export interface BlueprintUnderlay {
  /** data-URL de la imagen (PNG/JPEG/WebP) o Blob URL seguro si es PDF. */
  readonly dataUrl: string;
  /** Tipo de calco cargado: imagen raster o documento PDF vectorial. */
  readonly kind?: 'image' | 'pdf';
  /** Nombre original del fichero subido. */
  readonly name: string;
  /** Opacidad del calco (0..1). */
  readonly opacity: number;
  /** Factor de escala uniforme aplicado al plano (salida del calibrador métrico). */
  readonly scale: number;
  /** Punto de origen (px de tablero) del calibrador métrico: ahí se ancla la escala. */
  readonly originX: number;
  readonly originY: number;
  /** Tamaño natural en píxeles de la imagen o viewport base del PDF. */
  readonly naturalWidth: number;
  readonly naturalHeight: number;
  /** Escala declarada resultante en píxeles de plano por metro real (métrico). */
  readonly pxPerMeter: number | null;
  /** Bloquea el calco: congela la opacidad e impide recalibrar. */
  readonly locked?: boolean;
}

export interface SeatingBoardProps {
  readonly plan: SeatingPlan;
  readonly selectedIds: readonly string[];
  readonly snapCm: GridSnapCm;
  readonly corridorAudit: CorridorAuditResult;
  /** Modo de vista del plano: cenital 2D o perspectiva arquitectónica 3D GPU-only. */
  readonly viewMode?: '2d' | '3d';
  /** Callback para alternar entre Vista 2D y Vista 3D. */
  readonly onViewModeChange?: (mode: '2d' | '3d') => void;
  /** Activa el Modo Enfoque de Mesa Única al hacer clic en una mesa. */
  readonly onFocusTable?: (tableId: string) => void;
  /** Calco de plano arquitectónico subido por el proveedor (opcional). */
  readonly underlay?: BlueprintUnderlay | null;
  /** Activa la Cinta Métrica Libre: dos clics sobre el lienzo miden una distancia. */
  readonly rulerEnabled?: boolean;
  /** Callback al cerrar una medición de la cinta métrica (metros, 2 decimales). */
  readonly onRulerComplete?: (meters: number) => void;
  /** Callback de los puntos (px de tablero) de la cinta métrica: lo usa el calibrador métrico. */
  readonly onRulerPointsChange?: (points: readonly { readonly x: number; readonly y: number }[]) => void;
  readonly onSelectIds: (ids: readonly string[]) => void;
  /** Movimiento absoluto en metros (un elemento o grupo). */
  readonly onMoveBatch: (positions: readonly { readonly id: string; readonly x: number; readonly y: number }[]) => void;
  /** Duplicación en vuelo al pulsar Alt+Arrastrar sobre un elemento; devuelve el id de la copia. */
  readonly onDuplicateForDrag: (ids: readonly string[]) => readonly string[];
  readonly onDragStart?: () => void;
  readonly onDragEnd?: () => void;
  readonly onSeatClick: (tableId: string, seatIndex: number) => void;
  readonly onDropGuest: (guestId: string, tableId: string, seatIndex: number) => void;
}

/** Aplica snap a la rejilla. Función pura exportada para compatibilidad. */
export function snapToGrid(valueM: number, step = SNAP_STEP_M): number {
  if (step <= 0) return Math.round(Math.max(0, valueM) * 100) / 100;
  return Math.round(valueM / step) * step;
}

interface ElementOrigin {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly locked: boolean;
}

interface ElementDragState {
  readonly mode: 'element';
  readonly pointerStartM: { readonly x: number; readonly y: number };
  readonly startPxX: number;
  readonly startPxY: number;
  readonly altClone: boolean;
  origins: readonly ElementOrigin[];
  moved: boolean;
}

interface MarqueeDragState {
  readonly mode: 'marquee';
  readonly startPxX: number;
  readonly startPxY: number;
  readonly startM: { readonly x: number; readonly y: number };
  moved: boolean;
}

type ActivePointerState = ElementDragState | MarqueeDragState;

interface MarqueeRectPx {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

function boardExtent(plan: SeatingPlan): { readonly width: number; readonly height: number } {
  const boxes = [
    ...plan.tables.map((table) => {
      const bounds = rotatedBounds(effectiveMetrics(table), table.rotation);
      return { right: table.x + bounds.width, bottom: table.y + bounds.height };
    }),
    ...plan.fixtures.map((fixture) => {
      const bounds = rotatedBounds(fixtureMetrics(fixture), fixture.rotation);
      return { right: fixture.x + bounds.width, bottom: fixture.y + bounds.height };
    }),
  ];
  const maxRight = Math.max(10, ...boxes.map((box) => box.right));
  const maxBottom = Math.max(8, ...boxes.map((box) => box.bottom));
  return {
    width: Math.round((maxRight + BOARD_PADDING_M) * METERS_TO_PX),
    height: Math.max(BOARD_MIN_HEIGHT_PX, Math.round((maxBottom + BOARD_PADDING_M) * METERS_TO_PX)),
  };
}

function buildGridBackground(snapCm: GridSnapCm): { readonly backgroundImage: string; readonly backgroundSize: string } {
  const subStepPx = snapCm === 10 ? METERS_TO_PX / 10 : snapCm === 25 ? METERS_TO_PX / 4 : METERS_TO_PX / 2;
  const finePx = METERS_TO_PX / 10;
  return {
    backgroundImage: [
      'linear-gradient(to right, rgba(236,182,19,0.13) 1px, transparent 1px)',
      'linear-gradient(to bottom, rgba(236,182,19,0.13) 1px, transparent 1px)',
      'linear-gradient(to right, rgba(255,255,255,0.09) 1px, transparent 1px)',
      'linear-gradient(to bottom, rgba(255,255,255,0.09) 1px, transparent 1px)',
      'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px)',
      'linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
    ].join(', '),
    backgroundSize: [
      `${METERS_TO_PX}px ${METERS_TO_PX}px`,
      `${METERS_TO_PX}px ${METERS_TO_PX}px`,
      `${subStepPx}px ${subStepPx}px`,
      `${subStepPx}px ${subStepPx}px`,
      `${finePx}px ${finePx}px`,
      `${finePx}px ${finePx}px`,
    ].join(', '),
  };
}

function collectOrigins(plan: SeatingPlan, ids: readonly string[]): readonly ElementOrigin[] {
  const idSet = new Set(ids);
  const origins: ElementOrigin[] = [];
  for (const table of plan.tables) {
    if (idSet.has(table.id)) {
      origins.push({ id: table.id, x: table.x, y: table.y, locked: table.locked === true });
    }
  }
  for (const fixture of plan.fixtures) {
    if (idSet.has(fixture.id)) {
      origins.push({ id: fixture.id, x: fixture.x, y: fixture.y, locked: fixture.locked === true });
    }
  }
  return origins;
}

function selectElementsInBox(
  plan: SeatingPlan,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): readonly string[] {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  const matched: string[] = [];

  for (const table of plan.tables) {
    const m = effectiveMetrics(table);
    if (table.x + m.width >= minX && table.x <= maxX && table.y + m.height >= minY && table.y <= maxY) {
      matched.push(table.id);
    }
  }
  for (const fixture of plan.fixtures) {
    const m = fixtureMetrics(fixture);
    if (fixture.x + m.width >= minX && fixture.x <= maxX && fixture.y + m.height >= minY && fixture.y <= maxY) {
      matched.push(fixture.id);
    }
  }
  return matched;
}

export default function SeatingBoard({
  plan,
  selectedIds,
  snapCm,
  corridorAudit,
  viewMode = '2d',
  onViewModeChange,
  onFocusTable,
  underlay = null,
  rulerEnabled = false,
  onRulerComplete,
  onRulerPointsChange,
  onSelectIds,
  onMoveBatch,
  onDuplicateForDrag,
  onDragStart,
  onDragEnd,
  onSeatClick,
  onDropGuest,
}: SeatingBoardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<ActivePointerState | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRectPx | null>(null);
  // Cinta Métrica Libre: dos puntos en px de tablero y la distancia cerrada.
  const [rulerPoints, setRulerPoints] = useState<readonly { readonly x: number; readonly y: number }[]>([]);
  const [rulerDistanceM, setRulerDistanceM] = useState<number | null>(null);

  // Al desactivar la cinta métrica se limpian los puntos para no dejar restos.
  useEffect(() => {
    if (!rulerEnabled) {
      setRulerPoints([]);
      setRulerDistanceM(null);
    }
  }, [rulerEnabled]);

  const floorMaterial: FloorMaterial = plan.floorMaterial ?? 'obsidian-cad';
  const floorSpec = FLOOR_MATERIAL_SPECS[floorMaterial];
  const extent = useMemo(() => boardExtent(plan), [plan]);
  const renderables = useMemo(() => sortRenderablesByLayer(plan), [plan]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const gridStyle = useMemo(() => buildGridBackground(snapCm), [snapCm]);

  const pointerToMeters = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const board = boardRef.current;
      if (board === null) return null;
      const rect = board.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        x: ((clientX - rect.left) / rect.width) * (extent.width / METERS_TO_PX),
        y: ((clientY - rect.top) / rect.height) * (extent.height / METERS_TO_PX),
      };
    },
    [extent.height, extent.width],
  );

  const handleElementPointerDown = useCallback(
    (event: React.PointerEvent<HTMLElement>, id: string) => {
      event.stopPropagation();
      // En modo Cinta Métrica los clics miden, no arrastran elementos.
      if (rulerEnabled) return;
      const board = boardRef.current;
      if (board === null) return;
      const spot = pointerToMeters(event.clientX, event.clientY);
      if (spot === null) return;

      let activeSelection: readonly string[];
      if (event.shiftKey) {
        activeSelection = selectedSet.has(id)
          ? selectedIds.filter((existing) => existing !== id)
          : [...selectedIds, id];
        onSelectIds(activeSelection);
        return;
      }

      activeSelection = selectedSet.has(id) ? selectedIds : [id];
      if (!selectedSet.has(id)) {
        onSelectIds(activeSelection);
      }

      const origins = collectOrigins(plan, activeSelection);
      pointerRef.current = {
        mode: 'element',
        pointerStartM: spot,
        startPxX: event.clientX,
        startPxY: event.clientY,
        altClone: event.altKey,
        origins,
        moved: false,
      };
      board.setPointerCapture(event.pointerId);
    },
    [onSelectIds, plan, pointerToMeters, rulerEnabled, selectedIds, selectedSet],
  );

  const handleBoardPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return;
      const board = boardRef.current;
      if (board === null) return;
      const spot = pointerToMeters(event.clientX, event.clientY);
      if (spot === null) return;

      // Cinta Métrica Libre: primer clic fija el origen, segundo cierra la medición.
      if (rulerEnabled) {
        const px = { x: spot.x * METERS_TO_PX, y: spot.y * METERS_TO_PX };
        if (rulerPoints.length === 1) {
          const origin = rulerPoints[0]!;
          const distPx = Math.hypot(px.x - origin.x, px.y - origin.y);
          const distM = Math.round((distPx / METERS_TO_PX) * 100) / 100;
          const nextPoints: readonly { readonly x: number; readonly y: number }[] = [origin, px];
          setRulerPoints(nextPoints);
          setRulerDistanceM(distM);
          onRulerComplete?.(distM);
          onRulerPointsChange?.(nextPoints);
        } else {
          const nextPoints: readonly { readonly x: number; readonly y: number }[] = [px];
          setRulerPoints(nextPoints);
          setRulerDistanceM(null);
          onRulerComplete?.(0);
          onRulerPointsChange?.(nextPoints);
        }
        return;
      }

      if (!event.shiftKey) onSelectIds([]);
      pointerRef.current = {
        mode: 'marquee',
        startPxX: event.clientX,
        startPxY: event.clientY,
        startM: spot,
        moved: false,
      };
      board.setPointerCapture(event.pointerId);
    },
    [onRulerComplete, onRulerPointsChange, onSelectIds, pointerToMeters, rulerEnabled, rulerPoints],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const state = pointerRef.current;
      if (state === null) return;

      if (!state.moved) {
        const travelled = Math.hypot(event.clientX - state.startPxX, event.clientY - state.startPxY);
        if (travelled < DRAG_THRESHOLD_PX) return;
        state.moved = true;

        if (state.mode === 'element') {
          if (state.altClone) {
            const sourceIds = state.origins.map((item) => item.id);
            const clonedIds = onDuplicateForDrag(sourceIds);
            if (clonedIds.length > 0) {
              state.origins = clonedIds.map((cloneId, idx) => ({
                id: cloneId,
                x: state.origins[idx]?.x ?? 0,
                y: state.origins[idx]?.y ?? 0,
                locked: false,
              }));
            }
          }
          onDragStart?.();
        }
      }

      const spot = pointerToMeters(event.clientX, event.clientY);
      if (spot === null) return;

      if (state.mode === 'marquee') {
        const x1 = Math.min(state.startM.x, spot.x) * METERS_TO_PX;
        const y1 = Math.min(state.startM.y, spot.y) * METERS_TO_PX;
        const w = Math.abs(spot.x - state.startM.x) * METERS_TO_PX;
        const h = Math.abs(spot.y - state.startM.y) * METERS_TO_PX;
        setMarqueeRect({ left: x1, top: y1, width: w, height: h });
        return;
      }

      const dx = spot.x - state.pointerStartM.x;
      const dy = spot.y - state.pointerStartM.y;
      const updates = state.origins
        .filter((origin) => !origin.locked)
        .map((origin) => ({
          id: origin.id,
          x: snapMeters(origin.x + dx, snapCm),
          y: snapMeters(origin.y + dy, snapCm),
        }));
      if (updates.length > 0) {
        onMoveBatch(updates);
      }
    },
    [onDragStart, onDuplicateForDrag, onMoveBatch, pointerToMeters, snapCm],
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const board = boardRef.current;
      if (board !== null && board.hasPointerCapture(event.pointerId)) {
        board.releasePointerCapture(event.pointerId);
      }
      const state = pointerRef.current;
      pointerRef.current = null;
      setMarqueeRect(null);
      if (state === null) return;

      if (!state.moved) {
        if (
          state.mode === 'element' &&
          !state.altClone &&
          state.origins.length === 1 &&
          onFocusTable !== undefined
        ) {
          const clickedId = state.origins[0]!.id;
          if (plan.tables.some((table) => table.id === clickedId)) {
            onFocusTable(clickedId);
          }
        }
        return;
      }

      if (state.mode === 'marquee') {
        const spot = pointerToMeters(event.clientX, event.clientY);
        if (spot !== null) {
          const hits = selectElementsInBox(plan, state.startM.x, state.startM.y, spot.x, spot.y);
          onSelectIds(hits);
        }
        return;
      }
      onDragEnd?.();
    },
    [onDragEnd, onFocusTable, onSelectIds, plan, pointerToMeters],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>, tableId: string) => {
      event.preventDefault();
      const guestId = event.dataTransfer.getData('text/ear-guest-id');
      if (guestId === '') return;
      const table = plan.tables.find((candidate) => candidate.id === tableId);
      if (table === undefined) return;
      for (let seat = 0; seat < table.seats; seat += 1) {
        if (guestAtSeat(plan, tableId, seat) === null) {
          onDropGuest(guestId, tableId, seat);
          return;
        }
      }
    },
    [onDropGuest, plan],
  );

  const is3D = viewMode === '3d';

  return (
    <section aria-label="Plano interactivo CAD del salón" className="space-y-3 print:hidden">
      <div className="rounded-[2px] border border-white/15 bg-[#0D0F14] p-3 sm:p-4">
        {/* Regla superior: selector Vista 2D | Vista 3D + escala real */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3 px-1 text-xs text-[#ADADAD]">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Modo de vista del plano"
              className="inline-flex items-center rounded-[2px] border border-white/15 bg-[#050609] p-0.5"
            >
              <button
                type="button"
                data-testid="seating-view-2d"
                aria-pressed={!is3D}
                onClick={() => onViewModeChange?.('2d')}
                className={`rounded-[2px] px-3 py-1.5 spector-mono text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                  !is3D
                    ? 'bg-[#E5412D] font-semibold text-white'
                    : 'text-[#ADADAD] hover:text-[#F2F2F2]'
                }`}
              >
                Vista 2D
              </button>
              <button
                type="button"
                data-testid="seating-view-3d"
                aria-pressed={is3D}
                onClick={() => onViewModeChange?.('3d')}
                className={`rounded-[2px] px-3 py-1.5 spector-mono text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                  is3D
                    ? 'bg-[#E5412D] font-semibold text-white'
                    : 'text-[#ADADAD] hover:text-[#F2F2F2]'
                }`}
              >
                Vista 3D
              </button>
            </div>
            <span>
              {is3D ? 'Perspectiva 3D GPU' : 'Lienzo 2D'} · rejilla {snapCm === 0 ? 'libre' : `${snapCm} cm`} · pavimento{' '}
              <strong className="font-semibold text-[#F2F2F2]">{floorSpec.label}</strong>
            </span>
          </div>
          <span className="spector-mono tabular-nums text-[#F2F2F2]/80">
            {Math.round(extent.width / METERS_TO_PX)} × {Math.round(extent.height / METERS_TO_PX)} m
          </span>
        </div>

        {/* Barra de estado flotante sobre el lienzo */}
        <div className="pointer-events-none sticky top-20 z-20 mb-2 flex justify-center">
          <div className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[2px] border border-white/15 bg-[#050609]/95 px-4 py-2 text-xs text-[#F2F2F2]/85">
            <span className="tabular-nums">{plan.tables.length} mesas</span>
            <span className="tabular-nums">{plan.fixtures.length} elementos</span>
            <span className="tabular-nums">{plan.pax} pax objetivo</span>
            {corridorAudit.minClearanceCm !== null ? (
              <span
                data-testid="seating-corridor-metric"
                className={`inline-flex items-center gap-1 tabular-nums ${
                  corridorAudit.ok
                    ? 'text-[#57d99a]'
                    : corridorAudit.minClearanceCm < 35
                      ? 'font-semibold text-[#ef4444]'
                      : 'font-semibold text-[#f59e0b]'
                }`}
              >
                {!corridorAudit.ok ? <AlertTriangle size={12} aria-hidden="true" /> : null}
                Pasillo mín: {corridorAudit.minClearanceCm} cm
              </span>
            ) : null}
            {selectedIds.length > 0 ? (
              <span className="text-[#FFEEC8]">
                {selectedIds.length === 1 ? '1 seleccionado' : `${selectedIds.length} seleccionados`}
              </span>
            ) : null}
            {rulerEnabled ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-[#FFEEC8]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FFEEC8] animate-pulse" aria-hidden="true" />
                Cinta métrica: {rulerPoints.length === 0 ? 'clic en el origen' : 'clic en el segundo punto'}
              </span>
            ) : null}
          </div>
        </div>

        <div
          className="overflow-x-auto overflow-y-hidden py-4"
          style={{ perspective: '1200px', minHeight: extent.height + 32 }}
        >
          <div
            ref={boardRef}
            data-testid="seating-board"
            data-view-mode={viewMode}
            data-floor-material={floorMaterial}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerDown={handleBoardPointerDown}
            className="relative isolate mx-auto overflow-hidden touch-none select-none rounded-[2px] border border-white/15 bg-[#050609]"
            style={{
              width: extent.width,
              height: extent.height,
              transform: is3D ? 'rotateX(44deg) rotateZ(-8deg) scale(0.92)' : 'none',
              transformStyle: is3D ? 'preserve-3d' : 'flat',
              transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 420ms ease',
              boxShadow: is3D
                ? '0 36px 70px rgba(0,0,0,0.75), 0 8px 0 rgba(255,238,200,0.14)'
                : undefined,
            }}
          >
            {/* Pavimento arquitectónico paramétrico (7 patrones SVG + gradiente ambiental radial) */}
            <svg
              aria-hidden="true"
              data-testid="seating-floor-surface"
              data-floor-material={floorMaterial}
              width={extent.width}
              height={extent.height}
              className="pointer-events-none absolute inset-0"
              style={{ zIndex: 0 }}
            >
              <defs>
                {/* 1 · CAD Obsidian (negro técnico OLED con retícula micro-técnica) */}
                <pattern
                  id="floor-pat-obsidian-cad"
                  width={46}
                  height={46}
                  patternUnits="userSpaceOnUse"
                >
                  <rect width={46} height={46} fill={FLOOR_MATERIAL_SPECS['obsidian-cad'].baseHex} />
                  <path
                    d="M 46 0 L 0 0 0 46"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['obsidian-cad'].strokeHex}
                    strokeWidth={0.65}
                    opacity={0.55}
                  />
                  <circle cx={0} cy={0} r={1.1} fill="#FFEEC8" opacity={0.22} />
                  <circle cx={23} cy={23} r={0.7} fill={FLOOR_MATERIAL_SPECS['obsidian-cad'].accentHex} opacity={0.9} />
                </pattern>

                {/* 2 · Tarima de roble (lamas escalonadas con vetas orgánicas y juntas) */}
                <pattern
                  id="floor-pat-oak-deck"
                  width={184}
                  height={48}
                  patternUnits="userSpaceOnUse"
                >
                  <rect width={184} height={48} fill={FLOOR_MATERIAL_SPECS['oak-deck'].baseHex} />
                  {/* Lamas con ligera variación tonal en roble noble */}
                  <rect x={0} y={0} width={116} height={16} fill={FLOOR_MATERIAL_SPECS['oak-deck'].accentHex} opacity={0.5} />
                  <rect x={116} y={0} width={68} height={16} fill="#463322" opacity={0.6} />
                  <rect x={0} y={16} width={54} height={16} fill="#352619" opacity={0.65} />
                  <rect x={54} y={16} width={130} height={16} fill={FLOOR_MATERIAL_SPECS['oak-deck'].accentHex} opacity={0.42} />
                  <rect x={0} y={32} width={144} height={16} fill="#443121" opacity={0.55} />
                  <rect x={144} y={32} width={40} height={16} fill="#332418" opacity={0.68} />
                  {/* Vetas longitudinales de madera */}
                  <path
                    d="M 0 5 Q 48 2 96 6 T 184 5 M 0 11 Q 62 14 128 10 T 184 12"
                    fill="none"
                    stroke="#6b5037"
                    strokeWidth={0.75}
                    opacity={0.38}
                  />
                  <path
                    d="M 0 21 Q 44 18 92 22 T 184 20 M 0 27 Q 68 30 136 26 T 184 28"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['oak-deck'].strokeHex}
                    strokeWidth={0.75}
                    opacity={0.45}
                  />
                  <path
                    d="M 0 37 Q 58 34 114 38 T 184 36 M 0 43 Q 50 46 108 42 T 184 44"
                    fill="none"
                    stroke="#6b5037"
                    strokeWidth={0.7}
                    opacity={0.35}
                  />
                  {/* Nudo sutil en lama central */}
                  <ellipse cx={86} cy={24} rx={5.5} ry={2.1} fill="none" stroke="#241910" strokeWidth={0.75} opacity={0.55} />
                  {/* Juntas horizontales y testas escalonadas */}
                  <path
                    d="M 0 16 H 184 M 0 32 H 184 M 0 48 H 184 M 116 0 V 16 M 54 16 V 32 M 144 32 V 48"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['oak-deck'].strokeHex}
                    strokeWidth={1}
                    opacity={0.85}
                  />
                </pattern>

                {/* 3 · Tarima de nogal oscuro (lamas nobles de nogal ahumado) */}
                <pattern
                  id="floor-pat-walnut-deck"
                  width={184}
                  height={48}
                  patternUnits="userSpaceOnUse"
                >
                  <rect width={184} height={48} fill={FLOOR_MATERIAL_SPECS['walnut-deck'].baseHex} />
                  <rect x={0} y={0} width={96} height={16} fill="#211610" opacity={0.62} />
                  <rect x={96} y={0} width={88} height={16} fill={FLOOR_MATERIAL_SPECS['walnut-deck'].accentHex} opacity={0.55} />
                  <rect x={0} y={16} width={140} height={16} fill="#2e2018" opacity={0.58} />
                  <rect x={140} y={16} width={44} height={16} fill="#1f140f" opacity={0.65} />
                  <rect x={0} y={32} width={66} height={16} fill={FLOOR_MATERIAL_SPECS['walnut-deck'].accentHex} opacity={0.48} />
                  <rect x={66} y={32} width={118} height={16} fill="#291c15" opacity={0.55} />
                  {/* Vetas satinadas cálidas */}
                  <path
                    d="M 0 5 Q 52 8 106 4 T 184 6 M 0 12 Q 46 9 102 13 T 184 11"
                    fill="none"
                    stroke="#52392b"
                    strokeWidth={0.75}
                    opacity={0.42}
                  />
                  <path
                    d="M 0 21 Q 64 24 124 20 T 184 22 M 0 28 Q 50 25 110 29 T 184 27"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['walnut-deck'].strokeHex}
                    strokeWidth={0.85}
                    opacity={0.58}
                  />
                  <path
                    d="M 0 38 Q 56 35 116 39 T 184 37 M 0 44 Q 48 41 104 45 T 184 43"
                    fill="none"
                    stroke="#52392b"
                    strokeWidth={0.7}
                    opacity={0.36}
                  />
                  <path
                    d="M 0 16 H 184 M 0 32 H 184 M 0 48 H 184 M 96 0 V 16 M 140 16 V 32 M 66 32 V 48"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['walnut-deck'].strokeHex}
                    strokeWidth={1.05}
                    opacity={0.88}
                  />
                </pattern>

                {/* 4 · Césped exterior (franjas de siega sutiles y briznas botánicas) */}
                <pattern
                  id="floor-pat-lawn-grass"
                  width={64}
                  height={64}
                  patternUnits="userSpaceOnUse"
                >
                  <rect width={64} height={64} fill={FLOOR_MATERIAL_SPECS['lawn-grass'].baseHex} />
                  <rect x={0} y={0} width={32} height={64} fill={FLOOR_MATERIAL_SPECS['lawn-grass'].accentHex} opacity={0.45} />
                  {/* Briznas orgánicas en dos capas cromáticas */}
                  <path
                    d="M 7 14 L 9 8 M 11 15 L 14 9 M 24 22 L 22 15 M 28 23 L 31 17 M 44 12 L 47 6 M 53 18 L 51 11 M 14 44 L 16 37 M 20 46 L 23 40 M 38 38 L 36 31 M 49 48 L 52 41 M 58 55 L 55 48 M 9 59 L 12 53"
                    fill="none"
                    stroke="#33593e"
                    strokeWidth={0.95}
                    strokeLinecap="round"
                    opacity={0.55}
                  />
                  <path
                    d="M 16 28 L 15 22 M 35 16 L 37 10 M 56 32 L 59 26 M 28 54 L 26 48 M 43 58 L 46 52 M 4 36 L 7 31"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['lawn-grass'].strokeHex}
                    strokeWidth={0.9}
                    strokeLinecap="round"
                    opacity={0.68}
                  />
                  <circle cx={19} cy={12} r={0.8} fill="#5b8f68" opacity={0.28} />
                  <circle cx={48} cy={35} r={0.75} fill="#5b8f68" opacity={0.24} />
                  <circle cx={31} cy={43} r={0.85} fill="#0c170f" opacity={0.45} />
                </pattern>

                {/* 5 · Microcemento pulido (llaneado mineral con juntas arquitectónicas) */}
                <pattern
                  id="floor-pat-microcement"
                  width={138}
                  height={138}
                  patternUnits="userSpaceOnUse"
                >
                  <rect width={138} height={138} fill={FLOOR_MATERIAL_SPECS['microcement'].baseHex} />
                  {/* Aguas sutiles de llana artesanal */}
                  <ellipse cx={36} cy={34} rx={34} ry={19} fill={FLOOR_MATERIAL_SPECS['microcement'].accentHex} opacity={0.45} />
                  <ellipse cx={104} cy={88} rx={38} ry={22} fill={FLOOR_MATERIAL_SPECS['microcement'].accentHex} opacity={0.38} />
                  <ellipse cx={44} cy={106} rx={28} ry={14} fill={FLOOR_MATERIAL_SPECS['microcement'].strokeHex} opacity={0.42} />
                  <ellipse cx={108} cy={28} rx={24} ry={15} fill={FLOOR_MATERIAL_SPECS['microcement'].strokeHex} opacity={0.36} />
                  {/* Microárido mineral */}
                  <circle cx={22} cy={62} r={0.75} fill="#ffffff" opacity={0.14} />
                  <circle cx={78} cy={44} r={0.8} fill="#141518" opacity={0.4} />
                  <circle cx={116} cy={112} r={0.7} fill="#ffffff" opacity={0.12} />
                  <circle cx={58} cy={122} r={0.85} fill="#141518" opacity={0.38} />
                  {/* Juntas de dilatación arquitectónica */}
                  <path
                    d="M 138 0 L 0 0 0 138"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['microcement'].strokeHex}
                    strokeWidth={1.1}
                    opacity={0.85}
                  />
                  <path d="M 1.2 1.2 H 137 M 1.2 1.2 V 137" fill="none" stroke="#ffffff" strokeWidth={0.5} opacity={0.1} />
                </pattern>

                {/* 6 · Moqueta nupcial (tejido fino de urdimbre y trama aterciopelada) */}
                <pattern
                  id="floor-pat-wedding-carpet"
                  width={24}
                  height={24}
                  patternUnits="userSpaceOnUse"
                >
                  <rect width={24} height={24} fill={FLOOR_MATERIAL_SPECS['wedding-carpet'].baseHex} />
                  {/* Trama textil cruzada fina */}
                  <path
                    d="M 0 4 H 24 M 0 10 H 24 M 0 16 H 24 M 0 22 H 24"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['wedding-carpet'].strokeHex}
                    strokeWidth={0.7}
                    opacity={0.62}
                  />
                  <path
                    d="M 4 0 V 24 M 10 0 V 24 M 16 0 V 24 M 22 0 V 24"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['wedding-carpet'].accentHex}
                    strokeWidth={0.7}
                    opacity={0.58}
                  />
                  {/* Sarga diagonal delicada */}
                  <path
                    d="M 0 12 L 12 0 M 0 24 L 24 0 M 12 24 L 24 12"
                    fill="none"
                    stroke="#6b4456"
                    strokeWidth={0.55}
                    opacity={0.28}
                  />
                </pattern>

                {/* 7 · Baldosa rústica de caserío (lajas de piedra natural con llaga) */}
                <pattern
                  id="floor-pat-caserio-stone"
                  width={120}
                  height={120}
                  patternUnits="userSpaceOnUse"
                >
                  <rect width={120} height={120} fill={FLOOR_MATERIAL_SPECS['caserio-stone'].strokeHex} />
                  {/* Lajas aparejadas con variación mineral */}
                  <rect x={2} y={2} width={56} height={36} rx={1.5} fill={FLOOR_MATERIAL_SPECS['caserio-stone'].baseHex} />
                  <rect x={61} y={2} width={57} height={36} rx={1.5} fill={FLOOR_MATERIAL_SPECS['caserio-stone'].accentHex} />
                  <rect x={2} y={41} width={36} height={37} rx={1.5} fill="#262420" />
                  <rect x={41} y={41} width={48} height={37} rx={1.5} fill={FLOOR_MATERIAL_SPECS['caserio-stone'].baseHex} />
                  <rect x={92} y={41} width={26} height={37} rx={1.5} fill="#36332e" />
                  <rect x={2} y={81} width={64} height={37} rx={1.5} fill={FLOOR_MATERIAL_SPECS['caserio-stone'].accentHex} />
                  <rect x={69} y={81} width={49} height={37} rx={1.5} fill="#312e29" />
                  {/* Bisel sutil y veta mineral */}
                  <path
                    d="M 4 4 H 56 M 63 4 H 116 M 4 43 H 36 M 43 43 H 87 M 4 83 H 64 M 71 83 H 116"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={0.55}
                    opacity={0.11}
                  />
                  <path
                    d="M 14 22 Q 26 18 40 24 M 74 17 Q 92 22 106 16 M 52 60 Q 66 56 80 63 M 20 98 Q 38 103 54 96"
                    fill="none"
                    stroke={FLOOR_MATERIAL_SPECS['caserio-stone'].strokeHex}
                    strokeWidth={0.7}
                    opacity={0.55}
                  />
                </pattern>

                {/* Iluminación ambiental radial sutil sobre todo el plano */}
                <radialGradient id="floor-ambient-vignette" cx="50%" cy="42%" r="68%">
                  <stop
                    offset="0%"
                    stopColor="#ffffff"
                    stopOpacity={floorMaterial === 'obsidian-cad' ? 0.04 : 0.09}
                  />
                  <stop offset="58%" stopColor="#000000" stopOpacity={0.04} />
                  <stop offset="100%" stopColor="#000000" stopOpacity={0.32} />
                </radialGradient>
              </defs>
              <rect x={0} y={0} width={extent.width} height={extent.height} fill={`url(#floor-pat-${floorMaterial})`} />
              <rect x={0} y={0} width={extent.width} height={extent.height} fill="url(#floor-ambient-vignette)" />
            </svg>

            {/* Rejilla milimétrica conmutable (10 / 25 / 50 cm / Libre) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ ...gridStyle, zIndex: 1 }}
            />

            {/* CALCO DE PLANO ARQUITECTÓNICO (Imagen PNG/JPG/WebP o PDF en <foreignObject>) */}
            {underlay !== null ? (
              underlay.kind === 'pdf' ? (
                <>
                  <svg
                    data-testid="seating-underlay-pdf"
                    width={extent.width}
                    height={extent.height}
                    className="pointer-events-none absolute left-0 top-0 select-none overflow-hidden"
                    style={{ zIndex: 2 }}
                  >
                    <g
                      opacity={underlay.opacity}
                      transform={`translate(${underlay.originX}, ${underlay.originY}) scale(${underlay.scale}) translate(${-underlay.originX}, ${-underlay.originY})`}
                    >
                      <foreignObject
                        x={0}
                        y={0}
                        width={underlay.naturalWidth}
                        height={underlay.naturalHeight}
                        className="pointer-events-none"
                      >
                        <object
                          data={underlay.dataUrl}
                          type="application/pdf"
                          aria-label={`Plano PDF de sala: ${underlay.name}`}
                          style={{
                            width: `${underlay.naturalWidth}px`,
                            height: `${underlay.naturalHeight}px`,
                            pointerEvents: 'none',
                            display: 'block',
                            border: 'none',
                          }}
                        >
                          <div className="flex h-full w-full items-center justify-center bg-[#0A0A0E]/80 p-6 font-mono text-xs text-[#C9C4B8]">
                            Plano PDF cargado ({underlay.name}) · listo para calibrar con 2 clics.
                          </div>
                        </object>
                      </foreignObject>
                    </g>
                  </svg>
                  <div
                    data-testid="seating-underlay-pdf-badge"
                    className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-md border border-[#FFEEC8]/50 bg-[#07070a]/90 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFEEC8]"
                    style={{ zIndex: 5 }}
                  >
                    <span>PDF</span>
                    <span className="max-w-[180px] truncate font-normal normal-case text-[#C9C4B8]">
                      {underlay.name}
                    </span>
                    {underlay.locked === true ? <Lock size={10} aria-hidden="true" /> : null}
                  </div>
                </>
              ) : (
                <img
                  data-testid="seating-underlay-image"
                  src={underlay.dataUrl}
                  alt={`Plano de sala: ${underlay.name}`}
                  draggable={false}
                  className="pointer-events-none absolute left-0 top-0 select-none"
                  style={{
                    width: underlay.naturalWidth,
                    height: underlay.naturalHeight,
                    opacity: underlay.opacity,
                    transform: `scale(${underlay.scale})`,
                    transformOrigin: `${underlay.originX}px ${underlay.originY}px`,
                    zIndex: 2,
                  }}
                />
              )
            ) : null}

            {/* Orden estricto de 6 capas CAD: floor -> structure -> furniture -> seating -> decor -> overhead */}
            {renderables.map((entry, renderIndex) => {
              const zIndex = (layerRank(entry.layer) + 1) * 100 + renderIndex;
              const isSelected = selectedSet.has(entry.id);

              if (entry.kind === 'fixture') {
                const fixture = entry.element;
                return (
                  <div
                    key={fixture.id}
                    className="absolute transition-[transform,filter] duration-300"
                    style={{
                      left: fixture.x * METERS_TO_PX - 4,
                      top: fixture.y * METERS_TO_PX - 4,
                      zIndex,
                      transform: is3D ? 'translateZ(10px)' : undefined,
                      filter: is3D ? 'drop-shadow(0 10px 8px rgba(0,0,0,0.55))' : undefined,
                    }}
                    data-fixture-id={fixture.id}
                    data-layer={entry.layer}
                    data-locked={fixture.locked === true ? 'true' : 'false'}
                    onPointerDown={(event) => handleElementPointerDown(event, fixture.id)}
                  >
                    <FixtureGlyph
                      fixture={fixture}
                      metersToPx={METERS_TO_PX}
                      selected={isSelected}
                      onSelect={(targetId) => onSelectIds([targetId])}
                    />
                  </div>
                );
              }

              const table = entry.element;
              const occupants = Array.from({ length: table.seats }, (_unused, seat) =>
                guestAtSeat(plan, table.id, seat),
              );
              const tableDietary = Array.from(
                new Set(occupants.flatMap((guest) => (guest?.dietary ?? []) as readonly DietaryTag[])),
              );
              return (
                <div
                  key={table.id}
                  className="absolute cursor-pointer transition-[transform,filter] duration-300"
                  style={{
                    left: table.x * METERS_TO_PX - GLYPH_PAD_PX,
                    top: table.y * METERS_TO_PX - GLYPH_PAD_PX,
                    zIndex,
                    transform: is3D ? 'translateZ(18px)' : undefined,
                    filter: is3D ? 'drop-shadow(0 14px 12px rgba(0,0,0,0.65))' : undefined,
                  }}
                  data-table-id={table.id}
                  data-layer={entry.layer}
                  data-locked={table.locked === true ? 'true' : 'false'}
                  onPointerDown={(event) => handleElementPointerDown(event, table.id)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                  }}
                  onDrop={(event) => handleDrop(event, table.id)}
                >
                  <TableGlyph
                    table={table}
                    metersToPx={METERS_TO_PX}
                    selected={isSelected}
                    occupants={occupants}
                    dietary={tableDietary}
                    onSelect={(targetId) => onSelectIds([targetId])}
                    onSeatClick={onSeatClick}
                  />
                  {table.locked === true ? (
                    <span
                      title="Mesa bloqueada"
                      className="pointer-events-none absolute right-2 top-2 inline-flex items-center rounded bg-[#07070a]/90 p-0.5 text-[#FFEEC8] ring-1 ring-[#FFEEC8]/40"
                    >
                      <Lock size={10} aria-hidden="true" />
                    </span>
                  ) : null}
                  {table.chairStyle !== undefined ? (
                    <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 rounded bg-[#07070a]/85 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider text-[#C9C4B8] ring-1 ring-white/10">
                      {CHAIR_STYLE_LABEL[table.chairStyle]}
                    </span>
                  ) : null}
                </div>
              );
            })}

            {/* Alertas visuales de pasillo < 60 cm en tiempo real: ámbar (#f59e0b) / rojo (#ef4444) */}
            {corridorAudit.warnings.slice(0, 12).map((warning) => {
              const isCritical = warning.distanceCm < 35;
              return (
                <div
                  key={`${warning.aId}-${warning.bId}`}
                  data-testid="corridor-warning-marker"
                  data-severity={isCritical ? 'critical' : 'warning'}
                  title={`Pasillo estrecho entre ${warning.aLabel} y ${warning.bLabel}: ${warning.distanceCm} cm (< ${corridorAudit.thresholdCm} cm)`}
                  className={`pointer-events-none absolute inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums shadow-sm ${
                    isCritical
                      ? 'border-[#ef4444] bg-[#24060b]/95 text-[#fca5a5]'
                      : 'border-[#f59e0b] bg-[#241604]/95 text-[#fde68a]'
                  }`}
                  style={{
                    left: warning.midX * METERS_TO_PX,
                    top: warning.midY * METERS_TO_PX,
                    zIndex: 850,
                  }}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${isCritical ? 'bg-[#ef4444]' : 'bg-[#f59e0b]'}`}
                  />
                  {warning.distanceCm} cm
                </div>
              );
            })}

            {/* Rectángulo de selección múltiple (marquee) */}
            {marqueeRect !== null ? (
              <div
                aria-hidden="true"
                data-testid="seating-marquee"
                className="pointer-events-none absolute border border-dashed border-[#FFEEC8] bg-[#FFEEC8]/15"
                style={{
                  left: marqueeRect.left,
                  top: marqueeRect.top,
                  width: marqueeRect.width,
                  height: marqueeRect.height,
                  zIndex: 900,
                }}
              />
            ) : null}

            {/* Cinta Métrica Libre: línea + cota de distancia entre dos clics */}
            {rulerEnabled && rulerPoints.length === 1 ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{ left: rulerPoints[0]!.x, top: rulerPoints[0]!.y, zIndex: 950 }}
              >
                <span className="inline-flex h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FFEEC8] bg-[#FFEEC8]/30" />
              </div>
            ) : null}
            {rulerEnabled && rulerPoints.length === 2 && rulerDistanceM !== null ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0"
                style={{ zIndex: 950 }}
              >
                <svg
                  width={extent.width}
                  height={extent.height}
                  className="absolute left-0 top-0"
                  style={{ overflow: 'visible' }}
                >
                  <line
                    x1={rulerPoints[0]!.x}
                    y1={rulerPoints[0]!.y}
                    x2={rulerPoints[1]!.x}
                    y2={rulerPoints[1]!.y}
                    stroke="#FFEEC8"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                  />
                  <circle cx={rulerPoints[0]!.x} cy={rulerPoints[0]!.y} r={3} fill="#FFEEC8" />
                  <circle cx={rulerPoints[1]!.x} cy={rulerPoints[1]!.y} r={3} fill="#FFEEC8" />
                </svg>
                <div
                  className="absolute -translate-x-1/2 -translate-y-full rounded-md border border-[#FFEEC8]/50 bg-[#07070a]/95 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#FFEEC8]"
                  style={{
                    left: (rulerPoints[0]!.x + rulerPoints[1]!.x) / 2,
                    top: (rulerPoints[0]!.y + rulerPoints[1]!.y) / 2 - 8,
                  }}
                >
                  {rulerDistanceM >= 1
                    ? `${rulerDistanceM.toFixed(2)} m`
                    : `${Math.round(rulerDistanceM * 100)} cm`}
                </div>
              </div>
            ) : null}

            {plan.tables.length === 0 && plan.fixtures.length === 0 ? (
              <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-[#8E8A80]">
                Sin elementos. Inserta mesas o piezas desde las 7 bibliotecas vectoriales CAD.
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <p className="text-xs text-[#ADADAD]">
        Pulsa una mesa para abrir el modo enfoque · Arrastra para mover (imán {snapCm === 0 ? 'libre' : `${snapCm} cm`}) ·
        Alterna entre Vista 2D y Vista 3D arriba · Alt+Arrastrar o Ctrl+D para duplicar.
      </p>
    </section>
  );
}
