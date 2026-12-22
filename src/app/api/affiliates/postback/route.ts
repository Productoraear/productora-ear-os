import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { AFFILIATE_SCHEMA_VERSION } from '@/lib/affiliates/affiliate-pro-contracts';
import {
  hashPiiIdentifier,
  resolveAttributionPrecedence,
  verifyS2sPostbackSignature,
} from '@/lib/affiliates/affiliate-pro-engine';
import {
  SUB_ID_PATTERN,
  buildDeduplicationKey,
  generateClickId,
} from '@/lib/affiliates/affiliate-attribution-engine';
import {
  CLICK_FLOOD_WINDOW_SECONDS,
  evaluateRealtimeFraud,
} from '@/lib/affiliates/affiliate-enterprise-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PostbackPayloadSchema = z
  .object({
    schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION).default(AFFILIATE_SCHEMA_VERSION),
    event: z.enum(['CLICK', 'CONVERSION']),
    ref: z.string().trim().min(2).max(60).optional(),
    campaignId: z.string().trim().min(1).max(64).optional(),
    clickId: z.string().trim().min(8).max(96).optional(),
    couponCode: z.string().trim().min(2).max(40).optional(),
    orderId: z.string().trim().min(1).max(120).optional(),
    landingPath: z.string().trim().max(240).default('/'),
    subId1: z.string().trim().max(64).optional(),
    subId2: z.string().trim().max(64).optional(),
    sub1: z.string().regex(SUB_ID_PATTERN).optional(),
    sub2: z.string().regex(SUB_ID_PATTERN).optional(),
    sub3: z.string().regex(SUB_ID_PATTERN).optional(),
    sub4: z.string().regex(SUB_ID_PATTERN).optional(),
    sub5: z.string().regex(SUB_ID_PATTERN).optional(),
    referrerUrl: z.string().trim().max(400).optional(),
    utmSource: z.string().trim().max(80).optional(),
    utmMedium: z.string().trim().max(80).optional(),
    utmTerm: z.string().trim().max(120).optional(),
    utmCampaign: z.string().trim().max(120).optional(),
    channel: z.string().trim().max(32).default('s2s'),
  })
  .strict();

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const secret = process.env.AFFILIATE_S2S_SECRET || process.env.N8N_DISPATCH_SECRET;
  const timestamp = request.headers.get('x-ear-timestamp');
  const signature = request.headers.get('x-ear-signature');
  const rawBody = await request.text();

  // Fail-closed: exige firma HMAC-SHA256 válida siempre.
  if (!verifyS2sPostbackSignature(timestamp, signature, rawBody, secret)) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_HMAC_SIGNATURE',
        error: 'Firma HMAC-SHA256 ausente o inválida.',
        traceId,
      },
      { status: 401 },
    );
  }

  let bodyJson: unknown = null;
  try {
    bodyJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_POSTBACK_SCHEMA', error: 'JSON inválido.', traceId },
      { status: 400 },
    );
  }

  const parsed = PostbackPayloadSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_POSTBACK_SCHEMA', error: 'Payload S2S inválido.', traceId },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const forwardedIp = (request.headers.get('x-forwarded-for') ?? '0.0.0.0').split(',')[0].trim();
  const ipHash = hashPiiIdentifier(forwardedIp);
  const effectiveClickId = data.clickId ?? generateClickId();
  let attributed = false;
  let deduplicated = false;

  try {
    if (data.event === 'CLICK' && data.ref) {
      const existingClick = await prisma.affiliateClick.findUnique({
        where: { clickId: effectiveClickId },
        select: { id: true },
      });
      if (existingClick) {
        deduplicated = true;
      } else {
        await prisma.affiliateClick.create({
          data: {
            clickId: effectiveClickId,
            affiliateId: data.ref.toUpperCase(),
            campaignId: data.campaignId ?? null,
            subId1: data.subId1 ?? data.sub1 ?? null,
            subId2: data.subId2 ?? data.sub2 ?? null,
            sub1: data.sub1 ?? data.subId1 ?? null,
            sub2: data.sub2 ?? data.subId2 ?? null,
            sub3: data.sub3 ?? null,
            sub4: data.sub4 ?? null,
            sub5: data.sub5 ?? null,
            channel: data.channel,
            ipHash,
            landingPath: data.landingPath,
          },
        });
        await prisma.affiliateActivityLog.create({
          data: {
            affiliateId: data.ref.toUpperCase(),
            action: 'S2S_POSTBACK',
            actor: 'S2S_HMAC',
            traceId,
            summary: `CLICK registrado canal=${data.channel} cid=${effectiveClickId.slice(0, 20)}`,
          },
        });
        attributed = true;
      }
    } else if (data.event === 'CONVERSION' && data.orderId) {
      const dedupKey = buildDeduplicationKey({
        campaignId: data.campaignId,
        orderRef: data.orderId,
        clickId: effectiveClickId,
      });
      const existingConv = await prisma.affiliateActivityLog.findFirst({
        where: {
          orderId: data.orderId,
          action: 'S2S_POSTBACK',
          summary: { contains: dedupKey },
        },
        select: { id: true },
      });

      if (existingConv) {
        deduplicated = true;
      } else {
        const since60s = new Date(Date.now() - CLICK_FLOOD_WINDOW_SECONDS * 1000);
        const [clickRecord, recentClicksIn60s] = await Promise.all([
          data.clickId
            ? prisma.affiliateClick.findUnique({
                where: { clickId: data.clickId },
                select: { createdAt: true },
              })
            : Promise.resolve(null),
          prisma.affiliateClick.count({
            where: { ipHash, createdAt: { gte: since60s } },
          }),
        ]);
        const fraud = evaluateRealtimeFraud({
          clickedAt: clickRecord?.createdAt ?? null,
          conversionAt: new Date(),
          recentClicksIn60s,
          referrerUrl: data.referrerUrl ?? null,
          utmSource: data.utmSource ?? null,
          utmMedium: data.utmMedium ?? null,
          utmTerm: data.utmTerm ?? null,
          utmCampaign: data.utmCampaign ?? null,
        });

        const resolution = resolveAttributionPrecedence({
          orderId: data.orderId,
          couponAffiliateId: data.couponCode ? data.couponCode.toUpperCase() : null,
          referralAffiliateId: data.ref ? data.ref.toUpperCase() : null,
        });

        if (fraud.riskLevel === 'HIGH_RISK') {
          await prisma.affiliateFraudFlag.create({
            data: {
              affiliateId: resolution.affiliateId,
              orderId: data.orderId,
              flagType: fraud.flags[0] ?? 'CLICK_FLOOD',
              trustScore: Math.max(0, 100 + fraud.trustScoreDelta),
              traceId,
              reason: fraud.reasons.join(' | ').slice(0, 300),
            },
          });
          await prisma.affiliateActivityLog.create({
            data: {
              affiliateId: resolution.affiliateId,
              orderId: data.orderId,
              action: 'FRAUD_HOLD_REVIEW',
              actor: 'S2S_HMAC',
              traceId,
              summary: `CONVERSION retenida (${fraud.recommendedStatus}) flags=${fraud.flags.join(',')} dedup=${dedupKey}`,
            },
          });
          attributed = false;
        } else {
          await prisma.affiliateActivityLog.create({
            data: {
              affiliateId: resolution.affiliateId,
              orderId: data.orderId,
              action: 'S2S_POSTBACK',
              actor: 'S2S_HMAC',
              traceId,
              summary: `CONVERSION source=${resolution.source} dedup=${dedupKey}`,
            },
          });
          attributed = Boolean(resolution.affiliateId);
        }
      }
    }
  } catch {
    attributed = false;
  }

  return NextResponse.json({
    ok: true,
    attributed,
    clickId: effectiveClickId,
    deduplicated,
    traceId,
  });
}
