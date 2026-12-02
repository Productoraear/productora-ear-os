/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · API DEL ASISTENTE DEL MANAGER (W53_T29)
 * ════════════════════════════════════════════════════════════════════════════
 * POST /api/career/assistant
 *
 * Contrato:
 *   1. La identidad del artista se resuelve en servidor (SEC-3): sin
 *      CAREER_OWNER_ARTIST_ID responde 503, jamás un éxito sin dueño.
 *   2. El body se valida con Zod fail-closed (`assistantQuerySchema`): una
 *      pregunta vacía o malformada responde 400 (SEC-4).
 *   3. La respuesta es un JSON AF-1 con `probed` / `source` / `mode` /
 *      `checkedAt`; el motor LLM externo se aborta a los 8 s (INV-17).
 *   4. Cero `any`. Server-only.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { NextResponse } from 'next/server';

import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import { assistantQuerySchema, buildAssistantReply } from '@/lib/career/assistant';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    return NextResponse.json(
      {
        probed: false,
        source: 'unavailable',
        mode: 'SIMULADO',
        checkedAt: new Date().toISOString(),
        error: 'CAREER_OWNER_ARTIST_ID_NOT_CONFIGURED',
      },
      { status: 503 },
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json(
      {
        probed: false,
        source: 'unavailable',
        mode: 'SIMULADO',
        checkedAt: new Date().toISOString(),
        error: 'BODY_INVALID',
      },
      { status: 400 },
    );
  }

  const parsed = assistantQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        probed: false,
        source: 'unavailable',
        mode: 'SIMULADO',
        checkedAt: new Date().toISOString(),
        error: parsed.error.issues[0]?.message ?? 'PAYLOAD_INVALID',
      },
      { status: 400 },
    );
  }

  const reply = await buildAssistantReply(artistId, parsed.data.question);
  return NextResponse.json(reply);
}
