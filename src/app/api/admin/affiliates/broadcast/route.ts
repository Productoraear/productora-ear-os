import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import { AFFILIATE_SCHEMA_VERSION } from '@/lib/affiliates/affiliate-pro-contracts';
import {
  BroadcastSegmentSchema,
  filterBroadcastSegment,
  renderBroadcastPreview,
  type BroadcastRecipient,
} from '@/lib/affiliates/affiliate-ops-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BroadcastRequestSchema = z
  .object({
    schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
    segment: BroadcastSegmentSchema,
    subject: z.string().trim().min(3).max(160),
    body: z.string().trim().min(5).max(4000),
    dryRun: z.boolean().default(true),
  })
  .strict();

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = BroadcastRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', error: 'Payload de aviso inválido.', traceId },
      { status: 400 },
    );
  }

  const data = parsed.data;
  let recipients: BroadcastRecipient[] = [];

  try {
    const profiles = await prisma.affiliateProfile.findMany({
      include: { ledgers: { select: { status: true, amount: true } } },
    });
    recipients = profiles.map((p) => {
      const pendingEur = p.ledgers
        .filter((l) => l.status === 'PENDING' || l.status === 'APPROVED')
        .reduce((acc, l) => acc + l.amount, 0);
      return {
        affiliateCode: p.affiliateCode,
        status: p.isActive ? 'APPROVED' : 'IN_REVIEW',
        healthScore: p.kycStatus === 'VERIFIED' ? 85 : 50,
        createdAtIso: p.createdAt.toISOString(),
        pendingPayoutCents: Math.round(pendingEur * 100),
        tier: p.tier,
      };
    });
  } catch {
    recipients = [];
  }

  const matched = filterBroadcastSegment(recipients, data.segment);
  const sample = matched[0] ?? { affiliateCode: 'EAR-PREVIEW-01', tier: 'BRONZE' };
  const preview = renderBroadcastPreview(data.body, {
    code: sample.affiliateCode,
    tier: sample.tier,
  });

  if (!data.dryRun) {
    try {
      await prisma.affiliateActivityLog.create({
        data: {
          action: 'BROADCAST_QUEUED',
          actor: 'ADMIN',
          traceId,
          summary: `segment=${data.segment} count=${matched.length} subjectLen=${data.subject.length}`,
        },
      });
    } catch {
      // Non-blocking audit fallback if DB is offline
    }
  }

  return NextResponse.json({
    ok: true,
    traceId,
    dryRun: data.dryRun,
    segment: data.segment,
    recipientCount: matched.length,
    preview,
    status: data.dryRun ? 'PREVIEW_ONLY' : 'QUEUED_INTERNAL',
  });
}
