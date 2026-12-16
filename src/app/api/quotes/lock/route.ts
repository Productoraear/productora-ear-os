import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import type Stripe from 'stripe';
import { z } from 'zod';
import { STRIPE_MASTER_CATALOG } from '@/config/stripe-products';
import { listActiveAffiliateCoupons } from '@/lib/affiliate/affiliate-registry';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  MAX_TOTAL_ESTIMADO_EUR,
  VAT_RATE,
} from '@/lib/constants/ear-os-ssot';
import {
  PROVINCES_52_NEIGHBORS,
  normalizeProvinceKey,
} from '@/lib/matching/neighbor-provinces-geo';
import {
  AUDIT_GENESIS_HASH,
  continueOrStartTrace,
  createAuditEvent,
  type TraceContext,
} from '@/lib/observability/trace-context';
import { getStripe } from '@/lib/payments';
import {
  computeAcousticGuidance,
  computeOptionComparison,
  evaluateB2gLcsp,
  resolvePaymentRouting,
  validateRealEventDate,
} from '@/lib/presupuesto/presupuesto-engine';
import { validarCuponAfiliado } from '@/lib/pricing/solista-pricing';
import { prisma } from '@/lib/prisma';
import {
  CreateQuoteRequestSchema,
  CreateQuoteResponseSchema,
  GetQuoteResponseSchema,
  LegacyBespokeLockSchema,
  MAX_QUOTE_TOTAL_CENTS,
  PresupuestoApiErrorSchema,
  QuoteActionRequestSchema,
  QuoteActionResponseSchema,
  QuoteStatusSchema,
  TRANSFER_BIZUM_THRESHOLD_CENTS,
  VERIFACTU_MIN_TOTAL_CENTS,
  VerifactuN8nPayloadSchema,
  type B2gDetails,
  type B2gEvaluation,
  type PaymentRouting,
  type PresupuestoErrorCode,
  type QuoteLineItemInput,
  type QuoteOccasion,
  type QuoteOptionMode,
  type QuotePricingSummary,
  type QuoteRoleContext,
  type QuoteStatus,
} from '@/lib/schemas/presupuesto-contract';
import { getVerifiedIdentity, requireAdmin } from '@/lib/security/adminGuard';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SMOKE_TEST_AMOUNT_CENTS = STRIPE_MASTER_CATALOG.ARTIST_VERIFICATION.unitAmountCents;
const RESERVATION_WINDOW_MINUTES = 120 as const;
const CONFIRMED_LOCK_HORIZON = new Date('2099-12-31T00:00:00.000Z');
const SENTINEL_CUTOFF_DATE = new Date('2099-01-01T00:00:00.000Z');

const LegacyBespokeLockResponseSchema = z.object({
  ok: z.literal(true),
  success: z.literal(true),
  traceId: z.string().uuid(),
  priceLockHash: z.string().min(1),
  amount: z.number().positive(),
  eventDate: z.string().min(10),
  riderConfig: z.string(),
  location: z.string(),
  lockTimestamp: z.number().int().positive(),
  expiresAt: z.string().min(1),
  expiresAtMs: z.number().int().positive(),
  depositRequired: z.number().nonnegative(),
  ledgerId: z.string().nullable(),
});

interface QuoteMetaState {
  version: 1;
  idempotencyKey: string;
  traceId: string;
  occasion: QuoteOccasion;
  roleContext: QuoteRoleContext;
  optionMode: QuoteOptionMode;
  exploring: boolean;
  eventDate: string;
  endHour: number;
  province: string;
  pax: number;
  distanceKm: number;
  clientProvidesLodging: boolean;
  isOutdoor: boolean;
  couponCode: string | null;
  preselectedConfirmed: boolean;
  preselectedSlug: string | null;
  b2g: B2gDetails | null;
  pricing: QuotePricingSummary;
  b2gEval: B2gEvaluation;
  paymentRouting: PaymentRouting;
  paymentMethod:
    | 'stripe'
    | 'transferencia'
    | 'bizum'
    | 'institutional_n8n'
    | 'exploration'
    | null;
  paymentStatus: 'PENDING' | 'PAID' | 'PENDING_VERIFICATION';
  approved: boolean;
  approvedAt: string | null;
  lockedAt: string;
  linkedOrderId: string | null;
  linkedPriceLockHash: string | null;
  stripeSessionId: string | null;
  offlineReference: string | null;
  acousticWatts: number;
  institutionalEntityName: string | null;
  institutionalTaxId: string | null;
}

function jsonError(
  status: 400 | 401 | 403 | 404 | 409 | 503,
  errorCode: PresupuestoErrorCode,
  error: string,
  traceId: string,
  extra?: {
    alternatives?: string[];
    issues?: Array<{ path: string; message: string }>;
  }
): NextResponse {
  const candidate = {
    ok: false as const,
    errorCode,
    error,
    traceId,
    ...(extra?.alternatives && extra.alternatives.length > 0
      ? { alternatives: extra.alternatives }
      : {}),
    ...(extra?.issues && extra.issues.length > 0 ? { issues: extra.issues } : {}),
  };
  const validated = PresupuestoApiErrorSchema.safeParse(candidate);
  return NextResponse.json(validated.success ? validated.data : candidate, { status });
}

function actionSuccessResponse(candidate: unknown, traceId: string): NextResponse {
  const validated = QuoteActionResponseSchema.safeParse(candidate);
  if (!validated.success) {
    console.error('[QUOTES_LOCK_PATCH] Response contract mismatch:', traceId);
    return jsonError(
      503,
      'SERVICE_UNAVAILABLE',
      'Error validando la respuesta de la acción sobre el presupuesto.',
      traceId
    );
  }
  return NextResponse.json(validated.data, { status: 200 });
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

function isPrismaErrorCode(err: unknown, code: string): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { code?: unknown }).code === code;
}

function extractStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === 'string');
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

