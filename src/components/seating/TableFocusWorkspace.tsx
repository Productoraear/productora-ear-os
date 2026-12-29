'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * TABLE FOCUS WORKSPACE — MODO ENFOQUE DE MESA ÚNICA (SPECTOR PRO)
 * ════════════════════════════════════════════════════════════════════════════
 * Aísla la mesa seleccionada ocultando el resto del salón, zonas de paso y
 * paneles secundarios para gestionar con comodidad sus plazas [2..12], nombres,
 * asignación de sillas, RSVP y los 9 alérgenos (suplemento 0,00 €).
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Trash2,
  UserPlus,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  CHAIR_STYLES,
  CHAIR_STYLE_LABEL,
  DIETARY_INFO,
  DIETARY_SUPPLEMENT_LABEL,
  DIETARY_TAGS,
  GUEST_TAGS,
  GUEST_TAG_STYLE,
  MAX_TABLE_SEATS,
  MIN_TABLE_SEATS,
  clampSeats,
  guestAtSeat,
  tableSeatRange,
  tallyDietaryByTable,
  type ChairStyle,
  type DietaryTag,
  type GuestTag,
  type SeatingGuest,
  type SeatingPlan,
  type SeatingTable,
  type TableShape,
} from '@/lib/seating/seating-plan';
import TableGlyph from './TableGlyph';

export interface TableFocusWorkspaceProps {
  readonly plan: SeatingPlan;
  readonly table: SeatingTable;
  readonly tableIndex: number;
  readonly totalTables: number;
  readonly shapeLabel: Readonly<Record<TableShape, string>>;
  readonly onExitFocus: () => void;
  readonly onSelectTableId: (tableId: string) => void;
  readonly onRename: (tableId: string, label: string) => void;
  readonly onChangeSeats: (tableId: string, delta: number) => void;
  readonly onChangeShape: (tableId: string, shape: TableShape) => void;
  readonly onChangeChairStyle: (tableId: string, style: ChairStyle) => void;
  readonly onDropGuest: (guestId: string, tableId: string, seatIndex: number) => void;
  readonly onUnseat: (guestId: string) => void;
  readonly onAddGuestAndSeat: (
    name: string,
    tag: GuestTag,
    dietary: readonly DietaryTag[],
    tableId: string,
    seatIndex: number,
  ) => void;
  readonly onToggleRsvp: (guest: SeatingGuest) => void;
  readonly onToggleDietary: (guestId: string, dietaryTag: DietaryTag) => void;
  readonly onRemoveGuest: (guestId: string) => void;
}

