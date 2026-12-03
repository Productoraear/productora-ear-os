'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * ROOM SETUP PANEL — MEDIDAS REALES, DIÁMETROS CANÓNICOS Y PASILLOS (TIER-1)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29), Seating Planner Tier-1 profesional:
 *   · Medidas del recinto editables (ancho × largo en metros reales) + escala
 *     de lienzo declarada en px/m.
 *   · Diámetros canónicos de mesa redonda (1,80 m / 2,00 m) como lote de sala.
 *   · Validador de pasillos de evacuación: alerta roja si dos mesas quedan a
 *     menos de 1,20 m.
 *   · Filtros de alérgenos y dietas POR ASIENTO, vinculados al RSVP.
 *
 * La UI NO calcula: lee `@/lib/seating/seating-room` y delega cada mutación en
 * `SeatingPlanner` (que a su vez sólo llama a funciones puras del motor).
 * Cero emojis. Cero degradados. Geometría estable (INV-18).
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Layers, Ruler } from 'lucide-react';
import {
  CANONICAL_ROUND_DIAMETERS_M,
  MAX_ROOM_M,
  MIN_AISLE_M,
  MIN_ROOM_M,
  auditAisles,
  canvasPixelsPerMeter,
  dietaryCounts,
  dietaryRestrictionRows,
  filterDietaryRows,
  roomAreaM2,
  roomDimensionsOf,
  roundDiameterM,
  squareMetersPerGuest,
} from '@/lib/seating/seating-room';
import {
  DIETARY_INFO,
  DIETARY_TAGS,
  FLOOR_MATERIALS,
  FLOOR_MATERIAL_SPECS,
  type DietaryTag,
  type FloorMaterial,
  type SeatingPlan,
} from '@/lib/seating/seating-plan';

export interface RoomSetupPanelProps {
  readonly plan: SeatingPlan;
  readonly onRoomChange: (dimensions: { readonly widthM: number; readonly lengthM: number }) => void;
  readonly onRoundDiameter: (diameterM: number) => void;
  readonly onFloorMaterialChange?: (material: FloorMaterial) => void;
  readonly onToggleRsvp: (guest: { readonly id: string; readonly rsvp: 'pending' | 'confirmed' }) => void;
}

/** Etiqueta decimal española. Presentación, no aritmética. */
function metersLabel(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

/**
 * Campo de metros: mantiene un borrador local para que se pueda teclear "10" sin
 * que el primer "1" quede acotado al mínimo. Sólo confirma valores en rango.
 */
function MeterInput({
  label,
  value,
  testId,
  onCommit,
}: {
  readonly label: string;
  readonly value: number;
  readonly testId: string;
  readonly onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState<string>(String(value));
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  return (
    <label className="flex items-center gap-2">
      <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8E8A80]">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={0.5}
        min={MIN_ROOM_M}
        max={MAX_ROOM_M}
        value={draft}
        data-testid={testId}
        aria-label={label}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          const parsed = Number(raw.replace(',', '.'));
          if (Number.isFinite(parsed) && parsed >= MIN_ROOM_M && parsed <= MAX_ROOM_M) {
            onCommit(parsed);
          }
        }}
        className="w-24 rounded-md border border-white/[0.14] bg-black/60 px-2 py-1.5 font-mono text-[12px] tabular-nums text-white outline-none transition-colors focus:border-[#00E5FF]"
      />
      <span className="font-mono text-[10px] text-[#8E8A80]">m</span>
    </label>
  );
}

