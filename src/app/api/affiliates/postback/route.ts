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

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PostbackPayloadSchema = z
  .object({
    schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION).default(AFFILIATE_SCHEMA_VERSION),
    event: z.enum(['CLICK', 'CONVERSION']),
    ref: z.string().trim().min(2).max(60).optional(),
    couponCode: z.string().trim().min(2).max(40).optional(),
    orderId: z.string().trim().min(1).max(120).optional(),
    landingPath: z.string().trim().max(240).default('/'),
    subId1: z.string().trim().max(64).optional(),
    subId2: z.string().trim().max(64).optional(),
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
        errorCode: 'INVALID_S2S_SIGNATURE',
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
      { ok: false, errorCode: 'VALIDATION_ERROR', error: 'JSON inválido.', traceId },
      { status: 400 },
    );
  }

  const parsed = PostbackPayloadSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', error: 'Payload S2S inválido.', traceId },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const forwardedIp = (request.headers.get('x-forwarded-for') ?? '0.0.0.0').split(',')[0].trim();
  const ipHash = hashPiiIdentifier(forwardedIp);
  let persisted = false;

  try {
    if (data.event === 'CLICK' && data.ref) {
      await prisma.affiliateClick.create({
        data: {
          affiliateId: data.ref.toUpperCase(),
          subId1: data.subId1 ?? null,
          subId2: data.subId2 ?? null,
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
          summary: `CLICK registrado en canal=${data.channel}`,
        },
      });
      persisted = true;
    } else if (data.event === 'CONVERSION' && data.orderId) {
      const resolution = resolveAttributionPrecedence({
        orderId: data.orderId,
        couponAffiliateId: data.couponCode ? data.couponCode.toUpperCase() : null,
        referralAffiliateId: data.ref ? data.ref.toUpperCase() : null,
      });
      await prisma.affiliateActivityLog.create({
        data: {
          affiliateId: resolution.affiliateId,
          orderId: data.orderId,
          action: 'S2S_POSTBACK',
          actor: 'S2S_HMAC',
          traceId,
          summary: `CONVERSION resuelta source=${resolution.source}`,
        },
      });
      persisted = true;
    }
  } catch {
    persisted = false;
  }

  return NextResponse.json({
    ok: true,
    event: data.event,
    persisted,
    traceId,
  });
}
