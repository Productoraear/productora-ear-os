import type { ProviderItem } from '@/components/providers/BentoProviderCard';

export const DIRECTORY_UNCLAIMED_COMMISSION_PCT = 20;
export const AFFILIATE_PARTNER_CREDIT_PCT = 5;
export const CONTACT_DIRECT_UNLOCK_EUR = 10;
export const MAX_FREE_COMPARATOR_ITEMS = 3;

export type MarketplaceEventType = 'todos' | 'boda' | 'empresa' | 'ayuntamiento' | 'privado';

/**
 * Determina si una ficha pertenece al directorio gratuito no reclamado
 * (`DIRECTORY_UNCLAIMED`). Los proveedores de pago (`CLAIMED_PRO`,
 * `SOVEREIGN_FOUNDER`, Edwin Agudelo) quedan excluidos del comparador.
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
