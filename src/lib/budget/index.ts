/**
 * 💰 Budget Engine Utilities
 * Shared budget calculation logic used by:
 * - /api/budget (Budget API)
 * - /api/budget/expenses (Expense tracking)
 * - /api/budget/payments (Payment tracking)
 * - Budget page components
 *
 * T3 · F-10 / F-11: este módulo YA NO declara cifras propias. Cada constante es
 * un ALIAS de la Zona Cero (`src/lib/constants/ear-os-ssot.ts`). Antes había
 * aquí una SEGUNDA verdad que ya había derivado:
 *   · `LOGISTICA_EUR_PER_KM = 1.5`  → el SSOT dice 0,50 €/km (3× de más).
 *   · `SUPLEMENTO_HOTEL    = 120`   → el SSOT dice 80,00 €.
 * Cualquier motor que consumiera este módulo facturaba de más.
 */

import {
    DEPOSITO_STRIPE_EUR,
    LIMITE_SPL_DB,
    LOGISTICA_EUR_PER_KM as SSOT_LOGISTICA_EUR_PER_KM,
    LOGISTICA_KM_EXENTOS,
    LOGISTICA_KM_HOTEL,
    SPLIT_SOBERANO,
    SUPLEMENTO_HOTEL_EUR,
    TARIFA_BASE_SOLISTA_EUR,
    WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';

export const TARIFA_BASE_SOLISTA = TARIFA_BASE_SOLISTA_EUR;
export const SPLIT_ARTISTA = SPLIT_SOBERANO.artista;
export const SPLIT_EAR = SPLIT_SOBERANO.earOs;
export const SPLIT_VIMUME = SPLIT_SOBERANO.vimume;
export const LOGISTICA_EUR_PER_KM = SSOT_LOGISTICA_EUR_PER_KM;
export const LOGISTICA_KM_FREE = LOGISTICA_KM_EXENTOS;
export const SUPLEMENTO_HOTEL = SUPLEMENTO_HOTEL_EUR;
export const DEPOSITO_MINIMO = DEPOSITO_STRIPE_EUR;

/** Reexportados para que los motores de presupuesto lean del SSOT y no de aquí. */
export const DISTANCIA_HOTEL_KM = LOGISTICA_KM_HOTEL;
export const RIDER_LIMITE_SPL_DB = LIMITE_SPL_DB;
export const RIDER_WATTS_PER_PAX = WATTS_PER_PAX;

export interface BudgetBreakdown {
  readonly baseFee: number;
  readonly logisticsCost: number;
  readonly hotelSupplement: number;
  readonly totalGross: number;
  readonly artistNet: number;
  readonly earCommission: number;
  readonly vimumeContribution: number;
}

/**
 * Redondea a 2 decimales de forma determinista evitando errores de coma flotante.
 */
function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Calcula el desglose económico de una actuación según las reglas SSOT.
 *
 * @param baseFee Tarifa base de la actuación en euros.
 * @param distanceKm Distancia total en km desde Méntrida.
 * @param lateNight Indica si la actuación finaliza a las 1:00 AM o más tarde.
 * @returns Desglose económico completo con splits aplicados.
 */
export function calculateBudgetBreakdown(
  baseFee: number,
  distanceKm: number,
  lateNight: boolean
): BudgetBreakdown {
  const safeBaseFee = Number.isFinite(baseFee) && baseFee > 0 ? baseFee : 0;
  const safeDistanceKm = Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : 0;

  const chargeableKm = Math.max(0, safeDistanceKm - LOGISTICA_KM_FREE);
  const logisticsCost = round2(chargeableKm * LOGISTICA_EUR_PER_KM);
  const hotelSupplement =
    lateNight || safeDistanceKm > 200 ? SUPLEMENTO_HOTEL : 0;
  const totalGross = round2(safeBaseFee + logisticsCost + hotelSupplement);

  return {
    baseFee: safeBaseFee,
    logisticsCost,
    hotelSupplement,
    totalGross,
    artistNet: round2(totalGross * SPLIT_ARTISTA),
    earCommission: round2(totalGross * SPLIT_EAR),
    vimumeContribution: round2(totalGross * SPLIT_VIMUME),
  };
}