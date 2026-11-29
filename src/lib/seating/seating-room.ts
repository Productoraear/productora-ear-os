/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEATING ROOM — MEDIDAS DE SALA, PASILLOS DE EVACUACIÓN Y DIETAS POR ASIENTO
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): Tier-1 profesional del Seating Planner.
 *
 * Módulo PURO y ADITIVO: no modifica el motor sellado `seating-plan.ts` (que ya
 * tiene su arnés en verde) ni el códec. Añade lo que faltaba:
 *   1. Medidas reales del recinto (ancho × largo) editables, con escala de lienzo.
 *   2. Diámetros canónicos de mesa redonda (1,80 m / 2,00 m) como operador puro.
 *   3. Validador de pasillos: alerta si la separación entre mesas < 1,20 m
 *      (anchura mínima de paso para servicio y evacuación en sala de banquete).
 *   4. Índice de dietas y alérgenos POR ASIENTO vinculado al RSVP.
 *
 * Aritmética aquí, nunca en la UI (AGENTS.md §1.2: la UI no calcula). Sin DOM,
 * sin `Date`, sin aleatorio: mismo plano ⇒ mismo veredicto.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  DIETARY_INFO,
  effectiveMetrics,
  rotatedBounds,
  type DietaryTag,
  type RsvpState,
  type SeatingGuest,
  type SeatingPlan,
  type SeatingTable,
} from './seating-plan';

/* ─────────────────────────────────────────────────────────────────────────────
 * 1 · MEDIDAS DEL RECINTO
 * ───────────────────────────────────────────────────────────────────────────── */

export interface RoomDimensions {
  readonly widthM: number;
  readonly lengthM: number;
}

/** Sala mínima operable y techo de cordura (ningún salón nacional supera 300 m). */
export const MIN_ROOM_M = 3;
export const MAX_ROOM_M = 300;

/** Medidas de partida: salón de banquete medio (14 × 10 m ≈ 100 pax cómodos). */
export const DEFAULT_ROOM_DIMENSIONS: RoomDimensions = Object.freeze({ widthM: 14, lengthM: 10 });

/**
 * Clave propia para las medidas del recinto. El códec del plano (`#plan=`) sigue
 * sellado con su arnés y NO se toca: las medidas se guardan aparte, así que el
 * enlace compartido sigue transportando el plano sin migración de esquema. El
 * acoplamiento al navegador vive en el componente, no aquí (módulo puro).
 */
export const ROOM_SETTINGS_STORAGE_KEY = 'ear-os:seating-room:v1';

/** Acota una medida de sala a un decimal y al rango operable. */
export function normalizeRoomMeters(value: unknown, fallback: number): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  const clamped = Math.min(MAX_ROOM_M, Math.max(MIN_ROOM_M, numeric));
  return Math.round(clamped * 10) / 10;
}

export function normalizeRoomDimensions(input: Partial<RoomDimensions> | null | undefined): RoomDimensions {
  const source = input ?? {};
  return {
    widthM: normalizeRoomMeters(source.widthM, DEFAULT_ROOM_DIMENSIONS.widthM),
    lengthM: normalizeRoomMeters(source.lengthM, DEFAULT_ROOM_DIMENSIONS.lengthM),
  };
}

/** Medidas vigentes del plano (las del recinto o las de partida). */
export function roomDimensionsOf(plan: SeatingPlan): RoomDimensions {
  return normalizeRoomDimensions(plan.roomDimensions);
}

/**
 * Fija las medidas del recinto. Función pura e idempotente: repetir la misma
 * medida devuelve el MISMO objeto por referencia y React no re-renderiza.
 */
export function withRoomDimensions(plan: SeatingPlan, input: Partial<RoomDimensions>): SeatingPlan {
  const next = normalizeRoomDimensions(input);
  const current = plan.roomDimensions;
  if (current !== undefined && current.widthM === next.widthM && current.lengthM === next.lengthM) {
    return plan;
  }
  return { ...plan, roomDimensions: { widthM: next.widthM, lengthM: next.lengthM } };
}

/** Área útil declarada del recinto, en metros cuadrados (un decimal). */
export function roomAreaM2(plan: SeatingPlan): number {
  const room = roomDimensionsOf(plan);
  return Math.round(room.widthM * room.lengthM * 10) / 10;
}

