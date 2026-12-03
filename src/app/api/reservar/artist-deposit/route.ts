import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { checkDateAvailability } from '@/lib/availability/atomicDateLockEngine';
import {
  computeArtistDepositSettlement,
  isPacienteCero,
} from '@/lib/payments/artist-deposit-settlement';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { stripe } from '@/lib/payments';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * 💳 /api/reservar/artist-deposit — PASARELA ENTERPRISE READY-TO-BILL (§3)
 * ════════════════════════════════════════════════════════════════════════════
 * Régimen del importe (motor único `artist-deposit-settlement.ts`, cero deriva):
 *  · `artistId === 'edwin-agudelo'` → 50 % del presupuesto en céntimos enteros
 *    = Math.round((tarifaBase + suplementoKm + suplementoHotel) * 0.50 * 100).
 *  · Terceros del directorio → fianza fija de 100,00 € (10 000 céntimos).
 * `metadata` SIEMPRE poblada (clientName, clientPhone, occasionSlug, eventDate,
 * municipality, selectedSongs, centralitaContact) para que el comprobante de
 * Stripe y la factura mercantil correlativa sean trazables (JUR-1 · INV-14).
 * ════════════════════════════════════════════════════════════════════════════
 */

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      artistId,
      artistName,
      fecha,
      horaTramo,
      formato,
      distanciaKm = 0,
      municipio = '',
      totalEstimado,
      suplementoKmEur,
      suplementoHotelEur = 0,
      tarifaBaseEur,
      selectedSongs,
      clientName,
      clientPhone,
      occasionSlug,
      occasion
    } = body;

    if (!artistName) {
      return NextResponse.json(
        { error: 'Datos de reserva incompletos (artista requerido)' },
        { status: 400 }
      );
    }

    // 1. Chequeo atómico de disponibilidad por franja horaria (Anti-colisión).
    //    Solo se ejecuta cuando el cliente aporta fecha: si aún no hay fecha, la
    //    reserva queda sellada con el depósito y la fecha se confirma por la
    //    Centralita (los flujos de cotizador y ArtistPanel360 pueden llamar sin fecha).
    if (fecha) {
      const availability = await checkDateAvailability({
        eventDate: fecha,
        artistProfileId: artistId || undefined,
        timeSlot: horaTramo || undefined
      });

      if (!availability.available) {
        const reasonMsg =
          availability.reason === 'MAX_DAILY_CAP_REACHED'
            ? `El artista ya ha alcanzado el límite ético de 6 actuaciones para el ${fecha}. Por favor, selecciona otra fecha.`
            : `El tramo de las ${horaTramo || 'seleccionado'} para el ${fecha} ya ha sido reservado. Las demás franjas de este día siguen disponibles.`;

        return NextResponse.json({ error: reasonMsg, availability }, { status: 409 });
      }
    }

    // 2. Generación del Price-Lock SHA-256 (clave de idempotencia de la orden).
    const orderId = `EAR-ARTIST-${Date.now()}`;

    // 3. MOTOR ÚNICO DE LIQUIDACIÓN (§3.1):
    //    · Edwin Agudelo → 50 % del presupuesto en céntimos enteros.
    //    · Terceros     → fianza fija 100,00 € (10 000 céntimos).
    const settlement = computeArtistDepositSettlement({
      artistSlug: typeof artistId === 'string' ? artistId : null,
      tarifaBaseEur: tarifaBaseEur ?? totalEstimado,
      suplementoKmEur,
      suplementoHotelEur,
      totalPresupuestoEur: totalEstimado,
      orderId,
      clientName,
      clientPhone,
      occasionSlug: occasionSlug ?? occasion,
      eventDate: fecha,
      municipality: municipio,
      selectedSongs,
    });

    const priceLockHash = crypto
      .createHash('sha256')
      .update(
        `${orderId}-${settlement.unitAmountCents}-${fecha}-${horaTramo || ''}-${process.env.STRIPE_SECRET_KEY || ''}`,
      )
      .digest('hex');

    const origin =
      req.headers.get('origin') ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://productoraear.com';

    const pacienteCero = isPacienteCero(artistId);
    const importeEurTexto = (settlement.unitAmountCents / 100).toFixed(2).replace('.', ',');
    const totalPresupuestoTexto = (settlement.totalPresupuestoCents / 100)
      .toFixed(2)
      .replace('.', ',');

    // 4. Creación de la sesión de Stripe Checkout con el importe del motor único.
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      success_url: `${origin}/boda/reserva-confirmada?session_id={CHECKOUT_SESSION_ID}&order_id=${orderId}&tipo=artista`,
      cancel_url: `${origin}/artistas`,
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: pacienteCero
                ? `Reserva de Fecha (${importeEurTexto} € = 50 %) — ${artistName}`
                : `Bloqueo de Tramo (${importeEurTexto} €) — ${artistName}`,
              description:
                `Pase ${horaTramo || 'Horario a confirmar'} · Fecha ${fecha || 'a confirmar'} · ${formato || 'Formato Estándar'} · Total presupuestado ${totalPresupuestoTexto} € · Margen de +30 min buffer logístico` +
                (settlement.metadata.selectedSongs
                  ? ` · Repertorio seleccionado: ${settlement.metadata.selectedSongs}`
                  : ''),
            },
            unit_amount: settlement.unitAmountCents,
          },
          quantity: 1,
        },
      ],
      // SEC-4 · lista blanca de metadata: nunca un volcado arbitrario del body.
      metadata: {
        ...settlement.metadata,
        priceLockHash,
        tipo: pacienteCero ? 'RESERVA_ARTISTA_50_PORCENTO' : 'DEPOSITO_ARTISTA_TRAMO',
        artistId: String(artistId || ''),
        artistName: String(artistName).slice(0, 120),
        fecha: String(fecha || ''),
        horaTramo: String(horaTramo || ''),
        bufferMinutes: '30',
        formato: String(formato || 'Solista'),
        municipio: String(municipio || ''),
        distanciaKm: String(distanciaKm),
        totalEstimado: String(settlement.totalPresupuestoCents / 100),
      },
    });

    return NextResponse.json({
      url: session.url,
      orderId,
      priceLockHash,
      unitAmountCents: settlement.unitAmountCents,
      regimen: settlement.regimen,
      invoiceSeries: settlement.invoiceSeries,
      orderStatus: settlement.orderStatus,
    });
  } catch (error: any) {
    console.error('[ARTIST DEPOSIT ERROR]', error);
    return NextResponse.json(
      { error: error.message || 'Error al iniciar el depósito de reserva de artista' },
      { status: 500 }
    );
  }
}
