'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEATING GUEST PANEL — LISTA DE INVITADOS RETRÁCTIL
 * ════════════════════════════════════════════════════════════════════════════
 * Entrada rápida (Enter añade), etiqueta por color y RSVP en un clic.
 *
 * Lo que hace de verdad:
 *   · Alta de invitado con etiqueta (`Novia / Novio / Amigos / Niños / VIP`).
 *   · Contador de aforo EN VIVO: asientos montados · sentados · confirmados.
 *   · Asignación directa al asiento elegido en el plano y arrastre al asiento
 *     (HTML5 DnD sobre el tablero, `dataTransfer` con el id del invitado).
 *   · Auto-colocación determinista de todos los que están sin asiento.
 *
 * Anti-fachada (AF-1): si un invitado no cabe, se declara el sobrante exacto.
 * Ningún número de esta pieza es estimado: todos salen de `tallyGuests`.
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Trash2, Users, Wand2, X, UtensilsCrossed } from 'lucide-react';
import {
  GUEST_TAGS,
  GUEST_TAG_STYLE,
  DIETARY_INFO,
  DIETARY_SUPPLEMENT_LABEL,
  DIETARY_TAGS,
  tallyDietary,
  type DietaryTag,
  type GuestTag,
  type SeatingGuest,
  type SeatingPlan,
  type SeatingTable,
} from '@/lib/seating/seating-plan';

export interface SeatingGuestPanelProps {
  readonly plan: SeatingPlan;
  readonly tally: {
    readonly listed: number;
    readonly seated: number;
    readonly confirmed: number;
    readonly confirmedSeated: number;
    readonly freeSeats: number;
  };
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly onAddGuest: (name: string, tag: GuestTag, dietary?: readonly DietaryTag[]) => void;
  readonly onRemoveGuest: (id: string) => void;
  readonly onToggleRsvp: (guest: SeatingGuest) => void;
  readonly onToggleDietary?: (guestId: string, dietaryTag: DietaryTag) => void;
  readonly onUnseat: (id: string) => void;
  readonly onAutoSeat: () => void;
  /** Sentar al invitado en el primer hueco libre de la mesa indicada. */
  readonly onSeatInFirstFree: (guestId: string, tableId: string) => void;
}

/** Punto de color de la etiqueta. Un solo color por categoría. */
function TagDot({ tag }: { readonly tag: GuestTag }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={{ backgroundColor: GUEST_TAG_STYLE[tag].hex }}
    />
  );
}

/** Contador de aforo en vivo. Cuatro cifras, ninguna estimada. */
function TallyBar({ tally }: { readonly tally: SeatingGuestPanelProps['tally'] }) {
  const items = [
    { label: 'Asientos', value: tally.seated + tally.freeSeats, tone: 'text-white' },
    { label: 'Sentados', value: tally.seated, tone: 'text-[#FFEEC8]' },
    { label: 'RSVP', value: tally.confirmed, tone: 'text-[#57d99a]' },
    { label: 'Libres', value: tally.freeSeats, tone: 'text-[#C9C4B8]' },
  ];
  return (
    <dl className="grid grid-cols-4 gap-2 rounded-[2px] border border-white/15 bg-[#050609] p-3">
      {items.map((item) => (
        <div key={item.label} className="text-center">
          <dd className={`font-sans text-base font-bold tabular-nums ${item.tone}`}>{item.value}</dd>
          <dt className="text-xs text-[#ADADAD]">{item.label}</dt>
        </div>
      ))}
    </dl>
  );
}

