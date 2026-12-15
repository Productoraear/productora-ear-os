import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';
import { stripe } from '@/lib/payments';
import {
  DEPOSITO_STRIPE_EUR,
  MAX_TOTAL_ESTIMADO_EUR,
  SPLIT_SOBERANO,
} from '@/lib/constants/ear-os-ssot';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const AstraPaymentIntentSchema = z.object({
  concept: z.string().trim().min(1, 'concept obligatorio.').max(120),
  amount: z.coerce.number().finite().positive().optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export async function POST(req: Request) {
  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = AstraPaymentIntentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'Datos de pago inválidos.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const { concept: rawConcept, amount: rawAmount, idempotencyKey: rawKey } = parsed.data;
    if (typeof rawAmount === 'number' && rawAmount > MAX_TOTAL_ESTIMADO_EUR) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'OUT_OF_BOUNDS_QUOTE',
          error: `El importe supera el máximo operativo (${MAX_TOTAL_ESTIMADO_EUR} €).`,
        },
        { status: 400 },
      );
    }

    const concept = rawConcept && rawConcept.length > 0 ? rawConcept : 'EAR OS Concierge Reservation';

    // Price-Lock inmutable: el depósito canónico se LEE del SSOT (INV-03).
    let finalAmount = DEPOSITO_STRIPE_EUR;
    if (process.env.NODE_ENV !== 'production' && typeof rawAmount === 'number') {
      finalAmount = rawAmount;
    }

    const totalCents = Math.round(finalAmount * 100);
    // T3 · F-10: el reparto sale del Split Soberano (INV-02), no de literales.
    const platformFeeCents = Math.round(totalCents * SPLIT_SOBERANO.earOs);
    const idempotencyKey =
      rawKey ?? crypto.createHash('sha256').update(`${concept}:${totalCents}:${Date.now()}`).digest('hex');

    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount: totalCents,
        currency: 'eur',
        description: concept,
        metadata: {
          source: 'EAR_CONCIERGE_CMD_K',
          split_platform: String(platformFeeCents),
          split_affiliate: String(Math.round(totalCents * SPLIT_SOBERANO.earOs)),
          split_provider: String(Math.round(totalCents * SPLIT_SOBERANO.artista)),
        },
      },
      { idempotencyKey },
    );

    return NextResponse.json({ ok: true, clientSecret: paymentIntent.client_secret });
  } catch (error: unknown) {
    const stripeErr = error as { type?: string } | null;
    if (stripeErr?.type === 'StripeInvalidRequestError') {
      return NextResponse.json(
        { ok: false, errorCode: 'STRIPE_INVALID_REQUEST', error: 'Parámetros rechazados por Stripe.' },
        { status: 400 },
      );
    }
    console.error('PAYMENT_INTENT_ERROR:', error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json(
      { ok: false, errorCode: 'PAYMENT_INTENT_INTERNAL_ERROR', error: 'No se pudo procesar el pago. Inténtelo de nuevo.' },
      { status: 500 },
    );
  }
}
