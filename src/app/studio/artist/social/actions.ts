/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SERVER ACTIONS DEL DEPARTAMENTO SOCIAL (W53_T25)
 * ════════════════════════════════════════════════════════════════════════════
 * Capa fina "use server" que ataca `ContentPost` con los MISMOS contratos Zod
 * que la API `/api/career/posts` (SSOT `src/lib/career/social.ts`): el panel y
 * la API rechazan los mismos payloads con los mismos códigos (SEC-4).
 *
 * Contrato:
 *   1. Identidad en servidor: `CAREER_OWNER_ARTIST_ID` (SEC-3). Sin variable
 *      la mutación aborta; jamás se inventa un artista.
 *   2. REGLAS AF-5: PUBLICADO exige `publishedUrl` real; PROGRAMADO exige
 *      `scheduledAt` (`validateTransition`, compartido con la API).
 *   3. OWNERSHIP: cada mutación verifica `artistId` de la fila contra el
 *      artista de sesión (default-deny, SEC-1).
 *   4. Éxito → `revalidatePath`. Error → `redirect` con el código en query.
 *      FormData acotado, 0 `any`.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  postInputSchema,
  postTransitionSchema,
  validateTransition,
  type PostStatus,
} from '@/lib/career/social';

const SOCIAL_PATH = '/studio/artist/social';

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
  redirect(`${SOCIAL_PATH}?error=${encodeURIComponent(code)}`);
}

/**
 * Convierte un valor `datetime-local` ("2026-01-05T10:00") a ISO-8601 UTC.
 * El estudio declara su calendario en UTC de forma determinista.
 */
function toUtcIso(datetimeLocal: string): string | null {
  const normalized = datetimeLocal.trim();
  if (normalized.length === 0) return null;
  const date = new Date(`${normalized}:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Alta de un post en Borrador (mismo esquema que POST /api/career/posts). */
export async function createPostAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const title = field(formData, 'title');
  const body = field(formData, 'body');
  if (body === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const parsed = postInputSchema.safeParse({ title: title ?? undefined, body, status: 'DRAFT' });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'POST_INVALID');
    return;
  }
  try {
    await prisma.contentPost.create({
      data: {
        artistId,
        title: parsed.data.title ?? null,
        body: parsed.data.body,
        status: parsed.data.status as PostStatus,
        scheduledAt: null,
      },
      select: { id: true },
    });
  } catch {
    redirectWithError('DB_UNAVAILABLE');
    return;
  }
  revalidatePath(SOCIAL_PATH);
}

/** Transición de estado (mismas reglas que PATCH /api/career/posts). */
export async function transitionPostAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const id = field(formData, 'id');
  const status = field(formData, 'status');
  const publishedUrl = field(formData, 'publishedUrl');
  const scheduledAtLocal = field(formData, 'scheduledAt');
  if (id === undefined || status === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  const scheduledAt = scheduledAtLocal === undefined ? null : toUtcIso(scheduledAtLocal);
  if (scheduledAtLocal !== undefined && scheduledAt === null) {
    redirectWithError('DATE_INVALID');
    return;
  }
  const parsed = postTransitionSchema.safeParse({
    id,
    status,
    scheduledAt,
    publishedUrl: publishedUrl ?? null,
  });
  if (!parsed.success) {
    redirectWithError(parsed.error.issues[0]?.message ?? 'TRANSITION_INVALID');
    return;
  }
  const ruleError = validateTransition(parsed.data);
  if (ruleError !== null) {
    redirectWithError(ruleError);
    return;
  }
  try {
    const ownership = await prisma.contentPost.findUnique({
      where: { id: parsed.data.id },
      select: { artistId: true },
    });
    if (ownership === null || ownership.artistId !== artistId) {
      redirectWithError('NOT_FOUND');
      return;
    }
    await prisma.contentPost.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status as PostStatus,
        scheduledAt:
          parsed.data.scheduledAt === null || parsed.data.scheduledAt === undefined
            ? null
            : new Date(parsed.data.scheduledAt),
        publishedUrl: parsed.data.publishedUrl ?? null,
        publishedAt: parsed.data.status === 'PUBLISHED' ? new Date() : null,
      },
      select: { id: true },
    });
  } catch {
    redirectWithError('DB_UNAVAILABLE');
    return;
  }
  revalidatePath(SOCIAL_PATH);
}

/** Retirada de un post (acción humana manual). */
export async function deletePostAction(formData: FormData): Promise<void> {
  const artistId = requireArtistId();
  const id = field(formData, 'id');
  if (id === undefined) {
    redirectWithError('PAYLOAD_INVALID');
    return;
  }
  try {
    const ownership = await prisma.contentPost.findUnique({
      where: { id },
      select: { artistId: true },
    });
    if (ownership === null || ownership.artistId !== artistId) {
      redirectWithError('NOT_FOUND');
      return;
    }
    await prisma.contentPost.delete({ where: { id }, select: { id: true } });
  } catch {
    redirectWithError('DB_UNAVAILABLE');
    return;
  }
  revalidatePath(SOCIAL_PATH);
}