function Legend({ items }: { readonly items: readonly string[] }) {
  return (
    <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[10px] text-[#8E8A80]">
      {items.map((item) => (
        <div key={item} className="flex items-center gap-1.5">
          <dt className="font-mono uppercase tracking-[0.18em]">{item.split(':')[0]}</dt>
          <dd className="font-mono tabular-nums text-[#C9C4B8]">{item.split(':')[1]}</dd>
        </div>
      ))}
    </dl>
  );
}


/**
 * Panel de sala. Todo lo que muestra nace del motor puro; aquí no se recalcula nada.
 */
export default function RoomSetupPanel({
  plan,
  onRoomChange,
  onRoundDiameter,
  onFloorMaterialChange,
  onToggleRsvp,
}: RoomSetupPanelProps) {
  const room = roomDimensionsOf(plan);
  const aisles = auditAisles(plan);
  const activeFloorMaterial: FloorMaterial = plan.floorMaterial ?? 'obsidian-cad';
  const [dietTag, setDietTag] = useState<'all' | DietaryTag>('all');
  const [onlyConfirmed, setOnlyConfirmed] = useState(false);

  const roundTables = plan.tables.filter((table) => table.shape === 'round');
  const currentDiameter =
    roundTables[0] === undefined ? CANONICAL_ROUND_DIAMETERS_M[0] : roundDiameterM(roundTables[0]);

  const restrictionRows = dietaryRestrictionRows(plan);
  const visibleRows = filterDietaryRows(restrictionRows, {
    ...(dietTag === 'all' ? {} : { tag: dietTag }),
    onlyConfirmed,
  });
  const counts = dietaryCounts(restrictionRows);
  const activeTags = DIETARY_TAGS.filter((tag) => (counts[tag] ?? 0) > 0);

  return (
    <section
      data-testid="room-setup-panel"
      aria-label="Medidas del recinto, mobiliario y dietas"
      className="space-y-4 rounded-2xl border border-white/[0.10] bg-[#0A0A0E] p-4 print:hidden"
    >
      {/* 1 · MEDIDAS DEL RECINTO ------------------------------------------- */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.25em] text-[#ecb613]">
            <Ruler size={12} strokeWidth={1.75} aria-hidden="true" /> Medidas del recinto
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <MeterInput
              label="Ancho"
              value={room.widthM}
              testId="room-width"
              onCommit={(widthM) => onRoomChange({ widthM, lengthM: room.lengthM })}
            />
            <MeterInput
              label="Largo"
              value={room.lengthM}
              testId="room-length"
              onCommit={(lengthM) => onRoomChange({ widthM: room.widthM, lengthM })}
            />
          </div>
          <Legend
            items={[
              `Área:${metersLabel(roomAreaM2(plan))} m²`,
              `Escala:${canvasPixelsPerMeter(plan, 360)} px/m`,
              `Densidad:${metersLabel(squareMetersPerGuest(plan))} m²/pax`,
            ]}
          />
        </div>

        {/* 2 · MOBILIARIO CANÓNICO ------------------------------------------ */}
        <div className="space-y-2">
          <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-[#ecb613]">
            Diámetro de redonda · {roundTables.length} mesas redondas
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {CANONICAL_ROUND_DIAMETERS_M.map((diameterM) => (
              <button
                key={diameterM}
                type="button"
                onClick={() => onRoundDiameter(diameterM)}
                aria-pressed={Math.abs(currentDiameter - diameterM) < 0.01}
                data-testid={`round-diameter-${diameterM}`}
                className={`min-h-[40px] rounded-xl border px-3 font-mono text-[11px] tabular-nums transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030305] ${
                  Math.abs(currentDiameter - diameterM) < 0.01
                    ? 'border-[#00E5FF] text-[#00E5FF]'
                    : 'border-white/[0.14] text-[#C9C4B8] hover:border-white/40 hover:text-white'
                }`}
              >
                Ø {metersLabel(diameterM)} m
              </button>
            ))}
            <span className="font-mono text-[10px] text-[#8E8A80]">
              actual Ø {metersLabel(currentDiameter)} m · separación 0,60 m/pax
            </span>
          </div>
        </div>
      </div>

      {/* 2B · PAVIMENTO / SUELO DE SALA (7 MATERIALES PARAMÉTRICOS) --------- */}
      <div className="space-y-2 border-t border-white/[0.10] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.25em] text-[#ecb613]">
            <Layers size={12} strokeWidth={1.75} aria-hidden="true" /> Pavimento / Suelo de sala
          </p>
          <span className="font-mono text-[10px] text-[#8E8A80]">
            activo: {FLOOR_MATERIAL_SPECS[activeFloorMaterial].label} · deshacible con Ctrl+Z
          </span>
        </div>
        <div
          data-testid="floor-material-selector"
          role="group"
          aria-label="Selector de pavimento de sala"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
        >
          {FLOOR_MATERIALS.map((mat) => {
            const spec = FLOOR_MATERIAL_SPECS[mat];
            const isActive = activeFloorMaterial === mat;
            return (
              <button
                key={mat}
                type="button"
                onClick={() => onFloorMaterialChange?.(mat)}
                aria-pressed={isActive}
                data-testid={`floor-material-${mat}`}
                className={`group flex min-h-[44px] items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030305] ${
                  isActive
                    ? 'border-[#ecb613] bg-[#ecb613]/15 text-[#F4F1EA]'
                    : 'border-white/[0.12] bg-[#0F0F16] text-[#C9C4B8] hover:border-white/35 hover:text-white'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="relative h-5 w-5 shrink-0 overflow-hidden rounded-md border"
                  style={{
                    backgroundColor: spec.baseHex,
                    borderColor: spec.strokeHex,
                  }}
                >
                  <span
                    className="absolute inset-x-0 bottom-0 h-2"
                    style={{ backgroundColor: spec.accentHex, opacity: 0.78 }}
                  />
                </span>
                <span className="truncate font-mono text-[10px] font-semibold leading-tight">
                  {spec.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 · PASILLOS DE EVACUACIÓN ----------------------------------------- */}
      <div
        data-testid="aisle-alert"
        role="status"
        aria-live="polite"
        className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border p-3 text-xs ${
          aisles.ok
            ? 'border-[#57d99a]/30 bg-[#57d99a]/[0.05] text-[#57d99a]'
            : 'border-[#FF2B44]/45 bg-[#FF2B44]/[0.06] text-[#FF2B44]'
        }`}
      >
        {aisles.ok ? (
          <span className="flex items-center gap-1.5 font-semibold">
            <Check size={14} aria-hidden="true" /> Pasillos de evacuación correctos
          </span>
        ) : (
          <span className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle size={14} aria-hidden="true" /> {aisles.blocked.length} paso(s) bloqueado(s) por debajo
            de {metersLabel(MIN_AISLE_M)} m
          </span>
        )}
        <span className="font-mono text-[10px] tabular-nums">
          separación mínima {metersLabel(aisles.minGapM)} m · {aisles.checkedPairs} pares revisados
        </span>
        {!aisles.ok ? (
          <span className="font-mono text-[10px] tabular-nums">
            {aisles.blocked
              .slice(0, 3)
              .map((gap) => `${gap.a}↔${gap.b} ${metersLabel(gap.gapM)} m`)
              .join(' · ')}
          </span>
        ) : null}
      </div>

      {/* 4 · ALÉRGENOS Y DIETAS POR ASIENTO (VINCULADO AL RSVP) ------------- */}
      <div className="space-y-2 border-t border-white/[0.10] pt-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-[#ecb613]">
          Dietas y alérgenos por asiento · {restrictionRows.length} restricciones declaradas
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDietTag('all')}
            aria-pressed={dietTag === 'all'}
            data-testid="diet-filter-all"
            className={`rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
              dietTag === 'all'
                ? 'border-[#00E5FF] text-[#00E5FF]'
                : 'border-white/[0.14] text-[#C9C4B8] hover:border-white/40 hover:text-white'
            }`}
          >
            Todas
          </button>
          {activeTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setDietTag(tag)}
              aria-pressed={dietTag === tag}
              data-testid={`diet-filter-${tag}`}
              className={`rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                dietTag === tag
                  ? 'border-[#00E5FF] text-[#00E5FF]'
                  : 'border-white/[0.14] text-[#C9C4B8] hover:border-white/40 hover:text-white'
              }`}
            >
              {DIETARY_INFO[tag].label} ({counts[tag] ?? 0})
            </button>
          ))}
          <label className="ml-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#8E8A80]">
            <input
              type="checkbox"
              checked={onlyConfirmed}
              onChange={(event) => setOnlyConfirmed(event.target.checked)}
              data-testid="diet-only-confirmed"
              aria-label="Mostrar sólo asientos con RSVP confirmado"
              className="h-3.5 w-3.5 accent-[#00E5FF]"
            />
            Sólo RSVP confirmado
          </label>
        </div>

        {restrictionRows.length === 0 ? (
          <p className="text-xs text-[#8E8A80]">
            Sin restricciones declaradas: la cocina no recibe menús especiales.
          </p>
        ) : visibleRows.length === 0 ? (
          <p className="text-xs text-[#8E8A80]">
            El filtro no devuelve asientos. Prueba sin marcar «sólo RSVP confirmado».
          </p>
        ) : (
          <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {visibleRows.slice(0, 24).map((row) => (
              <li
                key={`${row.tableId}-${row.seatIndex}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-white/[0.08] px-2.5 py-1.5 text-[11px]"
              >
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8A80]">
                  {row.tableLabel} · silla {row.seatIndex + 1}
                </span>
                <span className="font-semibold text-[#F4F1EA]">{row.guestName ?? 'Asiento libre'}</span>
                <span className="font-mono text-[10px] text-[#ecb613]">{row.badges.join(' · ')}</span>
                {row.guestId !== null ? (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleRsvp({ id: row.guestId ?? '', rsvp: row.rsvp === 'confirmed' ? 'confirmed' : 'pending' })
                    }
                    data-testid={`rsvp-toggle-${row.guestId}`}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider transition-colors ${
                      row.rsvp === 'confirmed'
                        ? 'border-[#57d99a]/50 text-[#57d99a]'
                        : 'border-[#ecb613]/50 text-[#ecb613]'
                    }`}
                  >
                    {row.rsvp === 'confirmed' ? 'RSVP confirmado' : 'RSVP pendiente'}
                  </button>
                ) : null}
                {row.dietaryNotes !== null && row.dietaryNotes.length > 0 ? (
                  <span className="text-[10px] text-[#8E8A80]">{row.dietaryNotes}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        <Legend
          items={[
            `Visibles:${visibleRows.length}`,
            `Pendientes de RSVP:${restrictionRows.filter((row) => row.rsvp !== 'confirmed').length}`,
          ]}
        />
      </div>
    </section>
  );
}
