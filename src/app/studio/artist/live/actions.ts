/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SERVER ACTIONS DEL DEPARTAMENTO LIVE Y SHOWS (W53_T24)
 * ════════════════════════════════════════════════════════════════════════════
 * Capa fina "use server" que ata la UI al dominio puro `src/lib/career/live.ts`
 * y al ledger declarado (`./ledger.ts`).
 *
 * Contrato:
 *   1. La identidad del artista NO viene del cliente: `CAREER_OWNER_ARTIST_ID`
 *      se resuelve en servidor (SEC-3, SEC-4). Sin variable → aborta.
 *   2. TODO pasa por Zod fail-closed (SEC-4). Un payload que no casa se REJECTA.
 *   3. VINCULACIÓN REAL AL CATÁLOGO: todo `trackId` de entrada se valida contra
 *      la tabla `Track` del artista (propiedad verificada en servidor). Un id
 *      ajeno o inexistente aborta (TRACK_NOT_FOUND), jamás se inventa una canción.
 *   4. PLAZAS REALES: `gigId` se valida contra `Gig` con ownership check; el
 *      nombre de la plaza procede de la BD, nunca del formulario.
 *   5. Un ledger corrupto NO se reescribe en silencio: la mutación aborta con
 *      LEDGER_READ_ERROR (AF-5). Éxito → `revalidatePath`. Error → `redirect`.
 *      FormData acotado, 0 `any`.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use server';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  reindexEntries,
  setlistCreateSchema,
  setlistDeleteSchema,
  setlistEntryAddSchema,
  setlistEntryRemoveSchema,
  soundCheckSetSchema,
  venueRiderUpsertSchema,
  type LiveLedger,
  type SetlistEntry,
} from '@/lib/career/live';
import { readLiveLedger, writeLiveLedger } from './ledger';

const LIVE_PATH = '/studio/artist/live';

/** Devuelve el id del artista dueño o aborta si no está configurado. */
function requireArtistId(): string {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    throw new Error(
      'CAREER_OWNER_ARTIST_ID no está configurada en el servidor. No se autoriza la mutación.',
    );
  }
  return artistId;
}

