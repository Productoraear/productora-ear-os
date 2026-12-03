import { NextResponse } from 'next/server';
import { z } from 'zod';
import { calculateDispatchQuote } from '@/lib/logistics/dispatch-calculator';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🚚 /api/universo/logistics — DIAGNÓSTICO LOGÍSTICO DE VALOR (DIRECTIVA CEO §3)
 * ════════════════════════════════════════════════════════════════════════════
 * Cotiza el despacho desde el Hub Méntrida (Km 0 canónico) con la franquicia
 * de 100 km exentos y 0,50 €/km (SSOT). El motor geodésico y la regla tarifaria
 * viven en el servidor: el cliente sólo recibe el resultado tipado.
 * ════════════════════════════════════════════════════════════════════════════
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LogisticsQuerySchema = z.object({
  province: z.string().min(2).max(60),
  pax: z.coerce.number().int().min(1).max(100000).default(100),
  endHour: z.coerce.number().min(0).max(24).default(23),
  /** `true` para el solista (suelo SSOT 350 €); false → sólo logística. */
  soloist: z.coerce.boolean().default(false),
});

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const parsed = LogisticsQuerySchema.safeParse({
    province: url.searchParams.get('province') ?? '',
    pax: url.searchParams.get('pax') ?? 100,
    endHour: url.searchParams.get('endHour') ?? 23,
    soloist: url.searchParams.get('soloist') ?? 'false',
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Parámetros inválidos', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const quote = calculateDispatchQuote({
      destination: parsed.data.province,
      endHour: parsed.data.endHour,
      audiencePax: parsed.data.pax,
      baseCacheEur: parsed.data.soloist ? undefined : 0,
    });
    return NextResponse.json({
      ok: true,
      quote: {
        destination: quote.destination.name,
        distanceKm: quote.distanceKm,
        franchiseKm: quote.franchiseKm,
        billableKm: quote.billableKm,
        kmRateEur: quote.kmRateEur,
        travelEur: quote.travelEur,
        requiresHotel: quote.requiresHotel,
        hotelEur: quote.hotelEur,
        logisticsEur: quote.logisticsEur,
        baseEur: quote.baseEur,
        totalEur: quote.totalEur,
        depositEur: quote.depositEur,
        pendingEur: quote.pendingEur,
        acoustic: {
          wattsTotal: quote.acoustic.wattsTotal,
          wattsPerPax: quote.acoustic.wattsPerPax,
          splLimitDb: quote.acoustic.splLimitDb,
          compliant: quote.acoustic.compliant,
        },
        centralita: quote.centralita,
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Provincia no resuelta en el grafo' }, { status: 422 });
  }
}