function parseQuoteMetaState(
  replyText: string | null,
  fallback: {
    location: string;
    eventDate: Date;
    baseCents: number;
    taxCents: number;
    totalCents: number;
    costCents: number;
    status: string;
    templateId: string | null;
    lostReason: string | null;
  }
): QuoteMetaState {
  if (replyText) {
    try {
      const parsed = JSON.parse(replyText) as Partial<QuoteMetaState>;
      if (parsed && typeof parsed === 'object' && parsed.pricing && parsed.b2gEval) {
        return {
          version: 1,
          idempotencyKey: parsed.idempotencyKey ?? fallback.templateId ?? 'quote-replay',
          traceId: parsed.traceId ?? fallback.lostReason ?? crypto.randomUUID(),
          occasion: parsed.occasion ?? 'boda',
          roleContext: parsed.roleContext ?? 'particular',
          optionMode: parsed.optionMode ?? 'pack_llave_en_mano',
          exploring: Boolean(parsed.exploring),
          eventDate: parsed.eventDate ?? fallback.eventDate.toISOString().slice(0, 10),
          endHour: typeof parsed.endHour === 'number' ? parsed.endHour : 22,
          province: parsed.province ?? fallback.location,
          pax: typeof parsed.pax === 'number' ? parsed.pax : 100,
          distanceKm: typeof parsed.distanceKm === 'number' ? parsed.distanceKm : 0,
          clientProvidesLodging: Boolean(parsed.clientProvidesLodging),
          isOutdoor: Boolean(parsed.isOutdoor),
          couponCode: parsed.couponCode ?? null,
          preselectedConfirmed:
            typeof parsed.preselectedConfirmed === 'boolean'
              ? parsed.preselectedConfirmed
              : true,
          preselectedSlug: parsed.preselectedSlug ?? null,
          b2g: parsed.b2g ?? null,
          pricing: parsed.pricing,
          b2gEval: parsed.b2gEval,
          paymentRouting: parsed.paymentRouting ?? {
            channel: 'stripe_direct',
            depositCents: fallback.costCents,
            stripeEndpoint: '/api/payments/create-session',
          },
          paymentMethod: parsed.paymentMethod ?? null,
          paymentStatus:
            parsed.paymentStatus ??
            (fallback.status === 'pagado_aprobado' ? 'PAID' : 'PENDING'),
          approved: Boolean(parsed.approved) || fallback.status === 'pagado_aprobado',
          approvedAt: parsed.approvedAt ?? null,
          lockedAt: parsed.lockedAt ?? new Date().toISOString(),
          linkedOrderId: parsed.linkedOrderId ?? null,
          linkedPriceLockHash: parsed.linkedPriceLockHash ?? null,
          stripeSessionId: parsed.stripeSessionId ?? null,
          offlineReference: parsed.offlineReference ?? null,
          acousticWatts: typeof parsed.acousticWatts === 'number' ? parsed.acousticWatts : 1200,
          institutionalEntityName: parsed.institutionalEntityName ?? null,
          institutionalTaxId: parsed.institutionalTaxId ?? null,
        };
      }
    } catch {
      // Fallback below
    }
  }

  const defaultPricing: QuotePricingSummary = {
    baseCents: Math.max(0, fallback.baseCents),
    travelCents: 0,
    lodgingCents: 0,
    discountCents: 0,
    vatCents: Math.max(0, fallback.taxCents),
    totalCents: Math.max(0, fallback.totalCents),
    depositCents: Math.max(0, fallback.costCents),
    packSavingsCents: 0,
  };

  return {
    version: 1,
    idempotencyKey: fallback.templateId ?? 'quote-fallback',
    traceId: fallback.lostReason ?? crypto.randomUUID(),
    occasion: 'boda',
    roleContext: 'particular',
    optionMode: 'pack_llave_en_mano',
    exploring: false,
    eventDate: fallback.eventDate.toISOString().slice(0, 10),
    endHour: 22,
    province: fallback.location,
    pax: 100,
    distanceKm: 0,
    clientProvidesLodging: false,
    isOutdoor: false,
    couponCode: null,
    preselectedConfirmed: true,
    preselectedSlug: null,
    b2g: null,
    pricing: defaultPricing,
    b2gEval: evaluateB2gLcsp('particular', defaultPricing.baseCents),
    paymentRouting: {
      channel: 'stripe_direct',
      depositCents: defaultPricing.depositCents,
      stripeEndpoint: '/api/payments/create-session',
    },
    paymentMethod: null,
    paymentStatus: fallback.status === 'pagado_aprobado' ? 'PAID' : 'PENDING',
    approved: fallback.status === 'pagado_aprobado',
    approvedAt: null,
    lockedAt: new Date().toISOString(),
    linkedOrderId: null,
    linkedPriceLockHash: null,
    stripeSessionId: null,
    offlineReference: null,
    acousticWatts: 1200,
    institutionalEntityName: null,
    institutionalTaxId: null,
  };
}

function normalizeQuoteStatus(raw: string): QuoteStatus {
  const parsed = QuoteStatusSchema.safeParse(raw);
  return parsed.success ? parsed.data : 'borrador';
}

function isIsolatedSmokeTest(session: Stripe.Checkout.Session, amountCents: number): boolean {
  const metadata = session.metadata ?? {};
  const declaresSmokeTest =
    metadata.mode === 'SMOKE_TEST' || metadata.tipo === 'SMOKE_TEST_LOCK';
  if (!declaresSmokeTest) return false;
  if (session.livemode) return false;
  return amountCents === SMOKE_TEST_AMOUNT_CENTS;
}

async function recordAuditEventNonBlocking(params: {
  trace: TraceContext;
  target: 'internal' | 'n8n' | 'stripe';
  action: string;
  actor: string;
  autonomyPct: number;
  humanInTheLoopState: 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  payload: Record<string, unknown>;
  blocked?: boolean;
}): Promise<void> {
  try {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const last = await prisma.auditEvent.findFirst({
        orderBy: { seq: 'desc' },
        select: { seq: true, eventHash: true },
      });
      const nextSeq = (last?.seq ?? 0) + 1;
      const previousHash = last?.eventHash ?? AUDIT_GENESIS_HASH;
      const evt = createAuditEvent({
        seq: nextSeq,
        target: params.target,
        action: params.action,
        autonomyPct: params.autonomyPct,
        payload: params.payload,
        trace: params.trace,
        previousHash,
        blocked: params.blocked,
      });

      try {
        await prisma.auditEvent.create({
          data: {
            seq: evt.seq,
            traceId: evt.traceId,
            spanId: evt.spanId,
            target: evt.target,
            action: evt.action,
            actor: params.actor,
            decision: evt.decision,
            autonomyPct: evt.autonomyPct,
            humanInTheLoopState: params.humanInTheLoopState,
            payloadSha256: evt.payloadSha256,
            previousHash: evt.previousHash,
            eventHash: evt.eventHash,
            source: 'live',
          },
        });
        return;
      } catch (err: unknown) {
        if (isPrismaErrorCode(err, 'P2002') && attempt < 3) {
          continue;
        }
        return;
      }
    }
  } catch (err: unknown) {
    console.warn(
      '[QUOTES_LOCK_AUDIT] Non-blocking audit skip:',
      err instanceof Error ? err.message : 'UNKNOWN'
    );
  }
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const traceId = crypto.randomUUID();
  const { searchParams } = new URL(req.url);
  const token = (searchParams.get('token') ?? '').trim();
  const resume = searchParams.get('resume');
  const shouldResume = resume === '1' || resume === 'true';

  if (!token && !shouldResume) {
    return jsonError(
      400,
      'OUT_OF_BOUNDS_QUOTE',
      'Debes indicar el parámetro token o resume=1.',
      traceId
    );
  }

  try {
    let proposal = null;

    if (token) {
      proposal = await prisma.proposal.findUnique({
        where: { token },
        include: { lines: { orderBy: { order: 'asc' } } },
      });
    } else if (shouldResume) {
      const identity = await getVerifiedIdentity(req);
      if (!identity) {
        return jsonError(
          401,
          'PAYMENT_REQUIRED',
          'Inicia sesión para recuperar tu último presupuesto guardado.',
          traceId
        );
      }

      const dbUser = await prisma.user.findUnique({
        where: { firebaseUid: identity.uid },
        select: {
          id: true,
          clientProfile: { select: { id: true } },
        },
      });

      if (dbUser?.clientProfile?.id) {
        proposal = await prisma.proposal.findFirst({
          where: { clientProfileId: dbUser.clientProfile.id },
          orderBy: { createdAt: 'desc' },
          include: { lines: { orderBy: { order: 'asc' } } },
        });
      }

      if (!proposal && dbUser?.id) {
        const recentTimeline = await prisma.proposalActivityTimeline.findFirst({
          where: {
            metaJson: { contains: dbUser.id },
            proposalId: { not: null },
          },
          orderBy: { timestamp: 'desc' },
          select: { proposalId: true },
        });
        if (recentTimeline?.proposalId) {
          proposal = await prisma.proposal.findUnique({
            where: { id: recentTimeline.proposalId },
            include: { lines: { orderBy: { order: 'asc' } } },
          });
        }
      }
    }

    if (!proposal) {
      return jsonError(
        404,
        'OUT_OF_BOUNDS_QUOTE',
        'No se encontró ningún presupuesto asociado a ese enlace o sesión.',
        traceId
      );
    }

    const meta = parseQuoteMetaState(proposal.replyText, {
      location: proposal.location,
      eventDate: proposal.eventDate,
      baseCents: proposal.baseCents,
      taxCents: proposal.taxCents,
      totalCents: proposal.totalCents,
      costCents: proposal.costCents,
      status: proposal.status,
      templateId: proposal.templateId,
      lostReason: proposal.lostReason,
    });

    const items: QuoteLineItemInput[] = proposal.lines
      .filter((line) => !line.isOptional && line.chapter !== 'logistics' && line.chapter !== 'lodging')
      .map((line) => ({
        id: line.catalogItemId ?? line.id,
        label: line.description,
        category: line.chapter,
        providerSlug: line.providerId ?? undefined,
        providerName: line.aiReason ?? undefined,
        totalCents: Math.max(0, Math.round(line.totalCents)),
        isEdwinAgudelo: line.providerId === 'edwin-agudelo',
      }));

    const status = normalizeQuoteStatus(proposal.status);
    const paymentApproved = status === 'pagado_aprobado';

    const candidateResponse = {
      ok: true as const,
      quoteToken: proposal.token,
      status,
      reservationExpiresAt: proposal.validUntil ? proposal.validUntil.toISOString() : null,
      input: {
        occasion: meta.occasion,
        roleContext: meta.roleContext,
        optionMode: meta.optionMode,
        exploring: meta.exploring,
        eventDate: meta.eventDate,
        endHour: meta.endHour,
        province: meta.province,
        pax: meta.pax,
        distanceKm: meta.distanceKm,
        clientProvidesLodging: meta.clientProvidesLodging,
        isOutdoor: meta.isOutdoor,
        couponCode: meta.couponCode,
        preselectedConfirmed: meta.preselectedConfirmed,
        preselectedSlug: meta.preselectedSlug,
        ...(meta.b2g ? { b2g: meta.b2g } : {}),
      },
      pricing: meta.pricing,
      items,
      b2g: meta.b2gEval,
      paymentRouting: meta.paymentRouting,
      paymentApproved,
      pdfUnlocked: paymentApproved,
      callUnlocked: paymentApproved,
      traceId,
    };

    const validated = GetQuoteResponseSchema.safeParse(candidateResponse);
    if (!validated.success) {
      console.error('[QUOTES_LOCK_GET] Response contract mismatch:', traceId);
      return jsonError(
        503,
        'SERVICE_UNAVAILABLE',
        'Error al proyectar el estado del presupuesto.',
        traceId
      );
    }

    return NextResponse.json(validated.data, { status: 200 });
  } catch (err: unknown) {
    console.error(
      '[QUOTES_LOCK_GET] Error:',
      traceId,
      err instanceof Error ? err.message : 'UNKNOWN'
    );
    return jsonError(
      503,
      'SERVICE_UNAVAILABLE',
      'No se pudo recuperar el presupuesto en este momento.',
      traceId
    );
  }
}

