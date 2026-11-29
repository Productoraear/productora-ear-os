/**
 * ════════════════════════════════════════════════════════════════════════════
 * MOTOR SOBERANO DE PRECIOS — CERO DIVERGENCIA CON EL SSOT (FIRMA SHA-256)
 * ════════════════════════════════════════════════════════════════════════════
 * Este módulo SOLO compone el presupuesto y firma el Price-Lock. Toda la
 * logística (franquicia del Hub Méntrida, hotel, suplementos) vive en
 * `logistics.ts`, que es isomorfo y puede importarse desde componentes cliente
 * sin arrastrar `node:crypto`.
 *
 * Server-only por la firma criptográfica. Los re-exports mantienen la API
 * histórica (`COSTE_KM`, `BASE_SOLISTA`, `computeSovereignLogistics`, ...).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHash } from 'crypto';
import {
  BASE_SOLISTA,
  DEPOSITO_STRIPE,
  SPLIT_SOBERANO,
  SUPLEMENTO_RIDER_ELITE,
  TARIFA_ESTANDAR_SOLISTA,
  KM_INCLUIDOS_SOLISTA,
  basePriceForFormat,
  standardPriceForFormat,
  computeSovereignLogistics,
  type FormatType,
  type SoundRiderType,
  type SovereignLogistics,
} from './logistics';

export * from './logistics';

export interface SovereignQuoteInput {
  format: FormatType;
  distanceKm: number;
  soundRider: SoundRiderType;
  /**
   * Hora de finalización del evento en formato 24 h (3 = 03:00 AM).
   * Activa el suplemento hotelero cuando >= `HORA_FIN_HOTEL_CANONICA`.
   */
  endHour?: number;
  /**
   * Franquicia logística aplicable AL SUJETO que despacha.
   * - Hub Méntrida (Edwin Agudelo / base Méntrida): `LOGISTICA_KM_EXENTOS` (100).
   * - Red Nacional: 0 — factura desde el km 0 de su propia base fiscal.
   * Si se omite, se aplica la franquicia del SSOT (comportamiento histórico).
   * Se resuelve SIEMPRE server-side con `logistics-origin.ts`.
   */
  franchiseKm?: number;
}

export interface SovereignSplit {
  artist80: number;
  earOs10: number;
  vimume10: number;
}

export interface SovereignQuoteResult {
  totalBudget: number;
  depositRequired: number;
  remainingBalance: number;
  split: SovereignSplit;
  priceLockHash: string;
  /** Desglose logístico con franquicia y hotel (auditoría transparente). */
  logistics: SovereignLogistics;
}

export function calculateSovereignQuote(input: SovereignQuoteInput): SovereignQuoteResult {
  const baseFormatPrice: number = basePriceForFormat(input.format);
  const logistics: SovereignLogistics = computeSovereignLogistics(input.distanceKm, input.endHour, {
    franchiseKm: input.franchiseKm,
  });
  const soundSupplement: number =
    input.soundRider === 'bose_f1_elite' ? SUPLEMENTO_RIDER_ELITE : 0;

  const totalBudget: number =
    baseFormatPrice + logistics.travelCost + logistics.hotelSupplement + soundSupplement;
  const depositRequired: number = DEPOSITO_STRIPE;
  const remainingBalance: number = totalBudget - depositRequired;

  const artist80 = Math.round(totalBudget * SPLIT_SOBERANO.artist);
  const earOs10 = Math.round(totalBudget * SPLIT_SOBERANO.earOs);
  const vimume10 = totalBudget - artist80 - earOs10;

  /**
   * Payload firmado. La franquicia entra en la firma: dos sujetos con la misma
   * distancia pero distinta franquicia (Hub 100 km vs Red 0 km) NO pueden
   * compartir `priceLockHash`. Recomputado y verificado siempre server-side en
   * `price-lock-verifier.ts` con el mismo `input`, sin hashes persistidos de
   * versiones anteriores.
   */
  const payloadToHash = `${input.format}|${logistics.distanceKm}|${logistics.franchiseKm}|${totalBudget}|${DEPOSITO_STRIPE}`;
  const priceLockHash = createHash('sha256').update(payloadToHash).digest('hex');

  return {
    totalBudget,
    depositRequired,
    remainingBalance,
    split: { artist80, earOs10, vimume10 },
    priceLockHash,
    logistics,
  };
}

/** Base canónica re-exportada para consumidores de la API histórica. */
export const SOVEREIGN_BASE_EUR: number = BASE_SOLISTA;

/** Tarifa estándar mínima oficial del Solista (550,00 € con 100 km incluidos). */
export const SOVEREIGN_STANDARD_SOLISTA_EUR: number = TARIFA_ESTANDAR_SOLISTA;

/** Kilómetros incluidos en la tarifa estándar del Solista. */
export const SOVEREIGN_SOLISTA_KM_INCLUDED: number = KM_INCLUIDOS_SOLISTA;

/**
 * Precio de tarifa de un formato SIN descuentos (Solista = 550,00 €).
 * Re-exportado para los consumidores que ya importan este módulo.
 */
export { standardPriceForFormat, basePriceForFormat };
