'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEAT TOOLBAR — INSPECTOR CAD DEL ELEMENTO O SELECCIÓN ACTIVA
 * ════════════════════════════════════════════════════════════════════════════
 * Controles:
 *   1. Rotación imantada (15° / 45° / 90°), giro rápido 0°/90°/180°/270° y libre.
 *   2. Escala proporcional 60%–180%.
 *   3. Plazas 2–12, tipología y estilo de silla (Chiavari, Crossback, Tiffany…).
 *   4. 6 Capas CAD + Traer al frente + Enviar al fondo.
 *   5. Bloquear / Desbloquear (`locked`), Duplicar (`Ctrl+D`) y Eliminar.
 * ════════════════════════════════════════════════════════════════════════════
 */

import React from 'react';
import {
  BringToFront,
  Copy,
  Layers,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  SendToBack,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  CHAIR_STYLES,
  CHAIR_STYLE_LABEL,
  ELEMENT_SCALE_STEP,
  LAYER_LABEL,
  LAYER_ORDER,
  MAX_ELEMENT_SCALE,
  MAX_TABLE_SEATS,
  MIN_ELEMENT_SCALE,
  MIN_TABLE_SEATS,
  ROTATION_SNAP_OPTIONS_DEG,
  snapRotationDeg,
  tableSeatRange,
  type CanvasLayer,
  type ChairStyle,
  type RotationSnapDeg,
  type SeatingFixture,
  type SeatingTable,
  type TableShape,
} from '@/lib/seating/seating-plan';

export interface SelectionDescriptor {
  readonly kind: 'table' | 'fixture';
  readonly id: string;
  readonly label: string;
  readonly rotation: number;
  readonly scale: number;
  readonly layer: CanvasLayer;
  readonly locked: boolean;
  readonly heightCm?: number;
  readonly selectedCount: number;
}

export interface SeatToolbarProps {
  readonly selection: SelectionDescriptor | null;
  readonly table: SeatingTable | null;
  readonly fixture: SeatingFixture | null;
  readonly shapeLabel: Readonly<Record<TableShape, string>>;
  readonly rotationSnapDeg: RotationSnapDeg;
  readonly onChangeRotationSnap: (deg: RotationSnapDeg) => void;
  readonly onRotate: (id: string, deg: number) => void;
  readonly onRotateBy: (id: string, delta: number) => void;
  readonly onScale: (id: string, scale: number) => void;
  readonly onChangeSeats: (id: string, delta: number) => void;
  readonly onChangeShape: (id: string, shape: TableShape) => void;
  readonly onChangeChairStyle: (id: string, style: ChairStyle) => void;
  readonly onRename: (id: string, label: string) => void;
  readonly onBringToFront: (id: string) => void;
  readonly onSendToBack: (id: string) => void;
  readonly onSetLayer: (id: string, layer: CanvasLayer) => void;
  readonly onToggleLock: (id: string) => void;
  readonly onDuplicate: () => void;
  readonly onRemove: () => void;
  readonly onFocusTable?: (id: string) => void;
  readonly onDeselect: () => void;
}

