import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import {
  getCategoryFields,
  type ProviderProfileCategory,
} from '@/lib/providers/trojan-horse-schema';
import { computeTripleEngineSnapshot } from '@/lib/presupuesto/triple-engine-orchestrator';

export const BlackBoxInputSchema = z.object({
  occasion: z.enum(['boda', 'corporativo', 'familia', 'ayuntamiento_b2g', 'fiesta_privada']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha YYYY-MM-DD requerida'),
  provinceOrLocation: z.string().trim().min(2).max(100),
  pax: z.number().int().min(10).max(2000),
  targetBudgetEur: z.number().min(350).max(500000),
});

export type BlackBoxInput = z.infer<typeof BlackBoxInputSchema>;

interface CuratedRateRecord {
  slug: string;
  name: string;
  category: 'finca' | 'catering' | 'musica' | 'sonido';
  province: string;
  city: string;
  minCents: number;
  maxCents: number;
  unit: 'EVENTO' | 'PAX' | 'PACK';
  hasVerifiedPhone: boolean;
  coordinates: { lat: number | null; lng: number | null };
  attributes: {
    que_incluye: string[];
    que_no_incluye: string[];
    aforo_publico: number | null;
    hora_extra_cents: number | null;
    senal_pct: number | null;
  };
}

export interface BlackBoxPackLine {
  readonly category: 'finca' | 'catering' | 'musica' | 'sonido';
  readonly maskedLabel: string;
  readonly blurLocked: boolean;
  readonly is1pHub: boolean;
  readonly bookingMode: 'INSTANT_BOOK' | 'PENDING_ACK';
  readonly slaHours: number;
  readonly unit: 'EVENTO' | 'PAX' | 'PACK';
  readonly baseLineCents: number;
  readonly logisticsCents: number;
  readonly lineTotalCents: number;
  readonly logisticsStatus: 'RESUELTO' | 'PENDIENTE_GPS';
  readonly logisticsOriginLabel: string;
  readonly evaluatedFieldsCount: number;
  readonly attributesSummary: readonly string[];
}

export interface BlackBoxPackResult {
  readonly ok: true;
  readonly input: BlackBoxInput;
  readonly totalFieldsEvaluated: number;
  readonly requiredWatts: number;
  readonly needsLineArrayUpgrade: boolean;
  readonly lines: readonly BlackBoxPackLine[];
  readonly totalCents: number;
  readonly splitCents: { readonly artist: number; readonly platform: number; readonly vimume: number };
  readonly depositCents: number;
  readonly priceLockSha256: string;
  readonly globalBookingMode: 'INSTANT_BOOK' | 'PENDING_ACK';
  readonly centralitaEscalationActive: boolean;
  readonly centralitaDisplay: string;
}

const globalForCatalog = globalThis as typeof globalThis & {
  __earCuratedRatesCache?: readonly CuratedRateRecord[];
};

function loadCuratedCatalog(): readonly CuratedRateRecord[] {
  if (globalForCatalog.__earCuratedRatesCache) {
    return globalForCatalog.__earCuratedRatesCache;
  }
  const catalogPath = path.join(process.cwd(), 'src', 'data', 'curated_marketplace_rates.json');
  if (!fs.existsSync(catalogPath)) {
    globalForCatalog.__earCuratedRatesCache = [];
    return [];
  }
  const parsed = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as {
    items?: CuratedRateRecord[];
  };
  const items = Array.isArray(parsed.items) ? parsed.items : [];
  globalForCatalog.__earCuratedRatesCache = items;
  return items;
}

function normalizeFold(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function estimateLineCents(rec: CuratedRateRecord, pax: number): number {
  return rec.unit === 'PAX' ? rec.minCents * pax : rec.minCents;
}

const CATEGORY_TO_TROJAN: Readonly<Record<'finca' | 'catering' | 'musica' | 'sonido', ProviderProfileCategory>> = {
  finca: 'FINCA_ALQUILER',
  catering: 'CATERING_BODA',
  musica: 'MUSICA_DIRECTO',
  sonido: 'SERVICIOS_COMPLEMENTARIOS',
};

const MASKED_TITLE_BY_CATEGORY: Readonly<Record<'finca' | 'catering' | 'musica' | 'sonido', string>> = {
  finca: 'Espacio / Finca Homologada',
  catering: 'Catering Gastronómico Auditado',
  musica: 'Ensamble Musical S-Class',
  sonido: 'Producción Acústica Propia EAR',
};

function getOccasionWeights(
  occasion: BlackBoxInput['occasion'],
): Readonly<Record<'finca' | 'catering' | 'musica' | 'sonido', number>> {
  switch (occasion) {
    case 'corporativo':
      return { finca: 0.22, catering: 0.34, musica: 0.22, sonido: 0.22 };
    case 'ayuntamiento_b2g':
      return { finca: 0.1, catering: 0.15, musica: 0.38, sonido: 0.37 };
    case 'familia':
    case 'fiesta_privada':
      return { finca: 0.24, catering: 0.4, musica: 0.22, sonido: 0.14 };
    case 'boda':
    default:
      return { finca: 0.3, catering: 0.48, musica: 0.12, sonido: 0.1 };
  }
}

export function matchBlackBoxPack(rawInput: BlackBoxInput): BlackBoxPackResult {
  const input = BlackBoxInputSchema.parse(rawInput);
  const catalog = loadCuratedCatalog().filter((r) => !/100 canciones|agencias? de viajes|fot[oó]grafos?|detalles de boda|gu[ií]a de/i.test(r.name));
  const targetTotalCents = Math.round(input.targetBudgetEur * 100);
  const locationFold = normalizeFold(input.provinceOrLocation);
  const requiredWatts = input.pax * WATTS_PER_PAX;
  const needsLineArrayUpgrade = requiredWatts > 3000;

  const isHighSeason = /^\d{4}-(05|06|07|09|10)-/.test(input.date);

  const weights = getOccasionWeights(input.occasion);

  const lines: BlackBoxPackLine[] = [];
  let totalFieldsEvaluated = 0;
  let hasExternalFallbackNeeded = false;

  const categories: readonly ('finca' | 'catering' | 'musica' | 'sonido')[] = [
    'finca',
    'catering',
    'musica',
    'sonido',
  ];

  for (const cat of categories) {
    const schemaFields = getCategoryFields(CATEGORY_TO_TROJAN[cat]);
    // Excluir estrictamente campos sensibles en evaluación de respuesta pública
    const publicFieldsCount = schemaFields.filter((f) => f.sensitive !== true).length;
    totalFieldsEvaluated += schemaFields.length;

    const categoryBudgetCents = Math.round(targetTotalCents * weights[cat]);
    const pool = catalog.filter((r) => r.category === cat);

    // Cobertura sonido: 0 externos -> resolver 100% determinista con 1P / Hub Méntrida
    if (cat === 'sonido' && pool.length === 0) {
      const soundBaseEur = needsLineArrayUpgrade ? 500 : 350;
      const snapshot = computeTripleEngineSnapshot({
        pax: input.pax,
        distanceKm: 0,
        baseEur: soundBaseEur,
        isHighSeason,
        hasInstantCalendarSlot: true,
        destinationText: input.provinceOrLocation,
        isOwnHub1P: true,
      });

      const baseLineCents = Math.round(soundBaseEur * 100);
      const logisticsCents = snapshot.uber.logisticsCents;
      const lineTotalCents = baseLineCents + logisticsCents;

      lines.push({
        category: 'sonido',
        maskedLabel: `${MASKED_TITLE_BY_CATEGORY.sonido} · ${requiredWatts} W`,
        blurLocked: false,
        is1pHub: true,
        bookingMode: 'INSTANT_BOOK',
        slaHours: snapshot.airbnb.slaHours,
        unit: 'PACK',
        baseLineCents,
        logisticsCents,
        lineTotalCents,
        logisticsStatus: snapshot.uber.logisticsStatus,
        logisticsOriginLabel: 'Equipo propio EAR',
        evaluatedFieldsCount: publicFieldsCount,
        attributesSummary: [
          `${requiredWatts} W (${WATTS_PER_PAX} W/pax)`,
          needsLineArrayUpgrade ? 'Upgrade Line Array > 3.000 W activado' : 'Rider estándar S-Class',
          `Limitador Ley 37/2003 (<75 dB SPL VIMUME)`,
        ],
      });
      continue;
    }

    const compatible = pool.filter((r) => {
      const aforoOk = r.attributes.aforo_publico === null || r.attributes.aforo_publico >= input.pax;
      return aforoOk;
    });

    const geoMatched = compatible.filter((r) => {
      const prov = normalizeFold(r.province || '');
      const city = normalizeFold(r.city || '');
      return (prov && prov.includes(locationFold)) || (city && city.includes(locationFold));
    });

    const candidates = geoMatched.length > 0 ? geoMatched : compatible;
    if (candidates.length === 0) {
      hasExternalFallbackNeeded = true;
      continue;
    }

    // Ranking determinista por cercanía al presupuesto asignado a esa partida (0 tokens LLM)
    let best = candidates[0];
    let bestDiff = Math.abs(estimateLineCents(best, input.pax) - categoryBudgetCents);
    for (let i = 1; i < candidates.length; i++) {
      const candidate = candidates[i];
      const est = estimateLineCents(candidate, input.pax);
      const diff = Math.abs(est - categoryBudgetCents);
      if (diff < bestDiff) {
        best = candidate;
        bestDiff = diff;
      }
    }

    const baseLineCents = estimateLineCents(best, input.pax);
    const hasCoords = best.coordinates.lat !== null && best.coordinates.lng !== null;
    const isInstant = best.hasVerifiedPhone && hasCoords;

    // Logística multi-origen: 3P siempre evalúa su base real (nunca fallback silencioso a Méntrida)
    const triple = computeTripleEngineSnapshot({
      pax: input.pax,
      distanceKm: 0,
      baseEur: baseLineCents / 100,
      isHighSeason,
      hasInstantCalendarSlot: isInstant,
      destinationText: input.provinceOrLocation,
      isOwnHub1P: false,
      providerSubject: {
        id: best.slug,
        slug: best.slug,
        name: best.name,
        city: best.city || null,
        province: best.province || null,
        coordinates: hasCoords
          ? { latitude: best.coordinates.lat!, longitude: best.coordinates.lng! }
          : null,
      },
    });

    if (triple.uber.logisticsStatus === 'PENDIENTE_GPS') {
      hasExternalFallbackNeeded = true;
    }

    const logisticsCents = triple.uber.logisticsCents;
    const lineTotalCents = baseLineCents + logisticsCents;
    const displayProvince = best.province || input.provinceOrLocation;

    lines.push({
      category: cat,
      // Blur-Lock: identidad comercial real y teléfono ocultos hasta depósito
      maskedLabel: `${MASKED_TITLE_BY_CATEGORY[cat]} · ${displayProvince}`,
      blurLocked: true,
      is1pHub: false,
      bookingMode: triple.airbnb.mode === 'INSTANT_BOOK' ? 'INSTANT_BOOK' : 'PENDING_ACK',
      slaHours: triple.airbnb.slaHours,
      unit: best.unit,
      baseLineCents,
      logisticsCents,
      lineTotalCents,
      logisticsStatus: triple.uber.logisticsStatus,
      logisticsOriginLabel: triple.uber.logisticsOriginLabel,
      evaluatedFieldsCount: publicFieldsCount,
      attributesSummary: [
        ...best.attributes.que_incluye.slice(0, 2),
        best.attributes.aforo_publico ? `Aforo verificado: ${best.attributes.aforo_publico} pax` : 'Aforo compatible',
      ],
    });
  }

  const totalCents = lines.reduce((sum, l) => sum + l.lineTotalCents, 0);
  const depositCents = Math.round(DEPOSITO_STRIPE_EUR * 100);

  // Split Soberano 80/10/10 exacto al céntimo (Hare-Niemeyer)
  const platformCents = Math.round(totalCents * 0.1);
  const vimumeCents = Math.round(totalCents * 0.1);
  const artistCents = totalCents - platformCents - vimumeCents;

  const priceLockSha256 = crypto
    .createHash('sha256')
    .update(JSON.stringify({ input, totalCents, depositCents, linesCount: lines.length }))
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();

  const globalBookingMode = lines.every((l) => l.bookingMode === 'INSTANT_BOOK')
    ? 'INSTANT_BOOK'
    : 'PENDING_ACK';

  return {
    ok: true,
    input,
    totalFieldsEvaluated,
    requiredWatts,
    needsLineArrayUpgrade,
    lines,
    totalCents,
    splitCents: { artist: artistCents, platform: platformCents, vimume: vimumeCents },
    depositCents,
    priceLockSha256,
    globalBookingMode,
    centralitaEscalationActive: hasExternalFallbackNeeded,
    centralitaDisplay: CENTRALITA_EAR_OS,
  };
}
