import { z } from 'zod';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import {
  computeBayesianReviewScore,
  findBestNeighborProvinceCandidate,
  normalizeProvinceKey,
  type NeighborCandidateInput,
} from '@/lib/matching/neighbor-provinces-geo';
import {
  MAX_B2G_MINOR_CONTRACT_CENTS,
  RoleContextSchema,
  type PartidaItem,
} from '@/lib/pricing/locked-budget-rebalancer';

const PCT_SCALE = 100;
const TECHNICAL_SUPPLIER_DEPOSIT_CENTS = Math.round(DEPOSITO_STRIPE_EUR * 1.5 * PCT_SCALE);

export const SmartBundleInputSchema = z.object({
  roleContext: RoleContextSchema,
  eventDate: z.string().nullable().default(null),
  exploring: z.boolean().default(false),
  province: z.string().min(2).max(80),
  pax: z.number().int().min(1).max(20000),
  totalBudgetCents: z.number().int().min(0).max(100_000_000),
  extras: z
    .object({
      allergens: z.boolean().default(false),
      accommodation: z.boolean().default(false),
      verifiedOnly2025: z.boolean().default(true),
      lateNightEnd: z.boolean().default(false),
    })
    .default({
      allergens: false,
      accommodation: false,
      verifiedOnly2025: true,
      lateNightEnd: false,
    }),
  partidas: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      category: z.string(),
      amountCents: z.number().int().min(0),
      locked: z.boolean(),
    })
  ),
});

export interface SmartCatalogCandidate extends NeighborCandidateInput {
  category: string;
  basePriceCents: number;
  requiredDepositCents: number;
  hasRealPhone: boolean;
  verified2025: boolean;
  hasOwnKitchen?: boolean;
  includesSoundSystem?: boolean;
}

export interface PartidaCandidateMatch {
  partidaId: string;
  category: string;
  candidate: SmartCatalogCandidate | null;
  distanceKm: number;
  bayesianScore: number;
  neighborNotice: string | null;
  requiredDependencies: string[];
  recommendedWatts: number;
  requiresNightSupplement: boolean;
}

export const SmartBundleOutputSchema = z.object({
  ok: z.boolean(),
  b2gMinorContractEligible: z.boolean(),
  requiredDependencies: z.array(z.string()),
  recommendedWatts: z.number().int().min(0),
  requiresNightOrTravelSupplement: z.boolean(),
  matches: z.array(
    z.object({
      partidaId: z.string(),
      category: z.string(),
      candidateSlug: z.string().nullable(),
      candidateName: z.string().nullable(),
      candidateProvince: z.string().nullable(),
      basePriceCents: z.number().int().min(0),
      requiredDepositCents: z.number().int().min(0),
      distanceKm: z.number().min(0),
      bayesianScore: z.number().min(0),
      neighborNotice: z.string().nullable(),
    })
  ),
});

export type SmartBundleInput = z.infer<typeof SmartBundleInputSchema>;

export const SMART_CATALOG_SEED: readonly SmartCatalogCandidate[] = [
  {
    slug: 'edwin-agudelo',
    name: 'Edwin Agudelo (Solista / Gala)',
    province: 'Madrid',
    category: 'musica',
    basePriceCents: 55000,
    requiredDepositCents: 27500,
    rating: 5.0,
    reviewCount: 180,
    hasRealPhone: true,
    verified2025: true,
    includesSoundSystem: true,
  },
  {
    slug: 'restaurante-ezkertza-berria',
    name: 'Restaurante Ezkertza Berria',
    province: 'Bizkaia',
    category: 'finca',
    basePriceCents: 420000,
    requiredDepositCents: 50000,
    rating: 4.9,
    reviewCount: 142,
    hasRealPhone: true,
    verified2025: true,
    hasOwnKitchen: true,
  },
  {
    slug: 'finca-los-olivos-madrid',
    name: 'Finca Los Olivos',
    province: 'Madrid',
    category: 'finca',
    basePriceCents: 350000,
    requiredDepositCents: 50000,
    rating: 4.8,
    reviewCount: 84,
    hasRealPhone: true,
    verified2025: true,
    hasOwnKitchen: false,
  },
  {
    slug: 'catering-gala-centro',
    name: 'Catering Gala Centro',
    province: 'Madrid',
    category: 'catering',
    basePriceCents: 290000,
    requiredDepositCents: 40000,
    rating: 4.7,
    reviewCount: 65,
    hasRealPhone: true,
    verified2025: true,
  },
  {
    slug: 'sonido-pro-escenario',
    name: 'Sonido Pro Escenario',
    province: 'Toledo',
    category: 'sonido',
    basePriceCents: 65000,
    requiredDepositCents: TECHNICAL_SUPPLIER_DEPOSIT_CENTS,
    rating: 4.8,
    reviewCount: 41,
    hasRealPhone: true,
    verified2025: true,
  },
  {
    slug: 'foto-editorial-norte',
    name: 'Foto Editorial Norte',
    province: 'Álava',
    category: 'foto',
    basePriceCents: 140000,
    requiredDepositCents: 25000,
    rating: 4.9,
    reviewCount: 53,
    hasRealPhone: true,
    verified2025: true,
  },
  {
    slug: 'flores-atelier-valencia',
    name: 'Flores Atelier',
    province: 'Valencia',
    category: 'decoracion',
    basePriceCents: 95000,
    requiredDepositCents: TECHNICAL_SUPPLIER_DEPOSIT_CENTS,
    rating: 4.7,
    reviewCount: 38,
    hasRealPhone: true,
    verified2025: true,
  },
  {
    slug: 'flota-eventos-madrid',
    name: 'Flota Eventos Madrid',
    province: 'Madrid',
    category: 'transporte',
    basePriceCents: 55000,
    requiredDepositCents: 10000,
    rating: 4.6,
    reviewCount: 29,
    hasRealPhone: true,
    verified2025: true,
  },
  {
    slug: 'produccion-integral-ear',
    name: 'Producción Técnica Homologada',
    province: 'Madrid',
    category: 'servicios',
    basePriceCents: 85000,
    requiredDepositCents: TECHNICAL_SUPPLIER_DEPOSIT_CENTS,
    rating: 4.9,
    reviewCount: 77,
    hasRealPhone: true,
    verified2025: true,
  },
];

