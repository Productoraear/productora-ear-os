import type { ProviderItem } from '@/components/providers/BentoProviderCard';

export const DIRECTORY_UNCLAIMED_COMMISSION_PCT = 20;
export const AFFILIATE_PARTNER_CREDIT_PCT = 5;
export const CONTACT_DIRECT_UNLOCK_EUR = 10;
export const MAX_FREE_COMPARATOR_ITEMS = 3;
export const MAX_PRIVATE_MI_EVENTO_COMPARATOR_ITEMS = 3;
export const MAX_FREE_LISTING_IMAGES = 12;
export const MAX_FREE_LISTING_CHAPTERS = 5;

export type MarketplaceEventType = 'todos' | 'boda' | 'empresa' | 'ayuntamiento' | 'privado';

/**
 * Determina si una ficha pertenece al directorio gratuito no reclamado
 * (`DIRECTORY_UNCLAIMED`). Los proveedores de pago (`CLAIMED_PRO`,
 * `SOVEREIGN_FOUNDER`, Edwin Agudelo) quedan excluidos del comparador público.
 */
export function isFreeDirectoryListing(provider: ProviderItem): boolean {
  const slug = (provider.slug || String(provider.id)).toLowerCase();
  if (slug === 'edwin-agudelo' || slug === 'restaurante-ezkertza-berria') {
    return false;
  }
  const tier = String((provider as ProviderItem & { claimTier?: string }).claimTier || '').toUpperCase();
  if (tier === 'CLAIMED_PRO' || tier === 'SOVEREIGN_FOUNDER') {
    return false;
  }
  if (provider.isClaimed === true || provider.isPreferred === true) {
    return false;
  }
  return true;
}

export function canAddToFreeComparator(
  currentList: readonly ProviderItem[],
  candidate: ProviderItem
): { ok: true } | { ok: false; reason: string } {
  if (!isFreeDirectoryListing(candidate)) {
    return {
      ok: false,
      reason:
        'El comparador lado a lado aplica exclusivamente a fichas gratuitas del directorio.',
    };
  }
  if (currentList.some((p) => String(p.id) === String(candidate.id))) {
    return { ok: true };
  }
  if (currentList.length >= MAX_FREE_COMPARATOR_ITEMS) {
    return {
      ok: false,
      reason: 'Puedes comparar un máximo de 3 fichas gratuitas simultáneamente.',
    };
  }
  return { ok: true };
}

/**
 * Corrección #4 del CEO: en `/mi-evento`, el comparador privado de hasta 3
 * favoritos acepta CUALQUIER tier (gratuito, `CLAIMED_PRO`, `SOVEREIGN_FOUNDER`).
 */
export function canAddToPrivateMiEventoComparator(
  currentList: readonly ProviderItem[],
  candidate: ProviderItem
): { ok: true } | { ok: false; reason: string } {
  if (currentList.some((p) => String(p.id) === String(candidate.id))) {
    return { ok: true };
  }
  if (currentList.length >= MAX_PRIVATE_MI_EVENTO_COMPARATOR_ITEMS) {
    return {
      ok: false,
      reason: 'Puedes comparar un máximo de 3 favoritos simultáneamente en Mi Evento.',
    };
  }
  return { ok: true };
}

export function isPre2025Listing(provider: ProviderItem): boolean {
  const rec = provider as ProviderItem & { verified2025?: boolean; evidenceYear?: number };
  if (rec.verified2025 === false) return true;
  if (typeof rec.evidenceYear === 'number' && rec.evidenceYear < 2025) return true;
  return !provider.isClaimed && !provider.verified;
}

export function computeListingCommissionCents(totalCents: number): number {
  if (!Number.isFinite(totalCents) || totalCents <= 0) return 0;
  return Math.round((totalCents * DIRECTORY_UNCLAIMED_COMMISSION_PCT) / 100);
}

export function computeAffiliateCreditCents(productionCents: number): number {
  if (!Number.isFinite(productionCents) || productionCents <= 0) return 0;
  return Math.round((productionCents * AFFILIATE_PARTNER_CREDIT_PCT) / 100);
}

/**
 * Modo anti-bypass (#136): enmascara nombres de fichas gratuitas no reclamadas
 * dejando solo las iniciales (p. ej. "E…… B….."), manteniendo intacto el nombre
 * completo en fichas de pago (Edwin Agudelo, Ezkertza Berria, CLAIMED_PRO).
 */
export function maskNameWithInitials(rawName: string): string {
  const words = rawName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'P……';
  return words
    .map((word) => {
      const first = word.charAt(0).toUpperCase();
      return `${first}……`;
    })
    .join(' ');
}

export function resolvePublicListingName(
  provider: ProviderItem,
  antiBypassInitialsMode: boolean
): string {
  if (!antiBypassInitialsMode || !isFreeDirectoryListing(provider)) {
    return provider.name;
  }
  return maskNameWithInitials(provider.name);
}

export function isEligibleFirst100Paid(
  provider: ProviderItem,
  paidRankIndex: number,
  first100PaidLimit = 100
): boolean {
  if (isFreeDirectoryListing(provider)) return false;
  return paidRankIndex >= 0 && paidRankIndex < first100PaidLimit;
}

/**
 * Ranking dinámico: fichas de pago siempre por delante; fichas gratuitas
 * ponderadas por rapidez de respuesta, valoración bayesiana y rotación justa.
 */
export function computeDynamicRankingScore(
  provider: ProviderItem,
  seedOffset = 0
): number {
  const isPaid = !isFreeDirectoryListing(provider);
  const slug = (provider.slug || String(provider.id)).toLowerCase();
  if (slug === 'edwin-agudelo' || slug === 'restaurante-ezkertza-berria') {
    return 10000;
  }
  const base = isPaid ? 5000 : 1000;
  const rating = typeof provider.rating === 'number' ? provider.rating : 4.2;
  const reviews = typeof provider.reviews === 'number' ? Math.min(provider.reviews, 200) : 0;
  const bayesian = (rating * reviews + 4.2 * 10) / (reviews + 10);
  const rec = provider as ProviderItem & { avgResponseMinutes?: number };
  const speedBonus =
    typeof rec.avgResponseMinutes === 'number' && rec.avgResponseMinutes > 0
      ? Math.max(0, 180 - rec.avgResponseMinutes) * 2
      : 60;
  const hash = slug.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 97, 7);
  const fairJitter = ((hash + seedOffset) % 41) * 3;
  return Math.round(base + bayesian * 100 + speedBonus + fairJitter);
}
