import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const ALLOWED_SHARP_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif']);

const CMS_UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads', 'cms');
const BANANA_IMAGES_DIR = path.join(process.cwd(), 'public', 'images', 'banana');

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

export interface MediaLibraryItem {
  readonly name: string;
  readonly url: string;
  readonly sizeBytes: number;
  readonly updatedAt: string;
}

const DeleteMediaSchema = z
  .object({
    url: z.string().trim().min(1).max(400),
  })
  .strict();

async function scanDirectory(dirPath: string, urlPrefix: string): Promise<MediaLibraryItem[]> {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const items: MediaLibraryItem[] = [];

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!/\.(webp|jpe?g|png|avif)$/i.test(entry.name)) continue;

      const fullPath = path.join(dirPath, entry.name);
      const stat = await fs.stat(fullPath);
      items.push({
        name: entry.name,
        url: `${urlPrefix}/${entry.name}`,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      });
    }

    return items;
  } catch {
    return [];
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  await fs.mkdir(CMS_UPLOAD_DIR, { recursive: true });
  const [cmsItems, bananaItems] = await Promise.all([
    scanDirectory(CMS_UPLOAD_DIR, '/uploads/cms'),
    scanDirectory(BANANA_IMAGES_DIR, '/images/banana'),
  ]);

  const items = [...cmsItems, ...bananaItems].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );

  return NextResponse.json({ ok: true, items }, { status: 200, headers: SECURITY_HEADERS });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Solicitud multipart/form-data inválida' },
      { status: 400, headers: SECURITY_HEADERS },
    );
  }

  const fileEntry = formData.get('file');
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { ok: false, error: 'Falta el campo "file" con la imagen' },
      { status: 400, headers: SECURITY_HEADERS },
    );
  }

  if (fileEntry.size <= 0 || fileEntry.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { ok: false, error: 'El archivo debe pesar entre 1 byte y 15 MB' },
      { status: 413, headers: SECURITY_HEADERS },
    );
  }

  if (fileEntry.type && !ALLOWED_MIME_TYPES.has(fileEntry.type)) {
    return NextResponse.json(
      { ok: false, error: 'Formato no permitido. Usa JPEG, PNG, WebP o AVIF.' },
      { status: 415, headers: SECURITY_HEADERS },
    );
  }

  const rawBuffer = Buffer.from(await fileEntry.arrayBuffer());

  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    metadata = await sharp(rawBuffer).metadata();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'El archivo no es una imagen válida' },
      { status: 415, headers: SECURITY_HEADERS },
    );
  }

  if (!metadata.format || !ALLOWED_SHARP_FORMATS.has(metadata.format)) {
    return NextResponse.json(
      { ok: false, error: 'Formato binario de imagen no soportado' },
      { status: 415, headers: SECURITY_HEADERS },
    );
  }

  const webpBuffer = await sharp(rawBuffer)
    .resize({ width: 1920, height: 1080, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, effort: 4 })
    .toBuffer();

  await fs.mkdir(CMS_UPLOAD_DIR, { recursive: true });
  const filename = `${Date.now()}-${randomUUID()}.webp`;
  const targetPath = path.join(CMS_UPLOAD_DIR, filename);
  await fs.writeFile(targetPath, webpBuffer);

  return NextResponse.json(
    {
      ok: true,
      url: `/uploads/cms/${filename}`,
      sizeBytes: webpBuffer.byteLength,
    },
    { status: 201, headers: SECURITY_HEADERS },
  );
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'JSON inválido' },
      { status: 400, headers: SECURITY_HEADERS },
    );
  }

  const parsed = DeleteMediaSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Parámetro url inválido', details: parsed.error.issues },
      { status: 422, headers: SECURITY_HEADERS },
    );
  }

  const { url } = parsed.data;
  if (!url.startsWith('/uploads/cms/') || url.includes('..')) {
    return NextResponse.json(
      { ok: false, error: 'Solo se permite borrar archivos dentro de /uploads/cms/' },
      { status: 403, headers: SECURITY_HEADERS },
    );
  }

  const fileName = url.slice('/uploads/cms/'.length);
  if (!fileName || fileName.includes('/') || fileName.includes('\\')) {
    return NextResponse.json(
      { ok: false, error: 'Ruta de archivo no permitida' },
      { status: 403, headers: SECURITY_HEADERS },
    );
  }

  const resolvedBase = path.resolve(CMS_UPLOAD_DIR);
  const resolvedTarget = path.resolve(CMS_UPLOAD_DIR, fileName);
  if (!resolvedTarget.startsWith(`${resolvedBase}${path.sep}`)) {
    return NextResponse.json(
      { ok: false, error: 'Path traversal bloqueado' },
      { status: 403, headers: SECURITY_HEADERS },
    );
  }

  try {
    await fs.unlink(resolvedTarget);
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Archivo no encontrado en /uploads/cms/' },
      { status: 404, headers: SECURITY_HEADERS },
    );
  }

  return NextResponse.json({ ok: true, deletedUrl: url }, { status: 200, headers: SECURITY_HEADERS });
}