/** Densidad real del montaje: m² de sala por comensal sentado. */
export function squareMetersPerGuest(plan: SeatingPlan): number {
  const seats = plan.tables.reduce((acc, table) => acc + table.seats, 0);
  if (seats <= 0) return 0;
  return Math.round((roomAreaM2(plan) / seats) * 100) / 100;
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 2 · GEOMETRÍA CANÓNICA DE MESA
 * ───────────────────────────────────────────────────────────────────────────── */

/** Diámetros homologados de mesa redonda de banquete. */
export const CANONICAL_ROUND_DIAMETERS_M: readonly number[] = Object.freeze([1.8, 2.0]);

/** Caja envolvente efectiva (escala y rotación incluidas) de una mesa, en metros. */
export function tableFootprintM(table: SeatingTable): { readonly width: number; readonly height: number } {
  return rotatedBounds(effectiveMetrics(table), table.rotation);
}

/** Diámetro de una mesa redonda en metros (lado menor de su huella). */
export function roundDiameterM(table: SeatingTable): number {
  const footprint = tableFootprintM(table);
  return Math.round(Math.min(footprint.width, footprint.height) * 100) / 100;
}

/** Escala que hay que aplicar a una redonda para obtener ese diámetro. */
export function roundDiameterToScale(diameterM: number): number {
  const base = CANONICAL_ROUND_DIAMETERS_M[0] ?? 1.8;
  if (!Number.isFinite(diameterM) || diameterM <= 0) return 1;
  return Math.round((diameterM / base) * 100) / 100;
}

/**
 * Aplica un diámetro canónico a TODAS las mesas redondas (el mobiliario se alquila
 * por lote: la sala no mezcla diámetros en la misma fila). Respeta el rango de
 * escala del motor y no toca las mesas rectangulares ni la presidencial.
 */
export function applyRoundDiameter(plan: SeatingPlan, diameterM: number): SeatingPlan {
  const scale = roundDiameterToScale(diameterM);
  let changed = false;
  const tables = plan.tables.map((table) => {
    if (table.shape !== 'round' || table.scale === scale) return table;
    changed = true;
    return { ...table, scale };
  });
  return changed ? { ...plan, tables } : plan;
}

/**
 * Escala del lienzo: píxeles por metro para dibujar el recinto completo dentro
 * del ancho útil. Acotada entre 12 y 80 px/m: una sala de 300 m sigue siendo
 * legible y un salón de 4 m no se come la pantalla.
 */
export const MIN_CANVAS_PX_PER_M = 12;
export const MAX_CANVAS_PX_PER_M = 80;

export function canvasPixelsPerMeter(plan: SeatingPlan, viewportPx: number): number {
  const room = roomDimensionsOf(plan);
  if (!Number.isFinite(viewportPx) || viewportPx <= 0) return MIN_CANVAS_PX_PER_M;
  const raw = viewportPx / room.widthM;
  return Math.round(Math.min(MAX_CANVAS_PX_PER_M, Math.max(MIN_CANVAS_PX_PER_M, raw)));
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 3 · VALIDADOR DE PASILLOS DE EVACUACIÓN
 * ───────────────────────────────────────────────────────────────────────────── */

/**
 * Anchura mínima de paso entre mesas. 1,20 m es el ancho de servicio que permite
 * el paso de una bandeja y la evacuación de una fila de comensales sin mover
 * sillas; por debajo, el plano queda bloqueado (alerta roja, no sugerencia).
 */
export const MIN_AISLE_M = 1.2;

export interface AisleGap {
  readonly a: string;
  readonly b: string;
  readonly gapM: number;
}

export interface AisleAudit {
  readonly ok: boolean;
  /** Separación mínima medida entre dos mesas cualesquiera del plano. */
  readonly minGapM: number;
  readonly checkedPairs: number;
  readonly blocked: readonly AisleGap[];
  readonly minAisleM: number;
}

/** Distancia geométrica entre dos cajas (0 si se solapan). */
function boxDistance(
  a: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  b: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
): number {
  const dx = Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width), 0);
  const dy = Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height), 0);
  if (dx === 0 && dy === 0) return 0;
  if (dx === 0) return dy;
  if (dy === 0) return dx;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Caja absoluta de una mesa en el sistema de coordenadas del plano. */
function absoluteBox(table: SeatingTable): { x: number; y: number; width: number; height: number } {
  const footprint = tableFootprintM(table);
  // El centro no se mueve al rotar: la caja se centra sobre el centro nominal.
  const nominal = effectiveMetrics(table);
  const centerX = table.x + nominal.width / 2;
  const centerY = table.y + nominal.height / 2;
  return {
    x: centerX - footprint.width / 2,
    y: centerY - footprint.height / 2,
    width: footprint.width,
    height: footprint.height,
  };
}

/**
 * Audita todos los pares de mesas (O(n²) sobre un plano de sala: n ≤ 200, coste
 * despreciable) y devuelve el veredicto completo. `gapM` va redondeado a 2
 * decimales para que la alerta no baile entre renders.
 */
