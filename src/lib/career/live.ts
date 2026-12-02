/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · LIVE Y SHOWS: SETLISTS, RIDER POR PLAZA Y PRUEBA DE SONIDO (W53_T24)
 * ════════════════════════════════════════════════════════════════════════════
 * Núcleo puro (sin I/O) del departamento Live/Shows. El schema físico expone
 * `Gig` y `Track` (catálogo), pero NO un modelo de setlist ni de rider por
 * plaza: la persistencia vive en un ledger JSON declarado
 * (`live/ledger.ts`, server-only) y ESTE fichero define SOLO el dominio,
 * tipado y testable:
 *
 *   1. CONTRATOS ZOD FAIL-CLOSED (SEC-4): setlist, entrada, rider por plaza y
 *      prueba de sonido pasan por schemas estrictos. Un payload que no casa
 *      se REJECTA (AF-5).
 *   2. VINCULACIÓN AL CATÁLOGO: cada entrada de setlist referencia un
 *      `trackId` REAL de la tabla `Track` (validado en la capa de acciones
 *      contra la BD). El título se snapshotea en el alta: el ledger es
 *      autocontenido (exportable RGPD) y jamás inventa una canción.
 *   3. RIDER POR PLAZA: un `venueRider` por `gigId` (plaza real de la tabla
 *      `Gig`). Potencia en vatios enteros, sistema de sonido y notas de
 *      escenario. Nunca se copia un rider de otra plaza (Ley 37/2003, JUR-2).
 *   4. PRUEBA DE SONIDO: estados cerrados NOT_SCHEDULED | SCHEDULED | DONE.
 *      `DONE` exige haberse declarado explícitamente; cero verde por defecto.
 *   5. CERO `any`, tipado derivado de Zod. Seguro para Server Components.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';

// ── Estados de prueba de sonido (cerrados, fail-closed) ─────────────────────

export const SOUND_CHECK_STATUSES = ['NOT_SCHEDULED', 'SCHEDULED', 'DONE'] as const;
export type SoundCheckStatus = (typeof SOUND_CHECK_STATUSES)[number];
export const soundCheckStatusSchema = z.enum(SOUND_CHECK_STATUSES);

export const SOUND_CHECK_LABELS: Readonly<Record<SoundCheckStatus, string>> = {
  NOT_SCHEDULED: 'Sin programar',
  SCHEDULED: 'Programada',
  DONE: 'Hecha',
};

export const SOUND_CHECK_TONES: Readonly<Record<SoundCheckStatus, string>> = {
  NOT_SCHEDULED: 'border-white/10 bg-white/5 text-white/40',
  SCHEDULED: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  DONE: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
};

// ── Entrada de setlist (vinculada al catálogo) ──────────────────────────────

export const setlistEntrySchema = z
  .object({
    /** id REAL de la tabla `Track`. Nunca un identificador inventado. */
    trackId: z.string().trim().min(1).max(64),
    /** Título snapshot en el alta (el ledger es autocontenido, exportable). */
    title: z.string().trim().min(1).max(200),
    /** Posición 1-based dentro del setlist (se reindexa al editar). */
    order: z.number().int().min(1).max(1000),
    /** Duración en segundos, snapshot del catálogo. null = dato ausente. */
    durationSec: z.number().int().min(0).max(86_400).nullable().optional(),
  })
  .strict();

export type SetlistEntry = z.infer<typeof setlistEntrySchema>;

// ── Setlist ─────────────────────────────────────────────────────────────────

