import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { NexusPayments } from '@/lib/services/nexus_payments';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LiquidateSchema = z.object({
  artistId: z.string().trim().min(1, 'artistId obligatorio.').max(120),
  secretKey: z.string().min(1, 'secretKey obligatorio.').max(256),
});

// ============================================================================
// 💰 API LIQUIDACIONES S-CLASS
// ============================================================================
export async function POST(req: Request) {
  const traceId = randomUUID();
  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = LiquidateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'Datos de liquidación inválidos.',
          details: parsed.error.flatten().fieldErrors,
          traceId,
        },
        { status: 400 },
      );
    }

    const { artistId, secretKey } = parsed.data;

    // Seguridad básica (Protocolo S-Class)
    if (!process.env.ADMIN_SECRET_KEY || secretKey !== process.env.ADMIN_SECRET_KEY) {
      return NextResponse.json(
        { ok: false, errorCode: 'UNAUTHORIZED', error: 'No autorizado. Se requiere llave maestra.' },
        { status: 401 },
      );
    }

    const result = await NexusPayments.executeLiquidation(artistId);

    if (result.success) {
      return NextResponse.json({
        ok: true,
        success: true,
        message: `Liquidación de €${result.amount} ejecutada con éxito.`,
        data: result,
      });
    }

    return NextResponse.json(
      { ok: false, errorCode: 'LIQUIDATION_REJECTED', error: result.message },
      { status: 400 },
    );
  } catch (error: unknown) {
    const errObj = error as { code?: string } | null;
    if (errObj?.code === 'P2002') {
      return NextResponse.json(
        { ok: false, errorCode: 'LIQUIDATION_CONFLICT', error: 'Liquidación duplicada.' },
        { status: 409 },
      );
    }
    if (errObj?.code === 'P2025') {
      return NextResponse.json(
        { ok: false, errorCode: 'ARTIST_NOT_FOUND', error: 'Artista no encontrado.' },
        { status: 404 },
      );
    }
    console.error('❌ [LIQUIDATION API ERROR]', traceId, error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json(
      { ok: false, errorCode: 'LIQUIDATION_INTERNAL_ERROR', error: 'Fallo crítico en el nexo de liquidación.', traceId },
      { status: 500 },
    );
  }
}
