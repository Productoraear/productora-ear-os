import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { ProviderItem } from '@/components/providers/BentoProviderCard';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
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

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MatchQuerySchema = z.object({
  categoria: z.string().trim().max(80).optional(),
  provincia: z.string().trim().min(2).max(80).optional().default('Madrid'),
  pax: z.coerce.number().int().min(1).max(20000).optional().default(100),
  presupuestoMaxCents: z.coerce.number().int().min(0).max(100_000_000).optional(),
  excludeIds: z.string().trim().max(4000).optional(),
  limit: z.coerce.number().int().min(1).max(24).optional().default(8),
});

export interface MatchedDirectoryProvider {
  id: string;
  slug: string;
  name: string;
  category: string;
  province: string;
  municipality: string | null;
  rating: number | null;
  reviewsCount: number;
  estimatedPriceCents: number;
  retentionHoldCents: number;
  stage2RemainingCents: number;
  depositNote: string;
  distanceKm: number;
  isNeighborFallback: boolean;
  neighborNotice: string | null;
  img: string | null;
  isEdwinAgudelo: boolean;
}

const DEFAULT_HOLD_CENTS = Math.round(DEPOSITO_STRIPE_EUR * 100);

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
  if (cat.includes('catering')) return Math.max(250000, pax * 9500);
  if (cat.includes('finca') || cat.includes('espacio')) return 350000;
  if (cat.includes('sonido')) return Math.max(45000, pax * 800);
  return 95000;
}

function toMatchedCandidate(
  p: ProviderItem,
  pax: number,
  distanceKm: number,
  isNeighborFallback: boolean,
  neighborNotice: string | null
): MatchedDirectoryProvider {
  const idStr = String(p.id);
  const slugStr = p.slug || idStr;
  const isEdwin = slugStr === 'edwin-agudelo' || idStr === 'edwin-agudelo';
  const estimatedPriceCents = estimateProviderPriceCents(p, pax);
  const retentionHoldCents = isEdwin
    ? Math.round(estimatedPriceCents * 0.5)
    : DEFAULT_HOLD_CENTS;
  const stage2RemainingCents = Math.max(0, estimatedPriceCents - retentionHoldCents);

  return {
    id: idStr,
    slug: slugStr,
    name: p.name,
    category: p.category || 'servicios',
    province: p.province || 'España',
    municipality: p.municipality ?? null,
    rating: typeof p.rating === 'number' && Number.isFinite(p.rating) ? p.rating : null,
    reviewsCount: typeof p.reviewsCount === 'number' ? p.reviewsCount : typeof p.reviews === 'number' ? p.reviews : 0,
    estimatedPriceCents,
    retentionHoldCents,
    stage2RemainingCents,
    depositNote: isEdwin
      ? 'Reserva directa Edwin Agudelo: 50% de señal.'
      : 'Bloqueo 100,00 € en retención + resto según condiciones de ficha.',
    distanceKm,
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
    excludeIds: searchParams.get('excludeIds') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
  };

  const parsed = MatchQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_QUERY_PARAMS',
        error: parsed.error.issues[0]?.message ?? 'Parámetros de búsqueda inválidos.',
        traceId,
      },
      { status: 400 }
    );
  }

  try {
    const { categoria, provincia, pax, presupuestoMaxCents, excludeIds, limit } = parsed.data;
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

    const primaryRes = await searchProvidersServer({
      category: normalizedCat,
      province: canonicalProv,
      maxPrice: maxPriceEur,
      page: 1,
      limit: Math.min(40, limit + excludedSet.size + 8),
      requestUrl: request.url,
    });

    const sanitizedPrimary = sanitizePublicDirectoryProviders(primaryRes.providers).filter(
      (p) => !excludedSet.has(String(p.id)) && (!p.slug || !excludedSet.has(p.slug))
    );

    const results: MatchedDirectoryProvider[] = sanitizedPrimary
      .slice(0, limit)
      .map((p) => toMatchedCandidate(p, pax, 0, false, null));

    let totalAvailable = primaryRes.total;

    // Salto a provincias limítrofes si no hay cobertura suficiente en la provincia elegida
    if (results.length === 0) {
      const provKey = normalizeProvinceKey(canonicalProv);
      const provMeta = PROVINCES_52_NEIGHBORS[provKey];
      const neighbors = provMeta?.neighbors ?? [];

      for (const nbSlug of neighbors) {
        if (results.length >= limit) break;
        const nbMeta = PROVINCES_52_NEIGHBORS[nbSlug];
        const nbName = nbMeta?.name ?? nbSlug;
        const distanceKm =
          provMeta && nbMeta
            ? haversineKm(provMeta.lat, provMeta.lon, nbMeta.lat, nbMeta.lon)
            : 65;
        const nbRes = await searchProvidersServer({
          category: normalizedCat,
          province: nbName,
          maxPrice: maxPriceEur,
          page: 1,
          limit: limit + excludedSet.size + 4,
          requestUrl: request.url,
        });
        const sanitizedNb = sanitizePublicDirectoryProviders(nbRes.providers).filter(
          (p) => !excludedSet.has(String(p.id)) && (!p.slug || !excludedSet.has(p.slug))
        );
        if (sanitizedNb.length > 0) {
          totalAvailable += nbRes.total;
          const notice = `El más cercano está a ${distanceKm} km (${nbName})`;
          for (const p of sanitizedNb) {
            if (results.length >= limit) break;
            results.push(toMatchedCandidate(p, pax, distanceKm, true, notice));
          }
        }
      }
    }

    return NextResponse.json({
      ok: true,
      traceId,
      source: primaryRes.source,
      provincia: canonicalProv,
      categoria: normalizedCat ?? 'ALL',
      total: totalAvailable,
      providers: results,
    });
  } catch (err: unknown) {
    console.error('[API_PROVEEDORES_MATCH] Error:', traceId, err);
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'MATCH_SEARCH_ERROR',
        error: 'Error al consultar el catálogo real de proveedores.',
        traceId,
      },
      { status: 500 }
    );
  }
}
