import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import { describeCronAuthFailure, verifyCronSecret } from '@/lib/security/cronSecretGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DigestResponseSchema = z.object({
  ok: z.literal(true),
  traceId: z.string().uuid(),
  recipientEmail: z.literal('productoraear@gmail.com'),
  scheduleTimeEuropeMadrid: z.literal('08:00'),
  metrics: z.object({
    categoriesCount: z.number().int().nonnegative(),
    artistsCount: z.number().int().nonnegative(),
    providersCount: z.number().int().nonnegative(),
    fleetUnitsCount: z.number().int().nonnegative(),
    postEvent48hEligibleCount: z.number().int().nonnegative(),
    pendingQuotesCount: z.number().int().nonnegative(),
    confirmedDepositsCount: z.number().int().nonnegative(),
    activeLeadsCount: z.number().int().nonnegative(),
  }),
  referralCouponPolicy: z.object({
    transferableUnlimited: z.literal(true),
    surveyWindowHours: z.literal(48),
  }),
});

export async function GET(req: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const verdict = verifyCronSecret(req);
  if (!verdict.ok) {
    return NextResponse.json(
      { ...describeCronAuthFailure(verdict), traceId },
      { status: verdict.status }
    );
  }

  let artistsCount = 0;
  let providersCount = 0;
  let fleetUnitsCount = 0;
  let postEvent48hEligibleCount = 0;
  let pendingQuotesCount = 0;
  let confirmedDepositsCount = 0;
  let activeLeadsCount = 0;

  try {
    const now = new Date();
    const from48h = new Date(now.getTime() - 56 * 60 * 60 * 1000);
    const to48h = new Date(now.getTime() - 40 * 60 * 60 * 1000);

    const [
      aCount,
      pCount,
      fCount,
      eligibleEvents,
      proposalsPending,
      depositsConfirmed,
      vendorLeadsCount,
    ] = await Promise.all([
      prisma.artistProfile.count(),
      prisma.providerProfile.count(),
      prisma.fleetUnit.count(),
      prisma.productionEvent.count({
        where: {
          eventDate: {
            gte: from48h,
            lte: to48h,
          },
        },
      }),
      prisma.proposal.count({
        where: {
          status: { in: ['DRAFT', 'SENT', 'PENDING'] },
        },
      }),
      prisma.smartLock.count({
        where: {
          status: { in: ['ACTIVE_LOCKED', 'CONVERTED_CONTRACT'] },
        },
      }),
      prisma.vendorLead.count(),
    ]);
    artistsCount = aCount;
    providersCount = pCount;
    fleetUnitsCount = fCount;
    postEvent48hEligibleCount = eligibleEvents;
    pendingQuotesCount = proposalsPending;
    confirmedDepositsCount = depositsConfirmed;
    activeLeadsCount = vendorLeadsCount;
  } catch {
    // Graceful degraded mode when local DB is offline
  }

  const payload = {
    ok: true as const,
    traceId,
    recipientEmail: 'productoraear@gmail.com' as const,
    scheduleTimeEuropeMadrid: '08:00' as const,
    metrics: {
      categoriesCount: 10,
      artistsCount,
      providersCount,
      fleetUnitsCount,
      postEvent48hEligibleCount,
      pendingQuotesCount,
      confirmedDepositsCount,
      activeLeadsCount,
    },
    referralCouponPolicy: {
      transferableUnlimited: true as const,
      surveyWindowHours: 48 as const,
    },
  };

  const validated = DigestResponseSchema.parse(payload);

  fireAndForgetN8n('executive-kpi-radar', {
    event: 'CEO_DAILY_OPERATIONAL_DIGEST',
    traceId,
    recipientEmail: validated.recipientEmail,
    metrics: validated.metrics,
    postEventSurvey48h: {
      eligibleCount: validated.metrics.postEvent48hEligibleCount,
      transferableCouponUnlimited: true,
    },
  });

  console.info('[CEO_DAILY_DIGEST]', { traceId, metrics: validated.metrics });
  return NextResponse.json(validated, { status: 200 });
}
