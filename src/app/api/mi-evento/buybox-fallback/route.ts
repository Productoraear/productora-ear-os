import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  loadMiEventoState,
  promoteBuyBoxFallbackLine,
  saveMiEventoState,
} from '@/lib/mi-evento/mi-evento-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FallbackSchema = z
  .object({
    eventToken: z.string().trim().min(2).max(120),
    lineId: z.string().trim().min(1).max(120),
  })
  .strict();

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = FallbackSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'Indica eventToken y lineId.', traceId },
      { status: 400 },
    );
  }

  try {
    const state = await loadMiEventoState(parsed.data.eventToken);
    const result = promoteBuyBoxFallbackLine(state.buyBoxCart, parsed.data.lineId);
    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'NO_FALLBACK_CANDIDATE',
          error: 'No hay candidato #2 disponible para esta línea.',
          traceId,
        },
        { status: 409 },
      );
    }
    const saved = await saveMiEventoState({ ...state, buyBoxCart: result.next });
    return NextResponse.json({
      ok: true,
      traceId,
      promotedName: result.promotedName,
      state: saved,
    });
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'SERVICE_UNAVAILABLE', error: 'Error ejecutando sustitución automática.', traceId },
      { status: 503 },
    );
  }
}
