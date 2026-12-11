import { NextResponse } from 'next/server';
import { createProviderCardSetupSession } from '@/app/actions/vipCheckoutActions';
import { isAllowedSetupIntentUsage } from '@/lib/payments/stripe-amount-guard';

export const dynamic = 'force-dynamic';

export const runtime = 'nodejs';

/** Longitud máxima de los identificadores que viajan a Stripe metadata. */
const MAX_ID_LENGTH = 120;

/** Email de contacto: formato mínimo compatible (sin espacios ni `@` sueltos). */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Identificador Stripe-safe: alfanumérico con `-`/`_`, longitud acotada. */
const IDENTIFIER_PATTERN = /^[A-Za-z0-9_-]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Rechazo determinista: SIEMPRE HTTP 400 con `errorCode` público. */
function reject(errorCode: string, details: string, status: 400 | 503 = 400) {
  return NextResponse.json({ ok: false, error: errorCode, errorCode, details }, { status });
}

function normalizeIdentifier(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_ID_LENGTH) return null;
  return IDENTIFIER_PATTERN.test(trimmed) ? trimmed : null;
}

/**
 * 💳 API SETUP-INTENT: AUTORIZACIÓN DE TARJETA BANCARIA DE FINCA / PROVEEDOR
 * Facturación agrupada a final de mes sin fricción (10 € por cita confirmada en agenda).
 *
 * P0-1 · El payload se valida de verdad: identificadores Stripe-safe, email con
 * formato y modo 3-D Secure de la lista blanca. Todo rechazo es HTTP 400 con
 * `errorCode` público; jamás un 500 con `error.message` interno.
 */
export async function POST(req: Request) {
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return reject('INVALID_JSON', 'El cuerpo de la petición no es JSON válido.');
  }

  if (!isRecord(payload)) {
    return reject('INVALID_JSON', 'Payload de setup-intent inválido o incompleto.');
  }

  const fincaId = normalizeIdentifier(payload.fincaId);
  const fincaName = normalizeIdentifier(payload.fincaName);
  if (fincaId === null || fincaName === null) {
    return reject(
      'INVALID_JSON',
      'fincaId y fincaName son obligatorios y deben ser identificadores válidos.',
    );
  }

  const rawContactEmail = payload.contactEmail;
  let contactEmail: string | undefined;
  if (rawContactEmail !== undefined && rawContactEmail !== null && rawContactEmail !== '') {
    if (typeof rawContactEmail !== 'string' || !EMAIL_PATTERN.test(rawContactEmail.trim())) {
      return reject('INVALID_JSON', 'contactEmail no tiene un formato válido.');
    }
    contactEmail = rawContactEmail.trim().toLowerCase();
  }

  const usage = payload.usage;
  if (usage !== undefined && !isAllowedSetupIntentUsage(usage)) {
    return reject('INVALID_JSON', 'usage debe ser "on_session" u "off_session".');
  }

  try {
    const session = await createProviderCardSetupSession({ fincaId, fincaName, contactEmail });
    return NextResponse.json({ url: session.url, sessionId: session.sessionId });
  } catch (error: unknown) {
    // 503 + código público: el mensaje interno de Stripe NUNCA viaja al cliente.
    console.error('❌ [SETUP INTENT ERROR]:', error instanceof Error ? error.message : 'unknown');
    return reject(
      'SETUP_INTENT_UNAVAILABLE',
      'La pasarela de pago no está disponible en este momento.',
      503,
    );
  }
}
