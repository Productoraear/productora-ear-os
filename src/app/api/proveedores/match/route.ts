import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import type { ProviderItem } from '@/components/providers/BentoProviderCard';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import {
  findCanonicalProvinceName,
  normalizeBodasNetCategory,
} from '@/lib/constants/spain-regions-and-categories';
import {
  PROVINCES_52_NEIGHBORS,
  haversineKm,
  normalizeProvinceKey,
} from '@/lib/matching/neighbor-provinces-geo';
import {
  sanitizePublicDirectoryProviders,
  searchProvidersServer,
} from '@/lib/providers/directory-search-server';
import { validateRealEventDate } from '@/lib/presupuesto/presupuesto-engine';
import {
  MatchProvidersQuerySchema,
  MatchProvidersResponseSchema,
  PresupuestoApiErrorSchema,
  type MatchedProviderItem,
  type PresupuestoErrorCode,
} from '@/lib/schemas/presupuesto-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_HOLD_CENTS = Math.round(DEPOSITO_STRIPE_EUR * 100);

function apiError(
  status: 400 | 503,
  errorCode: PresupuestoErrorCode,
  error: string,
  traceId: string,
  issues?: Array<{ path: string; message: string }>
): NextResponse {
  const payload = PresupuestoApiErrorSchema.parse({
    ok: false,
    errorCode,
    error,
    traceId,
    ...(issues && issues.length > 0 ? { issues } : {}),
  });
  return NextResponse.json(payload, { status });
}

