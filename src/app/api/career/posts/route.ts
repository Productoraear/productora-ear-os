/**
 * CAREER OS · API DE PUBLICACIONES SOCIALES (W53_T21)
 * ════════════════════════════════════════════════════════════════════════════
 * CRUD fino y fail-closed sobre `ContentPost`. Reglas NO negociables:
 *   1. IDENTIDAD EN SERVIDOR (SEC-3/SEC-4): `CAREER_OWNER_ARTIST_ID`. Sin ella,
 *      el endpoint responde `ARTIST_NOT_CONFIGURED` (401): jamás inventa un artista.
 *   2. BOUNDARY ZOD (SEC-4): el body de POST se valida con `postInputSchema`
 *      estricto antes de tocar la base. Un payload que no casa → 422 con detalle.
 *   3. VERSIÓN DE JSON: 0 `any`. `satisfies` para tipar los selects de Prisma.
 *   4. ESTADO HONESTO (AF-1): el JSON siempre viaja con `probed`/`checkedAt`.
 *      Fallo de BD → 503 con `source: unavailable`, jamás 200 con datos falsos.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { prisma } from '@/lib/prisma';
import {
  postInputSchema,
  postTransitionSchema,
  validateTransition,
  type PostStatus,
} from '@/lib/career/social';
import type { Prisma } from '@prisma/client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const POST_SELECT = {
  id: true,
  title: true,
  body: true,
  status: true,
  platformId: true,
  scheduledAt: true,
  publishedAt: true,
  publishedUrl: true,
  createdAt: true,
} satisfies Prisma.ContentPostSelect;

type PostRow = Prisma.ContentPostGetPayload<{ select: typeof POST_SELECT }>;

function resolveOwnerArtistId(): string | null {
  const raw = process.env.CAREER_OWNER_ARTIST_ID;
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  return trimmed === '' ? null : trimmed;
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function toView(row: PostRow): Record<string, unknown> {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    status: row.status,
    platformId: row.platformId,
    scheduledAt: row.scheduledAt === null ? null : row.scheduledAt.toISOString(),
    publishedAt: row.publishedAt === null ? null : row.publishedAt.toISOString(),
    publishedUrl: row.publishedUrl,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function GET(): Promise<Response> {
  const artistId = resolveOwnerArtistId();
  const checkedAt = new Date().toISOString();
  if (artistId === null) {
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'ARTIST_NOT_CONFIGURED' },
      401,
    );
  }
  try {
    const rows = await prisma.contentPost.findMany({
      where: { artistId },
      select: POST_SELECT,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return json(
      { ok: true, probed: true, source: 'live', mode: 'REAL', checkedAt, posts: rows.map(toView) },
      200,
    );
  } catch {
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'DB_UNAVAILABLE' },
      503,
    );
  }
}

export async function POST(req: Request): Promise<Response> {
  const artistId = resolveOwnerArtistId();
  const checkedAt = new Date().toISOString();
  if (artistId === null) {
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'ARTIST_NOT_CONFIGURED' },
      401,
    );
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'BODY_INVALID' },
      400,
    );
  }
  const parsed = postInputSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'PAYLOAD_INVALID', details },
      422,
    );
  }
  const input = parsed.data;
  try {
    const row = await prisma.contentPost.create({
      data: {
        artistId,
        title: input.title ?? null,
        body: input.body,
        status: input.status as PostStatus,
        scheduledAt: input.scheduledAt === null || input.scheduledAt === undefined ? null : new Date(input.scheduledAt),
      },
      select: POST_SELECT,
    });
    return json(
      { ok: true, probed: true, source: 'live', mode: 'REAL', checkedAt, post: toView(row) },
      201,
    );
  } catch {
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'DB_UNAVAILABLE' },
      503,
    );
  }
}

/**
 * PATCH /api/career/posts?id=… — transición de estado de un post (W53_T25).
 * Reglas AF-5 compartidas con el panel (`validateTransition`): PUBLICADO exige
 * `publishedUrl` real; PROGRAMADO exige `scheduledAt`. Ownership verificado en
 * servidor (SEC-1 default-deny): un id ajeno → 404 sin filtrar datos.
 */
export async function PATCH(req: Request): Promise<Response> {
  const artistId = resolveOwnerArtistId();
  const checkedAt = new Date().toISOString();
  if (artistId === null) {
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'ARTIST_NOT_CONFIGURED' },
      401,
    );
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'BODY_INVALID' },
      400,
    );
  }
  const parsed = postTransitionSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'PAYLOAD_INVALID', details },
      422,
    );
  }
  const ruleError = validateTransition(parsed.data);
  if (ruleError !== null) {
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: ruleError },
      422,
    );
  }
  try {
    const ownership = await prisma.contentPost.findUnique({
      where: { id: parsed.data.id },
      select: { artistId: true },
    });
    if (ownership === null || ownership.artistId !== artistId) {
      return json(
        { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'NOT_FOUND' },
        404,
      );
    }
    const status = parsed.data.status as PostStatus;
    const scheduledAt =
      parsed.data.scheduledAt === null || parsed.data.scheduledAt === undefined
        ? null
        : new Date(parsed.data.scheduledAt);
    const publishedUrl = parsed.data.publishedUrl ?? null;
    const row = await prisma.contentPost.update({
      where: { id: parsed.data.id },
      data: {
        status,
        scheduledAt,
        publishedUrl,
        publishedAt: status === 'PUBLISHED' ? new Date() : null,
      },
      select: POST_SELECT,
    });
    return json(
      { ok: true, probed: true, source: 'live', mode: 'REAL', checkedAt, post: toView(row) },
      200,
    );
  } catch {
    return json(
      { ok: false, probed: false, source: 'unavailable', mode: 'SIMULADO', checkedAt, code: 'DB_UNAVAILABLE' },
      503,
    );
  }
}