function IconButton({
  label,
  onClick,
  children,
  tone = 'neutral',
  disabled = false,
  testId,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
  readonly tone?: 'neutral' | 'danger' | 'accent';
  readonly disabled?: boolean;
  readonly testId?: string;
}) {
  const palette =
    tone === 'danger'
      ? 'border-[#E5412D]/40 text-[#E5412D] hover:border-[#E5412D]'
      : tone === 'accent'
        ? 'border-[#FFEEC8]/60 bg-[#FFEEC8]/15 text-[#FFEEC8] hover:border-[#FFEEC8]'
        : 'border-white/[0.14] text-zinc-300 hover:border-white/40 hover:text-white';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-md border p-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${palette}`}
    >
      {children}
    </button>
  );
}

function ToolbarHeader({
  selection,
  onToggleLock,
  onDuplicate,
  onFocusTable,
  onDeselect,
}: {
  readonly selection: SelectionDescriptor;
  readonly onToggleLock: (id: string) => void;
  readonly onDuplicate: () => void;
  readonly onFocusTable?: (id: string) => void;
  readonly onDeselect: () => void;
}) {
  return (
    <header className="flex flex-wrap items-center gap-2.5 border-b border-white/[0.10] pb-3">
      <span className="font-mono text-[9px] uppercase tracking-[0.25em] text-[#FFEEC8]">
        {selection.selectedCount > 1
          ? `${selection.selectedCount} elementos`
          : selection.kind === 'table'
            ? 'Mesa seleccionada'
            : 'Elemento del plano'}
      </span>
      <span className="font-sans text-sm font-bold tracking-[-0.02em] text-white">{selection.label}</span>
      <span
        data-testid="seating-active-layer"
        className="inline-flex items-center gap-1 rounded-md border border-[#FFEEC8]/35 bg-[#FFEEC8]/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#FFEEC8]"
      >
        <Layers size={10} strokeWidth={1.75} aria-hidden="true" />
        Capa: {LAYER_LABEL[selection.layer]}
      </span>
      {selection.heightCm !== undefined ? (
        <span className="rounded-md border border-white/10 px-2 py-0.5 font-mono text-[9px] tabular-nums text-[#C9C4B8]">
          H {selection.heightCm} cm
        </span>
      ) : null}

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {selection.kind === 'table' && onFocusTable !== undefined ? (
          <button
            type="button"
            onClick={() => onFocusTable(selection.id)}
            data-testid="seating-toolbar-focus-table"
            className="inline-flex items-center gap-1 rounded-[2px] bg-[#E5412D] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#c93523] cursor-pointer"
          >
            Ordenar / Gestionar mesa
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => onToggleLock(selection.id)}
          data-testid="seating-toggle-lock"
          aria-pressed={selection.locked}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[10px] transition-colors ${
            selection.locked
              ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
              : 'border-white/[0.14] text-[#C9C4B8] hover:border-white/40 hover:text-white'
          }`}
        >
          {selection.locked ? <Lock size={11} aria-hidden="true" /> : <Unlock size={11} aria-hidden="true" />}
          {selection.locked ? 'Bloqueado' : 'Bloquear'}
        </button>

        <button
          type="button"
          onClick={onDuplicate}
          data-testid="seating-duplicate"
          title="Duplicar selección (Ctrl+D)"
          className="inline-flex items-center gap-1 rounded-md border border-white/[0.14] px-2 py-1 font-mono text-[10px] text-[#F4F1EA] transition-colors hover:border-[#FFEEC8]/60 hover:text-[#FFEEC8]"
        >
          <Copy size={11} aria-hidden="true" />
          Duplicar
        </button>

        <button
          type="button"
          onClick={onDeselect}
          className="ml-1 font-mono text-[10px] uppercase tracking-wider text-[#8E8A80] transition-colors hover:text-white"
        >
          Cerrar
        </button>
      </div>
    </header>
  );
}

