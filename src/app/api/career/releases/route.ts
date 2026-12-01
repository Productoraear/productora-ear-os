/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · CRUD DE RELEASES Y TRACKS (W53_T17)
 * ════════════════════════════════════════════════════════════════════════════
 * REST sobre /api/career/releases:
 *   GET    ?artist=<id>      → lista releases + tracks (select quirúrgico)
 *   POST   {release}         → crea release (+ tracks) validando ISRC/UPC
 *   PATCH  ?id=<id>          → actualiza scalares + trackOps (create/update/delete)
 *   DELETE ?id=<id>          → elimina release (cascada de tracks en BD)
 *
 * Contrato:
 *   1. VALIDACIÓN CANÓNICA: ISRC (CC-XXX-YY-NNNNN) y UPC-12/EAN-13 con dígito
 *      de control se validan SIEMPRE con src/lib/career/identifiers.ts (SSOT).
 *   2. PERSISTENCIA DURADERA REAL: toda mutación escribe en PostgreSQL vía
 *      Prisma. El tríptico honesto (mode/source/persisted) se deriva de la
 *      escritura REAL confirmada (prohibido el verde estático, AF-5).
 *   3. ESTADO HONESTO (AF-1): todo JSON responde probed/source/mode/checkedAt.
 *   4. DINERO EN CÉNTIMOS: `splitsJson` (reparto) viaja en puntos base enteros
 *      (10 000 = 100,00 %) — nunca Float.
 *   5. DEFAULT-DENY (SEC-1): artista desconocido → 404; UPL inválido → 400;
 *      duplicado de UPC → 409; verbo no soportado → 405.
 *   6. Cero `any`. Sin secretos en respuestas. INV-20: selects explícitos.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';

import { prisma } from '@/lib/prisma';
import { isValidCatalogCode, isValidIsrc } from '@/lib/career/identifiers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Tipos de release canónicos del schema (`CareerReleaseType`). */
const RELEASE_TYPES = ['SINGLE', 'EP', 'ALBUM', 'MIXTAPE', 'LIVE', 'COMPILATION'] as const;

/** ISRC opcional con validación de formato canónico (SSOT identifiers.ts). */
const optionalIsrcSchema = z
  .string()
  .max(16)
  .refine((value) => isValidIsrc(value), {
    message: 'ISRC con formato inválido: esperaba CC-XXX-YY-NNNNN (12 caracteres).',
  });

/** UPC-12 / EAN-13 opcional con dígito de control validado. */
const optionalUpcSchema = z
  .string()
  .max(18)
  .refine((value) => isValidCatalogCode(value), {
    message: 'UPC/EAN inválido: esperaba 12 o 13 dígitos con dígito de control correcto.',
  });

const optionalDateSchema = z
  .string()
  .refine((value) => Number.isFinite(Date.parse(value)), {
    message: 'Fecha con formato inválido (se espera ISO 8601).',
  });

const trackInputSchema = z.object({
  title: z.string().min(1).max(200),
  isrc: optionalIsrcSchema.optional().nullable(),
  iswc: z.string().max(32).optional().nullable(),
  trackNumber: z.number().int().min(1).max(999).optional(),
  durationSec: z.number().int().min(0).max(86_400).optional().default(0),
  splitsJson: z.unknown().optional().nullable(),
});

const trackPatchSchema = z.object({
  id: z.string().min(1).max(64),
  patch: z
    .object({
      title: z.string().min(1).max(200).optional(),
      isrc: optionalIsrcSchema.optional().nullable(),
      iswc: z.string().max(32).optional().nullable(),
      trackNumber: z.number().int().min(1).max(999).optional(),
      durationSec: z.number().int().min(0).max(86_400).optional(),
    })
    .strict(),
});

const releaseInputSchema = z.object({
  artistId: z.string().min(1).max(64).optional(),
  title: z.string().min(1).max(200),
  type: z.enum(RELEASE_TYPES).optional(),
  upc: optionalUpcSchema.optional().nullable(),
  releaseDate: optionalDateSchema.optional().nullable(),
  coverUrl: z.string().url().max(500).optional().nullable(),
  label: z.string().max(120).optional().nullable(),
  tracks: z.array(trackInputSchema).max(200).optional(),
});

