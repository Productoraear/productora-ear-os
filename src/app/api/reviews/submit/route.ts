import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  loadProviderReviews,
  type VerifiedReviewItem,
} from '@/lib/portal/provider-workspace-store';
import { sanitizeFreeTextContact } from '@/lib/security/contact-gate-sanitizer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ReviewSubmitSchema = z
  .object({
    providerSlug: z.string().trim().min(2).max(120),
    clientName: z.string().trim().min(2).max(80),
    eventDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD.'),
    eventType: z.string().trim().min(2).max(80),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().min(10).max(1200),
  })
  .strict();

function fail(
  status: 400 | 503,
  errorCode: string,
  error: string,
  traceId: string,
): NextResponse {
  return NextResponse.json(
    { ok: false, errorCode, error, traceId },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const slug = new URL(request.url).searchParams.get('slug')?.trim().toLowerCase() || '';
  if (!slug) {
    return fail(400, 'INVALID_PAYLOAD', 'El parámetro slug es obligatorio.', traceId);
  }
  const rep = await loadProviderReviews(slug);
  return NextResponse.json(
    { ok: true, traceId, ...rep },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, 'INVALID_PAYLOAD', 'Cuerpo JSON inválido.', traceId);
  }

  const parsed = ReviewSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      400,
      'INVALID_PAYLOAD',
      parsed.error.issues[0]?.message ?? 'Datos de valoración inválidos.',
      traceId,
    );
  }

  const cleanSlug = parsed.data.providerSlug.toLowerCase();
  const entry: VerifiedReviewItem = {
    id: `REV-${randomUUID().slice(0, 8)}`,
    clientName: sanitizeFreeTextContact(parsed.data.clientName),
    eventDate: parsed.data.eventDate,
    eventType: sanitizeFreeTextContact(parsed.data.eventType),
    rating: parsed.data.rating,
    comment: sanitizeFreeTextContact(parsed.data.comment),
    createdAt: new Date().toISOString(),
  };

  try {
    const existing = await prisma.providerProfileField.findUnique({
      where: { uniq_provider_field: { providerSlug: cleanSlug, fieldKey: 'reviews_verified_json' } },
    });
    let current: VerifiedReviewItem[] = [];
    try {
      const parsedArr = existing?.valueText ? (JSON.parse(existing.valueText) as unknown) : [];
      if (Array.isArray(parsedArr)) current = parsedArr as VerifiedReviewItem[];
    } catch {
      current = [];
    }

    const updated = [entry, ...current].slice(0, 100);
    const totalReviews = updated.length;
    const avgRating = Number(
      (updated.reduce((acc, r) => acc + r.rating, 0) / Math.max(1, totalReviews)).toFixed(1),
    );

    await prisma.$transaction(async (tx) => {
      await tx.providerProfileField.upsert({
        where: { uniq_provider_field: { providerSlug: cleanSlug, fieldKey: 'reviews_verified_json' } },
        create: {
          providerSlug: cleanSlug,
          fieldKey: 'reviews_verified_json',
          valueText: JSON.stringify(updated),
          updatedBy: 'client_review',
        },
        update: { valueText: JSON.stringify(updated), updatedBy: 'client_review' },
      });

      const prof = await tx.providerProfile.findFirst({
        where: { slug: cleanSlug },
        select: { id: true },
      });
      if (prof) {
        await tx.providerProfile.update({
          where: { id: prof.id },
          data: { rating: avgRating, reviewsCount: totalReviews },
        });
      }
    });

    return NextResponse.json(
      { ok: true, traceId, review: entry, avgRating, totalReviews },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return fail(503, 'SERVICE_UNAVAILABLE', 'No se pudo registrar tu valoración ahora.', traceId);
  }
}
