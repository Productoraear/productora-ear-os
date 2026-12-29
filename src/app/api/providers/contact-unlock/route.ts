import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { getStripe } from '@/lib/payments';
import {
  CLIENT_CONTACT_UNLOCK_CENTS,
  CLIENT_CREDIT_COOKIE_NAME,
  generateOpaqueClientToken,
  getClientCreditSummary,
  isValidOpaqueClientToken,
  recordPendingContactUnlock,
  verifyUnlockAndSyncSession,
} from '@/lib/payments/client-credit-store';
import { lookupRawProviderPhone } from '@/lib/providers/directory-search-server';
import { evaluateIslandTerritory } from '@/lib/providers/islands-highticket-rules';
import {
  buildThirdPartyCheckoutDisabledResponse,
  isOwnEarStripeEligible,
} from '@/lib/payments/stripe-checkout-whitelist';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ContactUnlockPostSchema = z.object({
  providerSlug: z.string().trim().min(1, 'providerSlug requerido').max(160),
  providerName: z.string().trim().min(1, 'providerName requerido').max(160),
  province: z.string().trim().max(80).optional(),
  clientEmail: z.string().trim().email('Email inválido').max(160).optional(),
  returnPath: z.string().trim().max(240).optional().default('/proveedores'),
});

const ContactUnlockGetSchema = z.object({
  providerSlug: z.string().trim().min(1, 'providerSlug requerido').max(160),
  sessionId: z.string().trim().min(10).max(200).optional(),
});

function buildClientTokenCookieHeader(token: string) {
  return {
    name: CLIENT_CREDIT_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const { searchParams } = new URL(request.url);
  const parsed = ContactUnlockGetSchema.safeParse({
    providerSlug: searchParams.get('providerSlug') ?? '',
    sessionId: searchParams.get('sessionId') ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: parsed.error.issues[0]?.message ?? 'Parámetros inválidos.',
        traceId,
      },
      { status: 400 },
    );
  }

  const cookieToken = request.cookies.get(CLIENT_CREDIT_COOKIE_NAME)?.value;
  const { providerSlug, sessionId } = parsed.data;

  const isUnlocked = await verifyUnlockAndSyncSession({
    stripeSessionId: sessionId,
    providerSlug,
    clientToken: cookieToken,
  });

  if (!isUnlocked) {
    const summary = await getClientCreditSummary(cookieToken);
    return NextResponse.json(
      {
        ok: true,
        unlocked: false,
        providerSlug,
        revealedPhone: null,
        clientCreditBalanceCents: summary.balanceCents,
        traceId,
      },
      { status: 200 },
    );
  }

  const revealedPhone = await lookupRawProviderPhone(providerSlug);
  const summary = await getClientCreditSummary(cookieToken);
  const activeUnlock = summary.unlocks.find(
    (u) => u.providerSlug === providerSlug,
  );

  return NextResponse.json(
    {
      ok: true,
      unlocked: true,
      providerSlug,
      revealedPhone: revealedPhone ?? CENTRALITA_EAR_OS,
      guaranteeDeadlineAt: activeUnlock?.guaranteeDeadlineAt ?? null,
      clientCreditBalanceCents: summary.balanceCents,
      discountNotice:
        'Tus 10,00 € quedan acreditados automáticamente como descuento si reservas en /presupuesto o si el proveedor no responde en 48 h.',
      traceId,
    },
    { status: 200 },
  );
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = ContactUnlockPostSchema.safeParse(rawBody);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: parsed.error.issues[0]?.message ?? 'Datos inválidos para desbloqueo.',
        traceId,
      },
      { status: 400 },
    );
  }

  const { providerSlug, providerName, province, clientEmail, returnPath } = parsed.data;
  if (
    !isOwnEarStripeEligible({
      id: providerSlug,
      slug: providerSlug,
      providerSlug,
      providerName,
      name: providerName,
    })
  ) {
    return buildThirdPartyCheckoutDisabledResponse(traceId, providerSlug);
  }
  const islandProtocol = evaluateIslandTerritory(province);
  if (islandProtocol.instantCheckoutBlocked) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'ISLANDS_LOGISTICS_CONSULT_REQUIRED',
        error: islandProtocol.message,
        centralitaPhone: islandProtocol.centralitaPhone,
        traceId,
      },
      { status: 409 },
    );
  }

  const safeReturnPath =
    returnPath.startsWith('/') && !returnPath.startsWith('//')
      ? returnPath.split('?')[0]
      : '/proveedores';

  const existingToken = request.cookies.get(CLIENT_CREDIT_COOKIE_NAME)?.value;
  const clientToken = isValidOpaqueClientToken(existingToken)
    ? existingToken
    : generateOpaqueClientToken();

  const origin =
    request.headers.get('origin') ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'http://localhost:3007';

  const separator = safeReturnPath.includes('?') ? '&' : '?';
  const successUrl = `${origin}${safeReturnPath}${separator}unlock_session={CHECKOUT_SESSION_ID}&unlocked=${encodeURIComponent(providerSlug)}`;
  const cancelUrl = `${origin}${safeReturnPath}`;

  try {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      ...(clientEmail ? { customer_email: clientEmail } : {}),
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: `Desbloqueo de contacto directo — ${providerName}`,
              description:
                'Garantía 48 h ante no respuesta o falta de disponibilidad y saldo 100 % descontable al confirmar en Productora EAR.',
            },
            unit_amount: CLIENT_CONTACT_UNLOCK_CENTS,
          },
          quantity: 1,
        },
      ],
      metadata: {
        type: 'CONTACT_UNLOCK_10EUR',
        providerSlug,
        providerName,
        clientToken,
        returnPath: safeReturnPath,
        quoteHash: 'DIRECT_DEPOSIT',
        vertical: 'bodas',
        intentSlug: `unlock-${providerSlug}`.slice(0, 120),
        traceId,
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    if (!session.url) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'STRIPE_URL_MISSING',
          error: 'La pasarela de pago no devolvió una sesión válida.',
          traceId,
        },
        { status: 502 },
      );
    }

    await recordPendingContactUnlock({
      traceId,
      providerSlug,
      clientToken,
      clientEmail,
      stripeSessionId: session.id,
    });

    const response = NextResponse.json(
      {
        ok: true,
        id: session.id,
        url: session.url,
        amountCents: CLIENT_CONTACT_UNLOCK_CENTS,
        guaranteeHours: 48,
        traceId,
      },
      { status: 201 },
    );
    response.cookies.set(buildClientTokenCookieHeader(clientToken));
    return response;
  } catch (err: unknown) {
    console.error(
      '[CONTACT_UNLOCK_10EUR]',
      traceId,
      err instanceof Error ? err.message : 'UNKNOWN',
    );
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'STRIPE_CHECKOUT_UNAVAILABLE',
        error: `No se pudo iniciar el desbloqueo opcional. Puedes consultar gratis en Centralita (${CENTRALITA_EAR_OS}).`,
        traceId,
      },
      { status: 503 },
    );
  }
}
