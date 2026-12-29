import { NextRequest, NextResponse } from 'next/server';
import { createHash, randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { z } from 'zod';
import {
  assertStripeCheckoutItemsAllowed,
  buildThirdPartyCheckoutDisabledResponse,
  isOwnEarStripeEligible,
} from '@/lib/payments/stripe-checkout-whitelist';
import {
  MAX_TOTAL_ESTIMADO_EUR,
  RESERVA_BLOQUEO_PCT,
} from '@/lib/constants/ear-os-ssot';
import { eurToCents } from '@/lib/ssot-v15/02-contracts/money.contract';
import {
  CASCADE_GUARANTEE_PROMISE,
  DEFAULT_PROVIDER_DEPOSIT_PCT,
  MAX_PROVIDER_DEPOSIT_PCT,
  MIN_PROVIDER_DEPOSIT_PCT,
  computeDepositCentsByPct,
  dispatchTwoHourCascade,
  recordBookingRequest,
  type TwoHourCascadePlan,
} from '@/lib/booking/b2b-orchestration';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MixedItemSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    name: z.string().trim().min(1).max(160),
    category: z.string().trim().min(1).max(60),
    providerId: z.string().trim().min(1).max(120).optional(),
    providerSlug: z.string().trim().min(1).max(120).optional(),
    providerName: z.string().trim().min(1).max(160).optional(),
    unitPriceEur: z.number().finite().positive(),
    quantity: z.number().int().min(1).max(50).default(1),
    depositPct: z.number().finite().optional(),
  })
  .strict();

const MixedCheckoutPayloadSchema = z
  .object({
    confirmedItems: z.array(MixedItemSchema).max(40).default([]),
    pendingItems: z.array(MixedItemSchema).max(40).default([]),
    eventDate: z.string().trim().min(8).max(40),
    eventLocation: z.string().trim().min(2).max(160),
    guests: z.number().int().min(1).max(5000).default(100),
    clientName: z.string().trim().min(2).max(120),
    clientEmail: z.string().trim().email().max(160),
    clientPhone: z.string().trim().min(9).max(24),
  })
  .strict();

interface EvaluatedLine {
  id: string;
  name: string;
  category: string;
  providerId: string;
  providerName: string;
  quantity: number;
  lineTotalCents: number;
  depositPct: number;
  depositCents: number;
}

interface PendingQueueEntry {
  requestId: string;
  providerId: string;
  providerName: string;
  category: string;
  lineTotalCents: number;
  depositPct: number;
  depositCents: number;
  oneClickPayUrl: string | null;
  cascade: TwoHourCascadePlan;
  promise: string;
}

function buildRequestId(providerId: string, eventDate: string, clientPhone: string): string {
  return (
    'REQ-' +
    createHash('sha256')
      .update(`${providerId}:${eventDate}:${clientPhone}`)
      .digest('hex')
      .slice(0, 12)
      .toUpperCase()
  );
}

