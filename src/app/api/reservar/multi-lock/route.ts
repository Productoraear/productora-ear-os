import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { CENTRALITA_EAR_OS, VAT_RATE } from '@/lib/constants/ear-os-ssot';
import {
  PROVINCES_52_NEIGHBORS,
  normalizeProvinceKey,
} from '@/lib/matching/neighbor-provinces-geo';
import {
  evaluateB2gLcsp,
  validateRealEventDate,
} from '@/lib/presupuesto/presupuesto-engine';
import {
  computeOperationalSlaDeadline,
  computeTwoStageDeposit,
} from '@/lib/pricing/two-stage-deposit-engine';
import { prisma } from '@/lib/prisma';
import {
  MAX_QUOTE_TOTAL_CENTS,
  MultiLockRequestSchema,
  MultiLockResponseSchema,
  PresupuestoApiErrorSchema,
  VERIFACTU_MIN_TOTAL_CENTS,
  VerifactuN8nPayloadSchema,
  type PresupuestoErrorCode,
} from '@/lib/schemas/presupuesto-contract';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SENTINEL_CUTOFF_DATE = new Date('2099-01-01T00:00:00.000Z');

function errorResponse(
  status: 400 | 409 | 503,
  errorCode: PresupuestoErrorCode,
  message: string,
  traceId: string,
  extra?: {
    alternatives?: string[];
    issues?: Array<{ path: string; message: string }>;
  }
): NextResponse {
  const candidate = {
    ok: false as const,
    errorCode,
    error: message,
    traceId,
    ...(extra?.alternatives && extra.alternatives.length > 0
      ? { alternatives: extra.alternatives }
      : {}),
    ...(extra?.issues && extra.issues.length > 0 ? { issues: extra.issues } : {}),
  };
  const validated = PresupuestoApiErrorSchema.safeParse(candidate);
  return NextResponse.json(validated.success ? validated.data : candidate, { status });
}

function isExploringReplyText(replyText: string | null): boolean {
  if (!replyText) return false;
  try {
    const parsed = JSON.parse(replyText) as { exploring?: unknown };
    return parsed.exploring === true;
  } catch {
    return false;
  }
}

function buildAlternatives(eventDateIso: string, province: string): string[] {
  const baseDate = new Date(`${eventDateIso}T00:00:00.000Z`);
  const altDates: string[] = [];
  if (!Number.isNaN(baseDate.getTime())) {
    for (let offset = 1; offset <= 3; offset++) {
      const next = new Date(baseDate.getTime() + offset * 86_400_000);
      altDates.push(next.toISOString().slice(0, 10));
    }
  }
  const provKey = normalizeProvinceKey(province);
  const provNode = PROVINCES_52_NEIGHBORS[provKey];
  const neighborNames = (provNode?.neighbors ?? [])
    .slice(0, 2)
    .map((slug) => PROVINCES_52_NEIGHBORS[slug]?.name)
    .filter((name): name is string => Boolean(name));
  return [...altDates, ...neighborNames];
}

function isPrismaErrorCode(err: unknown, targetCode: string): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { code?: unknown }).code === targetCode;
}

function extractStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === 'string');
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const traceId = crypto.randomUUID();

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse(400, 'OUT_OF_BOUNDS_QUOTE', 'Cuerpo JSON inválido', traceId);
  }

  const parsed = MultiLockRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    const isDateError = parsed.error.issues.some((i) => i.path.includes('eventDate'));
    return errorResponse(
      400,
      isDateError ? 'INVALID_EVENT_DATE' : 'OUT_OF_BOUNDS_QUOTE',
      parsed.error.issues[0]?.message ?? 'Parámetros de bloqueo multi-servicio inválidos',
      traceId,
      { issues }
    );
  }

  const input = parsed.data;
  const dateCheck = validateRealEventDate(input.eventDate, input.exploring);
  if (!dateCheck.ok) {
    return errorResponse(400, 'INVALID_EVENT_DATE', dateCheck.reason, traceId, {
      issues: [{ path: 'eventDate', message: dateCheck.reason }],
    });
  }

  const normalizedDate = dateCheck.isoDate;
  const twoStage = computeTwoStageDeposit(input.items, normalizedDate);
  const baseCents = twoStage.totalServiceCents;
  const vatCents = Math.round(baseCents * VAT_RATE);
  const totalCents = baseCents + vatCents;

  if (totalCents > MAX_QUOTE_TOTAL_CENTS) {
    return errorResponse(
      400,
      'OUT_OF_BOUNDS_QUOTE',
      'El presupuesto total supera el límite máximo operativo de 1.000.000,00 €',
      traceId
    );
  }

  const b2g = evaluateB2gLcsp(input.roleContext, baseCents);
  const now = new Date();
  const slaWindow = computeOperationalSlaDeadline(now, 'Europe/Madrid');

  if (input.action === 'ESCALATE_NEXT') {
    const candidate2 =
      input.items.find((i) => i.fallbackCandidateSlug)?.fallbackCandidateSlug ?? null;
    if (!candidate2) {
      return errorResponse(
        409,
        'SLOT_CONFLICT',
        'No existe candidato alternativo disponible; procede liberación íntegra de retención sin coste',
        traceId,
        { alternatives: buildAlternatives(normalizedDate, input.eventProvince) }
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
        eventDate: normalizedDate,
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

  const providerSlugs = Array.from(
    new Set(
      input.items
        .map((i) => i.providerSlug.trim().toLowerCase())
        .filter((slug) => slug.length > 0)
    )
  );

  const eventDateStart = new Date(`${normalizedDate}T00:00:00.000Z`);
  const eventDateEnd = new Date(`${normalizedDate}T23:59:59.999Z`);

  type TxResult =
    | { kind: 'REPLAY'; sagaId: string; state: string }
    | { kind: 'COMMITTED'; sagaId: string; state: string }
    | { kind: 'CONFLICT'; alternatives: string[] };

  let txResult: TxResult;

  try {
    const maxAttempts = 3;
    let attempt = 0;
    let resolved: TxResult | null = null;

    while (attempt < maxAttempts && !resolved) {
      attempt += 1;
      try {
        resolved = await prisma.$transaction(
          async (tx): Promise<TxResult> => {
            const existing = await tx.sagaTransaction.findUnique({
              where: { correlationId: input.idempotencyKey },
              select: { id: true, state: true },
            });

            if (existing && input.action === 'CREATE_HOLD') {
              return { kind: 'REPLAY', sagaId: existing.id, state: existing.state };
            }

            if (input.action === 'CREATE_HOLD' && !input.exploring) {
              const blockIds = [...providerSlugs];
              if (providerSlugs.includes('edwin-agudelo')) {
                const edwinArtist = await tx.artistProfile.findUnique({
                  where: { slug: 'edwin-agudelo' },
                  select: { id: true },
                });
                if (edwinArtist) blockIds.push(edwinArtist.id);
              }

              if (blockIds.length > 0) {
                const blockConflict = await tx.calendarBlock.findFirst({
                  where: {
                    date: { gte: eventDateStart, lte: eventDateEnd },
                    artistProfileId: { in: blockIds },
                  },
                  select: { id: true },
                });
                if (blockConflict) {
                  return {
                    kind: 'CONFLICT',
                    alternatives: buildAlternatives(normalizedDate, input.eventProvince),
                  };
                }
              }

              const activeProductions = await tx.productionEvent.findMany({
                where: {
                  eventDate: { gte: eventDateStart, lte: eventDateEnd },
                  status: { notIn: ['CANCELLED', 'DRAFT', 'EXPIRED'] },
                },
                select: { id: true, metadata: true },
              });

              const hasProductionConflict = activeProductions.some((prod) => {
                if (!prod.metadata || typeof prod.metadata !== 'object') return false;
                const meta = prod.metadata as Record<string, unknown>;
                const entitySlug =
                  typeof meta.entitySlug === 'string' ? meta.entitySlug.trim().toLowerCase() : '';
                const artistId =
                  typeof meta.artistProfileId === 'string'
                    ? meta.artistProfileId.trim().toLowerCase()
                    : '';
                const slugs = extractStringArray(meta.providerSlugs).map((s) =>
                  s.trim().toLowerCase()
                );
                return providerSlugs.some(
                  (slug) => slug === entitySlug || slug === artistId || slugs.includes(slug)
                );
              });

              if (hasProductionConflict) {
                return {
                  kind: 'CONFLICT',
                  alternatives: buildAlternatives(normalizedDate, input.eventProvince),
                };
              }

              const activeSagas = await tx.sagaTransaction.findMany({
                where: {
                  correlationId: { not: input.idempotencyKey },
                  OR: [
                    { state: 'COMMITTED' },
                    { state: { in: ['STARTED', 'PREPARED'] }, timeoutAt: { gt: now } },
                  ],
                },
                select: { providerIds: true, stepPayloads: true },
              });

              const hasSagaConflict = activeSagas.some((saga) => {
                if (!saga.stepPayloads || typeof saga.stepPayloads !== 'object') return false;
                const payloads = saga.stepPayloads as Record<string, unknown>;
                if (payloads.eventDate !== normalizedDate) return false;
                if (payloads.exploring === true) return false;
                const sagaProviders = saga.providerIds.map((p) => p.trim().toLowerCase());
                return providerSlugs.some((slug) => sagaProviders.includes(slug));
              });

              if (hasSagaConflict) {
                return {
                  kind: 'CONFLICT',
                  alternatives: buildAlternatives(normalizedDate, input.eventProvince),
                };
              }

              const activeProposals = await tx.proposal.findMany({
                where: {
                  eventDate: {
                    gte: eventDateStart,
                    lte: eventDateEnd,
                    lt: SENTINEL_CUTOFF_DATE,
                  },
                  OR: [
                    { status: 'pagado_aprobado' },
                    {
                      status: {
                        in: [
                          'reservado_2h',
                          'transferencia_pendiente',
                          'pendiente_verificacion_n8n',
                        ],
                      },
                      validUntil: { gt: now },
                    },
                  ],
                },
                select: {
                  replyText: true,
                  lines: { select: { providerId: true } },
                },
              });

              const hasProposalConflict = activeProposals.some((prop) => {
                if (isExploringReplyText(prop.replyText)) return false;
                return prop.lines.some(
                  (line) =>
                    typeof line.providerId === 'string' &&
                    providerSlugs.includes(line.providerId.trim().toLowerCase())
                );
              });

              if (hasProposalConflict) {
                return {
                  kind: 'CONFLICT',
                  alternatives: buildAlternatives(normalizedDate, input.eventProvince),
                };
              }
            }

            const record = await tx.sagaTransaction.upsert({
              where: { correlationId: input.idempotencyKey },
              create: {
                correlationId: input.idempotencyKey,
                state: sagaState,
                providerIds: providerSlugs,
                steps: [
                  {
                    step: input.action,
                    at: now.toISOString(),
                    holdCents: twoStage.totalRetentionHoldCents,
                  },
                ],
                stepPayloads: {
                  eventDate: normalizedDate,
                  province: input.eventProvince,
                  exploring: input.exploring,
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
                  eventDate: normalizedDate,
                  province: input.eventProvince,
                  exploring: input.exploring,
                  breakdowns: twoStage.breakdowns,
                  slaWindow,
                  roleContext: input.roleContext,
                },
                timeoutAt: new Date(slaWindow.deadlineIso),
              },
              select: { id: true, state: true },
            });

            return { kind: 'COMMITTED', sagaId: record.id, state: record.state };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        );
      } catch (txErr: unknown) {
        if (isPrismaErrorCode(txErr, 'P2002')) {
          const existing = await prisma.sagaTransaction.findUnique({
            where: { correlationId: input.idempotencyKey },
            select: { id: true, state: true },
          });
          if (existing) {
            resolved = { kind: 'REPLAY', sagaId: existing.id, state: existing.state };
            break;
          }
        }
        if (isPrismaErrorCode(txErr, 'P2034') && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 25 * attempt));
          continue;
        }
        throw txErr;
      }
    }

    if (!resolved) {
      return errorResponse(
        503,
        'SERVICE_UNAVAILABLE',
        'No se pudo completar la transacción atómica de reserva.',
        traceId
      );
    }

    txResult = resolved;
  } catch (err: unknown) {
    console.error(
      `[multi-lock] DB error · traceId=${traceId}`,
      err instanceof Error ? err.message : 'UNKNOWN'
    );
    return errorResponse(
      503,
      'SERVICE_UNAVAILABLE',
      'No se pudo registrar la retención temporal; intenta de nuevo en unos segundos',
      traceId
    );
  }

  if (txResult.kind === 'CONFLICT') {
    return errorResponse(
      409,
      'SLOT_CONFLICT',
      'Uno o más proveedores ya disponen de una reserva o bloqueo activo para la fecha seleccionada.',
      traceId,
      { alternatives: txResult.alternatives }
    );
  }

  let n8nVerifactuDispatched = false;
  if (
    txResult.kind === 'COMMITTED' &&
    input.action === 'CREATE_HOLD' &&
    totalCents > VERIFACTU_MIN_TOTAL_CENTS
  ) {
    const occasion =
      input.roleContext === 'b2g'
        ? 'ayuntamiento_b2g'
        : input.roleContext === 'empresa'
          ? 'corporativo'
          : input.roleContext === 'gran_produccion'
            ? 'gran_produccion'
            : 'boda';

    const n8nCandidate = {
      event: 'quote.verifactu_registered' as const,
      idempotencyKey: input.idempotencyKey,
      traceId,
      quoteToken: txResult.sagaId,
      roleContext: input.roleContext,
      occasion,
      province: input.eventProvince,
      eventDate: normalizedDate,
      baseCents,
      vatCents,
      totalCents,
      depositCents: twoStage.totalRetentionHoldCents,
      verifactuEligible: true as const,
      centralitaControl: CENTRALITA_EAR_OS,
    };

    const validN8n = VerifactuN8nPayloadSchema.safeParse(n8nCandidate);
    if (validN8n.success) {
      fireAndForgetN8n('b2b-quote', validN8n.data);
      n8nVerifactuDispatched = true;
    }
  }

  console.info(
    `[multi-lock] action=${input.action} items=${input.items.length} holdCents=${twoStage.totalRetentionHoldCents} replay=${String(txResult.kind === 'REPLAY')} traceId=${traceId}`
  );

  const responseCandidate = {
    ok: true as const,
    idempotentReplay: txResult.kind === 'REPLAY',
    traceId,
    sagaId: txResult.sagaId,
    state: txResult.state,
    twoStage,
    slaWindow,
    b2g,
    n8nVerifactuDispatched,
  };

  const validatedResponse = MultiLockResponseSchema.safeParse(responseCandidate);
  if (!validatedResponse.success) {
    console.error('[multi-lock] Response contract mismatch:', traceId);
    return errorResponse(
      503,
      'SERVICE_UNAVAILABLE',
      'Error validando la respuesta de bloqueo multi-servicio.',
      traceId
    );
  }

  return NextResponse.json(validatedResponse.data, { status: 200 });
}
