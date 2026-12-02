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
  effectiveMetrics,
  fixtureMetrics,
  guestAtSeat,
  layerRank,
  rotatedBounds,
  snapMeters,
  sortRenderablesByLayer,
  type CorridorAuditResult,
  type DietaryTag,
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
  /** data-URL de la imagen del plano (PNG/JPEG/WebP). */
  readonly dataUrl: string;
  /** Nombre original del fichero subido. */
  readonly name: string;
  /** Opacidad del calco (0..1). */
  readonly opacity: number;
  /** Factor de escala uniforme aplicado al plano (salida del calibrador métrico). */
  readonly scale: number;
  /** Punto de origen (px de tablero) del calibrador métrico: ahí se ancla la escala. */
  readonly originX: number;
  readonly originY: number;
  /** Tamaño natural en píxeles de la imagen subida. */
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
      'linear-gradient(to right, rgba(236,182,19,0.12) 1px, transparent 1px)',
      'linear-gradient(to bottom, rgba(236,182,19,0.12) 1px, transparent 1px)',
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

  const extent = useMemo(() => boardExtent(plan), [plan]);
  const renderables = useMemo(() => sortRenderablesByLayer(plan), [plan]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const gridStyle = useMemo(() => buildGridBackground(snapCm), [snapCm]);

  const pointerToMeters = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const board = boardRef.current;
      if (board === null) return null;
      const rect = board.getBoundingClientRect();
      return { x: (clientX - rect.left) / METERS_TO_PX, y: (clientY - rect.top) / METERS_TO_PX };
    },
    [],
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
      if (state === null || !state.moved) return;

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
    [onDragEnd, onSelectIds, plan, pointerToMeters],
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

  return (
    <section aria-label="Plano interactivo CAD del salón" className="space-y-3 print:hidden">
      <div className="rounded-card border border-[#1E1E26] bg-[#0F0F16] p-3 shadow-inset-hairline sm:p-4">
        {/* Regla superior: escala real y resolución de cuadrícula activa */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#8E8A80]">
          <span>
            Lienzo CAD 2D · rejilla {snapCm === 0 ? 'libre (sin imán)' : `${snapCm} cm`} · 6 capas
          </span>
          <span className="tabular-nums">
            {Math.round(extent.width / METERS_TO_PX)} × {Math.round(extent.height / METERS_TO_PX)} m
          </span>
        </div>

        {/* Barra de estado flotante sobre el lienzo */}
        <div className="pointer-events-none sticky top-20 z-20 mb-2 flex justify-center">
          <div className="glass-panel-sclass pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-1 rounded-pill px-5 py-2 text-xs text-[#C9C4B8]">
            <span className="tabular-nums">{plan.tables.length} mesas</span>
            <span className="tabular-nums">{plan.fixtures.length} elementos</span>
            <span className="tabular-nums">{plan.pax} pax objetivo</span>
            {corridorAudit.minClearanceCm !== null ? (
              <span
                data-testid="seating-corridor-metric"
                className={`inline-flex items-center gap-1 tabular-nums ${
                  corridorAudit.ok ? 'text-[#57d99a]' : 'font-semibold text-[#FF2B44]'
                }`}
              >
                {!corridorAudit.ok ? <AlertTriangle size={12} aria-hidden="true" /> : null}
                Pasillo mín: {corridorAudit.minClearanceCm} cm
              </span>
            ) : null}
            {selectedIds.length > 0 ? (
              <span className="text-[#ecb613]">
                {selectedIds.length === 1 ? '1 seleccionado' : `${selectedIds.length} seleccionados`}
              </span>
            ) : null}
            {rulerEnabled ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-[#ecb613]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#ecb613] animate-pulse" aria-hidden="true" />
                Cinta métrica: {rulerPoints.length === 0 ? 'clic en el origen' : 'clic en el segundo punto'}
              </span>
            ) : null}
          </div>
        </div>

        <div className="overflow-x-auto">
          <div
            ref={boardRef}
            data-testid="seating-board"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerDown={handleBoardPointerDown}
            className="relative isolate mx-auto touch-none select-none rounded-lg border border-[#1E1E26] bg-[#0F0F16]"
            style={{ width: extent.width, height: extent.height }}
          >
            {/* Rejilla milimétrica conmutable */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={gridStyle}
            />

            {/* CALCO DE PLANO ARQUITECTÓNICO (Blueprint Underlay) bajo el mobiliario */}
            {underlay !== null ? (
              <img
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
                  zIndex: 0,
                }}
              />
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
                    className="absolute"
                    style={{
                      left: fixture.x * METERS_TO_PX - 4,
                      top: fixture.y * METERS_TO_PX - 4,
                      zIndex,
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
                  className="absolute"
                  style={{
                    left: table.x * METERS_TO_PX - GLYPH_PAD_PX,
                    top: table.y * METERS_TO_PX - GLYPH_PAD_PX,
                    zIndex,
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
                      className="pointer-events-none absolute right-2 top-2 inline-flex items-center rounded bg-[#07070a]/90 p-0.5 text-[#ecb613] ring-1 ring-[#ecb613]/40"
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

            {/* Alertas visuales de pasillo < 60 cm directamente en el punto estrecho */}
            {corridorAudit.warnings.slice(0, 12).map((warning) => (
              <div
                key={`${warning.aId}-${warning.bId}`}
                data-testid="corridor-warning-marker"
                title={`Pasillo estrecho entre ${warning.aLabel} y ${warning.bLabel}: ${warning.distanceCm} cm (< ${corridorAudit.thresholdCm} cm)`}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#FF2B44] bg-[#24060b]/95 px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums text-[#FF6B7D]"
                style={{
                  left: warning.midX * METERS_TO_PX,
                  top: warning.midY * METERS_TO_PX,
                  zIndex: 850,
                }}
              >
                {warning.distanceCm} cm
              </div>
            ))}

            {/* Rectángulo de selección múltiple (marquee) */}
            {marqueeRect !== null ? (
              <div
                aria-hidden="true"
                data-testid="seating-marquee"
                className="pointer-events-none absolute border border-dashed border-[#ecb613] bg-[#ecb613]/15"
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
                <span className="inline-flex h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#ecb613] bg-[#ecb613]/30" />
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
                    stroke="#ecb613"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                  />
                  <circle cx={rulerPoints[0]!.x} cy={rulerPoints[0]!.y} r={3} fill="#ecb613" />
                  <circle cx={rulerPoints[1]!.x} cy={rulerPoints[1]!.y} r={3} fill="#ecb613" />
                </svg>
                <div
                  className="absolute -translate-x-1/2 -translate-y-full rounded-md border border-[#ecb613]/50 bg-[#07070a]/95 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#ecb613]"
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

      <p className="text-xs text-[#8E8A80]">
        Arrastra para mover (imán {snapCm === 0 ? 'libre' : `${snapCm} cm`}) · Arrastra en vacío o Shift+Clic
        para selección múltiple · Alt+Arrastrar o Ctrl+D para duplicar · Bloquea carpas y muros para fijarlos.
      </p>
    </section>
  );
}
