import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { ProviderItem } from '@/components/providers/BentoProviderCard';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR, RESERVA_BLOQUEO_PCT } from '@/lib/constants/ear-os-ssot';
import {
  findCanonicalProvinceName,
  normalizeBodasNetCategory,
} from '@/lib/constants/spain-regions-and-categories';
import {
  PROVINCES_52_NEIGHBORS,
  haversineKm,
  normalizeProvinceKey,
} from '@/lib/matching/neighbor-provinces-geo';
import { computeProviderAffinityScore } from '@/lib/matching/top3-matchmaker';
import { prisma } from '@/lib/prisma';
import {
  sanitizePublicDirectoryProviders,
  searchProvidersServer,
} from '@/lib/providers/directory-search-server';
import {
  evaluateHighTicketProtocol,
  evaluateIslandTerritory,
} from '@/lib/providers/islands-highticket-rules';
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
  issues?: Array<{ path: string; message: string }>,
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

interface DBProviderEnrichment {
  readonly blockedSlugs: ReadonlySet<string>;
  readonly bookingsCountBySlug: ReadonlyMap<string, number>;
  readonly capacityBySlug: ReadonlyMap<string, number>;
  readonly mutualEndorsedSlugs: ReadonlySet<string>;
}

async function loadMatchEnrichmentFromDb(
  slugs: readonly string[],
  eventDateIso: string | null,
): Promise<DBProviderEnrichment> {
  const blockedSlugs = new Set<string>();
  const bookingsCountBySlug = new Map<string, number>();
  const capacityBySlug = new Map<string, number>();
  const mutualEndorsedSlugs = new Set<string>();

  if (slugs.length === 0) {
    return { blockedSlugs, bookingsCountBySlug, capacityBySlug, mutualEndorsedSlugs };
  }

  try {
    const [metas, endorsements] = await Promise.all([
      prisma.providerMarketplaceMeta.findMany({
        where: { providerSlug: { in: [...slugs] } },
        select: {
          providerSlug: true,
          dailyConcurrentCapacity: true,
          pausedVisibility: true,
        },
      }),
      prisma.vendorEndorsement.findMany({
        where: {
          OR: [
            { sourceProviderSlug: { in: [...slugs] } },
            { targetProviderSlug: { in: [...slugs] } },
          ],
          verifiedMutual: true,
        },
        select: { sourceProviderSlug: true, targetProviderSlug: true },
      }),
    ]);

    for (const meta of metas) {
      capacityBySlug.set(
        meta.providerSlug,
        Math.max(1, meta.dailyConcurrentCapacity),
      );
      if (meta.pausedVisibility) {
        blockedSlugs.add(meta.providerSlug);
      }
    }

    for (const e of endorsements) {
      mutualEndorsedSlugs.add(e.sourceProviderSlug);
      mutualEndorsedSlugs.add(e.targetProviderSlug);
    }

    if (eventDateIso) {
      const start = new Date(`${eventDateIso}T00:00:00.000Z`);
      const end = new Date(`${eventDateIso}T23:59:59.999Z`);
      const blocks = await prisma.calendarBlock.findMany({
        where: {
          date: { gte: start, lte: end },
          artistProfileId: { in: [...slugs] },
        },
        select: { artistProfileId: true },
      });
      for (const b of blocks) {
        if (!b.artistProfileId) continue;
        const count = (bookingsCountBySlug.get(b.artistProfileId) ?? 0) + 1;
        bookingsCountBySlug.set(b.artistProfileId, count);
        const cap = capacityBySlug.get(b.artistProfileId) ?? 1;
        if (count >= cap) {
          blockedSlugs.add(b.artistProfileId);
        }
      }
    }
  } catch {
    // Resiliencia DB: continúa con catálogo base
  }

  return { blockedSlugs, bookingsCountBySlug, capacityBySlug, mutualEndorsedSlugs };
}

