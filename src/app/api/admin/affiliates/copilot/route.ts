import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import { AFFILIATE_SCHEMA_VERSION } from '@/lib/affiliates/affiliate-pro-contracts';
import {
  answerProgramQuestionZeroPii,
  buildCommissionAdviceCards,
  buildFraudReviewCards,
  validateManualOrderCredit,
  validateRejectionReason,
  type ZeroPiiMetricsSummary,
} from '@/lib/affiliates/affiliate-ops-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CopilotRequestSchema = z.discriminatedUnion('action', [
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('ASK'),
      question: z.string().trim().min(2).max(500),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('MANUAL_CREDIT'),
      orderId: z.string().trim().min(1).max(120),
      affiliateCode: z.string().trim().min(2).max(40),
      orderTotalCents: z.number().int().positive(),
      commissionCents: z.number().int().nonnegative(),
      isEdwinAgudelo: z.boolean().default(false),
      eventDateIso: z.string().trim().max(40).optional(),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('REJECT'),
      targetId: z.string().trim().min(1).max(120),
      rejectionReason: z.string().trim().min(1).max(400),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('FRAUD_REVIEW'),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('COMMISSION_ADVICE'),
    })
    .strict(),
]);

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = CopilotRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', error: 'Payload inválido.', traceId },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (data.action === 'MANUAL_CREDIT') {
    const check = validateManualOrderCredit({
      orderTotalCents: data.orderTotalCents,
      commissionCents: data.commissionCents,
      isEdwinAgudelo: data.isEdwinAgudelo,
      eventDateIso: data.eventDateIso,
    });
    if (!check.ok) {
      return NextResponse.json(
        { ok: false, errorCode: check.errorCode, error: check.error, traceId },
        { status: 400 },
      );
    }
    try {
      await prisma.affiliateActivityLog.create({
        data: {
          affiliateId: data.affiliateCode.toUpperCase(),
          orderId: data.orderId,
          action: 'CREDIT_MANUAL',
          actor: 'ADMIN',
          traceId,
          summary: `Abono manual ${data.commissionCents} cént. holdUntil=${check.holdUntilIso}`,
        },
      });
    } catch {
      // ignore offline DB
    }
    return NextResponse.json({
      ok: true,
      action: 'MANUAL_CREDIT',
      orderId: data.orderId,
      affiliateCode: data.affiliateCode.toUpperCase(),
      commissionCents: data.commissionCents,
      holdUntilIso: check.holdUntilIso,
      traceId,
    });
  }

  if (data.action === 'REJECT') {
    if (!validateRejectionReason(data.rejectionReason)) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'VALIDATION_ERROR',
          error: 'El motivo de rechazo es obligatorio (mínimo 5 caracteres).',
          traceId,
        },
        { status: 400 },
      );
    }
    try {
      await prisma.affiliateActivityLog.create({
        data: {
          affiliateId: data.targetId,
          action: 'REJECT_WITH_REASON',
          actor: 'ADMIN',
          traceId,
          summary: `Rechazo justificado: ${data.rejectionReason.slice(0, 120)}`,
        },
      });
    } catch {
      // ignore offline DB
    }
    return NextResponse.json({
      ok: true,
      action: 'REJECT',
      targetId: data.targetId,
      rejectionReason: data.rejectionReason,
      traceId,
    });
  }

  if (data.action === 'COMMISSION_ADVICE') {
    return NextResponse.json({
      ok: true,
      mode: 'READ_ONLY_ADVISORY',
      advice: buildCommissionAdviceCards(),
      traceId,
    });
  }

  if (data.action === 'FRAUD_REVIEW') {
    let flags: { id: string; affiliateCode: string; flagType: string; trustScore: number }[] = [];
    try {
      const dbFlags = await prisma.affiliateFraudFlag.findMany({
        where: { resolved: false },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      flags = dbFlags.map((f) => ({
        id: f.id,
        affiliateCode: f.affiliateId ?? 'SIN_CODIGO',
        flagType: f.flagType,
        trustScore: f.trustScore,
      }));
    } catch {
      flags = [];
    }
    return NextResponse.json({
      ok: true,
      mode: 'READ_ONLY_ADVISORY',
      cards: buildFraudReviewCards(flags),
      traceId,
    });
  }

  // ASK (Zero-PII read-only Q&A)
  let metrics: ZeroPiiMetricsSummary = {
    activePartners: 0,
    clicksLast30d: 0,
    conversionsLast30d: 0,
    pendingPayoutCents: 0,
    openFraudFlags: 0,
    topPartnerCodes: [],
  };
  try {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [activePartners, clicksLast30d, conversionsLast30d, openFraudFlags, top] = await Promise.all([
      prisma.affiliateProfile.count({ where: { isActive: true } }),
      prisma.affiliateClick.count({ where: { createdAt: { gte: since } } }),
      prisma.affiliateOrderAttribution.count({
        where: { createdAt: { gte: since }, affiliateId: { not: null } },
      }),
      prisma.affiliateFraudFlag.count({ where: { resolved: false } }),
      prisma.affiliateProfile.findMany({
        where: { isActive: true },
        orderBy: { totalSalesGenerated: 'desc' },
        take: 5,
        select: { affiliateCode: true },
      }),
    ]);
    metrics = {
      activePartners,
      clicksLast30d,
      conversionsLast30d,
      pendingPayoutCents: 0,
      openFraudFlags,
      topPartnerCodes: top.map((t) => t.affiliateCode),
    };
  } catch {
    // stay honest with 0 metrics if DB unreachable
  }

  return NextResponse.json({
    ok: true,
    mode: 'READ_ONLY_ZERO_PII',
    answer: answerProgramQuestionZeroPii(data.question, metrics),
    metrics,
    traceId,
  });
}
