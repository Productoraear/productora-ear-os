/**
 * ════════════════════════════════════════════════════════════════════════════
 * GLOBAL SSOT & INTERNATIONAL TERRITORIAL REGISTRY · EAR OS S-CLASS
 * ════════════════════════════════════════════════════════════════════════════
 * Extensión transcontinental del genoma de EAR OS.
 * Preserva intacta la Zona Cero de España (ear-os-ssot.ts) e implementa:
 *   · ESPAÑA (EUR): Base Solista 350,00 € · 100 km exentos · 1,50 €/km · Fianza 100,00 €
 *   · MÉXICO (MXN): Base Agrupación 8.000 MXN · 50 km exentos · 25 MXN/km · Fianza 1.500 MXN
 *   · EE.UU. (USD): Base Solista $600 USD / Agrupación $1.800 USD · 50 mi exentas · $2.00 USD/mi · Fianza $150 USD
 *   · COLOMBIA (COP): Base Agrupación 1.800.000 COP · 30 km exentos · Fianza 200.000 COP
 *
 * Invariante universal: Split Soberano 80/10/10 en céntimos de cada divisa local.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  SUPLEMENTO_HOTEL_EUR,
  SPLIT_SOBERANO,
  CENTRALITA_EAR_OS,
} from './ear-os-ssot';

export type GlobalCurrency = 'EUR' | 'USD' | 'MXN' | 'COP';
export type GlobalCountryCode = 'ES' | 'MX' | 'US' | 'CO';
export type DistanceUnit = 'km' | 'mi';

export interface TerritorialConfig {
  readonly countryCode: GlobalCountryCode;
  readonly countryName: string;
  readonly currency: GlobalCurrency;
  readonly currencySymbol: string;
  readonly phonePrefix: string;
  readonly timezone: string;
  readonly distanceUnit: DistanceUnit;
  readonly exemptDistance: number;
  readonly excessRatePerUnit: number;
  readonly baseSolista: number;
  readonly baseAgrupacion: number;
  readonly depositDefault: number;
  readonly hotelSupplement: number;
  readonly split: {
    readonly artista: number;
    readonly earOs: number;
    readonly vimume: number;
  };
  readonly memberRange: {
    readonly min: number;
    readonly max: number;
  };
  readonly collectiveRightsSocieties: readonly string[];
}

export const GLOBAL_TERRITORIES: Readonly<Record<GlobalCountryCode, TerritorialConfig>> = Object.freeze({
  ES: Object.freeze({
    countryCode: 'ES',
    countryName: 'España',
    currency: 'EUR',
    currencySymbol: '€',
    phonePrefix: '+34',
    timezone: 'Europe/Madrid',
    distanceUnit: 'km',
    exemptDistance: LOGISTICA_KM_EXENTOS, // 100 km
    excessRatePerUnit: LOGISTICA_EUR_PER_KM, // 1,50 €/km
    baseSolista: TARIFA_BASE_SOLISTA_EUR, // 350,00 €
    baseAgrupacion: 550.0,
    depositDefault: DEPOSITO_STRIPE_EUR, // 100,00 €
    hotelSupplement: SUPLEMENTO_HOTEL_EUR, // 120,00 €
    split: SPLIT_SOBERANO, // 80 / 10 / 10
    memberRange: Object.freeze({ min: 1, max: 18 }),
    collectiveRightsSocieties: Object.freeze(['SGAE', 'AIE']),
  }),

  MX: Object.freeze({
    countryCode: 'MX',
    countryName: 'México',
    currency: 'MXN',
    currencySymbol: '$',
    phonePrefix: '+52',
    timezone: 'America/Mexico_City',
    distanceUnit: 'km',
    exemptDistance: 50, // 50 km exentos
    excessRatePerUnit: 25.0, // 25 MXN/km exceso
    baseSolista: 3500.0,
    baseAgrupacion: 8000.0, // 8.000 MXN base
    depositDefault: 1500.0, // Fianza 1.500 MXN
    hotelSupplement: 1200.0,
    split: Object.freeze({ artista: 0.8, earOs: 0.1, vimume: 0.1 }),
    memberRange: Object.freeze({ min: 1, max: 18 }),
    collectiveRightsSocieties: Object.freeze(['SACM']),
  }),

  US: Object.freeze({
    countryCode: 'US',
    countryName: 'United States',
    currency: 'USD',
    currencySymbol: '$',
    phonePrefix: '+1',
    timezone: 'America/New_York',
    distanceUnit: 'mi',
    exemptDistance: 50, // 50 mi exentas
    excessRatePerUnit: 2.0, // $2.00 USD/mi exceso
    baseSolista: 600.0, // $600 USD base
    baseAgrupacion: 1800.0, // $1,800 USD base
    depositDefault: 150.0, // Fianza $150 USD
    hotelSupplement: 180.0,
    split: Object.freeze({ artista: 0.8, earOs: 0.1, vimume: 0.1 }),
    memberRange: Object.freeze({ min: 1, max: 18 }),
    collectiveRightsSocieties: Object.freeze(['ASCAP', 'BMI']),
  }),

  CO: Object.freeze({
    countryCode: 'CO',
    countryName: 'Colombia',
    currency: 'COP',
    currencySymbol: '$',
    phonePrefix: '+57',
    timezone: 'America/Bogota',
    distanceUnit: 'km',
    exemptDistance: 30, // 30 km exentos
    excessRatePerUnit: 4000.0, // COP/km exceso
    baseSolista: 800000.0,
    baseAgrupacion: 1800000.0, // 1.800.000 COP base
    depositDefault: 200000.0, // Fianza 200.000 COP
    hotelSupplement: 150000.0,
    split: Object.freeze({ artista: 0.8, earOs: 0.1, vimume: 0.1 }),
    memberRange: Object.freeze({ min: 1, max: 18 }),
    collectiveRightsSocieties: Object.freeze(['SAYCO-ACINPRO']),
  }),
});

/** Identifica el territorio canónico según el código ISO o retorna España por defecto. */
export function getTerritoryByCountry(countryCode?: string | null): TerritorialConfig {
  if (!countryCode) return GLOBAL_TERRITORIES.ES;
  const upper = countryCode.trim().toUpperCase() as GlobalCountryCode;
  return GLOBAL_TERRITORIES[upper] || GLOBAL_TERRITORIES.ES;
}