function estimateProviderPriceCents(p: ProviderItem, pax: number): number {
  if (typeof p.basePrice === 'number' && Number.isFinite(p.basePrice) && p.basePrice > 0) {
    return Math.round(p.basePrice * 100);
  }
  if (typeof p.price === 'number' && Number.isFinite(p.price) && p.price > 0) {
    return Math.round(p.price * 100);
  }
  if (typeof p.price === 'string') {
    const match = p.price.replace(/\./g, '').match(/(\d+(?:,\d+)?)/);
    if (match) {
      const val = Number(match[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) {
        if (p.price.toLowerCase().includes('persona') || p.price.toLowerCase().includes('pax')) {
          return Math.round(val * pax * 100);
        }
        return Math.round(val * 100);
      }
    }
  }
  const cat = (p.category || '').toLowerCase();
  if (cat.includes('catering')) return Math.max(250000, Math.round(pax * 9500));
  if (cat.includes('finca') || cat.includes('espacio')) return 350000;
  if (cat.includes('sonido')) return Math.max(45000, Math.round(pax * 800));
  return 95000;
}

function toMatchedCandidate(
  p: ProviderItem,
  pax: number,
  distanceKm: number,
  isNeighborFallback: boolean,
  neighborNotice: string | null
): MatchedProviderItem {
  const idStr = String(p.id).trim() || 'provider';
  const slugStr = (p.slug || idStr).trim() || idStr;
  const isEdwin = slugStr === 'edwin-agudelo' || idStr === 'edwin-agudelo';
  const estimatedPriceCents = Math.max(0, estimateProviderPriceCents(p, pax));
  const retentionHoldCents = isEdwin
    ? Math.round(estimatedPriceCents * 0.5)
    : DEFAULT_HOLD_CENTS;
  const stage2RemainingCents = Math.max(0, estimatedPriceCents - retentionHoldCents);
  const rawReviews =
    typeof p.reviewsCount === 'number' && Number.isFinite(p.reviewsCount)
      ? p.reviewsCount
      : typeof p.reviews === 'number' && Number.isFinite(p.reviews)
        ? p.reviews
        : 0;

  return {
    id: idStr,
    slug: slugStr,
    name: (p.name || slugStr).trim() || slugStr,
    category: (p.category || 'servicios').trim() || 'servicios',
    province: (p.province || 'España').trim() || 'España',
    municipality: p.municipality ?? null,
    rating: typeof p.rating === 'number' && Number.isFinite(p.rating) ? p.rating : null,
    reviewsCount: Math.max(0, Math.round(rawReviews)),
    estimatedPriceCents,
    retentionHoldCents,
    stage2RemainingCents,
    depositNote: isEdwin
      ? 'Reserva directa Edwin Agudelo: 50% de señal.'
      : 'Bloqueo de 100,00 € deducible en la liquidación final.',
    distanceKm: Math.max(0, distanceKm),
    isNeighborFallback,
    neighborNotice,
    img: p.img || null,
    isEdwinAgudelo: isEdwin,
  };
}

export async function GET(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const { searchParams } = new URL(request.url);

  const rawQuery = {
    categoria: searchParams.get('categoria') ?? searchParams.get('category') ?? undefined,
    provincia: searchParams.get('provincia') ?? searchParams.get('province') ?? undefined,
    pax: searchParams.get('pax') ?? undefined,
    presupuestoMaxCents: searchParams.get('presupuestoMaxCents') ?? undefined,
    fecha: searchParams.get('fecha') ?? searchParams.get('eventDate') ?? undefined,
    exploring: searchParams.get('exploring') ?? undefined,
    excludeIds: searchParams.get('excludeIds') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
  };

  const parsed = MatchProvidersQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      path: issue.path.join('.') || 'query',
      message: issue.message,
    }));
    const isDateIssue = parsed.error.issues.some((i) => i.path.includes('fecha'));
    return apiError(
      400,
      isDateIssue ? 'INVALID_EVENT_DATE' : 'OUT_OF_BOUNDS_QUOTE',
      parsed.error.issues[0]?.message ?? 'Parámetros de búsqueda inválidos.',
      traceId,
      issues
    );
  }

  const {
    categoria,
    provincia,
    pax,
    presupuestoMaxCents,
    fecha,
    exploring,
    excludeIds,
    limit,
  } = parsed.data;

  if (typeof fecha === 'string' && fecha.trim().length > 0) {
    const dateCheck = validateRealEventDate(fecha, exploring);
    if (!dateCheck.ok) {
      return apiError(400, 'INVALID_EVENT_DATE', dateCheck.reason, traceId, [
        { path: 'fecha', message: dateCheck.reason },
      ]);
    }
  }

  try {
    const normalizedCat =
      categoria && categoria.toLowerCase() !== 'all'
        ? normalizeBodasNetCategory(categoria)
        : null;
    const canonicalProv = findCanonicalProvinceName(provincia) || provincia;
    const maxPriceEur =
      typeof presupuestoMaxCents === 'number' && presupuestoMaxCents > 0
        ? Math.round(presupuestoMaxCents / 100)
        : null;
    const excludedSet = new Set(
      (excludeIds ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );

    const requestedLimit = limit + excludedSet.size + 8;
    const primaryLimit = requestedLimit > 40 ? 40 : requestedLimit;

    const primaryRes = await searchProvidersServer({
      category: normalizedCat,
      province: canonicalProv,
      maxPrice: maxPriceEur,
      page: 1,
      limit: primaryLimit,
      requestUrl: request.url,
    });

    const sanitizedPrimary = sanitizePublicDirectoryProviders(primaryRes.providers).filter(
      (p) => !excludedSet.has(String(p.id)) && (!p.slug || !excludedSet.has(p.slug))
    );

    const results: MatchedProviderItem[] = sanitizedPrimary
      .slice(0, limit)
      .map((p) => toMatchedCandidate(p, pax, 0, false, null));

    let totalAvailable = Math.max(0, Math.round(primaryRes.total));

    if (results.length === 0) {
      const provKey = normalizeProvinceKey(canonicalProv);
      const provMeta = PROVINCES_52_NEIGHBORS[provKey];
      const neighbors = provMeta?.neighbors ?? [];

      const sortedNeighbors = [...neighbors]
        .map((nbSlug) => {
          const nbMeta = PROVINCES_52_NEIGHBORS[nbSlug];
          const distanceKm =
            provMeta && nbMeta
              ? haversineKm(provMeta.lat, provMeta.lon, nbMeta.lat, nbMeta.lon)
              : 65;
          return {
            nbSlug,
            nbName: nbMeta?.name ?? nbSlug,
            distanceKm,
          };
        })
        .sort((a, b) => a.distanceKm - b.distanceKm);

      for (const neighbor of sortedNeighbors) {
        if (results.length >= limit) break;
        const nbRes = await searchProvidersServer({
          category: normalizedCat,
          province: neighbor.nbName,
          maxPrice: maxPriceEur,
          page: 1,
          limit: limit + excludedSet.size + 4,
          requestUrl: request.url,
        });
        const sanitizedNb = sanitizePublicDirectoryProviders(nbRes.providers).filter(
          (p) => !excludedSet.has(String(p.id)) && (!p.slug || !excludedSet.has(p.slug))
        );
        if (sanitizedNb.length > 0) {
          totalAvailable += Math.max(0, Math.round(nbRes.total));
          const notice = `El proveedor compatible más cercano está a ${neighbor.distanceKm} km (${neighbor.nbName})`;
          for (const p of sanitizedNb) {
            if (results.length >= limit) break;
            results.push(toMatchedCandidate(p, pax, neighbor.distanceKm, true, notice));
          }
        }
      }
    }

    const centralitaFallback =
      results.length === 0
        ? {
            active: true,
            phone: CENTRALITA_EAR_OS,
            notice: `Sin disponibilidad directa en ${canonicalProv} ni en provincias limítrofes. Derivación directa a Centralita ${CENTRALITA_EAR_OS}.`,
          }
        : {
            active: false,
            phone: CENTRALITA_EAR_OS,
            notice: null,
          };

    const candidatePayload = {
      ok: true as const,
      traceId,
      source: primaryRes.source,
      provincia: canonicalProv,
      categoria: normalizedCat ?? 'ALL',
      total: totalAvailable,
      providers: results,
      centralitaFallback,
    };

    const validated = MatchProvidersResponseSchema.safeParse(candidatePayload);
    if (!validated.success) {
      console.error('[API_PROVEEDORES_MATCH] Response contract mismatch:', traceId);
      return apiError(
        503,
        'SERVICE_UNAVAILABLE',
        'No se pudo validar la respuesta del catálogo de proveedores.',
        traceId
      );
    }

    return NextResponse.json(validated.data, { status: 200 });
  } catch (err: unknown) {
    console.error(
      '[API_PROVEEDORES_MATCH] Error:',
      traceId,
      err instanceof Error ? err.message : 'UNKNOWN'
    );
    return apiError(
      503,
      'SERVICE_UNAVAILABLE',
      'El catálogo de proveedores no está disponible temporalmente. Intenta de nuevo en unos instantes.',
      traceId
    );
  }
}