/** Lee un campo de FormData acotado: ausente o vacío → undefined (0 `any`). */
function field(formData: FormData, name: string): string | undefined {
  const raw = formData.get(name);
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function redirectWithError(code: string): never {
  redirect(`${LIVE_PATH}?error=${encodeURIComponent(code)}`);
}

/** Verifica que la plaza existe y pertenece al artista; devuelve su nombre. */
async function requireGig(artistId: string, gigId: string): Promise<string> {
  const gig = await prisma.gig.findUnique({
    where: { id: gigId },
    select: { artistId: true, venue: true },
  });
  if (gig === null) {
    redirectWithError('GIG_NOT_FOUND');
  }
  if (gig.artistId !== artistId) {
    redirectWithError('GIG_FORBIDDEN');
  }
  return gig.venue;
}

/** Resuelve los tracks del catálogo del artista; aborta con el primer hueco. */
async function requireTracks(
  artistId: string,
  trackIds: readonly string[],
): Promise<readonly SetlistEntry[]> {
  const rows = await prisma.track.findMany({
    where: { id: { in: [...trackIds] }, release: { artistId } },
    select: { id: true, title: true, durationSec: true },
  });
  const found = new Map(rows.map((row) => [row.id, row]));
  const entries: SetlistEntry[] = [];
  for (const trackId of trackIds) {
    const row = found.get(trackId);
    if (row === undefined) {
      redirectWithError('TRACK_NOT_FOUND');
    }
    entries.push({
      trackId: row.id,
      title: row.title,
      order: entries.length + 1,
      durationSec: row.durationSec,
    });
  }
  return entries;
}

/** Alta de un setlist (título + plaza opcional + canciones del catálogo). */
export async function createSetlistAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const title = field(formData, 'title');
  const gigId = field(formData, 'gigId');
  const trackIdsCsv = field(formData, 'trackIdsCsv') ?? '';
  if (title === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const parsed = setlistCreateSchema.safeParse({
    title,
    gigId: gigId ?? null,
    trackIdsCsv: trackIdsCsv.length === 0 ? undefined : trackIdsCsv,
  });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'SETLIST_INVALID');
    return;
  }
  const trackIds = [
    ...new Set(
      parsed.data.trackIdsCsv?.split(',').map((id) => id.trim()).filter((id) => id.length > 0) ?? [],
    ),
  ];
  const entries = trackIds.length > 0 ? await requireTracks(artistId, trackIds) : [];
  if (parsed.data.gigId !== null && parsed.data.gigId !== undefined) {
    await requireGig(artistId, parsed.data.gigId);
  }

  const read = await readLiveLedger(artistId);
  if (!read.ok || read.status === 'CORRUPT') {
    redirectWithError('LEDGER_READ_ERROR');
    return;
  }
  const now = new Date().toISOString();
  const ledger: LiveLedger = {
    ...read.ledger,
    setlists: [
      ...read.ledger.setlists,
      {
        id: randomUUID(),
        title: parsed.data.title,
        gigId: parsed.data.gigId ?? null,
        entries: [...entries],
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
  const write = await writeLiveLedger(artistId, ledger);
  if (!write.ok) {
    redirectWithError(write.code ?? 'LEDGER_IO_ERROR');
    return;
  }
  revalidatePath(LIVE_PATH);
}

/** Añade una canción del catálogo al final de un setlist (sin duplicados). */
export async function addSetlistEntryAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const setlistId = field(formData, 'setlistId');
  const trackId = field(formData, 'trackId');
  if (setlistId === undefined || trackId === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const parsed = setlistEntryAddSchema.safeParse({ setlistId, trackId });
  if (!parsed.success) {
    redirectWithError('ENTRY_INVALID');
    return;
  }
  const [entries] = await Promise.all([
    requireTracks(artistId, [parsed.data.trackId]),
    (async () => {
      const read = await readLiveLedger(artistId);
      if (!read.ok || read.status === 'CORRUPT') redirectWithError('LEDGER_READ_ERROR');
      return read;
    })(),
  ]);
  // Lectura única ya validada: se relee para mutar sobre el estado verificado.
  const read = await readLiveLedger(artistId);
  if (!read.ok || read.status === 'CORRUPT') {
    redirectWithError('LEDGER_READ_ERROR');
    return;
  }
  const setlist = read.ledger.setlists.find((item) => item.id === parsed.data.setlistId);
  if (setlist === undefined) {
    redirectWithError('SETLIST_NOT_FOUND');
    return;
  }
  if (setlist.entries.some((entry) => entry.trackId === parsed.data.trackId)) {
    redirectWithError('DUPLICATE_TRACK');
    return;
  }
  const entry = entries[0];
  if (entry === undefined) {
    redirectWithError('TRACK_NOT_FOUND');
    return;
  }
  const now = new Date().toISOString();
  const ledger: LiveLedger = {
    ...read.ledger,
    setlists: read.ledger.setlists.map((item) =>
      item.id === parsed.data.setlistId
        ? {
            ...item,
            entries: reindexEntries([...item.entries, entry]),
            updatedAt: now,
          }
        : item,
    ),
  };
  const write = await writeLiveLedger(artistId, ledger);
  if (!write.ok) {
    redirectWithError(write.code ?? 'LEDGER_IO_ERROR');
    return;
  }
  revalidatePath(LIVE_PATH);
}

/** Retira una canción de un setlist y reindexa el orden. */
export async function removeSetlistEntryAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const setlistId = field(formData, 'setlistId');
  const trackId = field(formData, 'trackId');
  if (setlistId === undefined || trackId === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const parsed = setlistEntryRemoveSchema.safeParse({ setlistId, trackId });
  if (!parsed.success) {
    redirectWithError('ENTRY_INVALID');
    return;
  }
  const read = await readLiveLedger(artistId);
  if (!read.ok || read.status === 'CORRUPT') {
    redirectWithError('LEDGER_READ_ERROR');
    return;
  }
  const setlist = read.ledger.setlists.find((item) => item.id === parsed.data.setlistId);
  if (setlist === undefined) {
    redirectWithError('SETLIST_NOT_FOUND');
    return;
  }
  const now = new Date().toISOString();
  const ledger: LiveLedger = {
    ...read.ledger,
    setlists: read.ledger.setlists.map((item) =>
      item.id === parsed.data.setlistId
        ? {
            ...item,
            entries: reindexEntries(
              item.entries.filter((entry) => entry.trackId !== parsed.data.trackId),
            ),
            updatedAt: now,
          }
        : item,
    ),
  };
  const write = await writeLiveLedger(artistId, ledger);
  if (!write.ok) {
    redirectWithError(write.code ?? 'LEDGER_IO_ERROR');
    return;
  }
  revalidatePath(LIVE_PATH);
}

/** Retirada de un setlist completo (las pruebas de sonido pierden la referencia). */
export async function deleteSetlistAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const id = field(formData, 'id');
  if (id === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const parsed = setlistDeleteSchema.safeParse({ id });
  if (!parsed.success) {
    redirectWithError('SETLIST_INVALID');
    return;
  }
  const read = await readLiveLedger(artistId);
  if (!read.ok || read.status === 'CORRUPT') {
    redirectWithError('LEDGER_READ_ERROR');
    return;
  }
  if (!read.ledger.setlists.some((item) => item.id === parsed.data.id)) {
    redirectWithError('SETLIST_NOT_FOUND');
    return;
  }
  const ledger: LiveLedger = {
    ...read.ledger,
    setlists: read.ledger.setlists.filter((item) => item.id !== parsed.data.id),
    soundChecks: read.ledger.soundChecks.map((check) =>
      check.setlistId === parsed.data.id ? { ...check, setlistId: null } : check,
    ),
  };
  const write = await writeLiveLedger(artistId, ledger);
  if (!write.ok) {
    redirectWithError(write.code ?? 'LEDGER_IO_ERROR');
    return;
  }
  revalidatePath(LIVE_PATH);
}

/** Alta o actualización de la especificación de rider de una plaza (por gigId). */
export async function upsertVenueRiderAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const gigId = field(formData, 'gigId');
  const watts = field(formData, 'powerRequirementWatts');
  const soundSystem = field(formData, 'soundSystem');
  const stageNotes = field(formData, 'stageNotes');
  if (gigId === undefined || watts === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const parsed = venueRiderUpsertSchema.safeParse({
    gigId,
    powerRequirementWatts: watts,
    soundSystem: soundSystem ?? null,
    stageNotes: stageNotes ?? null,
  });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'RIDER_INVALID');
    return;
  }
  const venue = await requireGig(artistId, parsed.data.gigId);
  const read = await readLiveLedger(artistId);
  if (!read.ok || read.status === 'CORRUPT') {
    redirectWithError('LEDGER_READ_ERROR');
    return;
  }
  const now = new Date().toISOString();
  const ledger: LiveLedger = {
    ...read.ledger,
    venueRiders: [
      ...read.ledger.venueRiders.filter((rider) => rider.gigId !== parsed.data.gigId),
      {
        gigId: parsed.data.gigId,
        venue,
        powerRequirementWatts: parsed.data.powerRequirementWatts,
        soundSystem: parsed.data.soundSystem ?? null,
        stageNotes: parsed.data.stageNotes ?? null,
        updatedAt: now,
      },
    ],
  };
  const write = await writeLiveLedger(artistId, ledger);
  if (!write.ok) {
    redirectWithError(write.code ?? 'LEDGER_IO_ERROR');
    return;
  }
  revalidatePath(LIVE_PATH);
}