/** Identifica el territorio canónico según la divisa ISO. */
export function getTerritoryByCurrency(currency?: string | null): TerritorialConfig {
  if (!currency) return GLOBAL_TERRITORIES.ES;
  const upper = currency.trim().toUpperCase();
  for (const t of Object.values(GLOBAL_TERRITORIES)) {
    if (t.currency === upper) return t;
  }
  return GLOBAL_TERRITORIES.ES;
}

/** Identifica el territorio canónico analizando el prefijo telefónico internacional. */
export function getTerritoryByPhone(phone?: string | null): TerritorialConfig {
  if (!phone) return GLOBAL_TERRITORIES.ES;
  const clean = phone.trim().replace(/[^\d+]/g, '');
  if (clean.startsWith('+52') || clean.startsWith('52')) return GLOBAL_TERRITORIES.MX;
  if (clean.startsWith('+57') || clean.startsWith('57')) return GLOBAL_TERRITORIES.CO;
  if (clean.startsWith('+1') || clean.startsWith('1')) return GLOBAL_TERRITORIES.US;
  if (clean.startsWith('+34') || clean.startsWith('34')) return GLOBAL_TERRITORIES.ES;
  return GLOBAL_TERRITORIES.ES;
}

export interface GlobalSplitBreakdown {
  readonly currency: GlobalCurrency;
  readonly totalCents: number;
  readonly totalFormatted: string;
  readonly artistaCents: number;
  readonly earOsCents: number;
  readonly vimumeCents: number;
  readonly artistaFormatted: string;
  readonly earOsFormatted: string;
  readonly vimumeFormatted: string;
}

/**
 * Split Soberano 80/10/10 en céntimos enteros bajo algoritmo Hare-Niemeyer.
 * Aplica para cualquier divisa (EUR, USD, MXN, COP) sin pérdida de céntimos.
 */
