import type { ProviderItem } from '@/components/providers/BentoProviderCard';
import { computeListingQualityTier } from '@/lib/providers/listing-quality-tier';
import {
  mapSectorToCanonicalVertical,
  type CanonicalVertical,
} from '@/lib/providers/trojan-horse-schema';
import { computeBackendHaversineDistanceKm } from '@/lib/providers/geo-privacy';
import {
  computeBayesianReviewScore,
  normalizeProvinceKey,
} from '@/lib/matching/neighbor-provinces-geo';

export interface AffinityScoreInput {
  readonly provider: ProviderItem;
  readonly targetProvince: string;
  readonly pax: number;
  readonly targetBudgetCents?: number | null;
  readonly eventDate?: string | null;
  readonly exploring?: boolean;
  readonly styleQuery?: string | null;
  readonly hasDateConflict?: boolean;
  readonly confirmedBookingsOnDate?: number;
  readonly dailyConcurrentCapacity?: number;
  readonly mutualEndorsedSlugs?: ReadonlySet<string>;
  readonly exactLat?: number | null;
  readonly exactLng?: number | null;
  readonly estimatedPriceCents: number;
}

export interface AffinityMatchBreakdown {
  readonly scorePct: number;
  readonly provinceScore25: number;
  readonly budgetScore25: number;
  readonly capacityScore20: number;
  readonly availabilityScore20: number;
  readonly qualityStyleScore10: number;
  readonly endorsementBoostPct: number;
  readonly distanceKm: number;
  readonly completionPct: number;
  readonly matchmakerEligible: boolean;
  readonly explanation: string;
  readonly canonicalVertical: CanonicalVertical;
}

export function computeProviderAffinityScore(
  input: AffinityScoreInput,
): AffinityMatchBreakdown {
  const { provider, targetProvince, pax, estimatedPriceCents } = input;
  const slug = String(provider.slug || provider.id).trim().toLowerCase();
  const provMatches =
    normalizeProvinceKey(provider.province || '') ===
    normalizeProvinceKey(targetProvince);

  const distanceKm = provMatches
    ? 0
    : computeBackendHaversineDistanceKm({
        originLat: input.exactLat ?? null,
        originLng: input.exactLng ?? null,
        originProvince: provider.province ?? null,
        targetProvince,
      });

  // 1. Provincia / distancia (25 %)
  const provinceScore25 =
    distanceKm === 0
      ? 25
      : distanceKm <= 80
        ? 18
        : distanceKm <= 160
          ? 12
          : 4;

  // 2. Encaje presupuestario (25 %)
  let budgetScore25 = 18;
  if (typeof input.targetBudgetCents === 'number' && input.targetBudgetCents > 0) {
    if (estimatedPriceCents <= input.targetBudgetCents) {
      budgetScore25 = 25;
    } else if (estimatedPriceCents <= Math.round(input.targetBudgetCents * 1.15)) {
      budgetScore25 = 15;
    } else {
      budgetScore25 = 5;
    }
  }

  // 3. Aforo PAX (20 %)
  const cap =
    typeof provider.capacidadMaxPax === 'number' && provider.capacidadMaxPax > 0
      ? provider.capacidadMaxPax
      : null;
  const capacityScore20 =
    cap === null ? 14 : cap >= pax ? 20 : cap >= Math.round(pax * 0.85) ? 10 : 0;

  // 4. Disponibilidad en fecha + capacidad simultánea (20 %)
  const capacityDaily = Math.max(1, Math.round(input.dailyConcurrentCapacity ?? 1));
  const bookedOnDate = Math.max(0, Math.round(input.confirmedBookingsOnDate ?? 0));
  const dateFree = !input.hasDateConflict && bookedOnDate < capacityDaily;
  const availabilityScore20 = input.exploring
    ? 16
    : dateFree
      ? 20
      : 0;

  // 5. Estilo, requisitos y reputación real (10 %)
  const hasStyleMatch =
    !input.styleQuery ||
    `${provider.name} ${provider.description || ''} ${provider.category || ''}`
      .toLowerCase()
      .includes(input.styleQuery.toLowerCase().trim());
  const bayesian = computeBayesianReviewScore(
    provider.rating ?? 4.2,
    provider.reviews ?? 0,
    slug,
  );
  const qualityStyleScore10 = Math.min(
    10,
    Math.round((hasStyleMatch ? 5 : 2) + ((bayesian - 3.5) / 1.5) * 5),
  );

  const galleryImages: string[] = [];
  if (typeof provider.img === 'string' && provider.img.trim().length > 0) {
    galleryImages.push(provider.img.trim());
  }
  if (Array.isArray(provider.gallery)) {
    for (const img of provider.gallery) {
      if (typeof img === 'string' && img.trim().length > 0) {
        galleryImages.push(img.trim());
      }
    }
  }
  const faqsCount =
    provider.faqs && !Array.isArray(provider.faqs)
      ? Object.keys(provider.faqs).length
      : Array.isArray(provider.faqs)
        ? provider.faqs.length
        : 0;
  const quality = computeListingQualityTier({
    id: provider.id,
    slug: provider.slug,
    name: provider.name ?? null,
    category: provider.category ?? null,
    province: provider.province ?? null,
    municipality: provider.municipality ?? null,
    images: galleryImages,
    structuredRates:
      (typeof provider.basePrice === 'number' && provider.basePrice > 0) ||
      Boolean(provider.price && provider.price !== 'Cotización personalizada') ||
      (Array.isArray(provider.services_list) && provider.services_list.length > 0),
    faqsCount: Math.max(faqsCount, provider.description ? 15 : 0),
    attributesCount: Array.isArray(provider.services_list) ? provider.services_list.length : 0,
    calendarActive: dateFree,
    identityVerified: Boolean(provider.verified || provider.isClaimed || provider.isPreferred),
    locationVerified: Boolean(provider.province && provider.municipality),
  });

  const endorsementBoostPct =
    input.mutualEndorsedSlugs?.has(slug) ? 8 : 0;

  const rawSum =
    provinceScore25 +
    budgetScore25 +
    capacityScore20 +
    availabilityScore20 +
    qualityStyleScore10 +
    endorsementBoostPct;
  const scorePct = Math.max(0, Math.min(100, Math.round(rawSum)));

  const parts: string[] = [];
  parts.push(distanceKm === 0 ? `En ${provider.province || targetProvince}` : `A ${distanceKm} km`);
  if (cap !== null) {
    parts.push(`aforo hasta ${cap} pax`);
  }
  if (input.eventDate && !input.exploring) {
    parts.push(dateFree ? `libre el ${input.eventDate}` : `fecha ocupada`);
  } else {
    parts.push('fechas flexibles');
  }

  const mappedVertical = mapSectorToCanonicalVertical(provider.category);

  return {
    scorePct,
    provinceScore25,
    budgetScore25,
    capacityScore20,
    availabilityScore20,
    qualityStyleScore10,
    endorsementBoostPct,
    distanceKm,
    completionPct: quality.score,
    matchmakerEligible: quality.inMatchmaker,
    explanation: `${scorePct} % afinidad · ${parts.join(', ')}`,
    canonicalVertical: mappedVertical.vertical,
  };
}