/** Estado de prueba de sonido de una plaza (NOT_SCHEDULED | SCHEDULED | DONE). */
export async function setSoundCheckAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const gigId = field(formData, 'gigId');
  const status = field(formData, 'status');
  const notes = field(formData, 'notes');
  if (gigId === undefined || status === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const parsed = soundCheckSetSchema.safeParse({
    gigId,
    status,
    notes: notes ?? null,
  });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'SOUNDCHECK_INVALID');
    return;
  }
  await requireGig(artistId, parsed.data.gigId);
  const read = await readLiveLedger(artistId);
  if (!read.ok || read.status === 'CORRUPT') {
    redirectWithError('LEDGER_READ_ERROR');
    return;
  }
  const now = new Date().toISOString();
  const ledger: LiveLedger = {
    ...read.ledger,
    soundChecks: [
      ...read.ledger.soundChecks.filter((check) => check.gigId !== parsed.data.gigId),
      {
        gigId: parsed.data.gigId,
        setlistId: null,
        status: parsed.data.status,
        scheduledAt: null,
        notes: parsed.data.notes ?? null,
        updatedAt: now,
      },
    ],
  };
  const write = await writeLiveLedger(artistId, ledger);
  if (!write.ok) {
    redirectWithError(write.code ?? 'LEDGER_IO_ERROR');
    return;
  }
  revalidatePath(LIVE_PATH);
}