export function splitGlobalSovereignCents(totalCents: number, currency: GlobalCurrency): GlobalSplitBreakdown {
  const safeTotal = Math.max(0, Math.floor(Number.isFinite(totalCents) ? totalCents : 0));

  const exactArtista = safeTotal * 0.8;
  const exactEarOs = safeTotal * 0.1;
  const exactVimume = safeTotal * 0.1;

  let floorArtista = Math.floor(exactArtista);
  let floorEarOs = Math.floor(exactEarOs);
  let floorVimume = Math.floor(exactVimume);

  let remainder = safeTotal - (floorArtista + floorEarOs + floorVimume);

  const remArtista = exactArtista - floorArtista;
  const remEarOs = exactEarOs - floorEarOs;
  const remVimume = exactVimume - floorVimume;

  const ranked = [
    { key: 'artista' as const, rem: remArtista },
    { key: 'earOs' as const, rem: remEarOs },
    { key: 'vimume' as const, rem: remVimume },
  ].sort((a, b) => b.rem - a.rem);

  for (let i = 0; i < remainder; i++) {
    const winner = ranked[i % ranked.length].key;
    if (winner === 'artista') floorArtista++;
    else if (winner === 'earOs') floorEarOs++;
    else if (winner === 'vimume') floorVimume++;
  }

  const formatFn = (cents: number): string => {
    const val = (cents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${val} ${currency}`;
  };

  return {
    currency,
    totalCents: safeTotal,
    totalFormatted: formatFn(safeTotal),
    artistaCents: floorArtista,
    earOsCents: floorEarOs,
    vimumeCents: floorVimume,
    artistaFormatted: formatFn(floorArtista),
    earOsFormatted: formatFn(floorEarOs),
    vimumeFormatted: formatFn(floorVimume),
  };
}

export interface GlobalQuoteInput {
  readonly countryCode?: GlobalCountryCode;
  readonly currency?: GlobalCurrency;
  readonly phone?: string;
  readonly musicians?: number;
  readonly distanceUnits?: number;
  readonly isNightEnd?: boolean;
  readonly closedTotalUnits?: number;
}

export interface GlobalQuoteResult {
  readonly territory: TerritorialConfig;
  readonly currency: GlobalCurrency;
  readonly musicians: number;
  readonly baseUnits: number;
  readonly distanceUnits: number;
  readonly billableDistanceUnits: number;
  readonly travelCostUnits: number;
  readonly hotelCostUnits: number;
  readonly totalUnits: number;
  readonly totalCents: number;
  readonly depositUnits: number;
  readonly depositCents: number;
  readonly split: GlobalSplitBreakdown;
}

/** Cotizador Multidivisa Territorial Determinado */
export function calculateGlobalTerritorialQuote(input: GlobalQuoteInput): GlobalQuoteResult {
  let territory: TerritorialConfig;
  if (input.countryCode) territory = getTerritoryByCountry(input.countryCode);
  else if (input.currency) territory = getTerritoryByCurrency(input.currency);
  else if (input.phone) territory = getTerritoryByPhone(input.phone);
  else territory = GLOBAL_TERRITORIES.ES;

  const musicians = Math.max(
    territory.memberRange.min,
    Math.min(territory.memberRange.max, input.musicians ?? (territory.countryCode === 'ES' ? 1 : 8))
  );

  let baseUnits = musicians === 1 ? territory.baseSolista : territory.baseAgrupacion;

  // Ajuste por número de músicos si es agrupación
  if (musicians > 1 && musicians !== 8) {
    const ratio = musicians / (territory.countryCode === 'MX' ? 8 : (territory.countryCode === 'US' ? 4 : 8));
    baseUnits = Math.round(baseUnits * Math.max(0.6, ratio) * 100) / 100;
  }

  const rawDist = Math.max(0, input.distanceUnits ?? 0);
  const billableDistanceUnits = Math.max(0, rawDist - territory.exemptDistance);
  const travelCostUnits = Math.round(billableDistanceUnits * territory.excessRatePerUnit * 100) / 100;

  const hotelCostUnits = input.isNightEnd || rawDist > 200 ? territory.hotelSupplement : 0;

  let totalUnits = Math.round((baseUnits + travelCostUnits + hotelCostUnits) * 100) / 100;

  if (typeof input.closedTotalUnits === 'number' && input.closedTotalUnits > 0) {
    totalUnits = input.closedTotalUnits;
  }

  const totalCents = Math.round(totalUnits * 100);
  const depositUnits = territory.depositDefault;
  const depositCents = Math.round(depositUnits * 100);

  const split = splitGlobalSovereignCents(totalCents, territory.currency);

  return {
    territory,
    currency: territory.currency,
    musicians,
    baseUnits,
    distanceUnits: rawDist,
    billableDistanceUnits,
    travelCostUnits,
    hotelCostUnits,
    totalUnits,
    totalCents,
    depositUnits,
    depositCents,
    split,
  };
}
