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

export interface TripleEngineQuoteInput {
  pax: number;
  distanceKm: number;
  baseEur?: number;
  isHighSeason?: boolean;
  hasInstantCalendarSlot?: boolean;
  destinationText?: string;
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

  // 1) CAPA UBER — Matching Húngaro + Upfront Pricing + Rider 12 W/pax
  const requiredWatts = safePax * WATTS_PER_PAX;
  const needsLineArrayUpgrade = requiredWatts > 3000;
  const rider = computeRider('boda_exterior', safePax);
  const billableKm = Math.max(0, safeKm - LOGISTICA_KM_EXENTOS);
  const logisticsCents = Math.round(billableKm * LOGISTICA_EUR_PER_KM * 100);
  const seasonalMultiplier = input.isHighSeason ? 1.15 : 1.0;
  const upfrontTotalCents = Math.round((baseCents + logisticsCents) * seasonalMultiplier);

  const req: MatchRequirement = {
    id: 'req-presupuesto',
    presupuesto: upfrontTotalCents / 100,
    lat: 40.236,
    lng: -4.194,
    temperature: input.isHighSeason ? 'HOT_READY' : 'WARM_COMPARER',
    painPoint: 'QUALITY_FEAR',
  };
  const candidates: MatchCandidate[] = [
    {
      id: 'hub-mentrida-1p',
      precioBase: baseCents / 100,
      lat: 40.236,
      lng: -4.194,
      riderCompat: 1.0,
      rating: 4.95,
      isAllInclusive: true,
    },
    {
      id: 'red-nacional-3p',
      precioBase: (baseCents + logisticsCents) / 100,
      lat: 40.416,
      lng: -3.703,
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
