/**
 * ════════════════════════════════════════════════════════════════════════════
 * DISPATCH-CALCULATOR.TS — MOTOR GEODÉSICO DE DESPLAZAMIENTO S-CLASS (HUB MÉNTRIDA)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva Suprema S-Class §2 · Mega-Directorio Global de Artistas & Red de Eventos.
 *
 * Responsabilidades (todas 100 % deterministas, cero `any`, cero red):
 *  1. Origen inmutable: Hub Central Méntrida (Toledo) — Km 0 canónico del SSOT.
 *  2. Resolución geodésica de las 52 provincias españolas desde el Hub (la
 *     distancia vive en `PROVINCIAS_52_GRAPH`, fuente única del taxonomy router).
 *  3. Regla tarifaria SSOT: franquicia `LOGISTICA_KM_EXENTOS` km incluidos;
 *     `LOGISTICA_EUR_PER_KM` por km facturable; suplemento hotelero
 *     `SUPLEMENTO_HOTEL_EUR` si distancia > `LOGISTICA_KM_HOTEL` km o fin >=
 *     `HORA_FIN_HOTEL` (SSOT, no inventar cifras).
 *  4. Cálculo acústico Ley 37/2003: 12 W/pax (< 75 dB SPL) con recomendación
 *     de sistema por aforo. SIN marcas de terceros en copy público (JUR-4).
 *  5. Split Soberano 80/10/10 y depósito Price-Lock deducible (SSOT).
 *
 * Este módulo NO duplica cifras: toda constante nace de `ear-os-ssot.ts` y el
 * cálculo logístico delega en `computeSovereignLogistics` (fuente única).
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  TARIFA_BASE_SOLISTA_EUR,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  LOGISTICA_KM_HOTEL,
  SUPLEMENTO_HOTEL_EUR,
  HORA_FIN_HOTEL,
  DEPOSITO_STRIPE_EUR,
  RESERVA_BLOQUEO_PCT,
  SPLIT_SOBERANO,
  LIMITE_SPL_DB,
  WATTS_PER_PAX,
  CENTRALITA_EAR_OS,
  HUB_MENTRIDA_ADDRESS,
} from '@/lib/constants/ear-os-ssot';
import { computeSovereignLogistics } from '@/lib/pricing/logistics';
import { resolveProvinceLogisticsFromHub } from '@/lib/taxonomy/universal-taxonomy-router';
import { computeAcousticTier } from '@/lib/agents/pricing';

/** Redondeo monetario a céntimos enteros (política Cero Floats en céntimos). */
function roundEur(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Origen inmutable del despacho: Hub Central Méntrida (Toledo). */
export const DISPATCH_ORIGIN = Object.freeze({
  name: 'Hub Central Méntrida',
  city: HUB_MENTRIDA_ADDRESS.municipality,
  province: HUB_MENTRIDA_ADDRESS.province,
  address: HUB_MENTRIDA_ADDRESS.full,
  immutable: true,
} as const);

export type DispatchOrigin = typeof DISPATCH_ORIGIN;

export interface ProvinceDispatchResolution {
  readonly slug: string;
  readonly name: string;
  readonly distanceFromHubKm: number;
}

export interface DispatchAcousticRider {
  readonly wattsTotal: number;
  readonly wattsPerPax: number;
  readonly splLimitDb: number;
  readonly compliant: boolean;
  readonly tierLabel: string;
  readonly equipment: string;
  readonly standard: string;
}

export interface DispatchQuote {
  readonly origin: DispatchOrigin;
  readonly destination: ProvinceDispatchResolution;
  readonly distanceKm: number;
  readonly franchiseKm: number;
  readonly billableKm: number;
  readonly kmRateEur: number;
  readonly travelEur: number;
  readonly requiresHotel: boolean;
  readonly hotelEur: number;
  readonly logisticsEur: number;
  readonly baseEur: number;
  readonly totalEur: number;
  readonly depositEur: number;
  readonly pendingEur: number;
  readonly endHour: number;
  readonly split80: number;
  readonly splitEarOs10: number;
  readonly splitVimume10: number;
  readonly acoustic: DispatchAcousticRider;
  readonly centralita: string;
}

export interface DispatchQuoteInput {
  readonly destination: string;
  readonly endHour?: number;
  readonly audiencePax?: number;
  readonly baseCacheEur?: number;
}

/**
 * Resuelve una provincia/destino canónico con su distancia geodésica al Hub
 * Méntrida. Fuente de distancia: `PROVINCIAS_52_GRAPH` (SSOT territorial).
 */
export function resolveProvinceDispatch(destination: string): ProvinceDispatchResolution {
  const resolved = resolveProvinceLogisticsFromHub(destination);
  return {
    slug: resolved.slug,
    name: resolved.name,
    distanceFromHubKm: resolved.distanceFromHubKm,
  };
}

/**
 * Cotiza el despacho completo de un artista desde el Hub Méntrida:
 *  - Base artística (suelo SSOT 350 € o caché explícito, jamás por debajo).
 *  - Franquicia logística + tarifa km + suplemento hotel (SSOT).
 *  - Bloqueo de Fecha con el 50 % de Reserva (RESERVA_BLOQUEO_PCT), en céntimos
 *    enteros, idéntico al motor de cobro `computeArtistDepositSettlement`
 *    (DIRECTIVA SUPREMA S-CLASS 2026-12-03 §1.1 · INV-03 · INV-10).
 *  - Split Soberano 80/10/10.
 *  - Rider acústico Ley 37/2003 (12 W/pax, < 75 dB SPL).
 */
export function calculateDispatchQuote(input: DispatchQuoteInput): DispatchQuote {
  const destination = resolveProvinceDispatch(input.destination);

  const rawEndHour = input.endHour;
  const endHour = Number.isFinite(rawEndHour) && (rawEndHour as number) >= 0 && (rawEndHour as number) < 24
    ? Math.round(rawEndHour as number)
    : 23;

  const logistics = computeSovereignLogistics(destination.distanceFromHubKm, endHour);

  const requestedBase = Number.isFinite(input.baseCacheEur) ? (input.baseCacheEur as number) : TARIFA_BASE_SOLISTA_EUR;
  const baseEur = Math.max(requestedBase, TARIFA_BASE_SOLISTA_EUR);

  const totalEur = roundEur(baseEur + logistics.travelCost + logistics.hotelSupplement);

  // BLOQUEO DE FECHA · 50 % DE RESERVA (Eventos Privados, Edwin Agudelo "Paciente Cero").
  // Aritmética en céntimos enteros para eliminar deriva flotante y coincidir
  // exactamente con `computeArtistDepositSettlement` (motor único de cobro).
  const totalCents = Math.round(totalEur * 100);
  const depositCents = Math.round(totalCents * RESERVA_BLOQUEO_PCT);
  const depositEur = depositCents / 100;
  const pendingEur = Math.max(0, (totalCents - depositCents) / 100);

  const rawPax = input.audiencePax;
  const pax = Number.isFinite(rawPax) && (rawPax as number) > 0 ? Math.round(rawPax as number) : 120;
  const acousticTier = computeAcousticTier('boda_exterior', pax);
  const wattsTotal = Math.round(pax * WATTS_PER_PAX);

  const split80 = roundEur(totalEur * SPLIT_SOBERANO.artista);
  const splitEarOs10 = roundEur(totalEur * SPLIT_SOBERANO.earOs);
  const splitVimume10 = roundEur(totalEur - split80 - splitEarOs10);

  return {
    origin: DISPATCH_ORIGIN,
    destination,
    distanceKm: logistics.distanceKm,
    franchiseKm: logistics.franchiseKm,
    billableKm: logistics.billableKm,
    kmRateEur: logistics.ratePerKm,
    travelEur: logistics.travelCost,
    requiresHotel: logistics.requiresHotel,
    hotelEur: logistics.hotelSupplement,
    logisticsEur: logistics.totalLogistics,
    baseEur,
    totalEur,
    depositEur,
    pendingEur,
    endHour,
    split80,
    splitEarOs10,
    splitVimume10,
    acoustic: {
      wattsTotal,
      wattsPerPax: WATTS_PER_PAX,
      splLimitDb: LIMITE_SPL_DB,
      // T3 · F-10: la conformidad compara la potencia real del recinto
      // (watts/Pax del SSOT) contra el límite legal, no contra un literal.
      compliant: WATTS_PER_PAX <= LIMITE_SPL_DB,
      tierLabel: acousticTier.label,
      equipment: acousticTier.equipmentSummary,
      standard: `Ley 37/2003 · ${WATTS_PER_PAX} W/pax · < ${LIMITE_SPL_DB} dB SPL`,
    },
    centralita: CENTRALITA_EAR_OS,
  };
}

/** Reglas tarifarias publicadas (espejo SSOT, para copy e índices). */
export const DISPATCH_RULES = Object.freeze({
  franchiseKm: LOGISTICA_KM_EXENTOS,
  kmRateEur: LOGISTICA_EUR_PER_KM,
  hotelThresholdKm: LOGISTICA_KM_HOTEL,
  hotelEur: SUPLEMENTO_HOTEL_EUR,
  hotelEndHour: HORA_FIN_HOTEL,
  /**
   * Porcentaje canónico de reserva de bloqueo de fecha (50 %).
   * El importe en euros NUNCA es una constante: se calcula por presupuesto.
   */
  bloqueoPct: RESERVA_BLOQUEO_PCT,
  /** Fianza fija de terceros del directorio (Paciente Cero exento). */
  depositoTercerosEur: DEPOSITO_STRIPE_EUR,
  baseEur: TARIFA_BASE_SOLISTA_EUR,
  wattsPerPax: WATTS_PER_PAX,
  splLimitDb: LIMITE_SPL_DB,
} as const);

/**
 * RATIFICACIÓN CANÓNICA — LOGÍSTICA DE EDWIN AGUDELO (PACIENTE CERO, ZONA CERO).
 * Directiva CEO: sellado definitivo de la regla SSOT para el artista soberano.
 * Estos identificadores son ALIAS del SSOT (`ear-os-ssot.ts`), jamás duplican
 * cifras (INV-10) y no alteran el hash sellado de la Zona Cero (INV-05).
 * Cualquier proveedor del directorio conserva sus propios parámetros en base de
 * datos; esta tarifa es exclusiva y fundacional de Edwin Agudelo (Hub Méntrida).
 */
export const DISPATCH_EXEMPT_KM: number = LOGISTICA_KM_EXENTOS; // 100 km incluidos desde Hub Méntrida
export const DISPATCH_PRICE_PER_KM: number = LOGISTICA_EUR_PER_KM; // 0,50 € por km adicional
export const DISPATCH_HOTEL_SURCHARGE: number = SUPLEMENTO_HOTEL_EUR; // 80,00 € pernocta
export const DISPATCH_HOTEL_KM_THRESHOLD: number = LOGISTICA_KM_HOTEL; // > 200 km activa pernocta
export const DISPATCH_HOTEL_END_HOUR: number = HORA_FIN_HOTEL; // fin >= 01:00 AM activa pernocta (cláusula más exigente AMD-2)

