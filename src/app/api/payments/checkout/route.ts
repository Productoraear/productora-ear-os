import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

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

  const session = {
    id: `checkout_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`,
    status: 'pending' as const,
    orderId: checkout.orderId,
    amount: checkout.amount,
    currency: checkout.currency,
    customerEmail: checkout.customerEmail,
    createdAt: new Date().toISOString(),
    metadata: checkout.metadata,
  };

  return NextResponse.json(
    {
      ok: true,
      session,
    },
    { status: 201 },
  );
}