function toMatchedCandidate(params: {
  readonly p: ProviderItem;
  readonly targetProvince: string;
  readonly pax: number;
  readonly targetBudgetCents?: number | null;
  readonly eventDateIso: string | null;
  readonly exploring: boolean;
  readonly styleQuery?: string | null;
  readonly distanceOverrideKm?: number;
  readonly isNeighborFallback: boolean;
  readonly neighborNotice: string | null;
  readonly enrichment: DBProviderEnrichment;
}): MatchedProviderItem {
  const { p, targetProvince, pax, enrichment } = params;
  const idStr = String(p.id).trim() || 'provider';
  const slugStr = (p.slug || idStr).trim() || idStr;
  const slugKey = slugStr.toLowerCase();
  const isEdwin = slugStr === 'edwin-agudelo' || idStr === 'edwin-agudelo';
  const estimatedPriceCents = Math.max(0, estimateProviderPriceCents(p, pax));
  const retentionHoldCents = isEdwin
    ? Math.round(estimatedPriceCents * RESERVA_BLOQUEO_PCT)
    : DEFAULT_HOLD_CENTS;
  const stage2RemainingCents = Math.max(0, estimatedPriceCents - retentionHoldCents);
  const rawReviews =
    typeof p.reviewsCount === 'number' && Number.isFinite(p.reviewsCount)
      ? p.reviewsCount
      : typeof p.reviews === 'number' && Number.isFinite(p.reviews)
        ? p.reviews
        : 0;

  const affinity = computeProviderAffinityScore({
    provider: p,
    targetProvince,
    pax,
    targetBudgetCents: params.targetBudgetCents ?? null,
    eventDate: params.eventDateIso,
    exploring: params.exploring,
    styleQuery: params.styleQuery ?? null,
    hasDateConflict: enrichment.blockedSlugs.has(slugKey),
    confirmedBookingsOnDate: enrichment.bookingsCountBySlug.get(slugKey) ?? 0,
    dailyConcurrentCapacity:
      enrichment.capacityBySlug.get(slugKey) ?? p.dailyConcurrentCapacity ?? 1,
    mutualEndorsedSlugs: enrichment.mutualEndorsedSlugs,
    estimatedPriceCents,
  });

  const distanceKm =
    typeof params.distanceOverrideKm === 'number' && params.distanceOverrideKm > 0
      ? params.distanceOverrideKm
      : affinity.distanceKm;

  return {
    id: idStr,
    slug: slugStr,
    name: (p.name || slugStr).trim() || slugStr,
    category: (p.category || 'servicios').trim() || 'servicios',
    province: (p.province || 'España').trim() || 'España',
    municipality: p.municipality ?? null,
    rating:
      rawReviews > 0 && typeof p.rating === 'number' && Number.isFinite(p.rating)
        ? p.rating
        : null,
    reviewsCount: Math.max(0, Math.round(rawReviews)),
    estimatedPriceCents,
    retentionHoldCents,
    stage2RemainingCents,
    depositNote: isEdwin
      ? 'Reserva directa Edwin Agudelo: 50% de señal.'
      : 'Bloqueo de 100,00 € deducible en la liquidación final.',
    distanceKm: Math.max(0, distanceKm),
    isNeighborFallback: params.isNeighborFallback,
    neighborNotice: params.neighborNotice,
    img: p.img || null,
    isEdwinAgudelo: isEdwin,
    canonicalVertical: affinity.canonicalVertical,
    subsector: p.subsector,
    affinityScorePct: affinity.scorePct,
    affinityExplanation: affinity.explanation,
    completionPct: p.completionPct ?? affinity.completionPct,
    cancellationPolicy: p.cancellationPolicy ?? 'MODERATE',
    publicGeo: p.publicGeo,
    isIslandTerritory: Boolean(p.isIslandTerritory),
  };
}

const MATCH_QUERY_KEYS = [
  'categoria',
  'provincia',
  'pax',
  'presupuestoMaxCents',
  'fecha',
  'exploring',
  'excludeIds',
  'limit',
  'estilo',
  'aforoMin',
  'exclusividad',
  'alojamiento',
  'cocinaPropia',
  'sonidoPropio',
  'alergenos',
  'dron',
  'iluminacionDmx',
  'radioKm',
  'ocasion',
  'fechaProvisional',
  'tramoPresupuesto',
] as const;

/**
 * Contrato POST (Fase 0 · blindaje): cuerpo JSON plano con las mismas claves
 * que la query GET. `{}` vacío o sin `categoria`/`provincia` → 400 explícito.
 */
