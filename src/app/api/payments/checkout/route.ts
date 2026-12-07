import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createCheckoutSession } from '@/lib/payments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CheckoutRequest = {
  orderId: string;
  amount: number;
  currency: string;
  customerEmail: string;
  metadata?: Record<string, string>;
};

const DEFAULT_CHECKOUT_CURRENCY = 'EUR';
const DEFAULT_CHECKOUT_EMAIL = 'reservas@productoraear.com';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function parseCheckoutRequest(payload: unknown): CheckoutRequest | null {
  if (!isRecord(payload)) {
    return null;
  }

  const rawOrderId = payload.orderId;
  const rawConcept = payload.concept;
  const amount = payload.amount;
  const rawCurrency = payload.currency;
  const rawCustomerEmail = payload.customerEmail;
  const metadata = payload.metadata;

  let orderId: string;
  if (rawOrderId === undefined) {
    if (typeof rawConcept !== 'string' || rawConcept.trim().length === 0) {
      return null;
    }
    orderId = `ear_${Date.now().toString(36)}`;
  } else if (typeof rawOrderId === 'string' && rawOrderId.trim().length > 0) {
    orderId = rawOrderId.trim();
  } else {
    return null;
  }

  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const currency = rawCurrency === undefined ? DEFAULT_CHECKOUT_CURRENCY : rawCurrency;
  if (typeof currency !== 'string' || currency.trim().length !== 3) {
    return null;
  }

  const customerEmail =
    rawCustomerEmail === undefined ? DEFAULT_CHECKOUT_EMAIL : rawCustomerEmail;
  if (!isValidEmail(customerEmail)) {
    return null;
  }

  const normalizedMetadata: Record<string, string> = {};

  if (typeof rawConcept === 'string' && rawConcept.trim().length > 0) {
    normalizedMetadata.concept = rawConcept.trim();
  }

  if (metadata !== undefined) {
    if (!isRecord(metadata)) {
      return null;
    }

    for (const [key, value] of Object.entries(metadata)) {
      if (value === undefined) continue;
      if (typeof value === 'string') {
        normalizedMetadata[key] = value;
      } else if (typeof value === 'number' && Number.isFinite(value)) {
        normalizedMetadata[key] = String(value);
      } else if (typeof value === 'boolean') {
        normalizedMetadata[key] = String(value);
      } else {
        return null;
      }
    }
  }

  return {
    orderId,
    amount: Math.round(amount * 100) / 100,
    currency: currency.trim().toUpperCase(),
    customerEmail: customerEmail.trim().toLowerCase(),
    metadata: normalizedMetadata,
  };
}

export async function POST(request: NextRequest) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'INVALID_JSON',
      },
      { status: 400 },
    );
  }

  const checkout = parseCheckoutRequest(payload);

  if (!checkout) {
    return NextResponse.json(
      {
        ok: false,
        error: 'INVALID_CHECKOUT_REQUEST',
      },
      { status: 422 },
    );
  }

  const concept =
    checkout.metadata?.concept ||
    checkout.metadata?.productName ||
    `Reserva S-Class EAR OS (${checkout.orderId})`;

  const stripeMetadata: Record<string, string> = {
    ...(checkout.metadata ?? {}),
    orderId: checkout.orderId,
    customerEmail: checkout.customerEmail,
    currency: checkout.currency,
  };

  try {
    const stripeSession = await createCheckoutSession({
      amount: checkout.amount,
      concept,
      metadata: stripeMetadata,
    });

    if (!stripeSession?.url) {
      return NextResponse.json(
        {
          ok: false,
          error: 'STRIPE_URL_MISSING',
          details: 'Stripe no devolvió una URL de pago válida.',
        },
        { status: 502 },
      );
    }

    const session = {
      id: stripeSession.id,
      url: stripeSession.url,
      status: 'pending' as const,
      orderId: checkout.orderId,
      amount: checkout.amount,
      currency: checkout.currency,
      customerEmail: checkout.customerEmail,
      createdAt: new Date().toISOString(),
      metadata: stripeMetadata,
    };

    return NextResponse.json(
      {
        ok: true,
        id: stripeSession.id,
        url: stripeSession.url,
        session,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    const details =
      error instanceof Error ? error.message : 'Error al iniciar la sesión de Stripe Checkout.';
    console.error('❌ [PAYMENTS_CHECKOUT_STRIPE_ERROR]:', error);
    return NextResponse.json(
      {
        ok: false,
        error: 'STRIPE_CHECKOUT_UNAVAILABLE',
        details,
      },
      { status: 503 },
    );
  }
}