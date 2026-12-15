import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  MultiLockRequestSchema,
  type MarketplaceBookingErrorCode,
} from '@/lib/schemas/marketplace-booking-contract';
import {
  computeOperationalSlaDeadline,
  computeTwoStageDeposit,
} from '@/lib/pricing/two-stage-deposit-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_EVENT_BUDGET_CENTS = 100_000_000; // 1.000.000,00 €
const MAX_B2G_MINOR_CONTRACT_CENTS = 1_425_000; // 14.250,00 € (Art. 118 LCSP)

function errorResponse(
  status: number,
  errorCode: MarketplaceBookingErrorCode,
  message: string,
  traceId: string,
  extra?: Record<string, unknown>
): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      errorCode,
      error: message,
      traceId,
      ...extra,
    },
    { status }
  );
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const traceId = crypto.randomUUID();

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse(400, 'INVALID_PAYLOAD', 'Cuerpo JSON inválido', traceId);
  }

  const parsed = MultiLockRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse(
      400,
      'INVALID_PAYLOAD',
      'Parámetros de bloqueo multi-servicio inválidos',
      traceId,
      { issues: parsed.error.issues }
    );
  }

  const input = parsed.data;
  const twoStage = computeTwoStageDeposit(input.items, input.eventDate);

  if (twoStage.totalServiceCents > MAX_EVENT_BUDGET_CENTS) {
    return errorResponse(
      400,
      'EXCEEDS_MAX_BUDGET',
      'El presupuesto total supera el límite máximo operativo de 1.000.000,00 €',
      traceId
    );
  }

  if (
    input.roleContext === 'b2g' &&
    twoStage.totalServiceCents > MAX_B2G_MINOR_CONTRACT_CENTS
  ) {
    return errorResponse(
      400,
      'EXCEEDS_MAX_BUDGET',
      'Supera el umbral de contrato menor (14.250,00 €); requiere expediente de licitación abierta',
      traceId
    );
  }

  const now = new Date();
  const slaWindow = computeOperationalSlaDeadline(now, 'Europe/Madrid');

  if (input.action === 'ESCALATE_NEXT') {
    const candidate2 = input.items.find((i) => i.fallbackCandidateSlug)?.fallbackCandidateSlug ?? null;
    if (!candidate2) {
      return errorResponse(
        409,
        'SAGA_ROLLBACK_REQUIRED',
        'No existe candidato #2 disponible; procede liberación íntegra de retención sin coste',
        traceId
      );
    }
    slaWindow.status = 'ESCALATED_TO_CANDIDATE_2';
    slaWindow.escalationCandidateSlug = candidate2;
  } else if (input.action === 'RELEASE_SAGA') {
    slaWindow.status = 'EXPIRED_RELEASED';
  }

  const contractHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        idempotencyKey: input.idempotencyKey,
        eventDate: input.eventDate,
        totalRetentionHoldCents: twoStage.totalRetentionHoldCents,
        totalStage2ConditionalCents: twoStage.totalStage2ConditionalCents,
      })
    )
    .digest('hex');

  const sagaState =
    input.action === 'RELEASE_SAGA'
      ? 'ABORTED'
      : input.action === 'ESCALATE_NEXT'
      ? 'COMPENSATING'
      : 'PREPARED';

  try {
    const existing = await prisma.sagaTransaction.findUnique({
      where: { correlationId: input.idempotencyKey },
      select: { id: true, state: true, stepPayloads: true, timeoutAt: true },
    });

    if (existing && input.action === 'CREATE_HOLD') {
      return NextResponse.json({
        ok: true,
        idempotentReplay: true,
        traceId,
        sagaId: existing.id,
        state: existing.state,
        twoStage,
        slaWindow,
      });
    }

    const record = await prisma.sagaTransaction.upsert({
      where: { correlationId: input.idempotencyKey },
      create: {
        correlationId: input.idempotencyKey,
        state: sagaState,
        providerIds: input.items.map((i) => i.providerSlug),
        steps: [
          {
            step: input.action,
            at: now.toISOString(),
            holdCents: twoStage.totalRetentionHoldCents,
          },
        ],
        stepPayloads: {
          breakdowns: twoStage.breakdowns,
          slaWindow,
          roleContext: input.roleContext,
        },
        amountCents: twoStage.totalRetentionHoldCents,
        currency: 'EUR',
        priceLockHash: contractHash,
        timeoutAt: new Date(slaWindow.deadlineIso),
      },
      update: {
        state: sagaState,
        stepPayloads: {
          breakdowns: twoStage.breakdowns,
          slaWindow,
          roleContext: input.roleContext,
        },
        timeoutAt: new Date(slaWindow.deadlineIso),
      },
      select: { id: true, state: true },
    });

    console.info(
      `[multi-lock] action=${input.action} items=${input.items.length} holdCents=${twoStage.totalRetentionHoldCents} traceId=${traceId}`
    );

    return NextResponse.json({
      ok: true,
      idempotentReplay: false,
      traceId,
      sagaId: record.id,
      state: record.state,
      twoStage,
      slaWindow,
    });
  } catch (err) {
    console.error(`[multi-lock] DB error · traceId=${traceId}`, err);
    return errorResponse(
      503,
      'INTERNAL_PERSIST_ERROR',
      'No se pudo registrar la retención temporal; intenta de nuevo en unos segundos',
      traceId
    );
  }
}