/** Formulario de alta rápida: nombre, etiqueta y selección de las 9 dietas (0,00 €). */
function QuickAddForm({
  onAddGuest,
}: {
  readonly onAddGuest: (name: string, tag: GuestTag, dietary?: readonly DietaryTag[]) => void;
}) {
  const [name, setName] = useState('');
  const [tag, setTag] = useState<GuestTag>('amigos');
  const [dietary, setDietary] = useState<readonly DietaryTag[]>([]);

  const toggleDraftDietary = (candidate: DietaryTag): void => {
    setDietary((current) =>
      current.includes(candidate) ? current.filter((item) => item !== candidate) : [...current, candidate],
    );
  };

  const submit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (name.trim().length === 0) return;
    onAddGuest(name, tag, dietary);
    setName('');
    setDietary([]);
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-1.5">
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nombre del invitado"
          maxLength={40}
          aria-label="Nombre del invitado"
          className="min-w-0 flex-1 rounded-lg border border-white/[0.14] bg-black/60 px-2.5 py-1.5 text-xs text-white outline-none placeholder:text-[#6F6B62] focus:border-[#FFEEC8]"
        />
        <button
          type="submit"
          aria-label="Añadir invitado a la lista"
          className="rounded-lg bg-[#FFEEC8] px-2.5 py-1.5 text-black transition-colors hover:bg-[#5cf0ff]"
        >
          <Plus size={13} strokeWidth={2} />
        </button>
      </div>
      <div className="flex flex-wrap gap-1">
        {GUEST_TAGS.map((candidate) => (
          <button
            key={candidate}
            type="button"
            onClick={() => setTag(candidate)}
            aria-pressed={tag === candidate}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-1 font-mono text-[9px] uppercase tracking-wider transition-colors ${
              tag === candidate ? 'border-white/50 text-white' : 'border-white/[0.10] text-[#8E8A80] hover:text-zinc-300'
            }`}
          >
            <TagDot tag={candidate} />
            {GUEST_TAG_STYLE[candidate].label}
          </button>
        ))}
      </div>
      <div className="space-y-1 rounded-lg border border-white/[0.08] bg-black/30 p-2">
        <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-wider text-[#8E8A80]">
          <span>Dietas y alérgenos ({DIETARY_TAGS.length})</span>
          <span className="text-[#57d99a]">Suplemento {DIETARY_SUPPLEMENT_LABEL}</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {DIETARY_TAGS.map((dTag) => {
            const active = dietary.includes(dTag);
            return (
              <button
                key={dTag}
                type="button"
                onClick={() => toggleDraftDietary(dTag)}
                aria-pressed={active}
                title={`${DIETARY_INFO[dTag].label} · Suplemento ${DIETARY_SUPPLEMENT_LABEL}`}
                data-testid={`quick-dietary-${dTag}`}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[8px] transition-colors ${
                  active
                    ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
                    : 'border-white/[0.10] text-[#8E8A80] hover:border-white/30 hover:text-zinc-200'
                }`}
              >
                <span className="font-bold">{DIETARY_INFO[dTag].badge}</span>
                <span>{DIETARY_INFO[dTag].label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </form>
  );
}

/** Fila de invitado: etiqueta, dietas editables, RSVP, asiento actual y asignación directa. */
function GuestRow({
  guest,
  tables,
  onRemoveGuest,
  onToggleRsvp,
  onToggleDietary,
  onUnseat,
  onSeatInFirstFree,
}: {
  readonly guest: SeatingGuest;
  readonly tables: readonly SeatingTable[];
  readonly onRemoveGuest: (id: string) => void;
  readonly onToggleRsvp: (guest: SeatingGuest) => void;
  readonly onToggleDietary?: (guestId: string, dietaryTag: DietaryTag) => void;
  readonly onUnseat: (id: string) => void;
  readonly onSeatInFirstFree: (guestId: string, tableId: string) => void;
}) {
  const [editingDietary, setEditingDietary] = useState(false);
  const seatedTable = tables.find((table) => table.id === guest.tableId) ?? null;
  const isConfirmed = guest.rsvp === 'confirmed';
  const activeDietary = guest.dietary ?? [];

  return (
    <li
      draggable
      onDragStart={(event) => {
        // El tablero lee este id en `onDrop` y sienta al invitado en la silla.
        event.dataTransfer.setData('text/ear-guest-id', guest.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      className="space-y-1.5 rounded-lg border border-white/5 bg-white/[0.02] px-2 py-1.5"
    >
      <div className="flex cursor-grab flex-wrap items-center gap-1.5 active:cursor-grabbing">
        <TagDot tag={guest.tag} />
        <span className="min-w-0 flex-1 truncate text-[11px] text-white">{guest.name}</span>

        {activeDietary.length > 0 && (
          <span className="inline-flex items-center gap-0.5">
            {activeDietary.map((dTag) => (
              <span
                key={dTag}
                title={`${DIETARY_INFO[dTag].label} (${DIETARY_SUPPLEMENT_LABEL})`}
                className="rounded border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-1 py-0.2 font-mono text-[8px] font-bold text-[#FFEEC8]"
              >
                {DIETARY_INFO[dTag].badge}
              </span>
            ))}
          </span>
        )}

        {onToggleDietary !== undefined ? (
          <button
            type="button"
            onClick={() => setEditingDietary((open) => !open)}
            aria-expanded={editingDietary}
            aria-label={`Gestionar dietas y alérgenos de ${guest.name} (suplemento ${DIETARY_SUPPLEMENT_LABEL})`}
            className={`inline-flex items-center gap-0.5 rounded border px-1 py-0.5 font-mono text-[8px] uppercase tracking-wider transition-colors ${
              editingDietary || activeDietary.length > 0
                ? 'border-[#FFEEC8]/50 text-[#FFEEC8]'
                : 'border-white/[0.14] text-[#8E8A80] hover:text-zinc-300'
            }`}
          >
            <UtensilsCrossed size={8} strokeWidth={1.75} aria-hidden="true" />
            Dietas
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => onToggleRsvp(guest)}
          aria-label={`Marcar RSVP de ${guest.name} como ${isConfirmed ? 'pendiente' : 'confirmado'}`}
          aria-pressed={isConfirmed}
          className={`rounded border px-1 py-0.5 font-mono text-[8px] uppercase tracking-wider transition-colors ${
            isConfirmed ? 'border-[#57d99a] text-[#57d99a]' : 'border-white/[0.14] text-[#8E8A80] hover:text-zinc-300'
          }`}
        >
          {isConfirmed ? 'RSVP' : 'Pend.'}
        </button>

        {seatedTable !== null ? (
          <button
            type="button"
            onClick={() => onUnseat(guest.id)}
            aria-label={`Liberar el asiento de ${guest.name} en ${seatedTable.label}`}
            className="inline-flex items-center gap-1 rounded border border-[#FFEEC8]/40 px-1 py-0.5 font-mono text-[8px] uppercase tracking-wider text-[#FFEEC8] transition-colors hover:border-[#FFEEC8]"
          >
            {seatedTable.label}
            <X size={8} strokeWidth={2} />
          </button>
        ) : (
          <select
            aria-label={`Sentar a ${guest.name} en la primera plaza libre`}
            value=""
            onChange={(event) => {
              if (event.target.value !== '') onSeatInFirstFree(guest.id, event.target.value);
            }}
            className="rounded border border-white/[0.14] bg-black/60 px-1 py-0.5 font-mono text-[9px] text-white outline-none focus:border-[#FFEEC8]"
          >
            <option value="">Sentar en…</option>
            {tables.map((table) => (
              <option key={table.id} value={table.id}>
                {table.label}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => onRemoveGuest(guest.id)}
          aria-label={`Quitar a ${guest.name} de la lista`}
          className="rounded p-0.5 text-[#6F6B62] transition-colors hover:text-[#E5412D]"
        >
          <Trash2 size={10} strokeWidth={1.75} />
        </button>
      </div>

      {editingDietary && onToggleDietary !== undefined ? (
        <div className="space-y-1 border-t border-white/[0.08] pt-1.5">
          <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-wider text-[#8E8A80]">
            <span>Menú adaptado · 9 categorías</span>
            <span className="text-[#57d99a]">Suplemento {DIETARY_SUPPLEMENT_LABEL}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {DIETARY_TAGS.map((dTag) => {
              const active = activeDietary.includes(dTag);
              return (
                <button
                  key={dTag}
                  type="button"
                  onClick={() => onToggleDietary(guest.id, dTag)}
                  aria-pressed={active}
                  title={`${DIETARY_INFO[dTag].label} · Suplemento ${DIETARY_SUPPLEMENT_LABEL}`}
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[8px] transition-colors ${
                    active
                      ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
                      : 'border-white/[0.10] text-[#8E8A80] hover:border-white/30 hover:text-zinc-200'
                  }`}
                >
                  <span className="font-bold">{DIETARY_INFO[dTag].badge}</span>
                  <span>{DIETARY_INFO[dTag].label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** Cuerpo del panel: contador, alta rápida y lista. */
function PanelBody(props: SeatingGuestPanelProps) {
  const { plan, tally } = props;
  const sorted = [...plan.guests].sort((left, right) => left.name.localeCompare(right.name, 'es'));
  const pending = plan.guests.filter((guest) => guest.tableId === null).length;
  const dietaryTally = tallyDietary(plan);
  const dietaryTotal = (Object.values(dietaryTally) as number[]).reduce((acc, count) => acc + count, 0);

  return (
    <div className="space-y-3">
      <TallyBar tally={tally} />

      {/* Resumen de Cocina: las 9 restricciones dietéticas y alérgenos a 0,00 € */}
      <div className="space-y-2 rounded-xl border border-white/[0.10] bg-black/40 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
          <span className="flex items-center gap-1.5 font-mono uppercase tracking-wider text-[#C9C4B8]">
            <UtensilsCrossed size={11} className="text-[#FFEEC8]" aria-hidden="true" />
            Cocina y Alergias ({DIETARY_TAGS.length})
          </span>
          <span className="font-mono font-bold tabular-nums text-[#FFEEC8]">{dietaryTotal} declaradas</span>
        </div>
        <div className="grid grid-cols-1 gap-1 pt-0.5">
          {DIETARY_TAGS.map((tag) => {
            const count = dietaryTally[tag];
            return (
              <div
                key={tag}
                data-testid={`guest-panel-dietary-${tag}`}
                className={`flex items-center justify-between gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[9px] ${
                  count > 0
                    ? 'border-[#FFEEC8]/40 bg-[#FFEEC8]/10 text-zinc-100'
                    : 'border-white/[0.06] bg-white/[0.02] text-[#8E8A80]'
                }`}
              >
                <span className="min-w-0 truncate">
                  <span className={`mr-1 font-bold ${count > 0 ? 'text-[#FFEEC8]' : 'text-[#6F6B62]'}`}>
                    [{DIETARY_INFO[tag].badge}]
                  </span>
                  {DIETARY_INFO[tag].label}
                </span>
                <span className="shrink-0 tabular-nums">
                  <span className={count > 0 ? 'font-bold text-[#FFEEC8]' : 'text-[#6F6B62]'}>{count}x</span>
                  <span className="ml-1.5 text-[#57d99a]">{DIETARY_SUPPLEMENT_LABEL}</span>
                </span>
              </div>
            );
          })}
        </div>
        <p className="font-mono text-[9px] text-[#57d99a]">
          Suplemento por gestión de dietas y alérgenos: {DIETARY_SUPPLEMENT_LABEL} (incluido)
        </p>
      </div>

      <QuickAddForm onAddGuest={props.onAddGuest} />

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={props.onAutoSeat}
          disabled={pending === 0 || plan.tables.length === 0}
          className="inline-flex items-center gap-1 rounded-lg border border-[#FFEEC8]/40 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-[#FFEEC8] transition-colors hover:border-[#FFEEC8] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Wand2 size={10} strokeWidth={1.75} /> Sentar automáticamente
        </button>
        {pending > 0 ? (
          <span className="font-mono text-[9px] text-[#E5412D]">{pending} sin asiento</span>
        ) : (
          <span className="inline-flex items-center gap-1 font-mono text-[9px] text-[#57d99a]">
            <Check size={10} strokeWidth={2} /> todos colocados
          </span>
        )}
      </div>

      <ul className="max-h-[22rem] space-y-1 overflow-y-auto pr-1">
        {sorted.map((guest) => (
          <GuestRow
            key={guest.id}
            guest={guest}
            tables={plan.tables}
            onRemoveGuest={props.onRemoveGuest}
            onToggleRsvp={props.onToggleRsvp}
            onToggleDietary={props.onToggleDietary}
            onUnseat={props.onUnseat}
            onSeatInFirstFree={props.onSeatInFirstFree}
          />
        ))}
        {sorted.length === 0 ? (
          <li className="rounded-lg border border-dashed border-white/[0.10] px-2 py-4 text-center text-[11px] text-[#6F6B62]">
            Sin invitados. Añade el primero o arrastra nombres al plano.
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/**
 * Panel retráctil. Plegado ocupa 2,5 rem de ancho; desplegado, 20 rem.
 * La transición es `width` (no `transform`) porque el tablero debe re-fluír
 * dejando sitio: un panel flotante taparía las mesas del borde.
 */
export default function SeatingGuestPanel(props: SeatingGuestPanelProps) {
  const { open, onToggle, tally } = props;

  return (
    <aside
      aria-label="Lista de invitados"
      className={`shrink-0 print:hidden ${open ? 'w-full lg:w-80' : 'w-full lg:w-10'}`}
    >
      {open ? (
        <section className="space-y-3 rounded-[2px] border border-white/15 bg-[#0D0F14] p-4">
          <header className="flex items-center gap-2">
            <Users size={13} strokeWidth={1.75} className="text-[#FFEEC8]" aria-hidden="true" />
            <h2 className="font-sans text-xs font-bold uppercase tracking-[0.06em] text-[#F2F2F2]">Lista de invitados</h2>
            <span className="ml-auto text-xs tabular-nums text-[#8E8A80]">{tally.listed} anotados</span>
            <button
              type="button"
              onClick={onToggle}
              aria-label="Plegar la lista de invitados"
              aria-expanded
              className="rounded p-0.5 text-[#8E8A80] transition-colors hover:text-white"
            >
              <ChevronLeft size={14} strokeWidth={1.75} />
            </button>
          </header>
          <PanelBody {...props} />
        </section>
      ) : (
        <button
          type="button"
          onClick={onToggle}
          aria-label={`Desplegar la lista de invitados (${tally.listed} anotados)`}
          aria-expanded={false}
          className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[#1E1E26] bg-[#0A0A0E] px-2 py-3 text-xs text-[#C9C4B8] transition-colors duration-150 ease-out hover:text-[#F4F1EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807] lg:h-full lg:flex-col lg:py-4"
        >
          <ChevronRight size={14} strokeWidth={1.75} />
          <span className="lg:[writing-mode:vertical-rl]">Invitados · {tally.listed}</span>
        </button>
      )}
    </aside>
  );
}