import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { stripe } from '@/lib/payments';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import { CENTRALITA } from '@/lib/phone-constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Importe de PRUEBA de pasarela (1,00 €): NO es el depósito canónico. */
const TEST_DEPOSIT_CENTS = 1 * 100;

const Test1EurSchema = z.object({
  clientPhone: z.string().trim().max(40).optional(),
  clientName: z.string().trim().max(160).optional(),
  eventDate: z.string().trim().max(32).optional(),
  signature: z.string().max(500).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
});

export async function POST(req: NextRequest) {
  try {
    const rawBody: unknown = await req.json().catch(() => null);
    if (rawBody !== null && typeof rawBody !== 'object') {
      return NextResponse.json(
        { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'El cuerpo debe ser un objeto JSON válido.' },
        { status: 400 },
      );
    }
    const parsed = Test1EurSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'Datos inválidos para la prueba de pasarela.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const body = parsed.data;
    const clientPhone =
      body.clientPhone && body.clientPhone.length > 0
        ? body.clientPhone
        : CENTRALITA.phone;
    const clientName = body.clientName && body.clientName.length > 0 ? body.clientName : 'Cliente VIP';
    const eventDate = body.eventDate && body.eventDate.length > 0 ? body.eventDate : '2026-10-31';
    const format = 'Edwin Agudelo (Solista Premium con pistas de estudio)';
    const clientSignatureData = body.signature ?? 'BIOMETRIC_PRE_VERIFIED';

    const orderId = `EAR-VIP-1EUR-${Date.now()}`;
    const secretSeed = process.env.STRIPE_SECRET_KEY || 'ear_os_price_lock_seed';
    
    // Hash inmutable SHA-256 del contrato bilateral
    const contractSha256 = crypto
      .createHash('sha256')
      .update(`${orderId}:${clientPhone}:${eventDate}:${format}:${TEST_DEPOSIT_CENTS}:${clientSignatureData}:${secretSeed}`)
      .digest('hex');

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://productoraear.com';

    // Crear sesión de Stripe Checkout real de 1,00 €
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      success_url: `${baseUrl}/reservar/test-1eur?status=success&orderId=${orderId}&hash=${contractSha256.slice(0, 16)}`,
      cancel_url: `${baseUrl}/reservar/test-1eur?status=cancelled&orderId=${orderId}`,
      customer_email: body.email && body.email.length > 0 ? body.email : undefined,
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: `Bloqueo Price-Lock 1,00 € · Edwin Agudelo (${eventDate})`,
              description: `Contrato Pre-Firmado · Solista Premium con pistas de estudio · Tel: ${clientPhone} · Hash: ${contractSha256.slice(0, 12)}`,
              images: ['https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=800&auto=format&fit=crop'],
            },
            unit_amount: TEST_DEPOSIT_CENTS,
          },
          quantity: 1,
        },
      ],
      metadata: {
        orderId,
        type: 'TEST_1EUR_PRICE_LOCK_CONTRACT',
        clientPhone,
        clientName,
        eventDate,
        format,
        contractSha256,
        depositAmountEur: '1.00',
        split: '80_ARTIST_10_INFRA_10_VIMUME',
      },
    }, { idempotencyKey: contractSha256 });

    // Despacho no bloqueante al clúster n8n
    fireAndForgetN8n('stripe-price-lock', {
      event: 'test_1eur_session_created',
      orderId,
      contractSha256,
      clientPhone,
      clientName,
      eventDate,
      format,
      sessionId: session.id,
      checkoutUrl: session.url,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      orderId,
      contractSha256,
      checkoutUrl: session.url,
    });
  } catch (err: unknown) {
    const stripeErr = err as { type?: string } | null;
    if (stripeErr?.type === 'StripeInvalidRequestError') {
      return NextResponse.json(
        { ok: false, errorCode: 'STRIPE_INVALID_REQUEST', error: 'Parámetros rechazados por Stripe.' },
        { status: 400 },
      );
    }
    console.error('[API TEST 1EUR ERROR]', err instanceof Error ? err.message : 'UNKNOWN');
    return NextResponse.json(
      { ok: false, errorCode: 'TEST_1EUR_SESSION_FAILED', error: 'Error creando sesión de prueba.' },
      { status: 500 },
    );
  }
}