export function matchSmartBundle(
  rawInput: unknown,
  catalog: readonly SmartCatalogCandidate[] = SMART_CATALOG_SEED
): {
  ok: boolean;
  b2gMinorContractEligible: boolean;
  requiredDependencies: string[];
  recommendedWatts: number;
  requiresNightOrTravelSupplement: boolean;
  matches: PartidaCandidateMatch[];
} {
  const parsed = SmartBundleInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      b2gMinorContractEligible: false,
      requiredDependencies: [],
      recommendedWatts: 0,
      requiresNightOrTravelSupplement: false,
      matches: [],
    };
  }

  const input = parsed.data;
  const provKey = normalizeProvinceKey(input.province);
  const recommendedWatts = Math.round(input.pax * 12);
  const dependencies = new Set<string>();
  let requiresNightOrTravel = input.extras.accommodation || input.extras.lateNightEnd;

  const pool = input.extras.verifiedOnly2025
    ? catalog.filter((c) => c.verified2025 && c.hasRealPhone)
    : catalog;

  const matches: PartidaCandidateMatch[] = input.partidas.map((partida) => {
    const categoryPool = pool.filter((c) => c.category === partida.category);
    const exactList = categoryPool
      .filter((c) => normalizeProvinceKey(c.province) === provKey)
      .sort((a, b) => {
        if (a.slug === 'edwin-agudelo') return -1;
        if (b.slug === 'edwin-agudelo') return 1;
        return (
          computeBayesianReviewScore(b.rating ?? 4.5, b.reviewCount ?? 0, b.slug) -
          computeBayesianReviewScore(a.rating ?? 4.5, a.reviewCount ?? 0, a.slug)
        );
      });

    if (exactList.length > 0) {
      const winner = exactList[0];
      if (winner.category === 'finca' && winner.hasOwnKitchen === false) {
        dependencies.add('catering');
      }
      if (winner.category === 'musica' && winner.includesSoundSystem === false) {
        dependencies.add('sonido');
      }
      return {
        partidaId: partida.id,
        category: partida.category,
        candidate: winner,
        distanceKm: 0,
        bayesianScore: computeBayesianReviewScore(
          winner.rating ?? 4.7,
          winner.reviewCount ?? 10,
          winner.slug
        ),
        neighborNotice: null,
        requiredDependencies: Array.from(dependencies),
        recommendedWatts,
        requiresNightSupplement: requiresNightOrTravel,
      };
    }

    const neighbor = findBestNeighborProvinceCandidate(input.province, categoryPool);
    if (neighbor) {
      if (neighbor.distanceKm > 200) {
        requiresNightOrTravel = true;
      }
      if (neighbor.candidate.category === 'finca' && neighbor.candidate.hasOwnKitchen === false) {
        dependencies.add('catering');
      }
      if (neighbor.candidate.category === 'musica' && neighbor.candidate.includesSoundSystem === false) {
        dependencies.add('sonido');
      }
      return {
        partidaId: partida.id,
        category: partida.category,
        candidate: neighbor.candidate,
        distanceKm: neighbor.distanceKm,
        bayesianScore: neighbor.bayesianScore,
        neighborNotice: neighbor.notice,
        requiredDependencies: Array.from(dependencies),
        recommendedWatts,
        requiresNightSupplement: requiresNightOrTravel,
      };
    }

    return {
      partidaId: partida.id,
      category: partida.category,
      candidate: null,
      distanceKm: 0,
      bayesianScore: 0,
      neighborNotice: null,
      requiredDependencies: Array.from(dependencies),
      recommendedWatts,
      requiresNightSupplement: requiresNightOrTravel,
    };
  });

  const b2gMinorContractEligible =
    input.roleContext !== 'b2g' ||
    input.totalBudgetCents <= MAX_B2G_MINOR_CONTRACT_CENTS;

  return {
    ok: true,
    b2gMinorContractEligible,
    requiredDependencies: Array.from(dependencies),
    recommendedWatts,
    requiresNightOrTravelSupplement: requiresNightOrTravel,
    matches,
  };
}

export type { PartidaItem };
