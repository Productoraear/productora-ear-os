import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  buildAdaptiveChecklist,
  loadMiEventoState,
  parseGuestsClipboardImport,
  saveMiEventoState,
  type MiEventoStatePayload,
} from '@/lib/mi-evento/mi-evento-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ModeSchema = z.enum(['BODA', 'EMPRESA_B2B', 'AYUNTAMIENTO_B2G']);

const MiEventoPatchSchema = z
  .object({
    eventToken: z.string().trim().min(2).max(120),
    mode: ModeSchema.optional(),
    title: z.string().trim().min(2).max(120).optional(),
    eventDate: z.string().trim().max(32).optional(),
    province: z.string().trim().min(2).max(80).optional(),
    venueProviderSlug: z.string().trim().min(2).max(120).optional(),
    seatingPlanHash: z.string().trim().max(120).nullable().optional(),
    checklist: z
      .array(
        z.object({
          id: z.string().min(1),
          horizonLabel: z.string().min(1),
          title: z.string().min(1),
          completed: z.boolean(),
        }),
      )
      .max(40)
      .optional(),
    favoritesComparator: z
      .array(
        z.object({
          slug: z.string().min(1).max(120),
          name: z.string().min(1).max(160),
          category: z.string().min(1).max(80),
          tier: z.enum(['DIRECTORY_UNCLAIMED', 'CLAIMED_PRO', 'SOVEREIGN_FOUNDER']),
          province: z.string().min(1).max(80),
          priceLabel: z.string().min(1).max(80),
          verified2025: z.boolean(),
        }),
      )
      .max(3, 'El comparador privado admite un máximo de 3 favoritos.')
      .optional(),
    importClipboardText: z.string().max(40000).optional(),
    guests: z
      .array(
        z.object({
          id: z.string().min(1),
          fullName: z.string().min(1).max(90),
          group: z.string().min(1).max(40),
          rsvpStatus: z.enum(['PENDIENTE', 'CONFIRMADO', 'DECLINADO']),
          menuChoice: z.enum(['Carne', 'Pescado', 'Vegano', 'Infantil', 'Sin definir']),
          allergens: z.array(
            z.enum([
              'celiaco',
              'vegano',
              'vegetariano',
              'sin-lactosa',
              'alergia-marisco',
              'alergia-frutos-secos',
              'embarazada',
              'infantil',
              'otro',
            ]),
          ),
          needsBus: z.boolean(),
          phoneOrEmail: z.string().max(120).optional(),
          tableName: z.string().max(80).nullable().optional(),
        }),
      )
      .max(500)
      .optional(),
    buyBoxCart: z
      .array(
        z.object({
          lineId: z.string().min(1),
          category: z.string().min(1),
          primarySlug: z.string().min(1),
          primaryName: z.string().min(1),
          fallbackSlug: z.string().nullable(),
          fallbackName: z.string().nullable(),
          status: z.enum(['HOLD_ACTIVE', 'REJECTED_BY_PRIMARY', 'PROMOTED_CANDIDATE_2', 'CONFIRMED']),
          depositCents: z.number().int().nonnegative(),
        }),
      )
      .max(30)
      .optional(),
  })
  .strict();

export async function GET(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const token = new URL(request.url).searchParams.get('eventToken')?.trim() || 'mi-boda-ear';
  try {
    const state = await loadMiEventoState(token);
    return NextResponse.json({ ok: true, traceId, state }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'SERVICE_UNAVAILABLE', error: 'No se pudo cargar /mi-evento.', traceId },
      { status: 503 },
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = MiEventoPatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: parsed.error.issues[0]?.message ?? 'Parámetros inválidos en /mi-evento.',
        traceId,
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const input = parsed.data;
  try {
    const current = await loadMiEventoState(input.eventToken);
    const nextMode = input.mode ?? current.mode;
    const modeChanged = input.mode !== undefined && input.mode !== current.mode;
    const imported = input.importClipboardText
      ? parseGuestsClipboardImport(input.importClipboardText)
      : [];

    const candidate: MiEventoStatePayload = {
      ...current,
      mode: nextMode,
      title: input.title ?? current.title,
      eventDate: input.eventDate ?? current.eventDate,
      province: input.province ?? current.province,
      venueProviderSlug: input.venueProviderSlug ?? current.venueProviderSlug,
      seatingPlanHash: input.seatingPlanHash !== undefined ? input.seatingPlanHash : current.seatingPlanHash,
      checklist: input.checklist ?? (modeChanged ? buildAdaptiveChecklist(nextMode) : current.checklist),
      favoritesComparator: input.favoritesComparator ?? current.favoritesComparator,
      guests: input.guests ? [...input.guests, ...imported] : [...current.guests, ...imported],
      buyBoxCart: input.buyBoxCart ?? current.buyBoxCart,
    };

    const saved = await saveMiEventoState(candidate);
    return NextResponse.json({ ok: true, traceId, state: saved }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'SERVICE_UNAVAILABLE', error: 'Error guardando tu evento en PostgreSQL.', traceId },
      { status: 503 },
    );
  }
}
