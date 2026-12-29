import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { z } from 'zod';
import {
  assertStripeCheckoutItemsAllowed,
  buildThirdPartyCheckoutDisabledResponse,
} from '@/lib/payments/stripe-checkout-whitelist';
import { prisma } from '@/lib/prisma';
import { MultiServiceOrchestrator } from '@/lib/engines/multiServiceOrchestrator';
import { waitUntil } from '@vercel/functions';
import { DEPOSITO_STRIPE_EUR, TARIFA_BASE_SOLISTA_EUR } from '@/lib/constants/ear-os-ssot';
import { eurToCents } from '@/lib/ssot-v15/02-contracts/money.contract';
import { consumeRateLimit } from '@/lib/security/rateLimitGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { stripe } from '@/lib/payments';

const OrchestrateServiceSchema = z.object({
  name: z.string().optional(),
  category: z.string().optional(),
  basePrice: z.coerce.number().finite().nonnegative().optional(),
  unitPrice: z.coerce.number().finite().nonnegative().optional(),
  requirements: z.array(z.string()).optional(),
  providerId: z.string().optional(),
}).strict();

const OrchestrateCheckoutSchema = z.object({
  title: z.string().min(3).default('Producción Nupcial Integral'),
  eventDate: z.string().default(() => new Date().toISOString()),
  clientEmail: z.string().email().default('produccion@ear.com'),
  clientName: z.string().min(2).default('Cliente VIP'),
  location: z.string().default('Madrid'),
  depositOnly: z.boolean().default(false),
  services: z.array(OrchestrateServiceSchema).min(1, 'Se requiere al menos un servicio')
}).strict();

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
  const guard = consumeRateLimit(ip);
  if (!guard.allowed) {
    return NextResponse.json(
      { error: 'Demasiadas peticiones. Inténtalo en unos segundos.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil(guard.retryAfterMs / 1000))),
          'Cache-Control': 'no-store',
        },
      },
    );
  }
  const startTime = Date.now();
  try {
    const body = await req.json();
    const parsed = OrchestrateCheckoutSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues }, { status: 400 });
    }

    const data = parsed.data;

    const whitelistVerdict = assertStripeCheckoutItemsAllowed(
      data.services.map((s) => ({
        providerId: s.providerId,
        slug: s.providerId,
        providerSlug: s.providerId,
        name: s.name,
        category: s.category,
      })),
    );
    if (!whitelistVerdict.allowed) {
      return buildThirdPartyCheckoutDisabledResponse(randomUUID(), whitelistVerdict.rejectedItem);
    }

    const normalizedServices = data.services.map((s: any, idx: number) => {
      const cleanName = (s.name || `Servicio ${idx + 1}`)
        .replace(/\.[a-zA-Z0-9]+$/, '')
        .replace(/\[.*?\]/g, '')
        .replace(/_/g, ' ')
        .trim();

      return {
        category: s.category || 'PRODUCTION_SERVICE',
        basePrice: Number(s.basePrice || s.unitPrice || TARIFA_BASE_SOLISTA_EUR),
        name: cleanName,
        requirements: Array.isArray(s.requirements) ? s.requirements : ['Rider Estándar homologado (12 W/pax)'],
        providerId: s.providerId || undefined
      };
    });

    const orchestrationResult = await MultiServiceOrchestrator.orchestrateProduction({
      title: data.title,
      eventDate: data.eventDate,
      clientEmail: data.clientEmail,
      clientName: data.clientName,
      location: data.location,
      services: normalizedServices
    });

    const amountInCents = data.depositOnly
      ? eurToCents(DEPOSITO_STRIPE_EUR)
      : eurToCents(orchestrationResult.totalBudget);
    const origin = req.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3007';

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      customer_email: data.clientEmail,
      success_url: `${origin}/boda/reserva-confirmada?session_id={CHECKOUT_SESSION_ID}&production_id=${orchestrationResult.productionId}`,
      cancel_url: `${origin}/boda/revisar-presupuesto?production_id=${orchestrationResult.productionId}&status=recovered`,
      line_items: [{
        price_data: {
          currency: 'eur',
          product_data: {
            name: data.depositOnly ? `Reserva de Fecha: ${data.title}` : `Producción Técnica y Artística: ${data.title}`,
            description: `Gestión integral de ${orchestrationResult.servicesCount} partidas garantizadas.`,
          },
          unit_amount: amountInCents,
        },
        quantity: 1,
      }],
      metadata: {
        productionEventId: orchestrationResult.productionId,
        isDeposit: data.depositOnly ? 'true' : 'false'
      }
    });

    waitUntil(
      prisma.productionEvent.update({
        where: { id: orchestrationResult.productionId },
        data: {
          status: 'CHECKOUT_SESSION_CREATED',
          metadata: {
            checkoutSessionId: session.id,
            checkoutUrl: session.url,
            isDeposit: data.depositOnly,
            servicesCount: orchestrationResult.servicesCount,
            orchestrationLatencyMs: Date.now() - startTime
          }
        }
      }).catch(err => console.error('[API/orchestrate] Error Background:', err))
    );

    return NextResponse.json({
      success: true,
      productionId: orchestrationResult.productionId,
      checkoutUrl: session.url,
      totalBudget: orchestrationResult.totalBudget,
      executionTimeMs: Date.now() - startTime
    }, { status: 201 });

  } catch (error: unknown) {
    console.error('[API/orchestrate] Error:', error);
    return NextResponse.json({ error: 'Error interno al orquestar el checkout.' }, { status: 500 });
  }
}
