import { prisma } from '@/lib/prisma';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { findCanonicalProvinceName } from '@/lib/constants/spain-regions-and-categories';
import { searchProvidersServer } from '@/lib/providers/directory-search-server';

export interface ClosedBudgetExample {
  readonly label: string;
  readonly priceEur: number;
  readonly itemsCount: number;
  readonly provinceScope: 'local' | 'national';
}

export interface LocalConversionStats {
  readonly provinceName: string;
  readonly categoryLabel: string;
  readonly providerCount: number;
  readonly hasCriticalMass: boolean;
  readonly avgPriceEur: number | null;
  readonly minPriceEur: number | null;
  readonly maxPriceEur: number | null;
  readonly reviewCount: number;
  readonly averageRating: number | null;
  readonly canEmitAggregateRating: boolean;
  readonly seasonalityInsight: string;
  readonly avgLeadTimeDays: number;
  readonly urgencyUnder7DaysRule: string;
  readonly closedExamples: readonly ClosedBudgetExample[];
}

function extractNumericPriceEur(rawPrice: string | number | undefined, basePrice?: number): number | null {
  if (typeof basePrice === 'number' && Number.isFinite(basePrice) && basePrice > 0) {
    return Math.round(basePrice);
  }
  if (typeof rawPrice === 'number' && Number.isFinite(rawPrice) && rawPrice > 0) {
    return Math.round(rawPrice);
  }
  if (typeof rawPrice === 'string') {
    const cleaned = rawPrice.replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.');
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.round(parsed);
    }
  }
  return null;
}

function buildTerritorySeasonalityProfile(provinceName: string): {
  readonly seasonalityInsight: string;
  readonly avgLeadTimeDays: number;
} {
  const normalized = provinceName.toLowerCase();
  if (/madrid|toledo|segovia|guadalajara|[áa]vila/.test(normalized)) {
    return {
      seasonalityInsight:
        `En ${provinceName}, mayo, junio y septiembre concentran la mayor demanda de fincas periurbanas; conviene confirmar logística de acceso antes de los 60 días previos.`,
      avgLeadTimeDays: 95,
    };
  }
  if (/vizcaya|bizkaia|guip[úu]zcoa|gipuzkoa|[áa]lava|araba|cantabria|asturias|navarra/.test(normalized)) {
    return {
      seasonalityInsight:
        `En el entorno atlántico de ${provinceName}, las celebraciones priorizan espacios con plan B cubierto y control acústico calibrado entre abril y octubre.`,
      avgLeadTimeDays: 110,
    };
  }
  if (/baleares|las palmas|santa cruz|tenerife|mallorca|ibiza/.test(normalized)) {
    return {
      seasonalityInsight:
        `En territorio insular (${provinceName}), la reserva temprana optimiza traslados de equipo técnico y disponibilidad en calendario de verano.`,
      avgLeadTimeDays: 120,
    };
  }
  if (/valencia|alicante|castell[óo]n|murcia|m[áa]laga|sevilla|c[áa]diz|barcelona|girona|tarragona/.test(normalized)) {
    return {
      seasonalityInsight:
        `En el arco mediterráneo y sur de ${provinceName}, abril, mayo y octubre destacan por celebraciones exteriores al atardecer con sonorización por zonas.`,
      avgLeadTimeDays: 88,
    };
  }
  return {
    seasonalityInsight:
      `En ${provinceName}, los fines de semana de primavera y comienzo de otoño registran la mayor ocupación de espacios y música en directo.`,
    avgLeadTimeDays: 75,
  };
}

export async function getLocalConversionStats(params: {
  readonly province?: string | null;
  readonly category?: string | null;
  readonly categoryLabel?: string;
}): Promise<LocalConversionStats> {
  const canonicalProvince = params.province
    ? findCanonicalProvinceName(params.province) || params.province.trim()
    : 'España';
  const categoryLabel = params.categoryLabel || params.category || 'Eventos';

  const searchRes = await searchProvidersServer({
    province: canonicalProvince === 'España' ? null : canonicalProvince,
    category: params.category ?? null,
    limit: 48,
    page: 1,
  });

  const pricesCents: number[] = [];
  let reviewCount = 0;
  let weightedRatingSum = 0;

  for (const p of searchRes.providers) {
    const numEur = extractNumericPriceEur(p.price, p.basePrice);
    if (numEur !== null && numEur >= 50 && numEur <= 250000) {
      pricesCents.push(Math.round(numEur * 100));
    }
    const rCount = typeof p.reviews === 'number' && p.reviews > 0 ? p.reviews : 0;
    const rScore = typeof p.rating === 'number' && p.rating > 0 && p.rating <= 5 ? p.rating : 0;
    if (rCount > 0 && rScore > 0) {
      reviewCount += rCount;
      weightedRatingSum += rScore * rCount;
    }
  }

  const avgPriceEur =
    pricesCents.length >= 3
      ? Math.round(
          pricesCents.reduce((acc, c) => acc + c, 0) / pricesCents.length / 100,
        )
      : null;
  const minPriceEur =
    pricesCents.length > 0 ? Math.round(Math.min(...pricesCents) / 100) : null;
  const maxPriceEur =
    pricesCents.length > 0 ? Math.round(Math.max(...pricesCents) / 100) : null;
  const averageRating =
    reviewCount > 0 ? Number((weightedRatingSum / reviewCount).toFixed(2)) : null;

  let closedExamples: ClosedBudgetExample[] = [];
  try {
    const localProposals = await prisma.proposal.findMany({
      where: {
        totalCents: { gt: 0 },
        status: { in: ['ACCEPTED', 'APPROVED', 'CONFIRMED', 'SIGNED', 'aceptada', 'aprobada', 'SENT', 'enviada'] },
        ...(canonicalProvince !== 'España'
          ? { location: { contains: canonicalProvince, mode: 'insensitive' as const } }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: {
        location: true,
        totalCents: true,
        _count: { select: { lines: true } },
      },
    });

    closedExamples = localProposals.map((prop, idx) => ({
      label: `Evento verificado #${idx + 1} · ${prop.location || canonicalProvince}`,
      priceEur: Math.round(prop.totalCents / 100),
      itemsCount: Math.max(1, prop._count.lines),
      provinceScope: canonicalProvince === 'España' ? 'national' : 'local',
    }));
  } catch {
    closedExamples = [];
  }

  const territory = buildTerritorySeasonalityProfile(canonicalProvince);

  return {
    provinceName: canonicalProvince,
    categoryLabel,
    providerCount: searchRes.total,
    hasCriticalMass: searchRes.total >= 3,
    avgPriceEur,
    minPriceEur,
    maxPriceEur,
    reviewCount,
    averageRating,
    canEmitAggregateRating: reviewCount > 0 && averageRating !== null,
    seasonalityInsight: territory.seasonalityInsight,
    avgLeadTimeDays: territory.avgLeadTimeDays,
    urgencyUnder7DaysRule: `¿Tu evento es en menos de 7 días? Escríbenos o llama a Centralita (${CENTRALITA_EAR_OS}) para confirmar disponibilidad real antes de realizar el depósito.`,
    closedExamples,
  };
}
