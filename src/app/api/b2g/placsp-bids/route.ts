import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { fetchPlacspAtomTenders } from '@/lib/services/b2g-hunter';
import { AJUSTE_PREVENTIVO_B2G_EUR } from '@/lib/constants/ear-os-ssot';
import { OFFICIAL_B2G_CPV_CODES } from '@/lib/b2g/municipal-fast-track-engine';
import { requireAdmin } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/b2g/placsp-bids
 * Consulta el feed Atom/CODICE abierto de PLACSP (`contrataciondelestado.es`),
 * filtra por códigos CPV oficiales y techo preventivo <= 14.250,00 € en céntimos enteros.
 * FAIL-CLOSED: si el feed no devuelve resultados o cae, retorna `[]` vacío sin fabricar datos.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  const traceId = randomUUID();
  try {
    const scan = await fetchPlacspAtomTenders();

    return NextResponse.json({
      ok: true,
      success: true,
      traceId,
      source: scan.source,
      failClosed: scan.failClosed,
      preventiveCeilingCents: Math.round(AJUSTE_PREVENTIVO_B2G_EUR * 100),
      officialCpvs: OFFICIAL_B2G_CPV_CODES.map((entry) => entry.code),
      total: scan.tenders.length,
      tenders: scan.tenders,
      notice:
        scan.tenders.length === 0
          ? 'Sin licitaciones menores activas que cumplan los filtros CPV y <= 14.250 € en este corte.'
          : undefined,
    });
  } catch {
    return NextResponse.json(
      {
        ok: true,
        success: true,
        traceId,
        source: 'PLACSP_ATOM_CODICE',
        failClosed: true,
        total: 0,
        tenders: [],
        notice: 'Feed PLACSP temporalmente no disponible; respuesta segura vacía.',
      },
      { status: 200 },
    );
  }
}
