import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { createCheckoutSession } from '@/lib/payments';
import {
  buildThirdPartyCheckoutDisabledResponse,
  isOwnEarStripeEligible,
} from '@/lib/payments/stripe-checkout-whitelist';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import {
  DEFAULT_CHECKOUT_CEILING_CENTS,
  evaluateStripeAmount,
  isCanonicalCheckoutAmount,
  type StripeAmountRejectionCode,
} from '@/lib/payments/stripe-amount-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// ============================================================================
// 💳 STRIPE SESSION HANDLER (S-CLASS)
// ============================================================================
// P0-1 · El importe NO se acepta porque el cliente lo envíe: se valida contra
// el SSOT en céntimos enteros (`stripe-amount-guard.ts`). Todo rechazo es
// HTTP 400 + `errorCode` público; cero 500 con `error.message` interno.

interface CreateSessionBody {
  amount: number;
  concept: string;
  clientName?: string;
  clientPhone?: string;
  metadata?: Record<string, string | number | undefined>;
}

/** Vertical canónica por defecto del checkout genérico (la del SSOT). */
const DEFAULT_CHECKOUT_VERTICAL = 'bodas';

/** Referencia de Price-Lock cuando el cobro es la fianza directa del SSOT. */
const DIRECT_DEPOSIT_REFERENCE = 'DIRECT_DEPOSIT';

/** Huella SHA-256 hex (64 caracteres) emitida por el motor de precios. */
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

/** Formato de las verticales universales del SSOT (kebab-case ASCII). */
const VERTICAL_PATTERN = /^[a-z][a-z-]{2,40}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Rechazo determinista: SIEMPRE HTTP 400 con `errorCode` público. */
function reject(errorCode: StripeAmountRejectionCode | string, details: string, status: 400 | 503 = 400) {
  return NextResponse.json({ ok: false, error: errorCode, errorCode, details }, { status });
}

/**
 * Metadata mínima obligatoria para que el webhook persista la venta sin
 * inventar datos. `intentSlug` se deriva del pedido real (`metadata.orderId` o
 * el hash de la cotización), nunca de un literal vacío.
 */
