import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import crypto from 'crypto';
import { z } from 'zod';
import { OccasionCategory, MusicalGenre } from '@/lib/types/digital-products';
import { stripe } from '@/lib/payments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DigitalCheckoutSchema = z.object({
  ocasion: z.string().trim().max(80).optional().default('cumpleanos'),
  genero: z.string().trim().max(80).optional().default('bolero'),
  tono: z.string().trim().max(80).optional().default('emotivo'),
  protagonista: z.string().trim().min(1, 'El protagonista es obligatorio.').max(160),
  quienRegala: z.string().trim().max(160).optional().default('Anónimo'),
  detalles: z.string().trim().min(1, 'Los detalles son obligatorios.').max(2000),
  videoUpsell: z.boolean().optional().default(false),
  expressUpsell: z.boolean().optional().default(false),
  karaokeUpsell: z.boolean().optional().default(false),
});

const OCCASION_NAMES: Record<OccasionCategory, string> = {
  cumpleanos: 'Cumpleaños Especial',
  aniversario: 'Aniversario de Pareja',
  boda_votos: 'Votos Nupciales Cantados',
  boda_baile: 'Primer Baile Nupcial',
  bodas_oro_plata: 'Bodas de Oro / Plata',
  pedida_mano: 'Pedida de Mano Sorpresa',
  jubilacion: 'Homenaje de Jubilación',
  homenaje_padres: 'Día de la Madre / Padre',
  in_memoriam: 'In Memoriam (Tributo a la Memoria)',
  agradecimiento: 'Carta de Gratitud Eterna'
};

const GENRE_NAMES: Record<MusicalGenre, string> = {
  ranchera: 'Ranchera Imperial (Mariachi de Gala)',
  bolero: 'Bolero Clásico Romántico',
  balada: 'Balada de Autor',
  crossover_lirico: 'Crossover Sinfónico (Tenor Lírico)',
  pop_acustico: 'Pop Acústico Íntimo (Piano & Cuerdas)',
  vals_matrimonial: 'Vals Matrimonial Ceremonial',
  rumba_fiesta: 'Rumba Festiva & Fusión'
};

export async function POST(req: NextRequest) {
  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = DigitalCheckoutSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'Faltan datos requeridos o son inválidos.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const {
      ocasion,
      genero,
      tono,
      protagonista,
      quienRegala,
      videoUpsell,
      expressUpsell,
      karaokeUpsell,
    } = parsed.data;

    const basePrice = 4900;
    const videoPrice = videoUpsell ? 4900 : 0;
    const expressPrice = expressUpsell ? 2900 : 0;
    const karaokePrice = karaokeUpsell ? 1500 : 0;
    const totalAmount = basePrice + videoPrice + expressPrice + karaokePrice;

    const orderId = `EAR-SONG-${Date.now()}`;
    const priceLockHash = crypto
      .createHash('sha256')
      .update(`${orderId}-${totalAmount}-${process.env.STRIPE_SECRET_KEY || ''}`)
      .digest('hex');

    const origin = req.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3007';

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
      {
        price_data: {
          currency: 'eur',
          product_data: {
            name: `Canción de Autor: ${OCCASION_NAMES[ocasion as OccasionCategory] || 'Personalizada'}`,
            description: `Género: ${GENRE_NAMES[genero as MusicalGenre] || genero} | Para: ${protagonista} (De: ${quienRegala || 'Anónimo'})`,
          },
          unit_amount: basePrice,
        },
        quantity: 1,
      }
    ];

    if (videoUpsell) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: {
            name: 'Videoclip Cinemático S-Class con Fotografías',
            description: 'Montaje de estudio con etalonaje, transiciones y subtítulos sincronizados',
          },
          unit_amount: videoPrice,
        },
        quantity: 1,
      });
    }

    if (expressUpsell) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: {
            name: 'Producción Prioritaria Express 24h',
            description: 'Grabación y mezcla preferente en cabina con entrega en menos de 24 horas',
          },
          unit_amount: expressPrice,
        },
        quantity: 1,
      });
    }

    if (karaokeUpsell) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: {
            name: 'Pista Instrumental Sin Voz (Karaoke HD)',
            description: 'Audio masterizado sin la voz solista para interpretación personal en directo',
          },
          unit_amount: karaokePrice,
        },
        quantity: 1,
      });
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      success_url: `${origin}/boda/reserva-confirmada?session_id={CHECKOUT_SESSION_ID}&order_id=${orderId}`,
      cancel_url: `${origin}/encargos?status=cancelled`,
      line_items: lineItems,
      metadata: {
        orderId,
        tipo: 'CANCIÓN_DIGITAL_AUTOR',
        protagonista,
        ocasion,
        genero,
        tono,
        priceLockHash
      }
    }, { idempotencyKey: priceLockHash });

    return NextResponse.json({ ok: true, url: session.url });
  } catch (error: unknown) {
    const stripeErr = error as { type?: string } | null;
    if (stripeErr?.type === 'StripeInvalidRequestError') {
      return NextResponse.json(
        { ok: false, errorCode: 'STRIPE_INVALID_REQUEST', error: 'Parámetros rechazados por Stripe.' },
        { status: 400 },
      );
    }
    console.error('[STRIPE DIGITAL ERROR]', error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json(
      { ok: false, errorCode: 'STRIPE_DIGITAL_CHECKOUT_ERROR', error: 'Error en pasarela de checkout.' },
      { status: 500 },
    );
  }
}
