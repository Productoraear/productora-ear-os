/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SUBIDA DE MEDIA A S3/R2 CON URL PREFIRMADA (W53_T18)
 * ════════════════════════════════════════════════════════════════════════════
 * POST /api/artist/career/upload
 *
 * Dos modos en la MISMA ruta:
 *   1. JSON (init): valida el contenido, registra `MediaAsset` (type, sha256,
 *      bytes) y devuelve una URL PREFIRMADA de PUT directo al bucket
 *      S3-compatible. El cliente sube el binario con esa URL.
 *      → tríptico honesto: mode:"REAL" / source:"live" / persisted:true.
 *   2. multipart/form-data (fallback): SOLO en desarrollo y SOLO sin S3
 *      configurado, escribe en disco local y registra `MediaAsset` declarando
 *      mode:"SIMULADO" / source:"local". En producción este modo es 503.
 *
 * Contrato:
 *   · LÍMITES POR TIPO (SSOT storage.ts): IMAGE 10 MB · AUDIO 150 MB ·
 *     VIDEO 500 MB · DOCUMENT 20 MB.
 *   · sha256 del archivo: lo aporta el cliente (hashProvenance declarado
 *     "client_computed"); el servidor lo valida como 64 hex. Ningún secreto
 *     viaja en la respuesta.
 *   · DEFAULT-DENY (SEC-1): JSON inválido → 400; tipo no soportado → 415;
 *     tamaño sobre límite → 413; sin identidad → 400; artista desconocido → 404;
 *     S3 ausente en producción → 503.
 *   · Cero `any`. INV-20: select explícito al registrar el activo.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { NextRequest, NextResponse } from 'next/server';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

import { prisma } from '@/lib/prisma';
import {
  MEDIA_TYPE_LIMITS_BYTES,
  createPresignedPut,
  extensionOf,
  isLocalFallbackAllowed,
  loadS3Config,
  mimeToKind,
  objectKey,
  publicUrlOf,
  safeFileName,
  type MediaKind,
} from '@/lib/career/storage';
import { resolveCareerOwner } from '@/lib/career/owner-guard';
import { requireUser } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SHA256_PATTERN = /^[0-9a-f]{64}$/i;
const PRESIGN_EXPIRES_SEC = 900;

/**
 * Rechazo del guardián de titularidad, ya en el envelope AF-1 de esta ruta
 * (probed / source / mode / persisted / checkedAt). El cuerpo del guardián no
 * se reenvía tal cual: se re-sella con el tríptico de persistencia del modo.
 */
async function enforceOwner(
  req: NextRequest,
  requestedId: string | null | undefined,
  persistence: typeof S3_PERSISTENCE | typeof LOCAL_PERSISTENCE,
  identity: { readonly uid: string; readonly email: string },
): Promise<{ readonly ok: true; readonly artistId: string } | { readonly ok: false; readonly response: NextResponse }> {
  const owner = await resolveCareerOwner(req, requestedId, undefined, identity);
  if (owner.ok) return { ok: true, artistId: owner.artistId };
  const body = (await owner.response.json().catch(() => ({}))) as Record<string, unknown>;
  const code = typeof body.code === 'string' ? body.code : 'OWNER_NOT_RESOLVED';
  return {
    ok: false,
    response: json(
      { ok: false, probed: false, ...persistence, checkedAt: new Date().toISOString(), error: code },
      owner.status,
    ),
  };
}

/** Tríptico honesto del modo S3 (ARNÉS de elevación: modo/source/persistido). */
const S3_PERSISTENCE = { mode: 'REAL', source: 'live', persisted: true } as const;
/** Tríptico honesto del modo local-de-desarrollo (SIMULADO declarado, AF-2). */
const LOCAL_PERSISTENCE = { mode: 'SIMULADO', source: 'local', persisted: true } as const;

/** SELECT quirúrgico del activo registrado (INV-20, cero payload bloat). */
const mediaSelect = {
  id: true,
  type: true,
  url: true,
  sizeBytes: true,
  fileName: true,
  fileHashSha256: true,
} as const;

/** Esquema estricto del init JSON (SEC-4): boundary externo con zod. */
const uploadInitSchema = z.object({
  fileName: z.string().min(1).max(255),
  contentType: z.string().min(1).max(120),
  sizeBytes: z.number().int().positive().max(1_000_000_000_000),
  sha256: z.string().regex(SHA256_PATTERN).optional(),
  artist: z.string().min(1).max(64).optional(),
});

type UploadInit = z.infer<typeof uploadInitSchema>;

/** Envelope AF-1: todo JSON responde probed/source/mode/checkedAt. */
function json(
  body: Record<string, unknown> & {
    readonly ok: boolean;
    readonly probed: boolean;
    readonly source: string;
    readonly mode: string;
    readonly persisted: boolean;
    readonly checkedAt: string;
  },
  status = 200,
): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
// ── Modo multipart: fallback SOLO desarrollo (sin S3) ───────────────────────

