import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { MAX_TOTAL_ESTIMADO_EUR } from '@/lib/constants/ear-os-ssot';
import { consumeRateLimit } from '@/lib/security/rateLimitGuard';
import {
  assertStripeCheckoutItemsAllowed,
  buildThirdPartyCheckoutDisabledResponse,
} from '@/lib/payments/stripe-checkout-whitelist';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CheckoutItemSchema = z.object({
  id: z.string().trim().min(1, 'id de item obligatorio.').max(120),
  quantity: z.number().int().positive('quantity debe ser entero > 0.').max(1000),
  price: z.number().finite().nonnegative('price debe ser >= 0.'),
}).strict();

const CheckoutPayloadSchema = z.object({
  email: z.string().trim().email('Email inválido.').max(160),
  items: z.array(CheckoutItemSchema).min(1, 'items no puede estar vacío.').max(200),
}).strict();

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  const guard = consumeRateLimit(ip);
  if (!guard.allowed) {
    return NextResponse.json(
      { ok: false, errorCode: 'RATE_LIMITED', error: 'Demasiadas peticiones. Inténtalo en unos segundos.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil(guard.retryAfterMs / 1000))),
          'Cache-Control': 'no-store',
        },
      },
    );
  }
  let rawPayload: unknown;

  try {
    rawPayload = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'JSON inválido.' },
      { status: 400 },
    );
  }

  const parsed = CheckoutPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: 'Payload de checkout inválido.',
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const payload = parsed.data;
  const whitelistVerdict = assertStripeCheckoutItemsAllowed(
    payload.items.map((item) => ({ id: item.id, slug: item.id })),
  );
  if (!whitelistVerdict.allowed) {
    return buildThirdPartyCheckoutDisabledResponse(randomUUID(), whitelistVerdict.rejectedItem);
  }
  const totalCents = payload.items.reduce(
    (sum, item) => sum + Math.round(item.price * 100) * item.quantity,
    0,
  );
  const total = totalCents / 100;

  if (total > MAX_TOTAL_ESTIMADO_EUR) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'OUT_OF_BOUNDS_QUOTE',
        error: `El importe total supera el máximo operativo (${MAX_TOTAL_ESTIMADO_EUR} €).`,
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      orderId: `EAR-${Date.now()}`,
      email: payload.email,
      total,
      totalCents,
      items: payload.items,
    },
    { status: 201 },
  );
}
