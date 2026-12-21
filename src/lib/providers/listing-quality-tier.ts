import type { ProviderRecordInput } from './provider-record-schema';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · RFC-004 BLOQUE 1 — MOTOR ÚNICO DE CALIDAD DE FICHA (TIERS A/B/C)
 * ════════════════════════════════════════════════════════════════════════════
 * Ponderación canónica (100 pts):
 *   - Fotos válidas:                        25 pts (>=6 -> 25 | 1-5 -> 10 | 0 -> 0)
 *   - Tarifas estructuradas / rango verif.: 25 pts
 *   - FAQs / atributos clave:               20 pts (>=15 -> 20 | 5-14 -> 10 | <5 -> 0)
 *   - Calendario / disponibilidad activa:   15 pts
 *   - Identidad + categoría + ubicación:    15 pts
 *
 * Regla estricta de Tiers:
 *   - TIER A: score >= 70 AND nombre/categoría/provincia válidos AND >= 1 foto válida
 *             -> { indexable: true, inSitemap: true, inMatchmaker: true }
 *   - TIER B: (40 <= score < 70) OR (score >= 70 sin foto válida),
 *             AND nombre/categoría/provincia válidos
 *             -> { indexable: false, inSitemap: false, inMatchmaker: false }
 *   - TIER C: score < 40 OR falta nombre/categoría/provincia
 *             -> { indexable: false, inSitemap: false, inMatchmaker: false }
 * ════════════════════════════════════════════════════════════════════════════
 */

export type ListingQualityTier = 'A' | 'B' | 'C';

export interface ListingQualityBreakdown {
  photos: number;
  rates: number;
  faqsAndAttributes: number;
  calendar: number;
  identityAndLocation: number;
}

export interface ListingQualityResult {
  score: number;
  tier: ListingQualityTier;
  indexable: boolean;
  inSitemap: boolean;
  inMatchmaker: boolean;
  validPhotoCount: number;
  breakdown: ListingQualityBreakdown;
  reasons: string[];
}

function isNonBlank(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidImageUrl(value: string | null | undefined): boolean {
  if (!isNonBlank(value)) return false;
  const trimmed = value!.trim();
  return trimmed.startsWith('/') || trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

function countUniqueValidPhotos(record: ProviderRecordInput): number {
  const seen = new Set<string>();
  if (isValidImageUrl(record.primaryImage)) {
    seen.add(record.primaryImage!.trim());
  }
  if (Array.isArray(record.images)) {
    for (const img of record.images) {
      if (isValidImageUrl(img)) {
        seen.add(img.trim());
      }
    }
  }
  return seen.size;
}

function hasStructuredRates(record: ProviderRecordInput): boolean {
  if (record.structuredRates === true || record.enriched?.structuredRates === true) {
    return true;
  }
  if (record.priceRange && record.priceRange.minCents >= 0) {
    return true;
  }
  if (record.enriched?.priceRange && record.enriched.priceRange.minCents >= 0) {
    return true;
  }
  if (typeof record.price === 'number' && Number.isFinite(record.price) && record.price > 0) {
    return true;
  }
  return false;
}

function countFaqsAndAttributes(record: ProviderRecordInput): number {
  const faqsCount =
    typeof record.faqsCount === 'number'
      ? record.faqsCount
      : Array.isArray(record.enriched?.faqs)
        ? record.enriched!.faqs!.length
        : 0;
  const attributesCount =
    typeof record.attributesCount === 'number'
      ? record.attributesCount
      : Array.isArray(record.enriched?.keyAttributes)
        ? record.enriched!.keyAttributes!.length
        : 0;
  return Math.max(0, faqsCount) + Math.max(0, attributesCount);
}

export function computeListingQualityTier(record: ProviderRecordInput): ListingQualityResult {
  const reasons: string[] = [];
  const hasName = isNonBlank(record.name);
  const hasCategory = isNonBlank(record.category);
  const hasProvince = isNonBlank(record.province);
  const hasMinimumIdentity = hasName && hasCategory && hasProvince;

  if (!hasName) reasons.push('MISSING_NAME');
  if (!hasCategory) reasons.push('MISSING_CATEGORY');
  if (!hasProvince) reasons.push('MISSING_PROVINCE');

  const validPhotoCount = countUniqueValidPhotos(record);
  const photos = validPhotoCount >= 6 ? 25 : validPhotoCount >= 1 ? 10 : 0;
  if (validPhotoCount === 0) reasons.push('MISSING_VALID_IMAGE');

  const rates = hasStructuredRates(record) ? 25 : 0;
  if (rates === 0) reasons.push('MISSING_STRUCTURED_RATES');

  const infoCount = countFaqsAndAttributes(record);
  const faqsAndAttributes = infoCount >= 15 ? 20 : infoCount >= 5 ? 10 : 0;
  if (faqsAndAttributes === 0) reasons.push('LOW_FAQ_ATTRIBUTE_COUNT');

  const isCalendarActive = record.calendarActive === true || record.enriched?.calendarActive === true;
  const calendar = isCalendarActive ? 15 : 0;
  if (calendar === 0) reasons.push('CALENDAR_INACTIVE');

  const identityAndLocation =
    hasMinimumIdentity &&
    (record.identityVerified === true || record.enriched?.identityVerified === true) &&
    (record.locationVerified === true || record.enriched?.locationVerified === true)
      ? 15
      : 0;
  if (identityAndLocation === 0) reasons.push('UNVERIFIED_IDENTITY_OR_LOCATION');

  const score = photos + rates + faqsAndAttributes + calendar + identityAndLocation;

  let tier: ListingQualityTier;
  if (!hasMinimumIdentity || score < 40) {
    tier = 'C';
  } else if (score >= 70 && validPhotoCount >= 1) {
    tier = 'A';
  } else {
    tier = 'B';
    if (score >= 70 && validPhotoCount === 0) {
      reasons.push('DEMOTED_NO_VALID_IMAGE');
    }
  }

  const isTierA = tier === 'A';
  return {
    score,
    tier,
    indexable: isTierA,
    inSitemap: isTierA,
    inMatchmaker: isTierA,
    validPhotoCount,
    breakdown: {
      photos,
      rates,
      faqsAndAttributes,
      calendar,
      identityAndLocation,
    },
    reasons,
  };
}