const MatchPostBodySchema = z
  .object({
    categoria: z.string().trim().min(1).max(80).optional(),
    provincia: z.string().trim().min(1).max(80).optional(),
    pax: z.union([z.number().int(), z.string().max(12)]).optional(),
    presupuestoMaxCents: z.union([z.number().int(), z.string().max(16)]).optional(),
    fecha: z.string().max(32).optional(),
    exploring: z.union([z.boolean(), z.string().max(8)]).optional(),
    excludeIds: z.union([z.array(z.string().max(120)).max(100), z.string().max(4000)]).optional(),
    limit: z.union([z.number().int(), z.string().max(4)]).optional(),
    estilo: z.string().max(80).optional(),
    aforoMin: z.union([z.number().int(), z.string().max(8)]).optional(),
    exclusividad: z.union([z.boolean(), z.string().max(8)]).optional(),
    alojamiento: z.union([z.boolean(), z.string().max(8)]).optional(),
    cocinaPropia: z.union([z.boolean(), z.string().max(8)]).optional(),
    sonidoPropio: z.union([z.boolean(), z.string().max(8)]).optional(),
    alergenos: z.union([z.boolean(), z.string().max(8)]).optional(),
    dron: z.union([z.boolean(), z.string().max(8)]).optional(),
    iluminacionDmx: z.union([z.boolean(), z.string().max(8)]).optional(),
    radioKm: z.union([z.number().int().min(3).max(100), z.string().max(8)]).optional(),
    ocasion: z.string().trim().max(80).optional(),
    fechaProvisional: z.union([z.boolean(), z.string().max(8)]).optional(),
    tramoPresupuesto: z.enum(['total', 'por_persona']).optional(),
  })
  .strict()
  .refine((b) => Boolean(b.categoria) || Boolean(b.provincia), {
    message: 'Indica al menos la categoría o la provincia.',
    path: ['categoria'],
  });

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, 'INVALID_PAYLOAD', 'Cuerpo JSON inválido.', traceId);
  }
  const parsed = MatchPostBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      'INVALID_PAYLOAD',
      parsed.error.issues[0]?.message ?? 'Parámetros de búsqueda inválidos.',
      traceId,
      parsed.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'body',
        message: issue.message,
      })),
    );
  }
  const params = new URLSearchParams();
  for (const key of MATCH_QUERY_KEYS) {
    const value = parsed.data[key];
    if (value === undefined) continue;
    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  return runMatch(request.url, params, traceId);
}

export async function GET(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const { searchParams } = new URL(request.url);
  return runMatch(request.url, searchParams, traceId);
}

