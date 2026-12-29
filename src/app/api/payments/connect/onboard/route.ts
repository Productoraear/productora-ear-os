import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { stripe } from '@/lib/payments';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { requireAdmin } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ConnectOnboardSchema = z.object({
  providerId: z.string().trim().min(1, 'providerId obligatorio.').max(120),
  email: z.string().trim().email('Email inválido.').max(160),
});

/**
 * 🏦 STRIPE CONNECT ONBOARDING API ROUTE (P1-12)
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = ConnectOnboardSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'Se requiere providerId y email válidos para onboarding de Stripe Connect.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const { providerId, email } = parsed.data;

    // 1. Verificar que el proveedor existe y está verificado
    const provider = await prisma.providerProfile.findUnique({
      where: { id: providerId },
      select: {
        id: true,
        name: true,
        isVerified: true,
        stripeAccountId: true,
        stripeConnected: true,
      },
    });

    if (!provider) {
      return NextResponse.json(
        { ok: false, errorCode: 'PROVIDER_NOT_FOUND', error: 'Proveedor no encontrado.' },
        { status: 404 },
      );
    }

    if (!provider.isVerified) {
      logger.warn({ event: 'CONNECT_ONBOARD_REJECTED_UNVERIFIED', providerId });
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'PROVIDER_UNVERIFIED',
          error: 'VETO: Solo proveedores verificados pueden iniciar onboarding bancario.',
        },
        { status: 403 },
      );
    }

    // 2. Si ya tiene cuenta Stripe, reusar
    let stripeAccountId = provider.stripeAccountId;

    if (!stripeAccountId) {
      const account = await stripe.accounts.create(
        {
          type: 'express',
          email,
          country: 'ES',
          capabilities: {
            card_payments: { requested: true },
            transfers: { requested: true },
          },
          metadata: {
            earProviderId: providerId,
            providerName: provider.name,
          },
        },
        { idempotencyKey: `connect-acct-${providerId}` },
      );

      stripeAccountId = account.id;

      // Persistir el accountId en el perfil
      await prisma.providerProfile.update({
        where: { id: providerId },
        data: { stripeAccountId },
      });

      logger.info({
        event: 'CONNECT_ACCOUNT_CREATED',
        stripeAccountId,
        providerId,
      });
    }

    // 3. Generar Account Link para onboarding KYC
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://productoraear.com';

    const accountLink = await stripe.accountLinks.create({
      account: stripeAccountId,
      refresh_url: `${baseUrl}/admin/nexus?connect=refresh`,
      return_url: `${baseUrl}/admin/nexus?connect=success&account_id=${stripeAccountId}`,
      type: 'account_onboarding',
    });

    logger.info({
      event: 'CONNECT_ONBOARDING_LINK_GENERATED',
      providerId,
      stripeAccountId,
    });

    return NextResponse.json({
      ok: true,
      success: true,
      accountId: stripeAccountId,
      url: accountLink.url,
    });
  } catch (error: unknown) {
    const errObj = error as { type?: string; code?: string } | null;
    if (errObj?.type === 'StripeInvalidRequestError') {
      return NextResponse.json(
        { ok: false, errorCode: 'STRIPE_INVALID_REQUEST', error: 'Parámetros rechazados por Stripe Connect.' },
        { status: 400 },
      );
    }
    if (errObj?.code === 'P2002') {
      return NextResponse.json(
        { ok: false, errorCode: 'CONNECT_ACCOUNT_CONFLICT', error: 'Cuenta Connect duplicada para el proveedor.' },
        { status: 409 },
      );
    }
    if (errObj?.code === 'P2025') {
      return NextResponse.json(
        { ok: false, errorCode: 'PROVIDER_NOT_FOUND', error: 'Proveedor no encontrado.' },
        { status: 404 },
      );
    }
    logger.error({
      event: 'CONNECT_ONBOARD_ERROR',
      error: error instanceof Error ? error.message : 'UNKNOWN',
    });
    return NextResponse.json(
      { ok: false, errorCode: 'CONNECT_ONBOARD_INTERNAL_ERROR', error: 'Fallo interno en pasarela Connect.' },
      { status: 500 },
    );
  }
}