export const setlistSchema = z
  .object({
    id: z.string().min(1).max(64),
    title: z.string().trim().min(1).max(160),
    /** Plaza vinculada (gigId de la tabla `Gig`). null = setlist genérico. */
    gigId: z.string().trim().min(1).max(64).nullable().optional(),
    entries: z.array(setlistEntrySchema).max(200).default([]),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

export type Setlist = z.infer<typeof setlistSchema>;

// ── Rider técnico por plaza (especificación por gigId) ──────────────────────

export const venueRiderSchema = z
  .object({
    /** Plaza (id de la tabla `Gig`). El nombre de la plaza se lee de la BD. */
    gigId: z.string().trim().min(1).max(64),
    /** Nombre de la plaza snapshot en el alta (procede de la BD, no del cliente). */
    venue: z.string().trim().min(1).max(200),
    /** Potencia contratada en vatios (entero; 0 = sin declarar). */
    powerRequirementWatts: z.number().int().min(0).max(1_000_000),
    soundSystem: z.string().trim().max(300).nullable().optional(),
    stageNotes: z.string().trim().max(2000).nullable().optional(),
    updatedAt: z.string(),
  })
  .strict();

export type VenueRider = z.infer<typeof venueRiderSchema>;

// ── Prueba de sonido (estado por plaza) ─────────────────────────────────────

export const soundCheckSchema = z
  .object({
    gigId: z.string().trim().min(1).max(64),
    /** Setlist ensayado en la prueba (opcional). */
    setlistId: z.string().trim().min(1).max(64).nullable().optional(),
    status: soundCheckStatusSchema,
    scheduledAt: z.string().datetime().nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    updatedAt: z.string(),
  })
  .strict();

export type SoundCheck = z.infer<typeof soundCheckSchema>;

// ── Ledger completo (un fichero por artista) ────────────────────────────────

export const liveLedgerSchema = z
  .object({
    schemaVersion: z.literal(1),
    setlists: z.array(setlistSchema).max(200).default([]),
    venueRiders: z.array(venueRiderSchema).max(500).default([]),
    soundChecks: z.array(soundCheckSchema).max(500).default([]),
  })
  .strict();

export type LiveLedger = z.infer<typeof liveLedgerSchema>;

/** Ledger vacío legítimo (primera escritura de un artista). */
export function emptyLiveLedger(): LiveLedger {
  return { schemaVersion: 1, setlists: [], venueRiders: [], soundChecks: [] };
}

// ── Boundaries Zod de operaciones (SEC-4, fail-closed) ──────────────────────

export const setlistCreateSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    gigId: z.string().trim().min(1).max(64).nullable().optional(),
    /** CSV de trackIds del catálogo: "trackA,trackB". Vacío = setlist sin canciones. */
    trackIdsCsv: z.string().trim().max(4000).optional(),
  })
  .strict();

export type SetlistCreateInput = z.infer<typeof setlistCreateSchema>;

export const setlistEntryAddSchema = z
  .object({
    setlistId: z.string().trim().min(1).max(64),
    trackId: z.string().trim().min(1).max(64),
  })
  .strict();

export type SetlistEntryAddInput = z.infer<typeof setlistEntryAddSchema>;

export const setlistEntryRemoveSchema = z
  .object({
    setlistId: z.string().trim().min(1).max(64),
    trackId: z.string().trim().min(1).max(64),
  })
  .strict();

export type SetlistEntryRemoveInput = z.infer<typeof setlistEntryRemoveSchema>;

export const setlistDeleteSchema = z
  .object({ id: z.string().trim().min(1).max(64) })
  .strict();

export type SetlistDeleteInput = z.infer<typeof setlistDeleteSchema>;

export const venueRiderUpsertSchema = z
  .object({
    gigId: z.string().trim().min(1).max(64),
    powerRequirementWatts: z.coerce.number().int().min(0).max(1_000_000),
    soundSystem: z.string().trim().max(300).nullable().optional(),
    stageNotes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export type VenueRiderUpsertInput = z.infer<typeof venueRiderUpsertSchema>;

export const soundCheckSetSchema = z
  .object({
    gigId: z.string().trim().min(1).max(64),
    status: soundCheckStatusSchema,
    setlistId: z.string().trim().min(1).max(64).nullable().optional(),
    scheduledAt: z.string().datetime().nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export type SoundCheckSetInput = z.infer<typeof soundCheckSetSchema>;

// ── Helpers puros (agregación exacta, cero inventiva) ───────────────────────

/** Reindexa las entradas a orden 1..n (tras alta o borrado). */
export function reindexEntries(entries: readonly SetlistEntry[]): SetlistEntry[] {
  return entries.map((entry, index) => ({ ...entry, order: index + 1 }));
}

/** Total de canciones declaradas en todos los setlists del ledger. */
export function totalSetlistEntries(ledger: LiveLedger): number {
  return ledger.setlists.reduce((sum, setlist) => sum + setlist.entries.length, 0);
}

/** Pruebas de sonido marcadas explícitamente como DONE (cero verde por defecto). */
export function doneSoundChecks(ledger: LiveLedger): number {
  return ledger.soundChecks.filter((check) => check.status === 'DONE').length;
}

/** Rider declarado de una plaza, o null (sin especificación). */
export function riderFor(ledger: LiveLedger, gigId: string): VenueRider | null {
  return ledger.venueRiders.find((rider) => rider.gigId === gigId) ?? null;
}

/** Prueba de sonido declarada de una plaza, o null. */
export function soundCheckFor(ledger: LiveLedger, gigId: string): SoundCheck | null {
  return ledger.soundChecks.find((check) => check.gigId === gigId) ?? null;
}

/** Setlist por id, o null. */
export function setlistById(ledger: LiveLedger, setlistId: string): Setlist | null {
  return ledger.setlists.find((setlist) => setlist.id === setlistId) ?? null;
}