async function handleLocalUpload(
  req: NextRequest,
  identity: { readonly uid: string; readonly email: string },
): Promise<NextResponse> {
  const checkedAt = new Date().toISOString();
  if (!isLocalFallbackAllowed()) {
    return json(
      { ok: false, probed: false, ...LOCAL_PERSISTENCE, checkedAt, error: 'LOCAL_DISABLED_IN_PRODUCTION' },
      503,
    );
  }

  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return json(
      { ok: false, probed: false, ...LOCAL_PERSISTENCE, checkedAt, error: 'FILE_REQUIRED' },
      400,
    );
  }
  const kind = mimeToKind(file.type);
  if (kind === null) {
    return json(
      { ok: false, probed: false, ...LOCAL_PERSISTENCE, checkedAt, error: 'MEDIA_KIND_UNSUPPORTED' },
      415,
    );
  }
  if (file.size > MEDIA_TYPE_LIMITS_BYTES[kind]) {
    return json(
      {
        ok: false,
        probed: false,
        ...LOCAL_PERSISTENCE,
        checkedAt,
        error: 'FILE_TOO_LARGE',
        limitBytes: MEDIA_TYPE_LIMITS_BYTES[kind],
      },
      413,
    );
  }

  const artistRaw = String(form.get('artistId') ?? '').trim();
  // W53_T06b · el titular se resuelve por sesión verificada + propiedad del
  // `artistProfile`. `artistId` del formulario SOLO se acepta si es el propio.
  const owner = await enforceOwner(req, artistRaw.length > 0 ? artistRaw : null, LOCAL_PERSISTENCE, identity);
  if (!owner.ok) return owner.response;
  const artistId: string = owner.artistId;
  const id = randomUUID();
  const safeName = safeFileName(file.name);
  const ext = extensionOf(safeName);
  const bytes = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash('sha256').update(bytes).digest('hex');

  const dir = path.join(process.cwd(), '.data', 'artist-uploads');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${id}${ext}`), bytes);

  const media = await prisma.mediaAsset.create({
    data: {
      type: kind,
      url: `local://artist-uploads/${id}${ext}`,
      sizeBytes: file.size,
      fileName: safeName,
      fileHashSha256: sha256,
    },
    select: mediaSelect,
  });

  return json({
    ok: true,
    probed: true,
    ...LOCAL_PERSISTENCE,
    checkedAt,
    artistId,
    media,
    upload: null,
    disclaimer: 'Almacenamiento local de desarrollo: S3 no está configurado (source=local).',
  });
}
// ── Modo JSON: init con URL prefirmada de PUT (S3/R2) ───────────────────────

async function handlePresignInit(
  req: NextRequest,
  identity: { readonly uid: string; readonly email: string },
): Promise<NextResponse> {
  const checkedAt = new Date().toISOString();

  const config = loadS3Config();
  if (config === null) {
    return json(
      { ok: false, probed: false, ...LOCAL_PERSISTENCE, checkedAt, error: 'S3_NOT_CONFIGURED' },
      503,
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json({ ok: false, probed: false, ...S3_PERSISTENCE, checkedAt, error: 'BODY_INVALID_JSON' }, 400);
  }
  const parsed = uploadInitSchema.safeParse(raw);
  if (!parsed.success) {
    return json({ ok: false, probed: false, ...S3_PERSISTENCE, checkedAt, error: 'PAYLOAD_INVALID' }, 400);
  }
  const body: UploadInit = parsed.data;

  const kind = mimeToKind(body.contentType);
  if (kind === null) {
    return json({ ok: false, probed: false, ...S3_PERSISTENCE, checkedAt, error: 'MEDIA_KIND_UNSUPPORTED' }, 415);
  }
  if (body.sizeBytes > MEDIA_TYPE_LIMITS_BYTES[kind]) {
    return json(
      {
        ok: false,
        probed: false,
        ...S3_PERSISTENCE,
        checkedAt,
        error: 'FILE_TOO_LARGE',
        limitBytes: MEDIA_TYPE_LIMITS_BYTES[kind],
      },
      413,
    );
  }

  // W53_T06b · SEC-1: el `artist` del JSON jamás se acepta tal cual. Se resuelve
  // por sesión verificada + propiedad (`resolveCareerOwner`), que ya devuelve 403
  // si el `artistProfile` pedido no pertenece a la cuenta autenticada.
  const owner = await enforceOwner(req, body.artist, S3_PERSISTENCE, identity);
  if (!owner.ok) return owner.response;
  const artistId: string = owner.artistId;

  const id = randomUUID();
  const safeName = safeFileName(body.fileName);
  const key = objectKey(artistId, safeName, id);
  const presigned = createPresignedPut(config, {
    key,
    contentType: body.contentType,
    expiresInSec: PRESIGN_EXPIRES_SEC,
  });

  const media = await prisma.mediaAsset.create({
    data: {
      type: kind,
      url: publicUrlOf(config, key),
      sizeBytes: body.sizeBytes,
      fileName: safeName,
      fileHashSha256: body.sha256 ?? null,
    },
    select: mediaSelect,
  });

  return json({
    ok: true,
    probed: true,
    ...S3_PERSISTENCE,
    checkedAt,
    artistId,
    media: {
      ...media,
      // El sha256 viaja declarado como cálculo del cliente: el servidor no ha
      // visto el binario todavía (AF-2). Sin overclaim.
      hashProvenance: body.sha256 === undefined ? null : ('client_computed' as const),
    },
    upload: {
      url: presigned.url,
      method: presigned.method,
      headers: presigned.headers,
      expiresInSec: presigned.expiresInSec,
    },
  });
}

// ── POST: dispatch por Content-Type ─────────────────────────────────────────

export async function POST(req: NextRequest): Promise<NextResponse> {
  // GUARDIÁN DE SESIÓN (AS-2 · primer nivel): la subida registra `MediaAsset`
  // a nombre de un artista; sin identidad verificada no se procesa el cuerpo.
  const auth = await requireUser(req);
  if (!auth.ok) {
    return new NextResponse(auth.response.body, {
      status: auth.response.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
  const identity = { uid: auth.uid, email: auth.email };

  const contentType = req.headers.get('content-type') ?? '';
  if (contentType.includes('multipart/form-data')) {
    return handleLocalUpload(req, identity);
  }
  return handlePresignInit(req, identity);
}
