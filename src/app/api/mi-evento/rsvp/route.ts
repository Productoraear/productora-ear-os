import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadMiEventoState, saveMiEventoState } from '@/lib/mi-evento/mi-evento-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RsvpSchema = z
  .object({
    eventSlug: z.string().trim().min(2).max(120),
    fullName: z.string().trim().min(2).max(90),
    rsvpStatus: z.enum(['CONFIRMADO', 'DECLINADO']),
    menuChoice: z.enum(['Carne', 'Pescado', 'Vegano', 'Infantil', 'Sin definir']).default('Carne'),
    allergens: z
      .array(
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
      )
      .default([]),
    needsBus: z.boolean().default(false),
    phoneOrEmail: z.string().trim().max(120).optional(),
  })
  .strict();

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = RsvpSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: parsed.error.issues[0]?.message ?? 'Datos RSVP inválidos.',
        traceId,
      },
      { status: 400 },
    );
  }

  const input = parsed.data;
  try {
    const state = await loadMiEventoState(input.eventSlug);
    const normalizedName = input.fullName.toLowerCase();
    const existingIdx = state.guests.findIndex((g) => g.fullName.toLowerCase() === normalizedName);
    const updatedGuest = {
      id: existingIdx >= 0 ? state.guests[existingIdx]!.id : `rsvp_${randomUUID().slice(0, 8)}`,
      fullName: input.fullName,
      group: existingIdx >= 0 ? state.guests[existingIdx]!.group : 'RSVP Web',
      rsvpStatus: input.rsvpStatus,
      menuChoice: input.menuChoice,
      allergens: input.allergens,
      needsBus: input.needsBus,
      phoneOrEmail: input.phoneOrEmail,
    };

    const guests =
      existingIdx >= 0
        ? state.guests.map((g, i) => (i === existingIdx ? updatedGuest : g))
        : [updatedGuest, ...state.guests];

    const saved = await saveMiEventoState({ ...state, guests });
    return NextResponse.json({ ok: true, traceId, guest: updatedGuest, totalGuests: saved.guests.length }, { status: 200 });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'SERVICE_UNAVAILABLE', error: 'No se pudo registrar tu confirmación.', traceId },
      { status: 503 },
    );
  }
}
