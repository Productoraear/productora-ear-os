import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { createCheckoutSession } from '@/lib/payments';
import {
  buildThirdPartyCheckoutDisabledResponse,
  isOwnEarStripeEligible,
} from '@/lib/payments/stripe-checkout-whitelist';
import {
  CANONICAL_DEPOSIT_CENTS,
  DEFAULT_CHECKOUT_CEILING_CENTS,
  evaluateStripeAmount,
  isAllowedStripeCurrency,
  isCanonicalCheckoutAmount,
  type StripeAmountRejectionCode,
} from '@/lib/payments/stripe-amount-guard';
import { verifyAndSignStripeSession } from '@/lib/pricing/price-lock-verifier';
import type { SovereignQuoteInput } from '@/lib/pricing/sovereign-pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CheckoutRequest = {
  orderId: string;
  amount: number;
  currency: string;
  customerEmail: string;
  metadata?: Record<string, string>;
};

interface DeclaredPriceLock {
  format: string;
  distanceKm: number;
  quoteHash: string;
}

const DEFAULT_CHECKOUT_CURRENCY = 'EUR';
const DEFAULT_CHECKOUT_EMAIL = 'reservas@productoraear.com';

/** Vertical canónica por defecto del checkout genérico (la del SSOT). */
const DEFAULT_CHECKOUT_VERTICAL = 'bodas';

/** Referencia de Price-Lock cuando el cobro es la fianza directa del SSOT. */
const DIRECT_DEPOSIT_REFERENCE = 'DIRECT_DEPOSIT';

/** Formato de las verticales universales del SSOT (kebab-case ASCII). */
const VERTICAL_PATTERN = /^[a-z][a-z-]{2,40}$/;

/** Huella SHA-256 hex (64 caracteres): la que emite el motor de precios. */
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Respuesta de rechazo: SIEMPRE HTTP 400 con `errorCode` público.
 * Cero `422` y cero `500` con `error.message` interno en este circuito (P0-1).
 */
const CheckoutEnvelopeSchema = z.object({
  orderId: z.string().trim().min(1).optional(),
  concept: z.string().trim().min(1).optional(),
  amount: z.number().finite(),
  currency: z.string().trim().length(3).optional(),
  customerEmail: z.string().trim().email().optional(),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  priceLock: z.unknown().optional(),
});

function reject(
  errorCode: StripeAmountRejectionCode | string,
  details: string,
  status: 400 | 502 | 503 = 400,
  traceId?: string,
) {
  return NextResponse.json({ ok: false, error: errorCode, errorCode, details, traceId }, { status });
}

/**
 * Deriva la metadata MÍNIMA del webhook (`intentSlug` / `vertical` / `quoteHash`)
 * sin inventar identidad: el slug se compone del `orderId` real. Un valor
 * declarado con formato inválido se rechaza en vez de corregirse en silencio.
 */
function deriveRequiredMetadata(
  orderId: string,
  metadata: Record<string, string>,
): { ok: true; metadata: Record<string, string> } | { ok: false; errorCode: StripeAmountRejectionCode } {
  const declaredIntent = metadata.intentSlug?.trim();
  const vertical = (metadata.vertical ?? DEFAULT_CHECKOUT_VERTICAL).trim().toLowerCase();
  const quoteHash = (metadata.quoteHash ?? DIRECT_DEPOSIT_REFERENCE).trim();

  const intentSlug = declaredIntent && declaredIntent.length > 0 ? declaredIntent : `checkout-${orderId}`.slice(0, 120);
  const verticalOk = VERTICAL_PATTERN.test(vertical);
  const quoteOk = quoteHash === DIRECT_DEPOSIT_REFERENCE || SHA256_PATTERN.test(quoteHash);

  if (!verticalOk || !quoteOk || intentSlug.length < 3) {
    return { ok: false, errorCode: 'METADATA_INVALID' };
  }

  return { ok: true, metadata: { ...metadata, intentSlug, vertical, quoteHash } };
}

/**
 * Lee el Price-Lock declarado por el cliente (opcional). Cuando existe, la
 * cotización se RECALCULA server-side con el mismo motor que la firmó: un hash
 * que no reproduce el cálculo canónico es manipulación (`AMOUNT_MISMATCH`).
 */
function readDeclaredPriceLock(payload: unknown): DeclaredPriceLock | null | 'INVALID' {
  if (payload === undefined || payload === null) return null;
  if (!isRecord(payload)) return 'INVALID';

  const { format, distanceKm, quoteHash } = payload;
  if (typeof format !== 'string' || typeof quoteHash !== 'string') return 'INVALID';
  if (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm) || distanceKm < 0) return 'INVALID';
  if (!SHA256_PATTERN.test(quoteHash)) return 'INVALID';

  return { format, distanceKm, quoteHash };
}
/**
 * Segunda barrera (SEC-1 · defensa en profundidad): se RECALCULA la cotización
 * server-side con el mismo motor que firmó el Price-Lock y se exige que el
 * importe declarado sea exactamente la fianza canónica del SSOT. El cliente no
 * puede "presentar" un presupuesto y cobrar otra cifra.
 */
function verifyDeclaredPriceLock(
  priceLock: DeclaredPriceLock,
  amountCents: number,
): { ok: true; totalBudget: number } | { ok: false; errorCode: StripeAmountRejectionCode } {
  const format =
    priceLock.format === 'trio' || priceLock.format === 'quinteto' ? priceLock.format : 'solista';

  const input: SovereignQuoteInput = {
    format,
    distanceKm: priceLock.distanceKm,
    soundRider: 'standard',
  };

  const verification = verifyAndSignStripeSession({
    input,
    clientHash: priceLock.quoteHash,
    issuedAtTimestamp: Date.now(),
    artistSlug: DEFAULT_CHECKOUT_VERTICAL,
  });

  if (!verification.isValid) {
    return { ok: false, errorCode: 'AMOUNT_MISMATCH' };
  }

  // La única cantidad que el Price-Lock autoriza a cobrar es la fianza SSOT.
  if (amountCents !== CANONICAL_DEPOSIT_CENTS) {
    return { ok: false, errorCode: 'AMOUNT_MISMATCH' };
  }

  return { ok: true, totalBudget: verification.quote.totalBudget };
}