function evaluateItems(
  items: ReadonlyArray<z.infer<typeof MixedItemSchema>>,
  defaultPct: number,
): EvaluatedLine[] {
  const out: EvaluatedLine[] = [];
  for (const item of items) {
    const unitCents = eurToCents(item.unitPriceEur);
    const lineTotalCents = unitCents * item.quantity;
    const pct = item.depositPct ?? defaultPct;
    const depositCents = computeDepositCentsByPct({
      totalCents: lineTotalCents,
      depositPct: pct,
    });
    out.push({
      id: item.id,
      name: item.name,
      category: item.category,
      providerId: item.providerSlug ?? item.providerId ?? item.id,
      providerName: item.providerName ?? item.name,
      quantity: item.quantity,
      lineTotalCents,
      depositPct: pct,
      depositCents,
    });
  }
  return out;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'JSON inválido en la solicitud.' },
      { status: 400 },
    );
  }

  const parsed = MixedCheckoutPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: 'Datos inválidos para procesar el pedido mixto.',
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  if (data.confirmedItems.length === 0 && data.pendingItems.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'EMPTY_CART',
        error: 'Añade al menos un servicio confirmado o pendiente antes de continuar.',
      },
      { status: 400 },
    );
  }

  const maxTotalCents = eurToCents(MAX_TOTAL_ESTIMADO_EUR);
  const confirmedDefaultPct = RESERVA_BLOQUEO_PCT * 100;

  let confirmedLines: EvaluatedLine[] = [];
  let pendingLines: EvaluatedLine[] = [];
  try {
    confirmedLines = evaluateItems(data.confirmedItems, confirmedDefaultPct);
    pendingLines = evaluateItems(data.pendingItems, DEFAULT_PROVIDER_DEPOSIT_PCT);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error de validación de depósito.';
    const errorCode = msg.startsWith('DEPOSIT_EXCEEDS_TOTAL')
      ? 'DEPOSIT_EXCEEDS_TOTAL'
      : 'INVALID_DEPOSIT_PCT';
    return NextResponse.json(
      {
        ok: false,
        errorCode,
        error: `${msg} Rango permitido: ${MIN_PROVIDER_DEPOSIT_PCT} % – ${MAX_PROVIDER_DEPOSIT_PCT} %.`,
      },
      { status: 400 },
    );
  }

  const confirmedSubtotalCents = confirmedLines.reduce((acc, l) => acc + l.lineTotalCents, 0);
  const confirmedDepositCents = confirmedLines.reduce((acc, l) => acc + l.depositCents, 0);
  const pendingSubtotalCents = pendingLines.reduce((acc, l) => acc + l.lineTotalCents, 0);
  const pendingDepositCents = pendingLines.reduce((acc, l) => acc + l.depositCents, 0);

  if (confirmedSubtotalCents + pendingSubtotalCents > maxTotalCents) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'OUT_OF_BOUNDS_QUOTE',
        error: `El importe conjunto supera el máximo operativo (${MAX_TOTAL_ESTIMADO_EUR} €).`,
      },
      { status: 400 },
    );
  }

  const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin || 'https://productoraear.com').replace(
    /\/+$/,
    '',
  );

  let stripeCheckoutUrl: string | null = null;
  let stripeSessionId: string | null = null;

  if (confirmedLines.length > 0) {
    const whitelistVerdict = assertStripeCheckoutItemsAllowed(data.confirmedItems);
    if (!whitelistVerdict.allowed) {
      return buildThirdPartyCheckoutDisabledResponse(randomUUID(), whitelistVerdict.rejectedItem);
    }

    const stripeSecret = process.env.STRIPE_SECRET_KEY;
    if (!stripeSecret) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'STRIPE_UNCONFIGURED',
          error: 'Pasarela Stripe no configurada en este entorno.',
        },
        { status: 503 },
      );
    }

    const stripe = new Stripe(stripeSecret, {
      apiVersion: '2025-01-27.acacia' as never,
    });

    try {
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        customer_email: data.clientEmail,
        success_url: `${baseUrl}/checkout?status=confirmed&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/checkout?status=cancelled`,
        line_items: confirmedLines.map((line) => ({
          price_data: {
            currency: 'eur',
            product_data: {
              name: `Señal de reserva (${line.depositPct} %) — ${line.name}`,
              description: `Reserva inmediata · ${data.eventDate} · ${data.eventLocation}`,
            },
            unit_amount: line.depositCents,
          },
          quantity: 1,
        })),
        metadata: {
          mode: confirmedLines.length > 0 && pendingLines.length > 0 ? 'MIXED' : 'CONFIRMED_ONLY',
          eventDate: data.eventDate,
          eventLocation: data.eventLocation,
          confirmedDepositCents: String(confirmedDepositCents),
          pendingCount: String(pendingLines.length),
        },
      });
      stripeCheckoutUrl = session.url;
      stripeSessionId = session.id;
    } catch (stripeErr: unknown) {
      const msg = stripeErr instanceof Error ? stripeErr.message : 'Error Stripe';
      console.error('[checkout/mixed][Stripe]', msg);
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'STRIPE_SESSION_ERROR',
          error: 'No se pudo iniciar la sesión de pago en Stripe.',
        },
        { status: 502 },
      );
    }
  }

  const pendingQueue: PendingQueueEntry[] = [];
  const nowIso = new Date().toISOString();
  const expiresAtIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  for (const line of pendingLines) {
    const requestId = buildRequestId(line.providerId, data.eventDate, data.clientPhone);
    const cascade = await dispatchTwoHourCascade({
      requestId,
      primaryProviderId: line.providerId,
      primaryProviderName: line.providerName,
      category: line.category,
      province: data.eventLocation,
      eventDate: data.eventDate,
      eventLocation: data.eventLocation,
      guests: data.guests,
      totalCents: line.lineTotalCents,
      depositPct: line.depositPct,
      depositCents: line.depositCents,
      clientName: data.clientName,
      clientPhone: data.clientPhone,
      baseUrl,
    });

    const eligibleForOneClick = isOwnEarStripeEligible({
      id: line.id,
      slug: line.providerId,
      providerId: line.providerId,
      providerSlug: line.providerId,
      providerName: line.providerName,
      name: line.name,
      category: line.category,
    });
    const oneClickPayUrl = eligibleForOneClick ? cascade.oneClickPayUrl : null;

    await recordBookingRequest({
      id: requestId,
      requestId,
      providerId: line.providerId,
      providerName: line.providerName,
      category: line.category,
      eventDate: data.eventDate,
      eventLocation: data.eventLocation,
      guests: data.guests,
      budgetEur: line.lineTotalCents / 100,
      depositPct: line.depositPct,
      depositCents: line.depositCents,
      depositEur: line.depositCents / 100,
      clientName: data.clientName,
      clientPhone: data.clientPhone,
      status: 'PENDIENTE_PROVEEDOR',
      createdAt: nowIso,
      expiresAt: expiresAtIso,
      excludeProviderIds: [line.providerId],
      cascade,
      oneClickPayUrl,
    });

    pendingQueue.push({
      requestId,
      providerId: line.providerId,
      providerName: line.providerName,
      category: line.category,
      lineTotalCents: line.lineTotalCents,
      depositPct: line.depositPct,
      depositCents: line.depositCents,
      oneClickPayUrl,
      cascade,
      promise: CASCADE_GUARANTEE_PROMISE,
    });
  }

  const mode =
    confirmedLines.length > 0 && pendingLines.length > 0
      ? 'MIXED'
      : confirmedLines.length > 0
        ? 'CONFIRMED_ONLY'
        : 'PENDING_ONLY';

  return NextResponse.json(
    {
      ok: true,
      mode,
      confirmedSubtotalCents,
      confirmedDepositCents,
      pendingSubtotalCents,
      pendingDepositCents,
      stripeSessionId,
      stripeCheckoutUrl,
      pendingQueue,
      promise: CASCADE_GUARANTEE_PROMISE,
    },
    { status: mode === 'PENDING_ONLY' ? 202 : 200 },
  );
}