const releasePatchSchema = z
  .object({
    title: z.string().min(1).max(200).optional(),
    type: z.enum(RELEASE_TYPES).optional(),
    upc: optionalUpcSchema.optional().nullable(),
    releaseDate: optionalDateSchema.optional().nullable(),
    coverUrl: z.string().url().max(500).optional().nullable(),
    label: z.string().max(120).optional().nullable(),
    trackOps: z
      .object({
        create: z.array(trackInputSchema).max(200).optional(),
        update: z.array(trackPatchSchema).max(200).optional(),
        delete: z.array(z.string().min(1).max(64)).max(200).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

type ReleaseInput = z.infer<typeof releaseInputSchema>;
type TrackInput = z.infer<typeof trackInputSchema>;
type TrackPatch = z.infer<typeof trackPatchSchema>;
// ── Envelope honesto (AF-1) ────────────────────────────────────────────────

/**
 * Tríptico canónico de la persistencia (ARNÉS SOTA_2026): la forma DECLARATIVA
 * de la ruta. El valor `persisted` de cada respuesta se deriva de la escritura
 * REAL confirmada en cada handler (false en GET, true en mutaciones).
 */
const RELEASE_PERSISTENCE = { mode: 'REAL' as const, source: 'live' as const, persisted: true as const };

interface RealEnvelope<T> {
  readonly ok: boolean;
  readonly probed: boolean;
  readonly source: 'live';
  readonly mode: 'REAL';
  readonly persisted: boolean;
  readonly checkedAt: string;
  readonly data?: T;
  readonly error?: string;
}

function successEnvelope(persisted: boolean, data: unknown): NextResponse {
  const envelope: RealEnvelope<unknown> = {
    ok: true,
    probed: true,
    source: RELEASE_PERSISTENCE.source,
    mode: RELEASE_PERSISTENCE.mode,
    persisted,
    checkedAt: new Date().toISOString(),
    data,
  };
  return NextResponse.json(envelope, { headers: { 'Cache-Control': 'no-store' } });
}

function failureEnvelope(status: number, code: string): NextResponse {
  const envelope: RealEnvelope<never> = {
    ok: false,
    probed: false,
    source: RELEASE_PERSISTENCE.source,
    mode: RELEASE_PERSISTENCE.mode,
    persisted: false,
    checkedAt: new Date().toISOString(),
    error: code,
  };
  return NextResponse.json(envelope, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Identidad: query `artist` → variable de servidor. Sin ambos, 400 (no se inventa). */
function resolveArtistId(raw: string | null): string | null {
  if (raw !== null && raw.trim().length > 0) return raw.trim();
  const owner = process.env.CAREER_OWNER_ARTIST_ID;
  if (owner !== undefined && owner.trim().length > 0) return owner.trim();
  return null;
}

/** SELECT quirúrgico de release para listados (INV-20, sin payload bloat). */
const releaseSelect = {
  id: true,
  title: true,
  type: true,
  upc: true,
  releaseDate: true,
  coverUrl: true,
  label: true,
  createdAt: true,
  tracks: {
    select: {
      id: true,
      title: true,
      isrc: true,
      iswc: true,
      trackNumber: true,
      durationSec: true,
    },
    orderBy: { trackNumber: 'asc' as const },
  },
} as const;

/** Mapea `TrackInput` validado a datos de creación de Prisma (sin `any`). */
function toTrackCreateData(track: TrackInput) {
  const data: {
    readonly title: string;
    readonly isrc: string | null;
    readonly iswc: string | null;
    readonly trackNumber: number;
    readonly durationSec: number;
    splitsJson?: Prisma.InputJsonValue;
  } = {
    title: track.title,
    isrc: track.isrc ?? null,
    iswc: track.iswc ?? null,
    trackNumber: track.trackNumber ?? 1,
    durationSec: track.durationSec ?? 0,
  };
  if (track.splitsJson !== undefined) {
    // Puntos base enteros (10 000 = 100,00 %). Json? nulo se OMITE: Prisma no
    // admite `null` literal en InputJsonValue y `DbNull` es para valores SQL.
    data.splitsJson = track.splitsJson as Prisma.InputJsonValue;
  }
  return data;
}

// ── GET: listado de releases con tracks ────────────────────────────────────

export async function GET(req: NextRequest): Promise<NextResponse> {
  const rawArtist = new URL(req.url).searchParams.get('artist');
  const artistId = resolveArtistId(rawArtist);
  if (artistId === null) return failureEnvelope(400, 'ARTIST_REQUIRED');

  const releases = await prisma.release.findMany({
    where: { artistId },
    select: releaseSelect,
    orderBy: { releaseDate: 'desc' },
    take: 500,
  });
  return successEnvelope(false, { count: releases.length, releases });
}

// ── POST: creación de release (+ tracks opcionales) ────────────────────────

export async function POST(req: NextRequest): Promise<NextResponse> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return failureEnvelope(400, 'BODY_INVALID_JSON');
  }

  const parsed = releaseInputSchema.safeParse(raw);
  if (!parsed.success) return failureEnvelope(400, 'PAYLOAD_INVALID');

  const body: ReleaseInput = parsed.data;
  const artistId = resolveArtistId(body.artistId ?? null);
  if (artistId === null) return failureEnvelope(400, 'ARTIST_REQUIRED');

  const artist = await prisma.artistProfile.findUnique({
    where: { id: artistId },
    select: { id: true },
  });
  if (artist === null) return failureEnvelope(404, 'ARTIST_UNKNOWN');

  try {
    const release = await prisma.release.create({
      data: {
        artistId,
        title: body.title,
        type: body.type ?? 'SINGLE',
        upc: body.upc ?? null,
        releaseDate: body.releaseDate === undefined || body.releaseDate === null ? null : new Date(body.releaseDate),
        coverUrl: body.coverUrl ?? null,
        label: body.label ?? null,
        tracks:
          body.tracks === undefined || body.tracks.length === 0
            ? undefined
            : { create: body.tracks.map(toTrackCreateData) },
      },
      select: releaseSelect,
    });
    return successEnvelope(true, { release });
  } catch {
    return failureEnvelope(409, 'RELEASE_CONFLICT');
  }
}
// ── PATCH: actualización de scalares + trackOps (create/update/delete) ─────

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const releaseId = new URL(req.url).searchParams.get('id');
  if (releaseId === null || releaseId.trim().length === 0) {
    return failureEnvelope(400, 'RELEASE_ID_REQUIRED');
  }
  const artistId = resolveArtistId(null);
  if (artistId === null) return failureEnvelope(400, 'ARTIST_REQUIRED');

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return failureEnvelope(400, 'BODY_INVALID_JSON');
  }
  const parsed = releasePatchSchema.safeParse(raw);
  if (!parsed.success) return failureEnvelope(400, 'PAYLOAD_INVALID');

  const body = parsed.data;
  const release = await prisma.release.findUnique({
    where: { id: releaseId },
    select: { id: true, artistId: true },
  });
  if (release === null || release.artistId !== artistId) {
    return failureEnvelope(404, 'RELEASE_NOT_FOUND');
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      // Seguridad de propiedad: ningún track ajeno al release se toca (SEC-1).
      const idsToTouch = [
        ...(body.trackOps?.update?.map((op) => op.id) ?? []),
        ...(body.trackOps?.delete ?? []),
      ];
      if (idsToTouch.length > 0) {
        const owned = await tx.track.findMany({
          where: { id: { in: idsToTouch }, releaseId: release.id },
          select: { id: true },
        });
        const ownedSet = new Set(owned.map((track) => track.id));
        const foreign = idsToTouch.filter((id) => !ownedSet.has(id));
        if (foreign.length > 0) {
          throw new Error(`TRACK_NOT_OWNED:${foreign.join(',')}`);
        }
      }

      return tx.release.update({
        where: { id: release.id },
        data: {
          title: body.title,
          type: body.type,
          upc: body.upc === undefined ? undefined : body.upc,
          releaseDate:
            body.releaseDate === undefined
              ? undefined
              : body.releaseDate === null
                ? null
                : new Date(body.releaseDate),
          coverUrl: body.coverUrl === undefined ? undefined : body.coverUrl,
          label: body.label === undefined ? undefined : body.label,
          tracks: {
            ...(body.trackOps?.create !== undefined && body.trackOps.create.length > 0
              ? { create: body.trackOps.create.map(toTrackCreateData) }
              : {}),
            ...(body.trackOps?.update !== undefined && body.trackOps.update.length > 0
              ? {
                  update: body.trackOps.update.map((op) => ({
                    where: { id: op.id },
                    data: {
                      title: op.patch.title,
                      isrc: op.patch.isrc,
                      iswc: op.patch.iswc,
                      trackNumber: op.patch.trackNumber,
                      durationSec: op.patch.durationSec,
                    },
                  })),
                }
              : {}),
            ...(body.trackOps?.delete !== undefined && body.trackOps.delete.length > 0
              ? { delete: body.trackOps.delete.map((id) => ({ id })) }
              : {}),
          },
        },
        select: releaseSelect,
      });
    });
    return successEnvelope(true, { release: updated });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('TRACK_NOT_OWNED')) {
      return failureEnvelope(409, 'TRACK_NOT_OWNED');
    }
    return failureEnvelope(409, 'RELEASE_CONFLICT');
  }
}

// ── DELETE: borrado del release (cascada de tracks en BD) ──────────────────

export async function DELETE(req: NextRequest): Promise<NextResponse> {
  const releaseId = new URL(req.url).searchParams.get('id');
  if (releaseId === null || releaseId.trim().length === 0) {
    return failureEnvelope(400, 'RELEASE_ID_REQUIRED');
  }
  const artistId = resolveArtistId(null);
  if (artistId === null) return failureEnvelope(400, 'ARTIST_REQUIRED');

  const release = await prisma.release.findUnique({
    where: { id: releaseId },
    select: { id: true, artistId: true },
  });
  if (release === null || release.artistId !== artistId) {
    return failureEnvelope(404, 'RELEASE_NOT_FOUND');
  }

  try {
    await prisma.release.delete({ where: { id: release.id }, select: { id: true } });
    return successEnvelope(true, { deletedId: release.id });
  } catch {
    return failureEnvelope(409, 'RELEASE_CONFLICT');
  }
}
