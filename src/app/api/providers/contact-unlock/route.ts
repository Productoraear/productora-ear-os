import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { createCheckoutSession } from '@/lib/payments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CONTACT_UNLOCK_CENTS = 1000; // 10,00 € opcional aprobado por CEO

const ContactUnlockSchema = z.object({
  providerSlug: z.string().trim().min(1, 'providerSlug requerido').max(160),
  providerName: z.string().trim().min(1, 'providerName requerido').max(160),
  returnPath: z.string().trim().max(240).optional().default('/proveedores'),
});

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = ContactUnlockSchema.safeParse(rawBody);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: parsed.error.issues[0]?.message ?? 'Datos inválidos para desbloqueo.',
        traceId,
      },
      { status: 400 }
    );
  }

  const { providerSlug, providerName, returnPath } = parsed.data;
  const safeReturnPath = returnPath.startsWith('/') ? returnPath : '/proveedores';

  try {
    const session = await createCheckoutSession({
      amount: Math.round(CONTACT_UNLOCK_CENTS) / 100,
      concept: `Desbloqueo opcional de contacto directo (${providerName})`,
      metadata: {
        type: 'CONTACT_UNLOCK_10EUR',
        providerSlug,
        providerName,
        returnPath: safeReturnPath,
        traceId,
      },
    });

    if (!session?.url) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'STRIPE_URL_MISSING',
          error: 'La pasarela de pago no devolvió una sesión válida.',
          traceId,
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        id: session.id,
        url: session.url,
        amountCents: CONTACT_UNLOCK_CENTS,
        traceId,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error('[CONTACT_UNLOCK_10EUR]', traceId, err instanceof Error ? err.message : 'UNKNOWN');
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'STRIPE_CHECKOUT_UNAVAILABLE',
        error: 'No se pudo iniciar el desbloqueo opcional. Puedes consultar gratis en Centralita (+34 693 693 048).',
        traceId,
      },
      { status: 503 }
    );
  }
}