async function handleLegacyBespokePost(
  rawBody: unknown,
  traceId: string
): Promise<NextResponse> {
  const parsed = LegacyBespokeLockSchema.safeParse(rawBody);
  if (!parsed.success) {
    const isDateIssue = parsed.error.issues.some((i) => i.path.includes('eventDate'));
    return jsonError(
      400,
      isDateIssue ? 'INVALID_EVENT_DATE' : 'OUT_OF_BOUNDS_QUOTE',
      parsed.error.issues[0]?.message ?? 'Faltan parámetros requeridos: amount y eventDate.',
      traceId,
      {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'body',
          message: issue.message,
        })),
      }
    );
  }

  const { amount, eventDate, riderConfig, location, customerEmail, userId } = parsed.data;

  const dateRes = validateRealEventDate(eventDate, false);
  if (!dateRes.ok) {
    return jsonError(400, 'INVALID_EVENT_DATE', dateRes.reason, traceId, {
      issues: [{ path: 'eventDate', message: dateRes.reason }],
    });
  }

  if (amount > MAX_TOTAL_ESTIMADO_EUR) {
    return jsonError(
      400,
      'OUT_OF_BOUNDS_QUOTE',
      `El importe supera el máximo operativo (${MAX_TOTAL_ESTIMADO_EUR.toLocaleString('es-ES')} €).`,
      traceId
    );
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  const lockTimestamp = Date.now();
  const expiresAtMs = lockTimestamp + 72 * 60 * 60 * 1000;
  const expiresAtDate = new Date(expiresAtMs);

  const rawString = `${amount}:${dateRes.isoDate}:${riderConfig}:${location}:${nonce}:${lockTimestamp}`;
  const priceLockHash = `0x${crypto
    .createHash('sha256')
    .update(rawString)
    .digest('hex')
    .toUpperCase()
    .slice(0, 32)}`;

  let ledgerId: string | null = null;
  try {
    const ledgerEntry = await prisma.commissionLedger.create({
      data: {
        userId: userId ?? null,
        amount,
        currency: 'EUR',
        status: 'PENDING',
        reference: `LOCK-${priceLockHash.slice(2, 10)}`,
        sourceEvent: 'price_lock_72h',
        description: `Price-Lock 72h: ${riderConfig} | Ubc: ${location} | Hash: ${priceLockHash}`,
        notes: `ExpiresAt: ${expiresAtDate.toISOString()} | Payer: ${customerEmail}`,
      },
      select: { id: true },
    });
    ledgerId = ledgerEntry.id;
  } catch (dbErr: unknown) {
    if (isPrismaErrorCode(dbErr, 'P2002')) {
      return jsonError(409, 'SLOT_CONFLICT', 'Referencia de bloqueo duplicada.', traceId);
    }
    console.warn('[PRICE-LOCK] Registro diferido en DB:', traceId);
  }

  const legacyCandidate = {
    ok: true as const,
    success: true as const,
    traceId,
    priceLockHash,
    amount,
    eventDate: dateRes.isoDate,
    riderConfig,
    location,
    lockTimestamp,
    expiresAt: expiresAtDate.toISOString(),
    expiresAtMs,
    depositRequired: DEPOSITO_STRIPE_EUR,
    ledgerId,
  };

  const validatedLegacy = LegacyBespokeLockResponseSchema.safeParse(legacyCandidate);
  if (!validatedLegacy.success) {
    console.error('[PRICE-LOCK] Response contract mismatch:', traceId);
    return jsonError(
      503,
      'SERVICE_UNAVAILABLE',
      'Error validando la respuesta del congelador de tarifa.',
      traceId
    );
  }

  return NextResponse.json(validatedLegacy.data, { status: 200 });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const traceId = crypto.randomUUID();
  const trace = continueOrStartTrace(req);

  const rawBody: unknown = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return jsonError(400, 'OUT_OF_BOUNDS_QUOTE', 'Cuerpo JSON inválido.', traceId);
  }

  const recordBody = rawBody as Record<string, unknown>;
  const isLegacyBespoke =
    'amount' in recordBody &&
    !('idempotencyKey' in recordBody) &&
    !('items' in recordBody) &&
    !('totalBudgetCents' in recordBody);

  if (isLegacyBespoke) {
    return handleLegacyBespokePost(rawBody, traceId);
  }

  const parsed = CreateQuoteRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const isDateIssue = parsed.error.issues.some((i) => i.path.includes('eventDate'));
    return jsonError(
      400,
      isDateIssue ? 'INVALID_EVENT_DATE' : 'OUT_OF_BOUNDS_QUOTE',
      parsed.error.issues[0]?.message ?? 'Parámetros de presupuesto inválidos.',
      traceId,
      {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'body',
          message: issue.message,
        })),
      }
    );
  }

  const input = parsed.data;
  const dateCheck = validateRealEventDate(input.eventDate, input.exploring);
  if (!dateCheck.ok) {
    return jsonError(400, 'INVALID_EVENT_DATE', dateCheck.reason, traceId, {
      issues: [{ path: 'eventDate', message: dateCheck.reason }],
    });
  }

  const normalizedEventDate = dateCheck.isoDate;

  let discountCents = 0;
  let normalizedCouponCode: string | null = null;
  if (input.couponCode && input.couponCode.trim().length > 0) {
    const afiliados = listActiveAffiliateCoupons();
    const couponRes = validarCuponAfiliado(input.couponCode, afiliados);
    if (!couponRes.valido) {
      return jsonError(
        400,
        'INVALID_COUPON',
        'El código de cupón o afiliado no es válido o no está activo.',
        traceId,
        [{ path: 'couponCode', message: 'Cupón inválido o inactivo.' }].reduce<
          { issues: Array<{ path: string; message: string }> }
        >(
          (acc, cur) => {
            acc.issues.push(cur);
            return acc;
          },
          { issues: [] }
        )
      );
    }
    discountCents = Math.round(couponRes.descuentoEur * 100);
    normalizedCouponCode = couponRes.codigoNormalizado;
  }

  const comparison = computeOptionComparison({
    items: input.items,
    optionMode: input.optionMode,
    distanceKm: input.distanceKm,
    endHour: input.endHour,
    clientProvidesLodging: input.clientProvidesLodging,
    discountCents,
  });

  if (!comparison.ok) {
    return jsonError(400, comparison.errorCode, comparison.reason, traceId);
  }

  const effectiveTotalForBounds = Math.max(
    comparison.pricing.totalCents,
    input.totalBudgetCents
  );
  const routingTotalCents =
    effectiveTotalForBounds > MAX_QUOTE_TOTAL_CENTS
      ? effectiveTotalForBounds
      : comparison.pricing.totalCents;

  const routingResult = resolvePaymentRouting({
    roleContext: input.roleContext,
    exploring: input.exploring,
    baseCents: comparison.pricing.baseCents,
    totalCents: routingTotalCents,
    hasEdwinAgudelo: comparison.hasEdwinAgudelo,
    depositCents: comparison.pricing.depositCents,
    institutionalVerificationRequested: input.institutionalVerificationRequested,
    institutionalEntityName: input.institutionalEntityName,
    institutionalTaxId: input.institutionalTaxId,
  });

  if (!routingResult.ok) {
    return jsonError(400, routingResult.errorCode, routingResult.reason, traceId);
  }

  const b2gEval = evaluateB2gLcsp(input.roleContext, comparison.pricing.baseCents);
  const acoustic = computeAcousticGuidance(input.pax, input.isOutdoor);

  let resolvedUserId: string | null = null;
  let resolvedClientProfileId: string | null = null;
  try {
    const identity = await getVerifiedIdentity(req);
    if (identity) {
      const dbUser = await prisma.user.findUnique({
        where: { firebaseUid: identity.uid },
        select: {
          id: true,
          clientProfile: { select: { id: true } },
        },
      });
      resolvedUserId = dbUser?.id ?? null;
      resolvedClientProfileId = dbUser?.clientProfile?.id ?? null;
    }
  } catch {
    // Optional auth lookup never blocks public quote creation
  }

  const initialStatus: QuoteStatus =
    routingResult.routing.channel === 'institutional_n8n_2step'
      ? 'pendiente_verificacion_n8n'
      : input.exploring
        ? 'borrador'
        : 'reservado_2h';

  const now = new Date();
  const validUntil = new Date(now.getTime() + RESERVATION_WINDOW_MINUTES * 60 * 1000);
  const eventDateStart = new Date(`${normalizedEventDate}T00:00:00.000Z`);
  const eventDateEnd = new Date(`${normalizedEventDate}T23:59:59.999Z`);

  const scopeSlugSet = new Set<string>();
  for (const item of input.items) {
    if (item.providerSlug && item.providerSlug.trim().length > 0) {
      scopeSlugSet.add(item.providerSlug.trim().toLowerCase());
    }
    if (item.isEdwinAgudelo) {
      scopeSlugSet.add('edwin-agudelo');
    }
  }
  if (input.preselectedSlug && input.preselectedSlug.trim().length > 0) {
    scopeSlugSet.add(input.preselectedSlug.trim().toLowerCase());
  }
  const scopeSlugs = Array.from(scopeSlugSet);
  const sagaProviderScope =
    scopeSlugs.length > 0 ? scopeSlugs : [`province:${input.province.trim().toLowerCase()}`];

  const metaState: QuoteMetaState = {
    version: 1,
    idempotencyKey: input.idempotencyKey,
    traceId,
    occasion: input.occasion,
    roleContext: input.roleContext,
    optionMode: input.optionMode,
    exploring: input.exploring,
    eventDate: normalizedEventDate,
    endHour: input.endHour,
    province: input.province,
    pax: input.pax,
    distanceKm: input.distanceKm,
    clientProvidesLodging: input.clientProvidesLodging,
    isOutdoor: input.isOutdoor,
    couponCode: normalizedCouponCode,
    preselectedConfirmed: input.preselectedConfirmed,
    preselectedSlug: input.preselectedSlug ?? null,
    b2g: input.b2g ?? null,
    pricing: comparison.pricing,
    b2gEval,
    paymentRouting: routingResult.routing,
    paymentMethod:
      routingResult.routing.channel === 'institutional_n8n_2step'
        ? 'institutional_n8n'
        : input.exploring
          ? 'exploration'
          : 'stripe',
    paymentStatus:
      routingResult.routing.channel === 'institutional_n8n_2step'
        ? 'PENDING_VERIFICATION'
        : 'PENDING',
    approved: false,
    approvedAt: null,
    lockedAt: now.toISOString(),
    linkedOrderId: null,
    linkedPriceLockHash: null,
    stripeSessionId: null,
    offlineReference: null,
    acousticWatts: acoustic.recommendedWatts,
    institutionalEntityName: input.institutionalEntityName ?? null,
    institutionalTaxId: input.institutionalTaxId ?? null,
  };

  type TxOutcome =
    | {
        kind: 'REPLAY';
        quoteId: string;
        quoteToken: string;
        status: QuoteStatus;
        expiresAtIso: string;
        pricing: QuotePricingSummary;
        b2gEval: B2gEvaluation;
        paymentRouting: PaymentRouting;
      }
    | {
        kind: 'CREATED';
        quoteId: string;
        quoteToken: string;
        status: QuoteStatus;
        expiresAtIso: string;
      }
    | {
        kind: 'CONFLICT';
        alternatives: string[];
      };

  const mapExistingReplay = async (
    tx: Prisma.TransactionClient | typeof prisma,
    idempotencyKey: string
  ): Promise<TxOutcome | null> => {
    const existingSaga = await tx.sagaTransaction.findUnique({
      where: { correlationId: idempotencyKey },
      select: { id: true, timeoutAt: true, stepPayloads: true },
    });
    if (!existingSaga) return null;

    const payloads =
      existingSaga.stepPayloads && typeof existingSaga.stepPayloads === 'object'
        ? (existingSaga.stepPayloads as Record<string, unknown>)
        : {};
    const tokenFromSaga =
      typeof payloads.quoteToken === 'string' ? payloads.quoteToken : null;

    const existingProposal = tokenFromSaga
      ? await tx.proposal.findUnique({ where: { token: tokenFromSaga } })
      : await tx.proposal.findFirst({ where: { templateId: idempotencyKey } });

    if (!existingProposal) return null;

    const existingMeta = parseQuoteMetaState(existingProposal.replyText, {
      location: existingProposal.location,
      eventDate: existingProposal.eventDate,
      baseCents: existingProposal.baseCents,
      taxCents: existingProposal.taxCents,
      totalCents: existingProposal.totalCents,
      costCents: existingProposal.costCents,
      status: existingProposal.status,
      templateId: existingProposal.templateId,
      lostReason: existingProposal.lostReason,
    });

    return {
      kind: 'REPLAY',
      quoteId: existingProposal.id,
      quoteToken: existingProposal.token,
      status: normalizeQuoteStatus(existingProposal.status),
      expiresAtIso: (existingProposal.validUntil ?? existingSaga.timeoutAt).toISOString(),
      pricing: existingMeta.pricing,
      b2gEval: existingMeta.b2gEval,
      paymentRouting: existingMeta.paymentRouting,
    };
  };

  let outcome: TxOutcome;

  try {
    const maxAttempts = 3;
    let attempt = 0;
    let resolved: TxOutcome | null = null;

    while (attempt < maxAttempts && !resolved) {
      attempt += 1;
      try {
        resolved = await prisma.$transaction(
          async (tx): Promise<TxOutcome> => {
            const replay = await mapExistingReplay(tx, input.idempotencyKey);
            if (replay) return replay;

            if (!input.exploring) {
              if (scopeSlugs.length > 0) {
                const blockIds = [...scopeSlugs];
                if (scopeSlugs.includes('edwin-agudelo')) {
                  const edwinArtist = await tx.artistProfile.findUnique({
                    where: { slug: 'edwin-agudelo' },
                    select: { id: true },
                  });
                  if (edwinArtist) blockIds.push(edwinArtist.id);
                }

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
                    alternatives: buildAlternatives(normalizedEventDate, input.province),
                  };
                }
              }

              const activeProductions = await tx.productionEvent.findMany({
                where: {
                  eventDate: { gte: eventDateStart, lte: eventDateEnd },
                  status: { notIn: ['CANCELLED', 'DRAFT', 'EXPIRED'] },
                },
                select: { id: true, location: true, metadata: true },
              });

              const hasProdConflict = activeProductions.some((prod) => {
                const meta =
                  prod.metadata && typeof prod.metadata === 'object'
                    ? (prod.metadata as Record<string, unknown>)
                    : null;
                if (!meta) return false;
                const entitySlug =
                  typeof meta.entitySlug === 'string' ? meta.entitySlug.trim().toLowerCase() : '';
                const artistProfileId =
                  typeof meta.artistProfileId === 'string'
                    ? meta.artistProfileId.trim().toLowerCase()
                    : '';
                const providerSlugs = extractStringArray(meta.providerSlugs).map((s) =>
                  s.trim().toLowerCase()
                );

                if (scopeSlugs.length > 0) {
                  return scopeSlugs.some(
                    (s) => s === entitySlug || s === artistProfileId || providerSlugs.includes(s)
                  );
                }
                return (
                  prod.location?.trim().toLowerCase() === input.province.trim().toLowerCase()
                );
              });

              if (hasProdConflict) {
                return {
                  kind: 'CONFLICT',
                  alternatives: buildAlternatives(normalizedEventDate, input.province),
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
                if (payloads.eventDate !== normalizedEventDate) return false;
                if (payloads.exploring === true) return false;
                const sagaProviders = saga.providerIds.map((p) => p.trim().toLowerCase());
                return sagaProviderScope.some((slug) => sagaProviders.includes(slug));
              });

              if (hasSagaConflict) {
                return {
                  kind: 'CONFLICT',
                  alternatives: buildAlternatives(normalizedEventDate, input.province),
                };
              }

              const activeProposals = await tx.proposal.findMany({
                where: {
                  eventDate: {
                    gte: eventDateStart,
                    lte: eventDateEnd,
                    lt: SENTINEL_CUTOFF_DATE,
                  },
                  templateId: { not: input.idempotencyKey },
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
                  location: true,
                  replyText: true,
                  lines: { select: { providerId: true } },
                },
              });

              const hasProposalConflict = activeProposals.some((prop) => {
                if (isExploringReplyText(prop.replyText)) return false;
                if (scopeSlugs.length > 0) {
                  return prop.lines.some(
                    (line) =>
                      typeof line.providerId === 'string' &&
                      scopeSlugs.includes(line.providerId.trim().toLowerCase())
                  );
                }
                return (
                  prop.location.trim().toLowerCase() === input.province.trim().toLowerCase()
                );
              });

              if (hasProposalConflict) {
                return {
                  kind: 'CONFLICT',
                  alternatives: buildAlternatives(normalizedEventDate, input.province),
                };
              }
            }

            const quoteToken = `earq_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
            const quoteNumber = `EAR-${now.getUTCFullYear()}-${crypto
              .randomUUID()
              .replace(/-/g, '')
              .slice(0, 8)
              .toUpperCase()}`;
            const priceLockHash = crypto
              .createHash('sha256')
              .update(
                `${input.idempotencyKey}:${quoteToken}:${comparison.pricing.totalCents}:${normalizedEventDate}`
              )
              .digest('hex');

            const lineCreates = input.items.map((item, idx) => ({
              catalogItemId: item.id,
              providerId:
                item.providerSlug ?? (item.isEdwinAgudelo ? 'edwin-agudelo' : null),
              chapter: item.category,
              description: item.label,
              unit: 'servicio',
              quantity: 1,
              priceCents: Math.max(0, Math.round(item.totalCents)),
              totalCents: Math.max(0, Math.round(item.totalCents)),
              isOptional: false,
              isSelected: true,
              order: idx,
              aiReason: item.providerName ?? null,
            }));

            if (comparison.pricing.travelCents > 0) {
              lineCreates.push({
                catalogItemId: 'logistics-travel',
                providerId: null,
                chapter: 'logistics',
                description: comparison.travelAndLodging.travelLabel,
                unit: 'km',
                quantity: comparison.travelAndLodging.billableKm,
                priceCents: comparison.pricing.travelCents,
                totalCents: comparison.pricing.travelCents,
                isOptional: true,
                isSelected: true,
                order: lineCreates.length,
                aiReason: `${comparison.travelAndLodging.safeKm} km`,
              });
            }

            if (comparison.pricing.lodgingCents > 0) {
              lineCreates.push({
                catalogItemId: 'logistics-lodging',
                providerId: null,
                chapter: 'lodging',
                description: comparison.travelAndLodging.lodgingLabel ?? 'Dietas y alojamiento equipo',
                unit: 'noche',
                quantity: 1,
                priceCents: comparison.pricing.lodgingCents,
                totalCents: comparison.pricing.lodgingCents,
                isOptional: true,
                isSelected: true,
                order: lineCreates.length,
                aiReason: 'Pernocta equipo',
              });
            }

            const discountPct =
              comparison.pricing.baseCents + comparison.pricing.discountCents > 0
                ? Math.round(
                    (comparison.pricing.discountCents /
                      (comparison.pricing.baseCents + comparison.pricing.discountCents)) *
                      10000
                  ) / 100
                : 0;

            const createdProposal = await tx.proposal.create({
              data: {
                number: quoteNumber,
                token: quoteToken,
                ...(resolvedClientProfileId ? { clientProfileId: resolvedClientProfileId } : {}),
                location: input.province,
                title: `Presupuesto ${input.occasion} · ${input.province}`,
                status: initialStatus,
                taxPct: Math.round(VAT_RATE * 100),
                discountPct,
                baseCents: comparison.pricing.baseCents,
                taxCents: comparison.pricing.vatCents,
                totalCents: comparison.pricing.totalCents,
                costCents: comparison.pricing.depositCents,
                validDays: 1,
                validUntil,
                eventDate: eventDateStart,
                templateId: input.idempotencyKey,
                lostReason: traceId,
                replyText: JSON.stringify(metaState),
                lines: {
                  create: lineCreates,
                },
                timeline: {
                  create: {
                    type: input.exploring ? 'QUOTE_CREATED' : 'RESERVATION_2H_OPENED',
                    metaJson: JSON.stringify({
                      idempotencyKey: input.idempotencyKey,
                      traceId,
                      status: initialStatus,
                      ...(resolvedUserId ? { userId: resolvedUserId } : {}),
                    }),
                  },
                },
              },
              select: { id: true, token: true },
            });

            await tx.sagaTransaction.create({
              data: {
                correlationId: input.idempotencyKey,
                state: input.exploring ? 'STARTED' : 'PREPARED',
                providerIds: sagaProviderScope,
                steps: [
                  {
                    step: 'QUOTE_LOCKED',
                    at: now.toISOString(),
                    status: initialStatus,
                  },
                ],
                stepPayloads: {
                  quoteToken: createdProposal.token,
                  eventDate: normalizedEventDate,
                  province: input.province,
                  roleContext: input.roleContext,
                  exploring: input.exploring,
                },
                amountCents: comparison.pricing.depositCents,
                currency: 'EUR',
                priceLockHash,
                timeoutAt: validUntil,
              },
            });

            if (!input.exploring) {
              await tx.productionEvent.create({
                data: {
                  title: `Reserva 2h · ${input.occasion} (${input.province})`,
                  eventDate: eventDateStart,
                  eventType: input.roleContext.toUpperCase(),
                  status: 'PENDING_DEPOSIT',
                  totalBudget: comparison.pricing.totalCents / 100,
                  location: input.province,
                  guestCount: input.pax,
                  metadata: {
                    quoteToken: createdProposal.token,
                    idempotencyKey: input.idempotencyKey,
                    entitySlug: scopeSlugs[0] ?? null,
                    providerSlugs: scopeSlugs,
                    lockExpiresAt: validUntil.toISOString(),
                    traceId,
                  },
                },
              });
            }

            return {
              kind: 'CREATED',
              quoteId: createdProposal.id,
              quoteToken: createdProposal.token,
              status: initialStatus,
              expiresAtIso: validUntil.toISOString(),
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        );
      } catch (txErr: unknown) {
        if (isPrismaErrorCode(txErr, 'P2002')) {
          const replay = await mapExistingReplay(prisma, input.idempotencyKey);
          if (replay) {
            resolved = replay;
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
      return jsonError(
        503,
        'SERVICE_UNAVAILABLE',
        'No se pudo registrar el presupuesto en transacción atómica.',
        traceId
      );
    }

    outcome = resolved;
  } catch (err: unknown) {
    console.error(
      '[QUOTES_LOCK_POST] Error:',
      traceId,
      err instanceof Error ? err.message : 'UNKNOWN'
    );
    return jsonError(
      503,
      'SERVICE_UNAVAILABLE',
      'Error temporal al guardar el presupuesto. Intenta de nuevo en unos instantes.',
      traceId
    );
  }

  if (outcome.kind === 'CONFLICT') {
    return jsonError(
      409,
      'SLOT_CONFLICT',
      'Ya existe una reserva o bloqueo activo para la misma fecha y servicio seleccionado.',
      traceId,
      { alternatives: outcome.alternatives }
    );
  }

  const isReplay = outcome.kind === 'REPLAY';
  const activePricing = outcome.kind === 'REPLAY' ? outcome.pricing : comparison.pricing;
  const activeB2g = outcome.kind === 'REPLAY' ? outcome.b2gEval : b2gEval;
  const activeRouting =
    outcome.kind === 'REPLAY' ? outcome.paymentRouting : routingResult.routing;

  let n8nVerifactuDispatched = false;
  if (!isReplay && activePricing.totalCents > VERIFACTU_MIN_TOTAL_CENTS) {
    const n8nPayloadCandidate = {
      event: 'quote.verifactu_registered' as const,
      idempotencyKey: input.idempotencyKey,
      traceId,
      quoteToken: outcome.quoteToken,
      roleContext: input.roleContext,
      occasion: input.occasion,
      province: input.province,
      eventDate: normalizedEventDate,
      baseCents: activePricing.baseCents,
      vatCents: activePricing.vatCents,
      totalCents: activePricing.totalCents,
      depositCents: activePricing.depositCents,
      verifactuEligible: true as const,
      centralitaControl: CENTRALITA_EAR_OS,
    };

    const validN8n = VerifactuN8nPayloadSchema.safeParse(n8nPayloadCandidate);
    if (validN8n.success) {
      fireAndForgetN8n('b2b-quote', validN8n.data);
      n8nVerifactuDispatched = true;
    }
  }

  if (!isReplay && activeRouting.channel === 'institutional_n8n_2step') {
    fireAndForgetN8n('autonomous-escalation', {
      event: 'quote.institutional_2step_verification',
      idempotencyKey: input.idempotencyKey,
      traceId,
      quoteToken: outcome.quoteToken,
      province: input.province,
      eventDate: normalizedEventDate,
      totalCents: activePricing.totalCents,
      institutionalEntityName: input.institutionalEntityName ?? null,
      institutionalTaxId: input.institutionalTaxId ?? null,
      centralitaControl: CENTRALITA_EAR_OS,
    });
  }

  if (!isReplay) {
    void recordAuditEventNonBlocking({
      trace,
      target: 'internal',
      action: 'quote.lock',
      actor: resolvedUserId ? `user:${resolvedUserId}` : 'system',
      autonomyPct: activeRouting.channel === 'institutional_n8n_2step' ? 25 : 60,
      humanInTheLoopState:
        activeRouting.channel === 'institutional_n8n_2step' ? 'PENDING' : 'NOT_REQUIRED',
      payload: {
        idempotencyKey: input.idempotencyKey,
        traceId,
        quoteToken: outcome.quoteToken,
        province: input.province,
        totalCents: activePricing.totalCents,
        status: outcome.status,
      },
    });
  }

  const responseCandidate = {
    ok: true as const,
    idempotentReplay: isReplay,
    traceId,
    idempotencyKey: input.idempotencyKey,
    quoteId: outcome.quoteId,
    quoteToken: outcome.quoteToken,
    shareUrl: `/presupuesto?quote=${outcome.quoteToken}`,
    status: outcome.status,
    reservationWindow: {
      durationMinutes: RESERVATION_WINDOW_MINUTES,
      expiresAtIso: outcome.expiresAtIso,
    },
    pricing: activePricing,
    b2g: activeB2g,
    paymentRouting: activeRouting,
    n8nVerifactuDispatched,
  };

  const validated = CreateQuoteResponseSchema.safeParse(responseCandidate);
  if (!validated.success) {
    console.error('[QUOTES_LOCK_POST] Response contract mismatch:', traceId);
    return jsonError(
      503,
      'SERVICE_UNAVAILABLE',
      'Error validando la respuesta de bloqueo del presupuesto.',
      traceId
    );
  }

  return NextResponse.json(validated.data, { status: 200 });
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const traceId = crypto.randomUUID();
  const trace = continueOrStartTrace(req);

  const rawBody: unknown = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return jsonError(400, 'OUT_OF_BOUNDS_QUOTE', 'Cuerpo JSON inválido.', traceId);
  }

  const parsed = QuoteActionRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonError(
      400,
      'OUT_OF_BOUNDS_QUOTE',
      parsed.error.issues[0]?.message ?? 'Acción de presupuesto inválida.',
      traceId,
      {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'body',
          message: issue.message,
        })),
      }
    );
  }

  const data = parsed.data;
  const now = new Date();

  try {
    if (data.action === 'REQUEST_PRODUCER_CALL') {
      if (!data.quoteToken) {
        return jsonError(
          401,
          'PAYMENT_REQUIRED',
          'Debes abonar y confirmar la reserva antes de solicitar la llamada de un productor.',
          traceId
        );
      }

      const proposal = await prisma.proposal.findUnique({
        where: { token: data.quoteToken },
      });

      if (!proposal) {
        return jsonError(
          401,
          'PAYMENT_REQUIRED',
          'Reserva no encontrada. Completa primero el pago de la señal.',
          traceId
        );
      }

      if (proposal.status !== 'pagado_aprobado') {
        return jsonError(
          403,
          'PAYMENT_REQUIRED',
          'La solicitud de llamada con productor se desbloquea únicamente tras el pago y aprobación de la reserva.',
          traceId
        );
      }

      const meta = parseQuoteMetaState(proposal.replyText, {
        location: proposal.location,
        eventDate: proposal.eventDate,
        baseCents: proposal.baseCents,
        taxCents: proposal.taxCents,
        totalCents: proposal.totalCents,
        costCents: proposal.costCents,
        status: proposal.status,
        templateId: proposal.templateId,
        lostReason: proposal.lostReason,
      });

      await prisma.proposalActivityTimeline.create({
        data: {
          proposalId: proposal.id,
          type: 'CALL_REQUESTED',
          metaJson: JSON.stringify({
            traceId,
            quoteToken: proposal.token,
            preferredSlot: data.preferredSlot ?? null,
          }),
        },
      });

      fireAndForgetN8n('call-center-intake', {
        event: 'quote.producer_call_requested',
        traceId,
        quoteToken: proposal.token,
        province: proposal.location,
        preferredSlot: data.preferredSlot ?? null,
        centralitaControl: CENTRALITA_EAR_OS,
      });

      void recordAuditEventNonBlocking({
        trace,
        target: 'n8n',
        action: 'quote.call_requested',
        actor: 'system',
        autonomyPct: 60,
        humanInTheLoopState: 'NOT_REQUIRED',
        payload: {
          traceId,
          quoteToken: proposal.token,
          preferredSlot: data.preferredSlot ?? null,
        },
      });

      return actionSuccessResponse(
        {
          ok: true,
          action: 'REQUEST_PRODUCER_CALL',
          quoteToken: proposal.token,
          status: 'pagado_aprobado',
          paymentApproved: true,
          pdfUnlocked: true,
          callUnlocked: true,
          message: `Solicitud de llamada registrada. Centralita ${CENTRALITA_EAR_OS} coordinará la llamada dentro del presupuesto cerrado.`,
          traceId,
          pricing: meta.pricing,
        },
        traceId
      );
    }

    if (data.action === 'LINK_CHECKOUT_INTENT') {
      const proposal = await prisma.proposal.findUnique({
        where: { token: data.quoteToken },
      });
      if (!proposal) {
        return jsonError(
          401,
          'PAYMENT_REQUIRED',
          'No se encontró el presupuesto indicado.',
          traceId
        );
      }

      if (proposal.status === 'pagado_aprobado') {
        return jsonError(
          400,
          'OUT_OF_BOUNDS_QUOTE',
          'La reserva ya está pagada y aprobada; no admite modificaciones ni rebajas.',
          traceId
        );
      }

      const otherLinkedProposals = await prisma.proposal.findMany({
        where: {
          id: { not: proposal.id },
          replyText: { contains: data.linkedOrderId },
        },
        select: { id: true, replyText: true },
      });

      const alreadyLinkedElsewhere = otherLinkedProposals.some((other) => {
        if (!other.replyText) return false;
        try {
          const parsedOther = JSON.parse(other.replyText) as Partial<QuoteMetaState>;
          return (
            parsedOther.linkedOrderId === data.linkedOrderId ||
            parsedOther.stripeSessionId === data.linkedOrderId
          );
        } catch {
          return false;
        }
      });

      if (alreadyLinkedElsewhere) {
        return jsonError(
          409,
          'SLOT_CONFLICT',
          'Este identificador de checkout ya está vinculado a otro presupuesto.',
          traceId
        );
      }

      const meta = parseQuoteMetaState(proposal.replyText, {
        location: proposal.location,
        eventDate: proposal.eventDate,
        baseCents: proposal.baseCents,
        taxCents: proposal.taxCents,
        totalCents: proposal.totalCents,
        costCents: proposal.costCents,
        status: proposal.status,
        templateId: proposal.templateId,
        lostReason: proposal.lostReason,
      });

      const updatedMeta: QuoteMetaState = {
        ...meta,
        linkedOrderId: data.linkedOrderId,
        linkedPriceLockHash: data.linkedPriceLockHash,
      };

      await prisma.proposal.update({
        where: { id: proposal.id },
        data: {
          replyText: JSON.stringify(updatedMeta),
          timeline: {
            create: {
              type: 'CHECKOUT_INTENT_LINKED',
              metaJson: JSON.stringify({
                traceId,
                linkedOrderId: data.linkedOrderId,
                linkedPriceLockHash: data.linkedPriceLockHash,
              }),
            },
          },
        },
      });

      const status = normalizeQuoteStatus(proposal.status);
      return actionSuccessResponse(
        {
          ok: true,
          action: 'LINK_CHECKOUT_INTENT',
          quoteToken: proposal.token,
          status,
          paymentApproved: false,
          pdfUnlocked: false,
          callUnlocked: false,
          message: 'Intención de pago vinculada al presupuesto.',
          traceId,
          pricing: updatedMeta.pricing,
        },
        traceId
      );
    }

    if (data.action === 'CONFIRM_PAYMENT') {
      let session: Stripe.Checkout.Session;
      try {
        session = await getStripe().checkout.sessions.retrieve(data.stripeSessionId);
      } catch {
        return jsonError(
          403,
          'PAYMENT_REQUIRED',
          'No se pudo verificar la sesión de pago en Stripe.',
          traceId
        );
      }

      const paidCents = session.amount_total ?? 0;
      if (session.payment_status !== 'paid' || isIsolatedSmokeTest(session, paidCents)) {
        return jsonError(
          403,
          'PAYMENT_REQUIRED',
          'El pago no figura como liquidado en la pasarela.',
          traceId
        );
      }

      const md = session.metadata ?? {};
      const candidateToken =
        data.quoteToken || md.quoteToken || md.intentSlug || md.orderId || '';

      let proposal = candidateToken
        ? await prisma.proposal.findUnique({ where: { token: candidateToken } })
        : null;

      if (!proposal && md.orderId) {
        proposal = await prisma.proposal.findFirst({
          where: { replyText: { contains: md.orderId } },
          orderBy: { createdAt: 'desc' },
        });
      }

      if (!proposal) {
        return jsonError(
          401,
          'PAYMENT_REQUIRED',
          'No se encontró un presupuesto vinculado a esta sesión de pago.',
          traceId
        );
      }

      const otherClaimants = await prisma.proposal.findMany({
        where: {
          id: { not: proposal.id },
          replyText: { contains: session.id },
        },
        select: { id: true, status: true, replyText: true },
      });

      const claimedByAnotherProposal = otherClaimants.some((other) => {
        if (!other.replyText) return false;
        try {
          const parsedOther = JSON.parse(other.replyText) as Partial<QuoteMetaState>;
          return (
            parsedOther.stripeSessionId === session.id ||
            (other.status === 'pagado_aprobado' && other.replyText.includes(session.id))
          );
        } catch {
          return false;
        }
      });

      if (claimedByAnotherProposal) {
        return jsonError(
          403,
          'PAYMENT_REQUIRED',
          'Esta sesión de pago ya fue utilizada en otro presupuesto.',
          traceId
        );
      }

      const meta = parseQuoteMetaState(proposal.replyText, {
        location: proposal.location,
        eventDate: proposal.eventDate,
        baseCents: proposal.baseCents,
        taxCents: proposal.taxCents,
        totalCents: proposal.totalCents,
        costCents: proposal.costCents,
        status: proposal.status,
        templateId: proposal.templateId,
        lostReason: proposal.lostReason,
      });

      const matchesBinding =
        md.quoteToken === proposal.token ||
        md.intentSlug === proposal.token ||
        md.orderId === proposal.token ||
        (meta.linkedOrderId !== null && md.orderId === meta.linkedOrderId) ||
        (meta.linkedPriceLockHash !== null &&
          (md.priceLockHash === meta.linkedPriceLockHash ||
            md.quoteHash === meta.linkedPriceLockHash));

      if (!matchesBinding) {
        return jsonError(
          403,
          'PAYMENT_REQUIRED',
          'La sesión de pago no coincide criptográficamente con este presupuesto.',
          traceId
        );
      }

      const expectedDepositCents =
        meta.pricing.depositCents > 0 ? meta.pricing.depositCents : proposal.costCents;
      if (paidCents < expectedDepositCents) {
        return jsonError(
          403,
          'PAYMENT_REQUIRED',
          'El importe abonado es inferior a la señal requerida para este presupuesto.',
          traceId
        );
      }

      const alreadyApproved = proposal.status === 'pagado_aprobado';
      const updatedMeta: QuoteMetaState = {
        ...meta,
        paymentMethod: 'stripe',
        paymentStatus: 'PAID',
        approved: true,
        approvedAt: meta.approvedAt ?? now.toISOString(),
        stripeSessionId: session.id,
      };

      if (!alreadyApproved) {
        await prisma.$transaction(async (tx) => {
          await tx.proposal.update({
            where: { id: proposal.id },
            data: {
              status: 'pagado_aprobado',
              closedAt: now,
              validUntil: CONFIRMED_LOCK_HORIZON,
              replyText: JSON.stringify(updatedMeta),
              timeline: {
                create: {
                  type: 'PAYMENT_APPROVED',
                  metaJson: JSON.stringify({
                    traceId,
                    stripeSessionId: session.id,
                    paidCents,
                  }),
                },
              },
            },
          });

          if (proposal.templateId) {
            await tx.sagaTransaction.updateMany({
              where: { correlationId: proposal.templateId },
              data: {
                state: 'COMMITTED',
                timeoutAt: CONFIRMED_LOCK_HORIZON,
              },
            });
          }

          await tx.productionEvent.updateMany({
            where: {
              metadata: {
                path: ['quoteToken'],
                equals: proposal.token,
              },
            },
            data: { status: 'PAID_CONFIRMED' },
          });
        });

        void recordAuditEventNonBlocking({
          trace,
          target: 'stripe',
          action: 'quote.payment_confirmed',
          actor: 'system',
          autonomyPct: 60,
          humanInTheLoopState: 'NOT_REQUIRED',
          payload: {
            traceId,
            quoteToken: proposal.token,
            paidCents,
          },
        });
      }

      return actionSuccessResponse(
        {
          ok: true,
          action: 'CONFIRM_PAYMENT',
          quoteToken: proposal.token,
          status: 'pagado_aprobado',
          paymentApproved: true,
          pdfUnlocked: true,
          callUnlocked: true,
          message:
            'Pago verificado y reserva aprobada. Desglose cerrado y dossier oficial desbloqueados.',
          traceId,
          pricing: updatedMeta.pricing,
        },
        traceId
      );
    }

    if (data.action === 'APPROVE_OFFLINE_PAYMENT') {
      const auth = await requireAdmin(req);
      if (!auth.ok) return auth.response;

      const proposal = await prisma.proposal.findUnique({
        where: { token: data.quoteToken },
      });

      if (!proposal) {
        return jsonError(
          404,
          'OUT_OF_BOUNDS_QUOTE',
          'No se encontró el presupuesto indicado.',
          traceId
        );
      }

      const meta = parseQuoteMetaState(proposal.replyText, {
        location: proposal.location,
        eventDate: proposal.eventDate,
        baseCents: proposal.baseCents,
        taxCents: proposal.taxCents,
        totalCents: proposal.totalCents,
        costCents: proposal.costCents,
        status: proposal.status,
        templateId: proposal.templateId,
        lostReason: proposal.lostReason,
      });

      const updatedMeta: QuoteMetaState = {
        ...meta,
        paymentStatus: 'PAID',
        approved: true,
        approvedAt: meta.approvedAt ?? now.toISOString(),
        offlineReference: data.reference,
      };

      await prisma.$transaction(async (tx) => {
        await tx.proposal.update({
          where: { id: proposal.id },
          data: {
            status: 'pagado_aprobado',
            closedAt: now,
            validUntil: CONFIRMED_LOCK_HORIZON,
            replyText: JSON.stringify(updatedMeta),
            timeline: {
              create: {
                type: 'PAYMENT_APPROVED',
                metaJson: JSON.stringify({
                  traceId,
                  reference: data.reference,
                  adminUid: auth.uid,
                }),
              },
            },
          },
        });

        if (proposal.templateId) {
          await tx.sagaTransaction.updateMany({
            where: { correlationId: proposal.templateId },
            data: {
              state: 'COMMITTED',
              timeoutAt: CONFIRMED_LOCK_HORIZON,
            },
          });
        }

        await tx.productionEvent.updateMany({
          where: {
            metadata: {
              path: ['quoteToken'],
              equals: proposal.token,
            },
          },
          data: { status: 'PAID_CONFIRMED' },
        });
      });

      void recordAuditEventNonBlocking({
        trace,
        target: 'internal',
        action: 'quote.offline_approved',
        actor: `user:${auth.uid}`,
        autonomyPct: 25,
        humanInTheLoopState: 'APPROVED',
        payload: {
          traceId,
          quoteToken: proposal.token,
          reference: data.reference,
        },
      });

      return actionSuccessResponse(
        {
          ok: true,
          action: 'APPROVE_OFFLINE_PAYMENT',
          quoteToken: proposal.token,
          status: 'pagado_aprobado',
          paymentApproved: true,
          pdfUnlocked: true,
          callUnlocked: true,
          message: 'Pago offline aprobado. Dossier y solicitud de llamada desbloqueados.',
          traceId,
          pricing: updatedMeta.pricing,
        },
        traceId
      );
    }

    if (data.action === 'REQUEST_TRANSFER_BIZUM') {
      const proposal = await prisma.proposal.findUnique({
        where: { token: data.quoteToken },
      });

      if (!proposal) {
        return jsonError(
          401,
          'PAYMENT_REQUIRED',
          'No se encontró el presupuesto indicado.',
          traceId
        );
      }

      if (proposal.status === 'pagado_aprobado') {
        return jsonError(
          400,
          'OUT_OF_BOUNDS_QUOTE',
          'La reserva ya está pagada y aprobada; no admite cambios de modalidad ni rebajas.',
          traceId
        );
      }

      const meta = parseQuoteMetaState(proposal.replyText, {
        location: proposal.location,
        eventDate: proposal.eventDate,
        baseCents: proposal.baseCents,
        taxCents: proposal.taxCents,
        totalCents: proposal.totalCents,
        costCents: proposal.costCents,
        status: proposal.status,
        templateId: proposal.templateId,
        lostReason: proposal.lostReason,
      });

      const isB2bOrB2g =
        meta.roleContext === 'empresa' ||
        meta.roleContext === 'b2g' ||
        meta.roleContext === 'gran_produccion';

      if (!isB2bOrB2g || proposal.totalCents <= TRANSFER_BIZUM_THRESHOLD_CENTS) {
        return jsonError(
          400,
          'OUT_OF_BOUNDS_QUOTE',
          'La solicitud formal por Transferencia o Bizum está reservada a contratos B2B o B2G superiores a 1.500,00 €.',
          traceId
        );
      }

      const updatedMeta: QuoteMetaState = {
        ...meta,
        paymentMethod: data.method,
        paymentStatus: 'PENDING_VERIFICATION',
      };

      await prisma.proposal.update({
        where: { id: proposal.id },
        data: {
          status: 'transferencia_pendiente',
          replyText: JSON.stringify(updatedMeta),
          timeline: {
            create: {
              type: 'TRANSFER_BIZUM_REQUESTED',
              metaJson: JSON.stringify({
                traceId,
                method: data.method,
                hasTaxId: Boolean(data.taxId),
              }),
            },
          },
        },
      });

      fireAndForgetN8n('b2b-quote', {
        event: 'quote.transfer_bizum_requested',
        traceId,
        quoteToken: proposal.token,
        method: data.method,
        province: proposal.location,
        totalCents: proposal.totalCents,
        centralitaControl: CENTRALITA_EAR_OS,
      });

      void recordAuditEventNonBlocking({
        trace,
        target: 'n8n',
        action: 'quote.transfer_requested',
        actor: 'system',
        autonomyPct: 25,
        humanInTheLoopState: 'PENDING',
        payload: {
          traceId,
          quoteToken: proposal.token,
          method: data.method,
          totalCents: proposal.totalCents,
        },
      });

      return actionSuccessResponse(
        {
          ok: true,
          action: 'REQUEST_TRANSFER_BIZUM',
          quoteToken: proposal.token,
          status: 'transferencia_pendiente',
          paymentApproved: false,
          pdfUnlocked: false,
          callUnlocked: false,
          message:
            data.method === 'bizum'
              ? `Solicitud de pago por Bizum registrada. Nuestro equipo enviará las instrucciones seguras desde Centralita ${CENTRALITA_EAR_OS}.`
              : 'Solicitud de pago por Transferencia bancaria registrada. Recibirás proforma e IBAN operativo tras verificación.',
          traceId,
          pricing: updatedMeta.pricing,
        },
        traceId
      );
    }

    return jsonError(400, 'OUT_OF_BOUNDS_QUOTE', 'Acción no soportada.', traceId);
  } catch (err: unknown) {
    console.error(
      '[QUOTES_LOCK_PATCH] Error:',
      traceId,
      err instanceof Error ? err.message : 'UNKNOWN'
    );
    return jsonError(
      503,
      'SERVICE_UNAVAILABLE',
      'No se pudo procesar la acción sobre el presupuesto.',
      traceId
    );
  }
}
