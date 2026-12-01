/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SERVER ACTIONS DEL DEPARTAMENTO AUDIENCIA / FANS (W53_T26)
 * ════════════════════════════════════════════════════════════════════════════
 * Capa fina "use server" que ata la UI a `src/lib/career/fan-crud.ts`.
 *
 * Contrato:
 *   1. La identidad del artista NO viene del cliente: se resuelve en servidor
 *      con `CAREER_OWNER_ARTIST_ID` (SEC-3, SEC-4). Sin variable → aborta.
 *   2. Toda mutación pasa por el mismo Zod fail-closed de fan-crud (SEC-4):
 *      no se bifurcan reglas de negocio en el handler.
 *   3. Éxito → `revalidatePath` de la lista. Error → `redirect` con el código
 *      de error en query (AF-1: nunca un verde por defecto).
 *   4. FormData se acota con helper tipado (`field`), 0 `any`.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  createFan,
  updateFan,
  unsubscribeFan,
  deleteFan,
  importFans,
  parseFanCsv,
  FAN_IMPORT_LIMIT,
  type FanCsvRow,
} from '@/lib/career/fan-crud';

const FANS_PATH = '/studio/artist/fans';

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

/** Lee un textarea de CSV completo (acotado a FAN_IMPORT_LIMIT filas). */
function csvPayload(formData: FormData): string {
  const raw = formData.get('csv');
  return typeof raw === 'string' ? raw : '';
}

function redirectWithError(code: string): never {
  redirect(`${FANS_PATH}?error=${encodeURIComponent(code)}`);
}

/** Alta manual de un fan con consentimiento RGPD explícito (checkbox opt-in). */
export async function createFanAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const result = await createFan(artistId, {
    displayName: field(formData, 'displayName'),
    email: field(formData, 'email'),
    phone: field(formData, 'phone'),
    city: field(formData, 'city'),
    country: field(formData, 'country'),
    tags: (field(formData, 'tags') ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0),
    source: 'manual',
    consentGranted: formData.get('consentGranted') === 'on',
  });
  if (!result.ok) {
    redirectWithError(result.code ?? 'ERROR');
    return;
  }
  revalidatePath(FANS_PATH);
}

/** Actualización de datos (y de consentimiento) de una fila concreta. */
export async function updateFanAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const contactId = field(formData, 'id');
  if (contactId === undefined) {
    redirectWithError('NOT_FOUND');
    return;
  }
  const result = await updateFan(artistId, contactId, {
    displayName: field(formData, 'displayName'),
    email: field(formData, 'email'),
    phone: field(formData, 'phone'),
    city: field(formData, 'city'),
    country: field(formData, 'country'),
    tags: (field(formData, 'tags') ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0),
    consent: field(formData, 'consent'),
  });
  if (!result.ok) {
    redirectWithError(result.code ?? 'ERROR');
    return;
  }
  revalidatePath(FANS_PATH);
}

/** Baja: revoca el consentimiento y conserva la fila para auditoría RGPD. */
export async function unsubscribeFanAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const contactId = field(formData, 'id');
  if (contactId === undefined) {
    redirectWithError('NOT_FOUND');
    return;
  }
  const result = await unsubscribeFan(artistId, contactId);
  if (!result.ok) {
    redirectWithError(result.code ?? 'ERROR');
    return;
  }
  revalidatePath(FANS_PATH);
}

/** Borrado físico definitivo (derecho al olvido del RGPD). */
export async function deleteFanAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const contactId = field(formData, 'id');
  if (contactId === undefined) {
    redirectWithError('NOT_FOUND');
    return;
  }
  const result = await deleteFan(artistId, contactId);
  if (!result.ok) {
    redirectWithError(result.code ?? 'ERROR');
    return;
  }
  revalidatePath(FANS_PATH);
}

/** Importación CSV con filas validadas; el resultado se reporta por query. */
export async function importFansAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const parsed = parseFanCsv(csvPayload(formData));
  if (parsed.rows.length === 0) {
    redirectWithError(parsed.rejected.length > 0 ? 'CSV_INVALID' : 'CSV_EMPTY');
    return;
  }
  const rows: FanCsvRow[] = parsed.rows.slice(0, FAN_IMPORT_LIMIT);
  const rejected = parsed.rejected.length + Math.max(0, parsed.rows.length - FAN_IMPORT_LIMIT);
  const result = await importFans(artistId, rows);
  if (!result.ok) {
    redirectWithError(result.code ?? 'DB_ERROR');
    return;
  }
  const notice = `importe:${result.created}:${result.updated}:${rejected}`;
  redirect(`${FANS_PATH}?notice=${encodeURIComponent(notice)}`);
}