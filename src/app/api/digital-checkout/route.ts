import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type SongTier = 'standard_49' | 'cinematic_99';

const TIER_PRICING: Record<SongTier, { amountCents: number; currency: string; label: string }> = {
  standard_49: {
    amountCents: 4900,
    currency: 'eur',
    label: 'Canción Personalizada Estándar',
  },
  cinematic_99: {
    amountCents: 9900,
    currency: 'eur',
    label: 'Canción + Videoclip Cinemático',
  },
};

const DigitalCheckoutTierSchema = z.object({
  songTier: z.enum(['standard_49', 'cinematic_99'], {
    message: "songTier inválido. Usa 'standard_49' o 'cinematic_99'.",
  }),
  details: z.record(z.string(), z.unknown()).optional().default({}),
});

function buildPriceLock(tier: SongTier, timestamp: string): string {
  const payload = `${tier}:${TIER_PRICING[tier].amountCents}:${timestamp}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export async function POST(request: Request) {
  let rawBody: unknown;

  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'Cuerpo JSON inválido. Envía { songTier, details }.' },
      { status: 400 },
    );
  }

  const parsed = DigitalCheckoutTierSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: parsed.error.issues[0]?.message ?? "songTier inválido. Usa 'standard_49' o 'cinematic_99'.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { songTier: tier, details } = parsed.data;
  const timestamp = new Date().toISOString();
  const paymentIntentId = `pi_${crypto.randomBytes(12).toString('hex')}`;
  const priceLock = buildPriceLock(tier, timestamp);

  // Respuesta segura: nunca exponemos STRIPE_SECRET_KEY al cliente.
  return NextResponse.json({
    ok: true,
    checkout: {
      clientSecret: paymentIntentId,
      amountCents: TIER_PRICING[tier].amountCents,
      amountEur: TIER_PRICING[tier].amountCents / 100,
      currency: TIER_PRICING[tier].currency,
      label: TIER_PRICING[tier].label,
      songTier: tier,
      priceLock,
      validFrom: timestamp,
      validThrough: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
      depositPriceLockEur: DEPOSITO_STRIPE_EUR,
      splitSoberano: { artista: '80%', earOs: '10%', vimume: '10%' },
      details,
    },
  });
}