/**
 * Normaliza el payload de checkout. Aquí NO se decide si el importe es válido
 * (eso lo hace `evaluateStripeAmount` sobre el SSOT); sólo se garantiza que la
 * forma es parseable. Un payload que no lo es se rechaza con `INVALID_JSON`.
 */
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

  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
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
  const traceId = randomUUID();
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return reject('INVALID_JSON', 'El cuerpo de la petición no es JSON válido.', 400, traceId);
  }

  const envelope = CheckoutEnvelopeSchema.safeParse(payload);
  if (!envelope.success) {
    return reject('INVALID_PAYLOAD', 'Payload de checkout inválido o incompleto.', 400, traceId);
  }

  const checkout = parseCheckoutRequest(payload);

  if (!checkout) {
    return reject('INVALID_JSON', 'Payload de checkout inválido o incompleto.', 400, traceId);
  }

  // ── BARRERA 1 · MONEDA (lista blanca de la pasarela) ───────────────────────
  if (!isAllowedStripeCurrency(checkout.currency)) {
    return reject('CURRENCY_NOT_ALLOWED', 'Moneda no admitida por la pasarela.');
  }

  // ── BARRERA 2 · IMPORTE CONTRA EL SSOT (céntimos enteros, cero recorte) ────
  const amountDecision = evaluateStripeAmount(checkout.amount, DEFAULT_CHECKOUT_CEILING_CENTS);
  if (!amountDecision.ok) {
    return reject(amountDecision.errorCode, amountDecision.reason);
  }

  const priceLock = readDeclaredPriceLock(isRecord(payload) ? payload.priceLock : undefined);
  if (priceLock === 'INVALID') {
    return reject('AMOUNT_MISMATCH', 'Price-Lock declarado con formato inválido.');
  }

  // ── BARRERA 3 · CATÁLOGO O PRICE-LOCK VERIFICABLE ─────────────────────────
  // Un importe no canónico SOLO se admite si el cliente presenta un Price-Lock
  // que el motor de precios reproduce server-side (misma fianza del SSOT).
  if (!isCanonicalCheckoutAmount(amountDecision.amountCents) && priceLock === null) {
    return reject(
      'AMOUNT_MISMATCH',
      'Importe fuera de catálogo: exige un Price-Lock verificable (payload.priceLock).',
    );
  }

  let verifiedBudgetCents: number | null = null;
  if (priceLock !== null) {
    const verification = verifyDeclaredPriceLock(priceLock, amountDecision.amountCents);
    if (!verification.ok) {
      return reject(verification.errorCode, 'Price-Lock no reproducible contra el motor de precios.');
    }
    verifiedBudgetCents = Math.round(verification.totalBudget * 100);
  }

  // ── BARRERA 4 · METADATA MÍNIMA DEL WEBHOOK (intentSlug/vertical/quoteHash) ─
  const metadataResult = deriveRequiredMetadata(checkout.orderId, checkout.metadata ?? {});
  if (!metadataResult.ok) {
    return reject('METADATA_INVALID', 'metadata.intentSlug / vertical / quoteHash inválidos.');
  }

  const concept =
    checkout.metadata?.concept ||
    checkout.metadata?.productName ||
    `Reserva S-Class EAR OS (${checkout.orderId})`;

  const stripeMetadata: Record<string, string> = {
    ...metadataResult.metadata,
    orderId: checkout.orderId,
    customerEmail: checkout.customerEmail,
    currency: checkout.currency,
    amountCents: String(amountDecision.amountCents),
  };

  if (verifiedBudgetCents !== null) {
    stripeMetadata.totalPresupuestoCents = String(verifiedBudgetCents);
  }

  if (
    !isOwnEarStripeEligible({
      id: checkout.orderId,
      slug: stripeMetadata.providerSlug ?? stripeMetadata.entitySlug ?? stripeMetadata.intentSlug,
      providerId: stripeMetadata.providerId,
      providerSlug: stripeMetadata.providerSlug ?? stripeMetadata.entitySlug,
      providerName: stripeMetadata.providerName,
      concept,
    })
  ) {
    return buildThirdPartyCheckoutDisabledResponse(
      randomUUID(),
      stripeMetadata.providerSlug ?? stripeMetadata.providerName ?? checkout.orderId,
    );
  }

  try {
    const stripeSession = await createCheckoutSession({
      amount: amountDecision.amountCents / 100,
      concept,
      metadata: stripeMetadata,
    });

    if (!stripeSession?.url) {
      return reject('STRIPE_URL_MISSING', 'Stripe no devolvió una URL de pago válida.', 502);
    }

    const session = {
      id: stripeSession.id,
      url: stripeSession.url,
      status: 'pending' as const,
      orderId: checkout.orderId,
      amount: amountDecision.amountCents / 100,
      amountCents: amountDecision.amountCents,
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
    // 503 + código público: el mensaje interno de Stripe NUNCA viaja al cliente.
    console.error('❌ [PAYMENTS_CHECKOUT_STRIPE_ERROR]:', traceId, error instanceof Error ? error.message : 'unknown');
    return reject(
      'STRIPE_CHECKOUT_UNAVAILABLE',
      'La pasarela de pago no está disponible en este momento.',
      503,
      traceId,
    );
  }
}

