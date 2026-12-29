import { NextResponse } from 'next/server';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

export const THIRD_PARTY_CHECKOUT_ERROR_CODE = 'THIRD_PARTY_CHECKOUT_DISABLED' as const;

export type StripeOwnCategory = 'EDWIN_AGUDELO_OWN' | 'EAR_SOUND_PACK_OWN';

export interface StripeWhitelistCandidate {
  readonly id?: string | null;
  readonly slug?: string | null;
  readonly providerId?: string | null;
  readonly providerSlug?: string | null;
  readonly providerName?: string | null;
  readonly name?: string | null;
  readonly category?: string | null;
  readonly concept?: string | null;
}

export type StripeWhitelistVerdict =
  | { readonly allowed: true; readonly category: StripeOwnCategory }
  | {
      readonly allowed: false;
      readonly errorCode: typeof THIRD_PARTY_CHECKOUT_ERROR_CODE;
      readonly reason: string;
      readonly rejectedItem: string;
    };

const DEFAULT_REJECTION_REASON =
  'El pago con tarjeta en Stripe solo está habilitado para servicios propios de Edwin Agudelo y packs técnicos de Productora EAR. Para proveedores externos, tramita la solicitud de disponibilidad sin pago.';

const EDWIN_EXACT_TOKENS: ReadonlySet<string> = new Set([
  'edwin-agudelo',
  'edwin',
  'e78903',
  'mariachi-edwin',
  'solista-edwin',
  'servicio-pack-solista-directo',
  'solista-directo',
  'solista',
  'trio',
  'cuarteto',
  'quinteto',
  'gala',
  'monumental',
  'mariachi-solista',
  'mariachi-gala',
  'mariachi-imperial',
  'mariachi-monumental',
  'cancion_estudio_180',
  'video_dedicatoria_120',
  'digital-song',
]);

const EDWIN_PREFIXES: readonly string[] = [
  'edwin-agudelo',
  'e78903',
  'mariachi-edwin',
  'solista-edwin',
  'ear-song-',
  'digital-song',
  'cancion_estudio_180',
  'video_dedicatoria_120',
  'servicio-pack-solista-directo',
  'solista-directo',
  'mariachi-solista',
  'mariachi-gala',
  'mariachi-imperial',
  'mariachi-monumental',
];

const EAR_SOUND_EXACT_TOKENS: ReadonlySet<string> = new Set([
  'servicio-pack-sonido-microfonia',
  'servicio-pack-musica-dj-pack',
  'servicio-pack-tecnica-integral',
  'sonido-microfonia',
  'musica-dj-pack',
  'tecnica-integral',
  'produccion-integral',
  'alquiler-sonido',
  'alquiler-iluminacion',
  'alquiler-equipos',
  'pack-sonido',
  'pack-iluminacion',
  'pack-dj',
  'pack-bose',
  'bose-f1',
  'rider-bose',
  'chofer-vip',
  'clase-s',
  'clase-v',
  'clase-e',
  'maybach-suv',
]);

const EAR_SOUND_PREFIXES: readonly string[] = [
  'servicio-pack-',
  'sonido-microfonia',
  'musica-dj-pack',
  'tecnica-integral',
  'produccion-integral',
  'alquiler-sonido',
  'alquiler-iluminacion',
  'alquiler-equipos',
  'pack-sonido',
  'pack-iluminacion',
  'pack-dj',
  'pack-bose',
  'bose-f1',
  'rider-bose',
  'ear-sonido-',
  'ear-pack-',
  'ear-audio-',
  'ear-lighting-',
  'ear-tecnica-',
  'arsenal-',
  'chofer-vip',
  'clase-s',
  'clase-v',
  'clase-e',
  'maybach-suv',
];

const THIRD_PARTY_ID_PREFIXES: readonly string[] = ['prov-', 'finca-', 'villa-'];
const DIRECTORY_HASH_SUFFIX_RE = /-[0-9a-f]{6}$/;

