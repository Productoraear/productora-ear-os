import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { loadMiEventoState, saveMiEventoState } from '@/lib/mi-evento/mi-evento-store';
import { detectWatermarkRisk } from '@/lib/portal/provider-workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(['image/webp', 'image/jpeg', 'image/png']);
const EXT: Readonly<Record<string, string>> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

const MetaSchema = z.object({
  eventSlug: z.string().trim().min(2).max(120),
  uploaderName: z.string().trim().min(2).max(80).default('Invitado'),
  caption: z.string().trim().max(160).default(''),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const slug = new URL(request.url).searchParams.get('eventSlug')?.trim() || '';
  if (!slug) {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'Falta eventSlug.', traceId },
      { status: 400 },
    );
  }
  const state = await loadMiEventoState(slug);
  return NextResponse.json({
    ok: true,
    traceId,
    photos: state.albumPhotos,
    qrSvgDataUri: state.shareUrls.albumQrSvgDataUri,
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'Usa multipart/form-data.', traceId },
      { status: 400 },
    );
  }

  const parsedMeta = MetaSchema.safeParse({
    eventSlug: String(formData.get('eventSlug') || ''),
    uploaderName: String(formData.get('uploaderName') || 'Invitado'),
    caption: String(formData.get('caption') || ''),
  });
  const file = formData.get('file');
  if (!parsedMeta.success || !file || !(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'Adjunta eventSlug y una foto válida.', traceId },
      { status: 400 },
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { ok: false, errorCode: 'FILE_TOO_LARGE', error: 'Máximo 10 MB por fotografía.', traceId },
      { status: 413 },
    );
  }

  const mime = file.type.toLowerCase();
  if (!ALLOWED.has(mime)) {
    return NextResponse.json(
      { ok: false, errorCode: 'UNSUPPORTED_MEDIA_TYPE', error: 'Solo WebP, JPEG o PNG.', traceId },
      { status: 415 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const watermarkReason = detectWatermarkRisk(file.name, buffer);
  if (watermarkReason) {
    return NextResponse.json(
      { ok: false, errorCode: 'WATERMARK_DETECTED', error: watermarkReason, traceId },
      { status: 422 },
    );
  }

  const cleanSlug = parsedMeta.data.eventSlug.replace(/[^a-zA-Z0-9-_]/g, '-');
  const fileName = `${randomUUID()}.${EXT[mime] ?? 'webp'}`;
  const dir = path.join(process.cwd(), 'public', 'uploads', 'albums', cleanSlug);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, fileName), buffer);

  const publicUrl = `/uploads/albums/${cleanSlug}/${fileName}`;
  const entry = {
    id: `alb_${randomUUID().slice(0, 8)}`,
    url: publicUrl,
    uploaderName: parsedMeta.data.uploaderName,
    caption: parsedMeta.data.caption,
    createdAt: new Date().toISOString(),
  };

  const state = await loadMiEventoState(cleanSlug);
  const saved = await saveMiEventoState({
    ...state,
    albumPhotos: [entry, ...state.albumPhotos].slice(0, 200),
  });

  return NextResponse.json(
    { ok: true, traceId, photo: entry, totalPhotos: saved.albumPhotos.length },
    { status: 201 },
  );
}
