/** @deprecated Consolidado en el motor canonico (Lote 1). */
import {
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  LOGISTICA_KM_HOTEL,
  SUPLEMENTO_HOTEL_EUR,
  HORA_FIN_HOTEL,
  DEPOSITO_STRIPE_EUR,
  AJUSTE_PREVENTIVO_B2G_EUR,
  SPLIT_SOBERANO,
  LIMITE_SPL_DB,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import { INTEGRATED_DISPATCH_THRESHOLD_KM } from '@/lib/agents/geo';
import {
  resolveHybridLogisticsQuote,
  type HybridLogisticsQuoteResult,
  type Nearest3pResolutionTier,
} from '@/lib/services/marketplace/buybox-matching-engine';
import { validarCuponAfiliado, type AfiliadoCupon } from '@/lib/pricing/solista-pricing';

/** Redondeo monetario a céntimos. */
export function roundEur(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface QuoteBreakdown {
  readonly base: number;
  readonly logistica: number;
  readonly hotel: number;
  readonly total: number;
  readonly deposito: number;
  readonly restoTrasDeposito: number;
}

/**
 * Presupuesto del Solista desde el Hub Méntrida (solo Edwin Agudelo).
 * Hotel si distancia > 200 km o si el show termina de madrugada (>= 1:00 y < 12:00).
 * Supuesto: `endHour` es la hora de fin en formato 0-23; las horas >= 12 se consideran tarde/noche, no madrugada.
 */
export function computeSoloQuote(distanceKm: number, endHour: number): QuoteBreakdown {
  const km: number = Math.max(0, distanceKm);
  const logistica: number = roundEur(Math.max(0, km - LOGISTICA_KM_EXENTOS) * LOGISTICA_EUR_PER_KM);
  const madrugada: boolean = endHour >= HORA_FIN_HOTEL && endHour < 12;
  const hotel: number = km > LOGISTICA_KM_HOTEL || madrugada ? SUPLEMENTO_HOTEL_EUR : 0;
  const total: number = roundEur(TARIFA_BASE_SOLISTA_EUR + logistica + hotel);
  return {
    base: TARIFA_BASE_SOLISTA_EUR,
    logistica,
    hotel,
    total,
    deposito: DEPOSITO_STRIPE_EUR,
    restoTrasDeposito: roundEur(total - DEPOSITO_STRIPE_EUR),
  };
}

export interface SplitBreakdown {
  readonly artista: number;
  readonly earOs: number;
  readonly vimume: number;
}

export function computeSplit(total: number): SplitBreakdown {
  const artista: number = roundEur(total * SPLIT_SOBERANO.artista);
  const earOs: number = roundEur(total * SPLIT_SOBERANO.earOs);
  return { artista, earOs, vimume: roundEur(total - artista - earOs) };
}

export interface B2gVerdict {
  readonly allowed: boolean;
  readonly ceiling: number;
  readonly margin: number;
}

export function checkB2gCeiling(amountEur: number): B2gVerdict {
  return {
    allowed: amountEur < AJUSTE_PREVENTIVO_B2G_EUR,
    ceiling: AJUSTE_PREVENTIVO_B2G_EUR,
    margin: roundEur(AJUSTE_PREVENTIVO_B2G_EUR - amountEur),
  };
}

export type AcousticContext = 'festejo' | 'boda_exterior' | 'boda_interior' | 'solista' | 'vimume_senior';

interface DbaRange {
  readonly min: number;
  readonly max: number;
}

const RIDER_DBA: Readonly<Record<AcousticContext, DbaRange>> = {
  festejo: { min: 90, max: 102 },
  boda_exterior: { min: 85, max: 90 },
  boda_interior: { min: 80, max: 85 },
  solista: { min: 70, max: 80 },
  vimume_senior: { min: 65, max: 75 },
};

export function isAcousticContext(value: string): value is AcousticContext {
  return Object.prototype.hasOwnProperty.call(RIDER_DBA, value);
}

export const SOUND_PACK_PRICING_EUR = Object.freeze({
  TIER_1: 250,
  TIER_2: 450,
  TIER_3: 850,
} as const);

export type AcousticTierId =
  | 'TIER_1_COMPACT_800W'
  | 'TIER_2_STEREO_SHURE_UHF'
  | 'TIER_3_LINE_ARRAY_LIMITER';

export interface AcousticTierSpec {
  readonly id: AcousticTierId;
  readonly tierNumber: 1 | 2 | 3;
  readonly label: string;
  readonly equipmentSummary: string;
  readonly recommendedWattsRms: number;
  readonly maxRecommendedWattsRms: number;
  readonly stereo: boolean;
  readonly microphones: string;
  readonly operatorRequired: boolean;
  readonly operatorLabel: string | null;
  readonly limiterRequired: boolean;
  readonly limiterSpec: string | null;
  readonly soundPackEur: number;
}

/**
 * Recomendador acústico estricto en 3 niveles según aforo y entorno:
 * - Tier 1 (< 80 pax, interior/solista): Sistema columna 800 W RMS.
 * - Tier 2 (80 - 200 pax, no exterior): Sistema estéreo 1.500 W–2.000 W RMS + Shure UHF + técnico operador de sala.
 * - Tier 3 (> 200 pax o boda_exterior): Refuerzo Line Array o perimetral + limitador calibrado (< 75 dB SPL bajo Ley 37/2003).
 */
export function computeAcousticTier(context: AcousticContext, pax: number): AcousticTierSpec {
  const safePax: number = Math.max(0, Number.isFinite(pax) ? pax : 0);

  if (context === 'boda_exterior' || safePax > 200) {
    return {
      id: 'TIER_3_LINE_ARRAY_LIMITER',
      tierNumber: 3,
      label: 'Tier 3 · Line Array / Perimetral + Limitador Ley 37/2003',
      equipmentSummary:
        'Refuerzo Line Array o perimetral + limitador calibrado (< 75 dB SPL bajo Ley 37/2003)',
      recommendedWattsRms: Math.max(2400, Math.round(safePax * WATTS_PER_PAX)),
      maxRecommendedWattsRms: Math.max(4000, Math.round(safePax * WATTS_PER_PAX * 1.5)),
      stereo: true,
      microphones: 'Microfonía inalámbrica Shure UHF profesional',
      operatorRequired: true,
      operatorLabel: 'Técnico operador de sala y sonometría',
      limiterRequired: true,
      limiterSpec: 'Limitador calibrado < 75 dB SPL (Ley 37/2003)',
      soundPackEur: SOUND_PACK_PRICING_EUR.TIER_3,
    };
  }

  if (safePax >= 80) {
    return {
      id: 'TIER_2_STEREO_SHURE_UHF',
      tierNumber: 2,
      label: 'Tier 2 · Estéreo 1.500 W–2.000 W RMS + Shure UHF + Técnico',
      equipmentSummary:
        'Sistema estéreo 1.500 W–2.000 W RMS + microfonía inalámbrica Shure UHF + técnico operador de sala',
      recommendedWattsRms: 1500,
      maxRecommendedWattsRms: 2000,
      stereo: true,
      microphones: 'Microfonía inalámbrica Shure UHF',
      operatorRequired: true,
      operatorLabel: 'Técnico operador de sala',
      limiterRequired: false,
      limiterSpec: null,
      soundPackEur: SOUND_PACK_PRICING_EUR.TIER_2,
    };
  }

  return {
    id: 'TIER_1_COMPACT_800W',
    tierNumber: 1,
    label: 'Tier 1 · Sistema columna 800 W RMS',
    equipmentSummary: 'Sistema columna 800 W RMS',
    recommendedWattsRms: 800,
    maxRecommendedWattsRms: 800,
    stereo: false,
    microphones: 'Microfonía estándar de soporte',
    operatorRequired: false,
    operatorLabel: null,
    limiterRequired: false,
    limiterSpec: null,
    soundPackEur: SOUND_PACK_PRICING_EUR.TIER_1,
  };
}

export interface RiderResult {
  readonly context: AcousticContext;
  readonly minDba: number;
  readonly maxDba: number;
  readonly watts: number;
  readonly healthLimitDb: number;
  readonly acousticTier: AcousticTierSpec;
}

export function computeRider(context: AcousticContext, pax: number): RiderResult {
  const range: DbaRange = RIDER_DBA[context];
  return {
    context,
    minDba: range.min,
    maxDba: range.max,
    watts: Math.round(Math.max(0, pax) * WATTS_PER_PAX),
    healthLimitDb: LIMITE_SPL_DB,
    acousticTier: computeAcousticTier(context, pax),
  };
}

export interface CombinedQuoteInput {
  readonly destination?: string;
  readonly distanceKm: number;
  readonly pax: number;
  readonly context: AcousticContext;
  readonly endHour?: number;
  readonly coupon?: string | null;
  readonly affiliateCode?: string | null;
  readonly afiliados?: readonly AfiliadoCupon[];
}

export interface CombinedQuoteSoundProvider {
  readonly name: string;
  readonly providerId: string | null;
  readonly asin: string | null;
  readonly origin: string;
  readonly isLocalProvider: boolean;
  readonly resolutionTier: Nearest3pResolutionTier | null;
}

export interface CombinedQuoteResult {
  readonly destination: string;
  readonly distanceKm: number;
  readonly billableKm: number;
  readonly pax: number;
  readonly context: AcousticContext;
  readonly endHour: number;
  readonly artistFeeEur: number;
  readonly soundPackEur: number;
  readonly travelEur: number;
  readonly hotelEur: number;
  readonly totalEur: number;
  readonly depositoEur: number;
  readonly restoTrasDepositoEur: number;
  readonly split: SplitBreakdown;
  readonly affiliateApplied: boolean;
  readonly couponCode: string | null;
  readonly dispatchMode: HybridLogisticsQuoteResult['routing']['dispatchMode'];
  readonly soundDecoupled: boolean;
  readonly vanLogisticsChargedFromToledo: boolean;
  readonly logisticsNote: string;
  readonly soundProvider: CombinedQuoteSoundProvider;
  readonly rider: RiderResult;
  readonly acousticTier: AcousticTierSpec;
}

/**
 * Cotizador combinado determinista:
 * `Tarifa Artista + Pack Sonido Calculado + Desplazamientos Auditados (+ Hotel si aplica)`.
 * Desacopla automáticamente el sonido pesado a un proveedor 3P local cuando `distanceKm > 150`.
 */
export function computeCombinedQuote(input: CombinedQuoteInput): CombinedQuoteResult {
  if (!isAcousticContext(input.context)) {
    throw new Error(`CONTEXTO_ACUSTICO_INVALIDO: ${String(input.context)}`);
  }
  if (!Number.isFinite(input.distanceKm) || input.distanceKm < 0) {
    throw new Error('DISTANCIA_INVALIDA: distanceKm debe ser un número finito >= 0.');
  }
  if (!Number.isFinite(input.pax) || input.pax <= 0) {
    throw new Error('AFORO_INVALIDO: pax debe ser un número finito > 0.');
  }
  const endHour: number = input.endHour ?? 22;
  if (!Number.isFinite(endHour) || endHour < 0 || endHour > 23) {
    throw new Error('HORA_FIN_INVALIDA: endHour debe estar entre 0 y 23.');
  }

  const rawCoupon: string | null = input.coupon ?? input.affiliateCode ?? null;
  const couponCheck = rawCoupon ? validarCuponAfiliado(rawCoupon, input.afiliados ?? []) : null;
  const affiliateApplied: boolean = Boolean(couponCheck?.valido);
  const artistFeeEur: number = affiliateApplied
    ? TARIFA_BASE_SOLISTA_EUR
    : TARIFA_ESTANDAR_SOLISTA_EUR;

  const rider: RiderResult = computeRider(input.context, input.pax);
  const soundPackEur: number = rider.acousticTier.soundPackEur;

  const km: number = Math.max(0, input.distanceKm);
  const billableKm: number = Math.max(0, km - LOGISTICA_KM_EXENTOS);
  const travelEur: number = roundEur(billableKm * LOGISTICA_EUR_PER_KM);
  const madrugada: boolean = endHour >= HORA_FIN_HOTEL && endHour < 12;
  const hotelEur: number =
    km > LOGISTICA_KM_HOTEL || madrugada ? SUPLEMENTO_HOTEL_EUR : 0;

  const destinationLabel: string =
    input.destination && input.destination.trim().length > 0
      ? input.destination.trim()
      : km > INTEGRATED_DISPATCH_THRESHOLD_KM
        ? 'Destino provincial'
        : 'Hub Méntrida';

  const hybrid: HybridLogisticsQuoteResult = resolveHybridLogisticsQuote(destinationLabel, km);
  const soundDecoupled: boolean = hybrid.soundProvisioning.isLocalProvider;
  const vanLogisticsChargedFromToledo: boolean =
    hybrid.soundProvisioning.vanLogisticsChargedFromToledo;
  const logisticsNote: string = `${hybrid.routing.reason} ${hybrid.note}`;

  const totalEur: number = roundEur(artistFeeEur + soundPackEur + travelEur + hotelEur);
  const depositoEur: number = DEPOSITO_STRIPE_EUR;
  const restoTrasDepositoEur: number = roundEur(totalEur - DEPOSITO_STRIPE_EUR);
  const split: SplitBreakdown = computeSplit(totalEur);

  return {
    destination: hybrid.destination,
    distanceKm: km,
    billableKm,
    pax: input.pax,
    context: input.context,
    endHour,
    artistFeeEur,
    soundPackEur,
    travelEur,
    hotelEur,
    totalEur,
    depositoEur,
    restoTrasDepositoEur,
    split,
    affiliateApplied,
    couponCode: affiliateApplied ? couponCheck?.codigoNormalizado ?? null : null,
    dispatchMode: hybrid.routing.dispatchMode,
    soundDecoupled,
    vanLogisticsChargedFromToledo,
    logisticsNote,
    soundProvider: {
      name: hybrid.soundProvisioning.providerName,
      providerId: hybrid.soundProvisioning.providerId ?? null,
      asin: hybrid.soundProvisioning.asin ?? null,
      origin: hybrid.soundProvisioning.origin,
      isLocalProvider: hybrid.soundProvisioning.isLocalProvider,
      resolutionTier: hybrid.soundProvisioning.resolutionTier ?? null,
    },
    rider,
    acousticTier: rider.acousticTier,
  };
}

export const calculateCombinedQuote = computeCombinedQuote;
