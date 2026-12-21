import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AFFILIATE_SCHEMA_VERSION,
  AffiliateProActionSchema,
  MIN_PAYOUT_CENTS,
  checkSelfReferral,
  computeSplitCents,
  validatePayoutIban,
} from '@/lib/affiliates/affiliate-pro-contracts';
import {
  DEFAULT_CAMPAIGN_PRESETS,
  buildZeroPiiBriefing,
  type RawAffiliateForAi,
} from '@/lib/affiliates/affiliate-pro-tools';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  let dbMode: 'LIVE_DB' | 'DB_UNAVAILABLE' = 'LIVE_DB';
  let rawItems: RawAffiliateForAi[] = [];

  try {
    const affiliates = await prisma.affiliateProfile.findMany({
      include: {
        ledgers: { select: { status: true, amount: true } },
        referrals: { select: { status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    rawItems = affiliates.map((a) => {
      const pendingEur = a.ledgers
        .filter((l) => l.status === 'PENDING' || l.status === 'APPROVED')
        .reduce((acc, l) => acc + l.amount, 0);
      return {
        affiliateCode: a.affiliateCode,
        tier: a.tier,
        kycStatus: a.kycStatus,
        isActive: a.isActive,
        totalSalesGeneratedCents: Math.round(a.totalSalesGenerated * 100),
        conversionsCount: a.referrals.filter(
          (r) => r.status === 'CONVERTED' || r.status === 'PAID',
        ).length,
        referralsCount: a.referrals.length,
        commissionsPendingCents: Math.round(pendingEur * 100),
      };
    });
  } catch {
    dbMode = 'DB_UNAVAILABLE';
  }

  const briefing = buildZeroPiiBriefing(rawItems);
  return json({
    ok: true,
    schemaVersion: AFFILIATE_SCHEMA_VERSION,
    traceId,
    dataMode: dbMode,
    minPayoutCents: MIN_PAYOUT_CENTS,
    briefing,
    campaigns: DEFAULT_CAMPAIGN_PRESETS,
    phase2PendingTables: [
      'AffiliateCampaign',
      'AffiliateClick',
      'AffiliateCoupon',
      'AffiliateAsset',
      'AffiliateFraudFlag',
    ],
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = AffiliateProActionSchema.safeParse(rawBody);

  if (!parsed.success) {
    return json(
      {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        error: 'Payload inválido o campos no permitidos.',
        traceId,
      },
      400,
    );
  }

  const payload = parsed.data;

  if (payload.action === 'VALIDATE_PAYOUT_IBAN') {
    const check = validatePayoutIban(payload.iban);
    if (!check.valid) {
      return json(
        {
          ok: false,
          errorCode: 'INVALID_IBAN',
          error: check.reason ?? 'IBAN inválido según ISO 13616 MOD-97-10.',
          traceId,
        },
        400,
      );
    }
    return json({
      ok: true,
      action: payload.action,
      valid: true,
      ibanMasked: `${check.normalized.slice(0, 4)} **** **** ${check.normalized.slice(-4)}`,
      traceId,
    });
  }

  if (payload.action === 'SIMULATE_SPLIT') {
    const res = computeSplitCents({
      totalCents: payload.totalCents,
      discountCents: payload.discountCents,
      isEdwinAgudelo: payload.isEdwinAgudelo,
      commissionPct: payload.commissionPct,
    });
    if (!res.ok) {
      return json(
        {
          ok: false,
          errorCode: res.errorCode ?? 'VALIDATION_ERROR',
          error:
            res.errorCode === 'BELOW_EDWIN_FLOOR'
              ? 'El neto para Edwin Agudelo no puede bajar de 350,00 € (35000 céntimos).'
              : 'Importe no válido para reparto.',
          traceId,
        },
        400,
      );
    }
    return json({
      ok: true,
      action: payload.action,
      split: res,
      traceId,
    });
  }

  const selfCheck = checkSelfReferral(payload);
  if (selfCheck.blocked) {
    return json(
      {
        ok: false,
        errorCode: 'SELF_REFERRAL_BLOCKED',
        error: 'Bloqueado por regla antifraude de auto-referido.',
        reasons: selfCheck.reasons,
        traceId,
      },
      409,
    );
  }

  return json({
    ok: true,
    action: payload.action,
    blocked: false,
    reasons: [],
    traceId,
  });
}