function normalizeMinimumMetadata(
  metadata: Record<string, string>,
): { ok: true; metadata: Record<string, string> } | { ok: false } {
  const quoteHash = (metadata.quoteHash ?? DIRECT_DEPOSIT_REFERENCE).trim();
  const quoteOk = quoteHash === DIRECT_DEPOSIT_REFERENCE || SHA256_PATTERN.test(quoteHash);
  if (!quoteOk) return { ok: false };

  const vertical = (metadata.vertical ?? DEFAULT_CHECKOUT_VERTICAL).trim().toLowerCase();
  if (!VERTICAL_PATTERN.test(vertical)) return { ok: false };

  const orderRef = (metadata.orderId ?? metadata.bookingId ?? '').trim();
  const declaredIntent = metadata.intentSlug?.trim();
  const fallbackIntent = `checkout-${quoteHash.slice(0, 12)}`;
  const intentSlug =
    declaredIntent && declaredIntent.length >= 3
      ? declaredIntent
      : orderRef.length >= 3
        ? `checkout-${orderRef}`.slice(0, 120)
        : fallbackIntent;

  return { ok: true, metadata: { ...metadata, intentSlug, vertical, quoteHash } };
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reject('INVALID_JSON', 'El cuerpo de la petición no es JSON válido.');
  }

  if (!isRecord(body)) {
    return reject('INVALID_JSON', 'Payload de checkout inválido o incompleto.');
  }

  const { amount, concept, metadata, clientName, clientPhone } = body as unknown as CreateSessionBody;

  if (typeof concept !== 'string' || concept.trim().length === 0) {
    return reject('INVALID_JSON', 'El concepto del cobro es obligatorio.');
  }

  // ── BARRERA · IMPORTE CONTRA EL SSOT (céntimos enteros, cero recorte) ──────
  // Cubre explícitamente 0,004 € (→ 0 cts), 1 € (fuera de catálogo), 0 €,
  // negativos, `NaN`, `Infinity` y texto.
  const amountDecision = evaluateStripeAmount(amount, DEFAULT_CHECKOUT_CEILING_CENTS);
  if (!amountDecision.ok) {
    return reject(amountDecision.errorCode, amountDecision.reason);
  }

  if (!isCanonicalCheckoutAmount(amountDecision.amountCents)) {
    return reject(
      'AMOUNT_MISMATCH',
      'Importe fuera de catálogo: no corresponde a ninguna tarifa canónica del SSOT.',
    );
  }

  // Normalización de metadata a string (Stripe exige valores string).
  const rawMetadata: Record<string, string> = metadata
    ? Object.fromEntries(Object.entries(metadata).map(([key, value]) => [key, String(value)]))
    : {};

  const minimumMetadata = normalizeMinimumMetadata(rawMetadata);
  if (!minimumMetadata.ok) {
    return reject('METADATA_INVALID', 'metadata.intentSlug / vertical / quoteHash inválidos.');
  }

  const stripeMetadata: Record<string, string> = {
    ...minimumMetadata.metadata,
    amountCents: String(amountDecision.amountCents),
  };

  const proveedor = metadata?.providerName ?? metadata?.format;
  const fecha = metadata?.eventDate;

  if (
    !isOwnEarStripeEligible({
      id: stripeMetadata.orderId ?? stripeMetadata.providerId,
      slug: stripeMetadata.providerSlug ?? stripeMetadata.entitySlug ?? stripeMetadata.intentSlug,
      providerId: stripeMetadata.providerId,
      providerSlug: stripeMetadata.providerSlug ?? stripeMetadata.entitySlug,
      providerName: stripeMetadata.providerName,
      concept: concept.trim(),
    })
  ) {
    return buildThirdPartyCheckoutDisabledResponse(
      randomUUID(),
      stripeMetadata.providerSlug ?? stripeMetadata.providerName ?? concept.trim(),
    );
  }

  // 🔔 N8N STRIPE PRICE-LOCK & CALL-CENTER INTAKE (Non-blocking / 0 leads huérfanos)
  fireAndForgetN8n('stripe-price-lock', {
    source: 'checkout-presupuesto',
    amount: amountDecision.amountCents / 100,
    amountCents: amountDecision.amountCents,
    concept: concept.trim(),
    clientName: clientName ?? null,
    clientPhone: clientPhone ?? null,
    proveedor: proveedor != null ? String(proveedor) : concept.trim(),
    eventDate: fecha != null ? String(fecha) : null,
    metadata: stripeMetadata,
    createdAt: new Date().toISOString(),
  });

  fireAndForgetN8n('call-center-intake', {
    source: 'checkout-presupuesto',
    proveedor: proveedor != null ? String(proveedor) : concept.trim(),
    nombre: clientName ?? null,
    telefono: clientPhone ?? null,
    email: null,
    fecha: fecha != null ? String(fecha) : null,
    invitados: null,
    createdAt: new Date().toISOString(),
  });

  try {
    // Creación real vía SDK con céntimos ya validados.
    const session = await createCheckoutSession({
      amount: amountDecision.amountCents / 100,
      concept: concept.trim(),
      metadata: stripeMetadata,
    });

    return NextResponse.json({
      id: session.id,
      url: session.url,
      status: 'READY',
      amountCents: amountDecision.amountCents,
    });
  } catch (error: unknown) {
    // 503 + código público: el mensaje interno de Stripe NUNCA viaja al cliente.
    console.error('❌ [STRIPE_API_FAILURE]:', error instanceof Error ? error.message : 'unknown');
    return reject(
      'STRIPE_SESSION_UNAVAILABLE',
      'La pasarela de pago no está disponible en este momento.',
      503,
    );
  }
}