async function runMatch(requestUrl: string, searchParams: URLSearchParams, traceId: string): Promise<NextResponse> {
  const rawQuery = {
    categoria: searchParams.get('categoria') ?? searchParams.get('category') ?? undefined,
    provincia: searchParams.get('provincia') ?? searchParams.get('province') ?? undefined,
    pax: searchParams.get('pax') ?? undefined,
    presupuestoMaxCents: searchParams.get('presupuestoMaxCents') ?? undefined,
    fecha: searchParams.get('fecha') ?? searchParams.get('eventDate') ?? undefined,
    exploring: searchParams.get('exploring') ?? undefined,
    excludeIds: searchParams.get('excludeIds') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
    estilo: searchParams.get('estilo') ?? undefined,
    aforoMin: searchParams.get('aforoMin') ?? undefined,
    exclusividad: searchParams.get('exclusividad') ?? undefined,
    alojamiento: searchParams.get('alojamiento') ?? undefined,
    cocinaPropia: searchParams.get('cocinaPropia') ?? undefined,
    sonidoPropio: searchParams.get('sonidoPropio') ?? undefined,
    alergenos: searchParams.get('alergenos') ?? undefined,
    dron: searchParams.get('dron') ?? undefined,
    iluminacionDmx: searchParams.get('iluminacionDmx') ?? undefined,
    radioKm: searchParams.get('radioKm') ?? undefined,
    ocasion: searchParams.get('ocasion') ?? undefined,
    fechaProvisional: searchParams.get('fechaProvisional') ?? undefined,
    tramoPresupuesto: searchParams.get('tramoPresupuesto') ?? undefined,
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
      issues,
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
    estilo,
    aforoMin,
    exclusividad,
    alojamiento,
    cocinaPropia,
    sonidoPropio,
    alergenos,
    dron,
    iluminacionDmx,
    radioKm,
    fechaProvisional,
  } = parsed.data;

  const activeExploring = Boolean(exploring || fechaProvisional);
  const maxRadiusKm = radioKm ?? 100;

  let validDateIso: string | null = null;
  if (typeof fecha === 'string' && fecha.trim().length > 0) {
    const dateCheck = validateRealEventDate(fecha, activeExploring);
    if (!dateCheck.ok) {
      return apiError(400, 'INVALID_EVENT_DATE', dateCheck.reason, traceId, [
        { path: 'fecha', message: dateCheck.reason },
      ]);
    }
    validDateIso = dateCheck.isSentinel ? null : dateCheck.isoDate;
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
        .filter(Boolean),
    );

    const islandCheck = evaluateIslandTerritory(canonicalProv);
    const highTicketCheck = evaluateHighTicketProtocol(presupuestoMaxCents ?? 0);

    const requestedLimit = limit + excludedSet.size + 12;
    const primaryLimit = requestedLimit > 48 ? 48 : requestedLimit;

    const primaryRes = await searchProvidersServer({
      category: normalizedCat,
      province: canonicalProv,
      q: estilo || null,
      maxPrice: maxPriceEur,
      page: 1,
      limit: primaryLimit,
      aforoMin: aforoMin ?? null,
      exclusividad,
      alojamiento,
      cocinaPropia,
      sonidoPropio,
      alergenos,
      dron,
      iluminacionDmx,
      requestUrl,
    });

    const sanitizedPrimary = sanitizePublicDirectoryProviders(primaryRes.providers).filter(
      (p) => !excludedSet.has(String(p.id)) && (!p.slug || !excludedSet.has(p.slug)),
    );

    const slugsToCheck = sanitizedPrimary
      .map((p) => (p.slug || String(p.id)).toLowerCase())
      .filter(Boolean);
    const enrichment = await loadMatchEnrichmentFromDb(slugsToCheck, validDateIso);

    const rankedPrimary = sanitizedPrimary
      .map((p) =>
        toMatchedCandidate({
          p,
          targetProvince: canonicalProv,
          pax,
          targetBudgetCents: presupuestoMaxCents ?? null,
          eventDateIso: validDateIso,
          exploring,
          styleQuery: estilo ?? null,
          isNeighborFallback: false,
          neighborNotice: null,
          enrichment,
        }),
      )
      .sort((a, b) => (b.affinityScorePct ?? 0) - (a.affinityScorePct ?? 0));

    const results: MatchedProviderItem[] = rankedPrimary.slice(0, limit);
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
        .filter((nb) => nb.distanceKm <= maxRadiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm);

      for (const neighbor of sortedNeighbors) {
        if (results.length >= limit) break;
        const nbRes = await searchProvidersServer({
          category: normalizedCat,
          province: neighbor.nbName,
          q: estilo || null,
          maxPrice: maxPriceEur,
          page: 1,
          limit: limit + excludedSet.size + 4,
          aforoMin: aforoMin ?? null,
          exclusividad,
          alojamiento,
          cocinaPropia,
          sonidoPropio,
          alergenos,
          dron,
          iluminacionDmx,
          requestUrl,
        });
        const sanitizedNb = sanitizePublicDirectoryProviders(nbRes.providers).filter(
          (p) => !excludedSet.has(String(p.id)) && (!p.slug || !excludedSet.has(p.slug)),
        );
        if (sanitizedNb.length > 0) {
          totalAvailable += Math.max(0, Math.round(nbRes.total));
          const notice = `El proveedor compatible más cercano está a ${neighbor.distanceKm} km (${neighbor.nbName})`;
          for (const p of sanitizedNb) {
            if (results.length >= limit) break;
            results.push(
              toMatchedCandidate({
                p,
                targetProvince: canonicalProv,
                pax,
                targetBudgetCents: presupuestoMaxCents ?? null,
                eventDateIso: validDateIso,
                exploring,
                styleQuery: estilo ?? null,
                distanceOverrideKm: neighbor.distanceKm,
                isNeighborFallback: true,
                neighborNotice: notice,
                enrichment,
              }),
            );
          }
        }
      }
    }

    const top3Recommendations = [...results]
      .sort((a, b) => (b.affinityScorePct ?? 0) - (a.affinityScorePct ?? 0))
      .slice(0, 3);

    const centralitaFallback =
      results.length === 0 || islandCheck.isIslandTerritory
        ? {
            active: true,
            phone: CENTRALITA_EAR_OS,
            notice: islandCheck.isIslandTerritory
              ? islandCheck.message
              : `Sin disponibilidad directa en ${canonicalProv} ni en provincias limítrofes. Derivación directa a Centralita ${CENTRALITA_EAR_OS}.`,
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
      top3Recommendations,
      islandProtocol: {
        isIslandTerritory: islandCheck.isIslandTerritory,
        archipelago: islandCheck.archipelago,
        instantCheckoutBlocked: islandCheck.instantCheckoutBlocked,
        headline: islandCheck.headline,
        message: islandCheck.message,
        centralitaPhone: islandCheck.centralitaPhone,
      },
      highTicketProtocol: {
        isHighTicket: highTicketCheck.isHighTicket,
        thresholdCents: highTicketCheck.thresholdCents,
        requiresHumanProducerReview: highTicketCheck.requiresHumanProducerReview,
        blindAutoCheckoutBlocked: highTicketCheck.blindAutoCheckoutBlocked,
        reason: highTicketCheck.reason,
      },
      centralitaFallback,
    };

    const validated = MatchProvidersResponseSchema.safeParse(candidatePayload);
    if (!validated.success) {
      console.error('[API_PROVEEDORES_MATCH] Response contract mismatch:', traceId);
      return apiError(
        503,
        'SERVICE_UNAVAILABLE',
        'No se pudo validar la respuesta del catálogo de proveedores.',
        traceId,
      );
    }

    return NextResponse.json(validated.data, { status: 200 });
  } catch (err: unknown) {
    console.error(
      '[API_PROVEEDORES_MATCH] Error:',
      traceId,
      err instanceof Error ? err.message : 'UNKNOWN',
    );
    return apiError(
      503,
      'SERVICE_UNAVAILABLE',
      'El catálogo de proveedores no está disponible temporalmente. Intenta de nuevo en unos instantes.',
      traceId,
    );
  }
}