export default function TableFocusWorkspace({
  plan,
  table,
  tableIndex,
  totalTables,
  shapeLabel,
  onExitFocus,
  onSelectTableId,
  onRename,
  onChangeSeats,
  onChangeShape,
  onChangeChairStyle,
  onDropGuest,
  onUnseat,
  onAddGuestAndSeat,
  onToggleRsvp,
  onToggleDietary,
  onRemoveGuest,
}: TableFocusWorkspaceProps): React.JSX.Element {
  const clampedSeats = clampSeats(table.shape, table.seats);
  const range = tableSeatRange(table.shape);
  const minSeats = Math.max(MIN_TABLE_SEATS, range.min);
  const maxSeats = Math.min(MAX_TABLE_SEATS, range.max);
  const seatOptions = useMemo(
    () => Array.from({ length: maxSeats - minSeats + 1 }, (_unused, idx) => minSeats + idx),
    [maxSeats, minSeats],
  );

  const [activeSeatIndex, setActiveSeatIndex] = useState<number>(0);
  const [expandedDietaryGuestId, setExpandedDietaryGuestId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState<string>('');
  const [draftTag, setDraftTag] = useState<GuestTag>('amigos');
  const [draftDietary, setDraftDietary] = useState<readonly DietaryTag[]>([]);

  useEffect(() => {
    if (activeSeatIndex >= clampedSeats) {
      setActiveSeatIndex(Math.max(0, clampedSeats - 1));
    }
  }, [activeSeatIndex, clampedSeats]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      onExitFocus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExitFocus]);

  const occupants = useMemo(
    () => Array.from({ length: clampedSeats }, (_unused, seatIdx) => guestAtSeat(plan, table.id, seatIdx)),
    [clampedSeats, plan, table.id],
  );

  const occupiedCount = useMemo(
    () => occupants.filter((guest) => guest !== null).length,
    [occupants],
  );

  const unseatedGuests = useMemo(
    () =>
      plan.guests
        .filter((guest) => guest.tableId === null)
        .sort((left, right) => left.name.localeCompare(right.name, 'es')),
    [plan.guests],
  );

  const tableDietaryTally = useMemo(() => {
    const byTable = tallyDietaryByTable(plan);
    return byTable[table.id] ?? null;
  }, [plan, table.id]);

  const tableDietaryTags = useMemo(
    () =>
      Array.from(
        new Set(occupants.flatMap((guest) => (guest?.dietary ?? []) as readonly DietaryTag[])),
      ),
    [occupants],
  );

  const goPrevTable = (): void => {
    if (totalTables <= 1) return;
    const prevIdx = (tableIndex - 1 + totalTables) % totalTables;
    const target = plan.tables[prevIdx];
    if (target) onSelectTableId(target.id);
  };

  const goNextTable = (): void => {
    if (totalTables <= 1) return;
    const nextIdx = (tableIndex + 1) % totalTables;
    const target = plan.tables[nextIdx];
    if (target) onSelectTableId(target.id);
  };

  const toggleDraftDietary = (tag: DietaryTag): void => {
    setDraftDietary((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
    );
  };

  const handleQuickAssignSubmit = (event: React.FormEvent<HTMLFormElement>, seatIndex: number): void => {
    event.preventDefault();
    if (draftName.trim().length === 0) return;
    onAddGuestAndSeat(draftName.trim(), draftTag, draftDietary, table.id, seatIndex);
    setDraftName('');
    setDraftDietary([]);
    const nextFree = occupants.findIndex((g, idx) => idx > seatIndex && g === null);
    if (nextFree !== -1) {
      setActiveSeatIndex(nextFree);
    }
  };

  const activeSeatOccupied = occupants[activeSeatIndex] ?? null;

  return (
    <section
      data-testid="seating-focus-workspace"
      aria-label={`Modo enfoque: ${table.label}`}
      className="space-y-6 rounded-[2px] border border-white/15 bg-[#050609] p-4 sm:p-6 print:hidden"
    >
      {/* Barra superior del Modo Enfoque */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-testid="seating-exit-focus"
            onClick={onExitFocus}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#c93523] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5412D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050609] cursor-pointer"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Volver al plano completo
          </button>

          <div>
            <p className="spector-mono text-[10px] uppercase tracking-[0.14em] text-[#FFEEC8]">
              Modo enfoque · Mesa única ({tableIndex + 1}/{totalTables})
            </p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-[-0.02em] text-[#F2F2F2]">
              {table.label} · {occupiedCount}/{clampedSeats} plazas
            </h2>
          </div>
        </div>

        {totalTables > 1 ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrevTable}
              data-testid="seating-focus-prev"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-[2px] border border-white/15 bg-[#0D0F14] px-3 spector-mono text-[11px] uppercase tracking-[0.06em] text-[#F2F2F2] transition-colors hover:border-[#E5412D] cursor-pointer"
            >
              <ChevronLeft size={14} aria-hidden="true" />
              Mesa anterior
            </button>
            <button
              type="button"
              onClick={goNextTable}
              data-testid="seating-focus-next"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-[2px] border border-white/15 bg-[#0D0F14] px-3 spector-mono text-[11px] uppercase tracking-[0.06em] text-[#F2F2F2] transition-colors hover:border-[#E5412D] cursor-pointer"
            >
              Mesa siguiente
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </header>

      {/* Controles rápidos de la mesa enfocada */}
      <div className="grid gap-4 rounded-[2px] border border-white/10 bg-[#0D0F14] p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1.5">
          <span className="spector-mono block text-[10px] uppercase tracking-[0.12em] text-[#ADADAD]">
            Nombre de mesa
          </span>
          <input
            type="text"
            value={table.label}
            maxLength={40}
            onChange={(event) => onRename(table.id, event.target.value)}
            aria-label="Nombre de la mesa enfocada"
            className="w-full rounded-[2px] border border-white/15 bg-[#050609] px-3 py-2 text-sm text-[#F2F2F2] outline-none focus:border-[#E5412D]"
          />
        </label>

        <div className="space-y-1.5">
          <span className="spector-mono block text-[10px] uppercase tracking-[0.12em] text-[#ADADAD]">
            Plazas ({minSeats}–{maxSeats})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Quitar una plaza"
              disabled={clampedSeats <= minSeats}
              onClick={() => onChangeSeats(table.id, -1)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-white/15 bg-[#050609] text-[#F2F2F2] hover:border-[#E5412D] disabled:opacity-40 cursor-pointer"
            >
              <Minus size={14} aria-hidden="true" />
            </button>
            <select
              aria-label="Número de plazas de la mesa enfocada"
              value={clampedSeats}
              onChange={(event) => {
                const next = Number.parseInt(event.target.value, 10);
                if (Number.isFinite(next) && next !== clampedSeats) {
                  onChangeSeats(table.id, next - clampedSeats);
                }
              }}
              className="h-9 flex-1 rounded-[2px] border border-white/15 bg-[#050609] px-2 text-center spector-mono text-sm font-semibold tabular-nums text-[#F2F2F2] outline-none focus:border-[#E5412D]"
            >
              {seatOptions.map((count) => (
                <option key={count} value={count}>
                  {count} plazas
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Añadir una plaza"
              disabled={clampedSeats >= maxSeats}
              onClick={() => onChangeSeats(table.id, 1)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border border-white/15 bg-[#050609] text-[#F2F2F2] hover:border-[#E5412D] disabled:opacity-40 cursor-pointer"
            >
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="spector-mono block text-[10px] uppercase tracking-[0.12em] text-[#ADADAD]">
            Tipología
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(['round', 'rectangular', 'presidential'] as const).map((shape) => (
              <button
                key={shape}
                type="button"
                onClick={() => onChangeShape(table.id, shape)}
                aria-pressed={table.shape === shape}
                className={`rounded-[2px] border px-2.5 py-2 spector-mono text-[10px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                  table.shape === shape
                    ? 'border-[#E5412D] bg-[#E5412D] text-white'
                    : 'border-white/15 bg-[#050609] text-[#ADADAD] hover:text-[#F2F2F2]'
                }`}
              >
                {shapeLabel[shape]}
              </button>
            ))}
          </div>
        </div>

        <label className="space-y-1.5">
          <span className="spector-mono block text-[10px] uppercase tracking-[0.12em] text-[#ADADAD]">
            Sillería
          </span>
          <select
            value={table.chairStyle ?? 'chiavari'}
            onChange={(event) => onChangeChairStyle(table.id, event.target.value as ChairStyle)}
            aria-label="Estilo de silla de la mesa enfocada"
            className="h-9 w-full rounded-[2px] border border-white/15 bg-[#050609] px-3 spector-mono text-xs text-[#F2F2F2] outline-none focus:border-[#E5412D]"
          >
            {CHAIR_STYLES.map((style) => (
              <option key={style} value={style}>
                {CHAIR_STYLE_LABEL[style]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Escenario de mesa única + gestor de sillas y 9 alérgenos */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Mesa aislada y ampliada (sin resto del salón ni decoración externa) */}
        <div className="flex flex-col items-center justify-center rounded-[2px] border border-white/15 bg-[#0D0F14] p-6 sm:p-10 lg:col-span-6">
          <p className="spector-mono mb-4 text-[10px] uppercase tracking-[0.14em] text-[#ADADAD]">
            Pulsa cualquier silla para gestionar esa plaza
          </p>
          <div className="flex min-h-[260px] w-full items-center justify-center overflow-x-auto py-4">
            <TableGlyph
              table={table}
              metersToPx={76}
              selected={true}
              occupants={occupants}
              dietary={tableDietaryTags}
              onSelect={() => {}}
              onSeatClick={(_tableId, seatIdx) => setActiveSeatIndex(seatIdx)}
            />
          </div>

          <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs">
            <span className="spector-mono text-[#FFEEC8] tabular-nums">
              {occupiedCount} / {clampedSeats} plazas ocupadas
            </span>
            <span className="spector-mono text-[#ADADAD]">
              {clampedSeats - occupiedCount} libres · sin obstáculos en pantalla
            </span>
          </div>

          {/* Resumen de los 9 alérgenos en esta mesa */}
          <div className="mt-4 w-full space-y-2 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between spector-mono text-[10px] uppercase tracking-[0.1em] text-[#ADADAD]">
              <span className="inline-flex items-center gap-1.5">
                <UtensilsCrossed size={12} className="text-[#FFEEC8]" aria-hidden="true" />
                Alérgenos en esta mesa ({DIETARY_TAGS.length})
              </span>
              <span className="text-emerald-400">Suplemento {DIETARY_SUPPLEMENT_LABEL}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DIETARY_TAGS.map((dTag) => {
                const count = tableDietaryTally?.[dTag] ?? 0;
                return (
                  <span
                    key={dTag}
                    className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 spector-mono text-[10px] ${
                      count > 0
                        ? 'border-[#FFEEC8]/60 bg-[#FFEEC8]/10 text-[#FFEEC8]'
                        : 'border-white/10 bg-[#050609] text-[#ADADAD]/60'
                    }`}
                  >
                    <strong>{DIETARY_INFO[dTag].badge}</strong>
                    <span>{count}x</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Lista detallada plaza a plaza */}
        <div className="space-y-4 lg:col-span-6">
          <div className="rounded-[2px] border border-white/15 bg-[#0D0F14] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h3 className="text-sm font-semibold text-[#F2F2F2]">
                Asignación de sillas (1 a {clampedSeats})
              </h3>
              <span className="spector-mono text-[10px] uppercase tracking-[0.08em] text-[#ADADAD]">
                Plaza activa: #{activeSeatIndex + 1}
              </span>
            </div>

            <ul className="space-y-2 max-h-[26rem] overflow-y-auto pr-1">
              {occupants.map((guest, seatIdx) => {
                const isActive = seatIdx === activeSeatIndex;
                const dietaryOpen = guest !== null && expandedDietaryGuestId === guest.id;
                const activeDietary = guest?.dietary ?? [];

                return (
                  <li
                    key={`focus-seat-${seatIdx}`}
                    data-testid={`focus-seat-row-${seatIdx + 1}`}
                    onClick={() => setActiveSeatIndex(seatIdx)}
                    className={`rounded-[2px] border p-3 transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#E5412D] bg-[#050609]'
                        : 'border-white/10 bg-[#050609]/60 hover:border-white/25'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] spector-mono text-xs font-bold tabular-nums ${
                          isActive
                            ? 'bg-[#E5412D] text-white'
                            : 'border border-white/15 text-[#ADADAD]'
                        }`}
                      >
                        {seatIdx + 1}
                      </span>

                      {guest !== null ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: GUEST_TAG_STYLE[guest.tag].hex }}
                          />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#F2F2F2]">
                            {guest.name}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleRsvp(guest);
                            }}
                            aria-pressed={guest.rsvp === 'confirmed'}
                            className={`rounded-[2px] border px-2 py-0.5 spector-mono text-[10px] uppercase cursor-pointer ${
                              guest.rsvp === 'confirmed'
                                ? 'border-emerald-500/60 text-emerald-400'
                                : 'border-white/15 text-[#ADADAD]'
                            }`}
                          >
                            {guest.rsvp === 'confirmed' ? 'RSVP' : 'Pend.'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedDietaryGuestId(dietaryOpen ? null : guest.id);
                            }}
                            aria-expanded={dietaryOpen}
                            className={`rounded-[2px] border px-2 py-0.5 spector-mono text-[10px] uppercase cursor-pointer ${
                              dietaryOpen || activeDietary.length > 0
                                ? 'border-[#FFEEC8]/60 text-[#FFEEC8]'
                                : 'border-white/15 text-[#ADADAD]'
                            }`}
                          >
                            Alérgenos ({activeDietary.length})
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUnseat(guest.id);
                            }}
                            title={`Liberar plaza ${seatIdx + 1}`}
                            className="inline-flex items-center gap-1 rounded-[2px] border border-white/15 px-2 py-0.5 spector-mono text-[10px] uppercase text-[#ADADAD] hover:border-[#E5412D] hover:text-[#E5412D] cursor-pointer"
                          >
                            <X size={11} aria-hidden="true" />
                            Liberar
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveGuest(guest.id);
                            }}
                            aria-label={`Eliminar a ${guest.name}`}
                            className="p-1 text-[#ADADAD] hover:text-[#E5412D] cursor-pointer"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <div
                          className="flex flex-1 flex-wrap items-center justify-between gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-xs text-[#ADADAD]">Plaza libre</span>
                          {unseatedGuests.length > 0 ? (
                            <select
                              aria-label={`Asignar invitado sin mesa a plaza ${seatIdx + 1}`}
                              value=""
                              onChange={(event) => {
                                if (event.target.value !== '') {
                                  onDropGuest(event.target.value, table.id, seatIdx);
                                }
                              }}
                              className="rounded-[2px] border border-white/15 bg-[#0D0F14] px-2 py-1 spector-mono text-[11px] text-[#F2F2F2] outline-none focus:border-[#E5412D]"
                            >
                              <option value="">Sentar invitado…</option>
                              {unseatedGuests.map((candidate) => (
                                <option key={candidate.id} value={candidate.id}>
                                  {candidate.name}
                                </option>
                              ))}
                            </select>
                          ) : null}
                        </div>
                      )}
                    </div>

                    {guest !== null && activeDietary.length > 0 && !dietaryOpen ? (
                      <div className="mt-2 flex flex-wrap gap-1 pl-8">
                        {activeDietary.map((dTag) => (
                          <span
                            key={dTag}
                            className="rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-1.5 py-0.5 spector-mono text-[10px] text-[#FFEEC8]"
                          >
                            {DIETARY_INFO[dTag].label}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {guest !== null && dietaryOpen ? (
                      <div
                        className="mt-3 space-y-2 border-t border-white/10 pt-2.5 pl-8"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between spector-mono text-[10px] uppercase text-[#ADADAD]">
                          <span>9 alérgenos y menús especiales</span>
                          <span className="text-emerald-400">{DIETARY_SUPPLEMENT_LABEL}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {DIETARY_TAGS.map((dTag) => {
                            const active = activeDietary.includes(dTag);
                            return (
                              <button
                                key={dTag}
                                type="button"
                                onClick={() => onToggleDietary(guest.id, dTag)}
                                aria-pressed={active}
                                className={`rounded-[2px] border px-2 py-1 spector-mono text-[10px] transition-colors cursor-pointer ${
                                  active
                                    ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
                                    : 'border-white/15 text-[#ADADAD] hover:text-[#F2F2F2]'
                                }`}
                              >
                                <strong>{DIETARY_INFO[dTag].badge}</strong> · {DIETARY_INFO[dTag].label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Alta directa en la plaza seleccionada si está libre */}
          {activeSeatOccupied === null ? (
            <form
              onSubmit={(event) => handleQuickAssignSubmit(event, activeSeatIndex)}
              className="rounded-[2px] border border-white/15 bg-[#0D0F14] p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F2F2F2]">
                <UserPlus size={14} className="text-[#E5412D]" aria-hidden="true" />
                <span>Añadir invitado directamente a la Plaza {activeSeatIndex + 1}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                  maxLength={40}
                  placeholder="Nombre y apellidos"
                  aria-label={`Nombre del invitado para plaza ${activeSeatIndex + 1}`}
                  className="min-w-[180px] flex-1 rounded-[2px] border border-white/15 bg-[#050609] px-3 py-2 text-sm text-[#F2F2F2] outline-none placeholder:text-[#ADADAD]/60 focus:border-[#E5412D]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#c93523] cursor-pointer"
                >
                  <Plus size={13} aria-hidden="true" />
                  Sentar aquí
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {GUEST_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setDraftTag(tag)}
                    aria-pressed={draftTag === tag}
                    className={`rounded-[2px] border px-2 py-1 spector-mono text-[10px] uppercase cursor-pointer ${
                      draftTag === tag
                        ? 'border-[#FFEEC8] bg-[#FFEEC8]/10 text-[#FFEEC8]'
                        : 'border-white/15 text-[#ADADAD] hover:text-[#F2F2F2]'
                    }`}
                  >
                    {GUEST_TAG_STYLE[tag].label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1">
                {DIETARY_TAGS.map((dTag) => {
                  const active = draftDietary.includes(dTag);
                  return (
                    <button
                      key={dTag}
                      type="button"
                      onClick={() => toggleDraftDietary(dTag)}
                      aria-pressed={active}
                      className={`rounded-[2px] border px-2 py-0.5 spector-mono text-[10px] cursor-pointer ${
                        active
                          ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
                          : 'border-white/10 text-[#ADADAD] hover:text-[#F2F2F2]'
                      }`}
                    >
                      {DIETARY_INFO[dTag].badge} · {DIETARY_INFO[dTag].label}
                    </button>
                  );
                })}
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </section>
  );
}