export function auditAisles(plan: SeatingPlan): AisleAudit {
  const boxes = plan.tables.map((table) => ({ id: table.id, box: absoluteBox(table) }));
  const blocked: AisleGap[] = [];
  let minGapM = Number.POSITIVE_INFINITY;
  let checkedPairs = 0;

  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const left = boxes[i]!;
      const right = boxes[j]!;
      const gapM = Math.round(boxDistance(left.box, right.box) * 100) / 100;
      checkedPairs += 1;
      minGapM = Math.min(minGapM, gapM);
      if (gapM < MIN_AISLE_M) {
        blocked.push({ a: left.id, b: right.id, gapM });
      }
    }
  }

  return {
    ok: blocked.length === 0,
    minGapM: Number.isFinite(minGapM) ? minGapM : 0,
    checkedPairs,
    blocked,
    minAisleM: MIN_AISLE_M,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 4 · DIETAS Y ALÉRGENOS POR ASIENTO (VINCULADOS AL RSVP)
 * ───────────────────────────────────────────────────────────────────────────── */

/** Una fila del índice de servicio: qué come quién y en qué silla. */
export interface SeatDietaryRow {
  readonly tableId: string;
  readonly tableLabel: string;
  readonly seatIndex: number;
  readonly guestId: string | null;
  readonly guestName: string | null;
  readonly rsvp: RsvpState | null;
  readonly dietary: readonly DietaryTag[];
  readonly dietaryNotes: string | null;
  /** Siglas de cocina (GF, VG, INF…) listas para el pase de sala. */
  readonly badges: readonly string[];
}

function badgesFor(dietary: readonly DietaryTag[]): readonly string[] {
  return dietary.map((tag) => DIETARY_INFO[tag].badge);
}

/**
 * Índice COMPLETO de asientos del plano: una fila por silla montada, ocupada o
 * libre. Que los asientos vacíos también aparezcan es deliberado: la cocina ve
 * de golpe dónde faltan confirmaciones antes de cerrar el menú.
 */
export function dietarySeatIndex(plan: SeatingPlan): readonly SeatDietaryRow[] {
  const rows: SeatDietaryRow[] = [];
  for (const table of plan.tables) {
    for (let seatIndex = 0; seatIndex < table.seats; seatIndex += 1) {
      const guest = plan.guests.find(
        (candidate) => candidate.tableId === table.id && candidate.seatIndex === seatIndex,
      );
      rows.push(seatRow(table, seatIndex, guest ?? null));
    }
  }
  return rows;
}

function seatRow(table: SeatingTable, seatIndex: number, guest: SeatingGuest | null): SeatDietaryRow {
  const dietary = guest?.dietary ?? [];
  return {
    tableId: table.id,
    tableLabel: table.label,
    seatIndex,
    guestId: guest?.id ?? null,
    guestName: guest?.name ?? null,
    rsvp: guest?.rsvp ?? null,
    dietary,
    dietaryNotes: guest?.dietaryNotes ?? null,
    badges: badgesFor(dietary),
  };
}

/** Sólo las filas con restricción declarada (el listado operativo de cocina). */
export function dietaryRestrictionRows(plan: SeatingPlan): readonly SeatDietaryRow[] {
  return dietarySeatIndex(plan).filter((row) => row.dietary.length > 0);
}

export interface DietaryFilter {
  /** Alérgeno o dieta a mostrar; sin filtro se muestran todas. */
  readonly tag?: DietaryTag;
  /** `true` ⇒ sólo invitados con RSVP confirmado (menú cerrado). */
  readonly onlyConfirmed?: boolean;
  /** `true` ⇒ incluye asientos libres (para detectar huecos de confirmación). */
  readonly includeEmptySeats?: boolean;
}

/** Filtro de alérgenos y dietas del panel de servicio. Puro y determinista. */
export function filterDietaryRows(
  rows: readonly SeatDietaryRow[],
  filter: DietaryFilter,
): readonly SeatDietaryRow[] {
  return rows.filter((row) => {
    if (filter.includeEmptySeats !== true && row.guestId === null) return false;
    if (filter.onlyConfirmed === true && row.rsvp !== 'confirmed') return false;
    if (filter.tag !== undefined && !row.dietary.includes(filter.tag)) return false;
    return true;
  });
}

/** Recuento por categoría de las filas visibles (rótulo del filtro). */
export function dietaryCounts(rows: readonly SeatDietaryRow[]): Readonly<Partial<Record<DietaryTag, number>>> {
  const counts: Partial<Record<DietaryTag, number>> = {};
  for (const row of rows) {
    for (const tag of row.dietary) {
      counts[tag] = (counts[tag] ?? 0) + 1;
    }
  }
  return counts;
}

/** Asientos sin confirmación de RSVP que ya tienen restricción declarada. */
export function pendingDietarySeats(plan: SeatingPlan): readonly SeatDietaryRow[] {
  return dietaryRestrictionRows(plan).filter((row) => row.rsvp !== 'confirmed');
}