function normalizeToken(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function isExplicitThirdPartyId(token: string): boolean {
  if (!token) return false;
  if (token === 'edwin-agudelo' || token === 'e78903' || token === 'edwin-agudelo-solista') {
    return false;
  }
  if (THIRD_PARTY_ID_PREFIXES.some((prefix) => token.startsWith(prefix))) {
    return true;
  }
  return DIRECTORY_HASH_SUFFIX_RE.test(token);
}

function matchesAny(token: string, exact: ReadonlySet<string>, prefixes: readonly string[]): boolean {
  if (!token) return false;
  if (exact.has(token)) return true;
  return prefixes.some((prefix) => token.startsWith(prefix));
}

export function evaluateStripeCheckoutItem(item: StripeWhitelistCandidate): StripeWhitelistVerdict {
  const idToken = normalizeToken(item.id);
  const slugToken = normalizeToken(item.slug);
  const providerIdToken = normalizeToken(item.providerId);
  const providerSlugToken = normalizeToken(item.providerSlug);
  const providerNameToken = normalizeToken(item.providerName);
  const nameToken = normalizeToken(item.name);
  const conceptToken = normalizeToken(item.concept);

  const label =
    (item.name ?? item.providerName ?? item.providerSlug ?? item.slug ?? item.id ?? item.concept ?? 'item-sin-id').trim() ||
    'item-sin-id';

  const idCandidates = [idToken, slugToken, providerIdToken, providerSlugToken].filter(Boolean);

  // Defense-in-depth: explicit rejection of directory/finca/villa third-party identifiers
  if (idCandidates.some(isExplicitThirdPartyId)) {
    return {
      allowed: false,
      errorCode: THIRD_PARTY_CHECKOUT_ERROR_CODE,
      reason: DEFAULT_REJECTION_REASON,
      rejectedItem: label,
    };
  }

  // Category A: Own services of Edwin Agudelo / own mariachi formats / own digital products
  if (idCandidates.some((token) => matchesAny(token, EDWIN_EXACT_TOKENS, EDWIN_PREFIXES))) {
    return { allowed: true, category: 'EDWIN_AGUDELO_OWN' };
  }
  if (
    providerNameToken.includes('edwin agudelo') ||
    nameToken.includes('edwin agudelo') ||
    conceptToken.includes('edwin agudelo') ||
    conceptToken.includes('mariachi ear os') ||
    conceptToken.includes('cancion de autor')
  ) {
    return { allowed: true, category: 'EDWIN_AGUDELO_OWN' };
  }

  // Category B: Own sound / lighting / technical production packs of Productora EAR
  if (idCandidates.some((token) => matchesAny(token, EAR_SOUND_EXACT_TOKENS, EAR_SOUND_PREFIXES))) {
    return { allowed: true, category: 'EAR_SOUND_PACK_OWN' };
  }
  if (
    providerNameToken.startsWith('productora ear') ||
    nameToken.startsWith('sonido & microfonia') ||
    nameToken.startsWith('produccion musical + dj') ||
    nameToken.startsWith('produccion tecnica integral') ||
    conceptToken.includes('pack sonido') ||
    conceptToken.includes('sonido ear os')
  ) {
    return { allowed: true, category: 'EAR_SOUND_PACK_OWN' };
  }

  // Fail-closed default
  return {
    allowed: false,
    errorCode: THIRD_PARTY_CHECKOUT_ERROR_CODE,
    reason: DEFAULT_REJECTION_REASON,
    rejectedItem: label,
  };
}

export function isOwnEarStripeEligible(item: StripeWhitelistCandidate): boolean {
  return evaluateStripeCheckoutItem(item).allowed;
}

export function assertStripeCheckoutItemsAllowed(
  items: readonly StripeWhitelistCandidate[],
): StripeWhitelistVerdict {
  if (items.length === 0) {
    return {
      allowed: false,
      errorCode: THIRD_PARTY_CHECKOUT_ERROR_CODE,
      reason: DEFAULT_REJECTION_REASON,
      rejectedItem: 'empty-cart',
    };
  }
  let resolvedCategory: StripeOwnCategory = 'EDWIN_AGUDELO_OWN';
  for (const item of items) {
    const verdict = evaluateStripeCheckoutItem(item);
    if (!verdict.allowed) return verdict;
    resolvedCategory = verdict.category;
  }
  return { allowed: true, category: resolvedCategory };
}

export function buildThirdPartyCheckoutDisabledPayload(
  traceId: string,
  rejectedItem?: string,
): {
  readonly ok: false;
  readonly errorCode: typeof THIRD_PARTY_CHECKOUT_ERROR_CODE;
  readonly error: string;
  readonly rejectedItem: string | null;
  readonly centralita: string;
  readonly traceId: string;
} {
  return {
    ok: false,
    errorCode: THIRD_PARTY_CHECKOUT_ERROR_CODE,
    error: DEFAULT_REJECTION_REASON,
    rejectedItem: rejectedItem ?? null,
    centralita: CENTRALITA_EAR_OS,
    traceId,
  };
}

export function buildThirdPartyCheckoutDisabledResponse(
  traceId: string,
  rejectedItem?: string,
): NextResponse {
  return NextResponse.json(
    buildThirdPartyCheckoutDisabledPayload(traceId, rejectedItem),
    {
      status: 403,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
