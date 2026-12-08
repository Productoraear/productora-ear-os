/**
 * MOTOR ALGORÍTMICO TRIPLE (UBER + AIRBNB + AMAZON) — 100% DETERMINISTA (0 TOKENS)
 * Cablea hungarianAlgorithm.ts, agents/pricing.ts, atomicDateLockEngine / b2b-orchestration,
 * buybox-matching-engine.ts y panic-button-router.ts sin tocar ear-os-ssot.ts ni llamar a LLMs.
 */
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  TARIFA_ESTANDAR_SOLISTA_EUR,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import { computeRider } from '@/lib/agents/pricing';
import { B2B_SLA_MS } from '@/lib/booking/b2b-orchestration';
import {
  buildCostMatrix,
  solveHungarian,
  type MatchCandidate,
  type MatchRequirement,
} from '@/lib/matchmaker/hungarianAlgorithm';
import { resolveBuyBoxFallback } from '@/lib/services/marketplace/buybox-matching-engine';
import { evaluatePanicButton } from '@/lib/agents/panic-button-router';
import {
  HUB_MENTRIDA,
  NETWORK_FRANCHISE_KM,
  LogisticsOriginError,
  isMentridaHubSubject,
  resolveLogisticsOrigin,
  type LogisticsOriginKind,
  type LogisticsOriginSubject,
} from '@/lib/pricing/logistics-origin';

export interface TripleEngineQuoteInput {
  pax: number;
  distanceKm: number;
  baseEur?: number;
  isHighSeason?: boolean;
  hasInstantCalendarSlot?: boolean;
  destinationText?: string;
  providerSubject?: LogisticsOriginSubject;
  isOwnHub1P?: boolean;
  providerFreeKm?: number;
  providerRatePerKm?: number;
}

export interface TripleEngineQuoteResult {
  uber: {
    upfrontTotalCents: number;
    upfrontTotalEur: number;
    seasonalMultiplier: number;
    requiredWatts: number;
    needsLineArrayUpgrade: boolean;
    riderRecommendation: string;
    hungarianOptimalCandidateId: string;
    logisticsOriginKind: LogisticsOriginKind | 'PENDIENTE_GPS';
    logisticsOriginLabel: string;
    logisticsStatus: 'RESUELTO' | 'PENDIENTE_GPS';
    franchiseKm: number;
    logisticsCents: number;
  };
  airbnb: {
    mode: 'INSTANT_BOOK' | 'PENDING_ACK_24H';
    slaHours: number;
    autoReleaseOnRejectOrTimeout: true;
  };
  amazon: {
    depositCents: number;
    depositEur: number;
    splitCents: { artist: number; platform: number; vimume: number };
    maxFailoverHops: number;
    panicCentralitaTriggered: boolean;
    fallbackProviderName: string;
    centralitaDisplay: string;
  };
}