function ControlGroup({ title, children }: { readonly title: string; readonly children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8E8A80]">{title}</p>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

function RotationControls({
  id,
  rotation,
  locked,
  rotationSnapDeg,
  onChangeRotationSnap,
  onRotate,
  onRotateBy,
}: {
  readonly id: string;
  readonly rotation: number;
  readonly locked: boolean;
  readonly rotationSnapDeg: RotationSnapDeg;
  readonly onChangeRotationSnap: (deg: RotationSnapDeg) => void;
  readonly onRotate: (id: string, deg: number) => void;
  readonly onRotateBy: (id: string, delta: number) => void;
}) {
  return (
    <ControlGroup title={`Rotación · ${rotation}° (imán ${rotationSnapDeg}°)`}>
      <IconButton
        label={`Girar ${rotationSnapDeg} grados a la izquierda`}
        onClick={() => onRotateBy(id, -rotationSnapDeg)}
        disabled={locked}
      >
        <RotateCcw size={12} strokeWidth={1.75} />
      </IconButton>
      {([0, 90, 180, 270] as const).map((deg) => (
        <button
          key={deg}
          type="button"
          disabled={locked}
          onClick={() => onRotate(id, deg)}
          aria-pressed={rotation === deg}
          className={`rounded-md border px-2 py-1 font-mono text-[10px] transition-colors disabled:opacity-40 ${
            rotation === deg
              ? 'border-[#FFEEC8] text-[#FFEEC8]'
              : 'border-white/[0.14] text-[#C9C4B8] hover:border-white/40 hover:text-white'
          }`}
        >
          {deg}°
        </button>
      ))}
      <IconButton
        label={`Girar ${rotationSnapDeg} grados a la derecha`}
        onClick={() => onRotateBy(id, rotationSnapDeg)}
        disabled={locked}
      >
        <RotateCw size={12} strokeWidth={1.75} />
      </IconButton>
      <div className="inline-flex items-center gap-1">
        {ROTATION_SNAP_OPTIONS_DEG.map((step) => (
          <button
            key={step}
            type="button"
            onClick={() => onChangeRotationSnap(step)}
            aria-pressed={rotationSnapDeg === step}
            data-testid={`rotation-snap-${step}`}
            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] transition-colors ${
              rotationSnapDeg === step
                ? 'border-[#FFEEC8] text-[#FFEEC8]'
                : 'border-white/10 text-[#8E8A80] hover:text-white'
            }`}
          >
            ±{step}°
          </button>
        ))}
      </div>
      <label className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-[#8E8A80]">
        Giro
        <input
          type="range"
          min={0}
          max={359}
          step={rotationSnapDeg}
          disabled={locked}
          value={rotation}
          onChange={(event) => onRotate(id, snapRotationDeg(Number(event.target.value), rotationSnapDeg))}
          aria-label="Giro imantado en grados"
          className="h-1 w-24 cursor-pointer accent-[#FFEEC8] disabled:opacity-40"
        />
      </label>
    </ControlGroup>
  );
}

function ScaleControls({
  id,
  scale,
  locked,
  onScale,
}: {
  readonly id: string;
  readonly scale: number;
  readonly locked: boolean;
  readonly onScale: (id: string, scale: number) => void;
}) {
  const step = (delta: number): void => {
    onScale(id, Math.round((scale + delta) * 100) / 100);
  };
  return (
    <ControlGroup title="Tamaño">
      <IconButton
        label="Reducir tamaño"
        onClick={() => step(-ELEMENT_SCALE_STEP)}
        disabled={locked || scale <= MIN_ELEMENT_SCALE}
      >
        <Minus size={12} strokeWidth={1.75} />
      </IconButton>
      <span className="w-12 text-center font-mono text-[11px] text-white">{Math.round(scale * 100)} %</span>
      <IconButton
        label="Aumentar tamaño"
        onClick={() => step(ELEMENT_SCALE_STEP)}
        disabled={locked || scale >= MAX_ELEMENT_SCALE}
      >
        <Plus size={12} strokeWidth={1.75} />
      </IconButton>
    </ControlGroup>
  );
}

function SeatControls({
  table,
  onChangeSeats,
}: {
  readonly table: SeatingTable;
  readonly onChangeSeats: (id: string, delta: number) => void;
}) {
  const range = tableSeatRange(table.shape);
  const minSeats = Math.max(MIN_TABLE_SEATS, range.min);
  const maxSeats = Math.min(MAX_TABLE_SEATS, range.max);
  const seatOptions = Array.from({ length: maxSeats - minSeats + 1 }, (_unused, index) => minSeats + index);

  return (
    <ControlGroup title={`Plazas · ${minSeats}–${maxSeats}`}>
      <IconButton
        label={`Quitar una plaza a ${table.label}`}
        onClick={() => onChangeSeats(table.id, -1)}
        disabled={table.seats <= minSeats}
      >
        <Minus size={12} strokeWidth={1.75} />
      </IconButton>
      <select
        aria-label={`Número de plazas de ${table.label} (${minSeats} a ${maxSeats})`}
        value={table.seats}
        onChange={(event) => {
          const next = Number.parseInt(event.target.value, 10);
          if (Number.isFinite(next) && next !== table.seats) {
            onChangeSeats(table.id, next - table.seats);
          }
        }}
        className="w-14 rounded-md border border-white/[0.14] bg-black/60 px-1.5 py-1 text-center font-mono text-[12px] font-bold tabular-nums text-white outline-none focus:border-[#FFEEC8]"
      >
        {seatOptions.map((count) => (
          <option key={count} value={count}>
            {count}
          </option>
        ))}
      </select>
      <IconButton
        label={`Añadir una plaza a ${table.label}`}
        onClick={() => onChangeSeats(table.id, 1)}
        disabled={table.seats >= maxSeats}
      >
        <Plus size={12} strokeWidth={1.75} />
      </IconButton>
    </ControlGroup>
  );
}

function LayerControls({
  id,
  layer,
  onSetLayer,
  onBringToFront,
  onSendToBack,
}: {
  readonly id: string;
  readonly layer: CanvasLayer;
  readonly onSetLayer: (id: string, layer: CanvasLayer) => void;
  readonly onBringToFront: (id: string) => void;
  readonly onSendToBack: (id: string) => void;
}) {
  return (
    <ControlGroup title="Capas CAD (6) y profundidad">
      {LAYER_ORDER.map((candidate) => (
        <button
          key={candidate}
          type="button"
          onClick={() => onSetLayer(id, candidate)}
          aria-pressed={layer === candidate}
          data-testid={`seating-layer-${candidate}`}
          className={`rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
            layer === candidate
              ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
              : 'border-white/[0.14] text-[#C9C4B8] hover:border-white/40 hover:text-white'
          }`}
        >
          {LAYER_LABEL[candidate]}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onBringToFront(id)}
        data-testid="seating-bring-front"
        className="inline-flex items-center gap-1 rounded-md border border-white/[0.14] px-2 py-1 font-mono text-[10px] text-[#F4F1EA] transition-colors hover:border-[#FFEEC8]/60 hover:text-[#FFEEC8]"
      >
        <BringToFront size={12} strokeWidth={1.75} aria-hidden="true" />
        Traer al frente
      </button>
      <button
        type="button"
        onClick={() => onSendToBack(id)}
        data-testid="seating-send-back"
        className="inline-flex items-center gap-1 rounded-md border border-white/[0.14] px-2 py-1 font-mono text-[10px] text-[#C9C4B8] transition-colors hover:border-white/40 hover:text-white"
      >
        <SendToBack size={12} strokeWidth={1.75} aria-hidden="true" />
        Enviar al fondo
      </button>
    </ControlGroup>
  );
}

export default function SeatToolbar({
  selection,
  table,
  fixture,
  shapeLabel,
  rotationSnapDeg,
  onChangeRotationSnap,
  onRotate,
  onRotateBy,
  onScale,
  onChangeSeats,
  onChangeShape,
  onChangeChairStyle,
  onRename,
  onBringToFront,
  onSendToBack,
  onSetLayer,
  onToggleLock,
  onDuplicate,
  onRemove,
  onFocusTable,
  onDeselect,
}: SeatToolbarProps) {
  if (selection === null) {
    return (
      <section
        aria-live="polite"
        className="rounded-[2px] border border-white/15 bg-[#0D0F14] px-4 py-3 print:hidden"
      >
        <p className="text-xs text-[#ADADAD]">
          Selecciona una mesa para abrir el modo enfoque o gestiona rotación, escala, bloqueo y capa del elemento.
        </p>
      </section>
    );
  }

  return (
    <section aria-live="polite" className="space-y-4 rounded-[2px] border border-white/15 bg-[#0D0F14] p-4 print:hidden">
      <ToolbarHeader
        selection={selection}
        onToggleLock={onToggleLock}
        onDuplicate={onDuplicate}
        onFocusTable={onFocusTable}
        onDeselect={onDeselect}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RotationControls
          id={selection.id}
          rotation={selection.rotation}
          locked={selection.locked}
          rotationSnapDeg={rotationSnapDeg}
          onChangeRotationSnap={onChangeRotationSnap}
          onRotate={onRotate}
          onRotateBy={onRotateBy}
        />
        <ScaleControls id={selection.id} scale={selection.scale} locked={selection.locked} onScale={onScale} />

        {table !== null ? (
          <>
            <SeatControls table={table} onChangeSeats={onChangeSeats} />
            <ControlGroup title="Tipología">
              {(['round', 'rectangular', 'presidential'] as const).map((shape) => (
                <button
                  key={shape}
                  type="button"
                  onClick={() => onChangeShape(table.id, shape)}
                  aria-pressed={table.shape === shape}
                  className={`rounded-md border px-2 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                    table.shape === shape
                      ? 'border-[#FFEEC8] text-[#FFEEC8]'
                      : 'border-white/[0.14] text-[#C9C4B8] hover:border-white/40 hover:text-white'
                  }`}
                >
                  {shapeLabel[shape]}
                </button>
              ))}
            </ControlGroup>
          </>
        ) : null}
      </div>

      {table !== null ? (
        <div className="border-t border-white/[0.08] pt-3">
          <ControlGroup title="Estilo de sillería">
            {CHAIR_STYLES.map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => onChangeChairStyle(table.id, style)}
                aria-pressed={table.chairStyle === style}
                className={`rounded-md border px-2 py-1 font-mono text-[10px] transition-colors ${
                  table.chairStyle === style
                    ? 'border-[#57d99a] bg-[#57d99a]/15 text-[#57d99a]'
                    : 'border-white/[0.14] text-[#C9C4B8] hover:border-white/40 hover:text-white'
                }`}
              >
                {CHAIR_STYLE_LABEL[style]}
              </button>
            ))}
          </ControlGroup>
        </div>
      ) : null}

      <div className="border-t border-white/[0.08] pt-3">
        <LayerControls
          id={selection.id}
          layer={selection.layer}
          onSetLayer={onSetLayer}
          onBringToFront={onBringToFront}
          onSendToBack={onSendToBack}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.10] pt-3">
        {table !== null ? (
          <label className="flex items-center gap-2">
            <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8E8A80]">Etiqueta</span>
            <input
              type="text"
              value={table.label}
              maxLength={40}
              onChange={(event) => onRename(table.id, event.target.value)}
              aria-label="Nombre de la mesa"
              className="w-44 rounded-md border border-white/[0.14] bg-black/60 px-2 py-1 font-mono text-[11px] text-white outline-none focus:border-[#FFEEC8]"
            />
          </label>
        ) : (
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8E8A80]">
            {fixture !== null ? `Elemento CAD · ${fixture.kind}` : ''}
          </span>
        )}

        <span className="ml-auto font-mono text-[9px] uppercase tracking-wider text-[#6F6B62]">
          giro {selection.rotation}° · escala {Math.round(selection.scale * 100)} %
        </span>
        <IconButton
          label={`Eliminar ${selection.label} del plano`}
          onClick={onRemove}
          tone="danger"
          disabled={selection.locked && selection.selectedCount === 1}
        >
          <Trash2 size={12} strokeWidth={1.75} />
        </IconButton>
      </div>
    </section>
  );
}