export function computeTripleEngineSnapshot(input: TripleEngineQuoteInput): TripleEngineQuoteResult {
  const safePax = Math.max(10, Math.round(input.pax || 80));
  const safeKm = Math.max(0, Number.isFinite(input.distanceKm) ? input.distanceKm : 0);
  const baseEur = input.baseEur && input.baseEur > 0 ? input.baseEur : TARIFA_ESTANDAR_SOLISTA_EUR;
  const baseCents = Math.round(baseEur * 100);

  // 1) CAPA UBER — Logística Multi-Origen + Matching Húngaro + Upfront Pricing + Rider 12 W/pax
  const requiredWatts = safePax * WATTS_PER_PAX;
  const needsLineArrayUpgrade = requiredWatts > 3000;
  const rider = computeRider('boda_exterior', safePax);

  const is1P =
    input.isOwnHub1P === true ||
    (input.providerSubject !== undefined && isMentridaHubSubject(input.providerSubject));

  let logisticsOriginKind: LogisticsOriginKind | 'PENDIENTE_GPS';
  let logisticsOriginLabel: string;
  let logisticsStatus: 'RESUELTO' | 'PENDIENTE_GPS';
  let franchiseKm: number;
  let ratePerKm: number;
  let originLat: number;
  let originLng: number;
  let candidateId: string;

  if (is1P) {
    logisticsOriginKind = 'HUB_MENTRIDA';
    logisticsOriginLabel = HUB_MENTRIDA.label;
    logisticsStatus = 'RESUELTO';
    franchiseKm = LOGISTICA_KM_EXENTOS;
    ratePerKm = LOGISTICA_EUR_PER_KM;
    originLat = HUB_MENTRIDA.latitude;
    originLng = HUB_MENTRIDA.longitude;
    candidateId = HUB_MENTRIDA.id;
  } else {
    franchiseKm =
      typeof input.providerFreeKm === 'number' &&
      Number.isFinite(input.providerFreeKm) &&
      input.providerFreeKm >= 0
        ? input.providerFreeKm
        : NETWORK_FRANCHISE_KM;
    ratePerKm =
      typeof input.providerRatePerKm === 'number' &&
      Number.isFinite(input.providerRatePerKm) &&
      input.providerRatePerKm >= 0
        ? input.providerRatePerKm
        : LOGISTICA_EUR_PER_KM;

    try {
      const origin = resolveLogisticsOrigin(input.providerSubject ?? {});
      logisticsOriginKind = origin.kind;
      logisticsOriginLabel = origin.label;
      logisticsStatus = 'RESUELTO';
      originLat = origin.coordinates.latitude;
      originLng = origin.coordinates.longitude;
      candidateId = `${origin.kind.toLowerCase()}:${origin.label}`;
    } catch (err) {
      if (!(err instanceof LogisticsOriginError)) throw err;
      logisticsOriginKind = 'PENDIENTE_GPS';
      logisticsOriginLabel = 'Base física pendiente de GPS';
      logisticsStatus = 'PENDIENTE_GPS';
      originLat = 0;
      originLng = 0;
      candidateId = 'pendiente-gps';
    }
  }

  const billableKm = logisticsStatus === 'RESUELTO' ? Math.max(0, safeKm - franchiseKm) : 0;
  const logisticsCents =
    logisticsStatus === 'RESUELTO' ? Math.round(billableKm * ratePerKm * 100) : 0;
  const seasonalMultiplier = input.isHighSeason ? 1.15 : 1.0;
  const upfrontTotalCents = Math.round((baseCents + logisticsCents) * seasonalMultiplier);

  const req: MatchRequirement = {
    id: 'req-presupuesto',
    presupuesto: upfrontTotalCents / 100,
    lat: originLat,
    lng: originLng,
    temperature: input.isHighSeason ? 'HOT_READY' : 'WARM_COMPARER',
    painPoint: 'QUALITY_FEAR',
  };
  const candidates: MatchCandidate[] = [
    {
      id: candidateId,
      precioBase: baseCents / 100,
      lat: originLat,
      lng: originLng,
      riderCompat: 1.0,
      rating: 4.95,
      isAllInclusive: is1P,
    },
    {
      id: 'red-nacional-3p',
      precioBase: (baseCents + logisticsCents) / 100,
      lat: originLat,
      lng: originLng,
      riderCompat: 0.9,
      rating: 4.8,
      isAllInclusive: false,
    },
  ];
  const assignment = solveHungarian(buildCostMatrix([req], candidates));
  const optimalIdx = assignment[0] ?? 0;
  const hungarianOptimalCandidateId = candidates[optimalIdx]?.id ?? candidates[0].id;

  // 2) CAPA AIRBNB — Reserva Instantánea vs Retención 24h (PENDING_ACK)
  const mode = input.hasInstantCalendarSlot ? 'INSTANT_BOOK' : 'PENDING_ACK_24H';
  const slaHours = Math.round(B2B_SLA_MS / (60 * 60 * 1000));

  // 3) CAPA AMAZON — Split 80/10/10 en céntimos enteros (Hare-Niemeyer) + BuyBox Fallback + Panic Button
  const depositCents = Math.round(DEPOSITO_STRIPE_EUR * 100);
  const platformCents = Math.round(upfrontTotalCents * 0.10);
  const vimumeCents = Math.round(upfrontTotalCents * 0.10);
  const artistCents = upfrontTotalCents - platformCents - vimumeCents;

  const fallback = resolveBuyBoxFallback({
    line: {
      id: 'presupuesto-line-1',
      category: 'musica',
      providerId: 'e78903',
      destinationText: input.destinationText || 'Madrid',
    },
    reason: 'SLA_EXPIRED',
    destinationText: input.destinationText || 'Madrid',
  });

  const panic = evaluatePanicButton({
    messageText: 'Presupuesto unificado EAR OS',
    totalEur: upfrontTotalCents / 100,
  });

  return {
    uber: {
      upfrontTotalCents,
      upfrontTotalEur: upfrontTotalCents / 100,
      seasonalMultiplier,
      requiredWatts,
      needsLineArrayUpgrade,
      riderRecommendation: `${rider.watts} W · ${rider.acousticTier.label}`,
      hungarianOptimalCandidateId,
      logisticsOriginKind,
      logisticsOriginLabel,
      logisticsStatus,
      franchiseKm,
      logisticsCents,
    },
    airbnb: {
      mode,
      slaHours,
      autoReleaseOnRejectOrTimeout: true,
    },
    amazon: {
      depositCents,
      depositEur: depositCents / 100,
      splitCents: { artist: artistCents, platform: platformCents, vimume: vimumeCents },
      maxFailoverHops: 3,
      panicCentralitaTriggered: panic.triggered,
      fallbackProviderName: fallback.provider?.name ?? 'Centralita EAR OS',
      centralitaDisplay: CENTRALITA_EAR_OS,
    },
  };
}
