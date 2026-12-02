/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS — DESPACHADOR SOBERANO DE HOJAS DE RUTA Y LOGÍSTICA (SSOT v14.1)
 * ════════════════════════════════════════════════════════════════════════════
 * Supremacía constitucional del SSOT (`ear-os-ssot.ts` + `logistics.ts`):
 *  - Origen canónico Hub Méntrida: `HUB_MENTRIDA_ADDRESS` / `HUB_MENTRIDA_COORDINATES`.
 *  - Tarifa estándar Solista: 550,00 € con 100 km incluidos desde Hub Méntrida.
 *  - Kilómetro adicional (desde km 101): `LOGISTICA_EUR_PER_KM` (0,50 €/km).
 *  - Suplemento hotelero: `SUPLEMENTO_HOTEL_EUR` (+80,00 €) si distancia > 200 km
 *    (`LOGISTICA_KM_HOTEL`) o finalización >= 01:00 AM (`HORA_FIN_HOTEL`).
 *  - Cero matemáticas paralelas: delega al 100 % en `computeSovereignLogistics`.
 *  - Huella criptográfica SHA-256 determinista sobre cada Hoja de Ruta (Waybill).
 * ════════════════════════════════════════════════════════════════════════════
 */

import crypto from 'node:crypto';
import { z } from 'zod';
import {
  HORA_FIN_HOTEL,
  HUB_MENTRIDA_ADDRESS,
  HUB_MENTRIDA_COORDINATES,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  LOGISTICA_KM_HOTEL,
  SUPLEMENTO_HOTEL_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  MAX_DISTANCE_KM,
  computeSovereignLogistics,
  parseEndHour,
  type SovereignLogistics,
} from '@/lib/pricing/logistics';

export const WAYBILL_SSOT_VERSION = 'EAR_OS_SSOT_V14_1' as const;

export const WaybillCoordinatesSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  })
  .strict();

export const WaybillVehicleSchema = z
  .object({
    unitCode: z.string().trim().min(2).max(64),
    plate: z.string().trim().min(4).max(24).optional(),
    model: z.string().trim().min(2).max(120),
  })
  .strict();

export const WaybillDriverSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    licenseClass: z.string().trim().min(1).max(16).optional(),
    phone: z.string().trim().min(6).max(32).optional(),
  })
  .strict();

export const LogisticsCalculationInputSchema = z
  .object({
    waybillCode: z
      .string()
      .trim()
      .min(4)
      .max(64)
      .regex(/^[A-Z0-9_-]+$/i, 'Código de hoja de ruta inválido')
      .optional(),
    bookingId: z.string().trim().min(2).max(64).optional(),
    originHub: z.string().trim().min(2).max(240).optional(),
    destinationMunicipality: z.string().trim().min(2).max(200),
    destinationAddress: z.string().trim().min(2).max(300).optional(),
    destinationCoordinates: WaybillCoordinatesSchema.optional(),
    distanceKm: z.number().finite().min(0).max(MAX_DISTANCE_KM).optional(),
    roundTripKm: z.number().finite().min(0).max(MAX_DISTANCE_KM).optional(),
    eventEndTime: z
      .string()
      .regex(/^([01]?\d|2[0-3]):[0-5]\d$/, 'Formato HH:mm requerido')
      .optional(),
    franchiseKm: z.number().finite().min(0).max(MAX_DISTANCE_KM).optional(),
    vehicle: WaybillVehicleSchema.optional(),
    driver: WaybillDriverSchema.optional(),
  })
  .strict()
  .refine(
    (data) => data.distanceKm !== undefined || data.roundTripKm !== undefined,
    {
      message: 'Debe proporcionarse distanceKm o roundTripKm para calcular la hoja de ruta.',
      path: ['distanceKm'],
    },
  );

export type WaybillCoordinates = z.infer<typeof WaybillCoordinatesSchema>;
export type WaybillVehicleInput = z.infer<typeof WaybillVehicleSchema>;
export type WaybillDriverInput = z.infer<typeof WaybillDriverSchema>;
export type LogisticsCalculationInput = z.infer<typeof LogisticsCalculationInputSchema>;

export interface WaybillOriginDescriptor {
  readonly hubId: 'HUB_MENTRIDA';
  readonly label: string;
  readonly address: typeof HUB_MENTRIDA_ADDRESS;
  readonly coordinates: typeof HUB_MENTRIDA_COORDINATES;
}

export interface WaybillDestinationDescriptor {
  readonly municipality: string;
  readonly address: string;
  readonly coordinates: WaybillCoordinates | null;
}

export interface WaybillLogisticsBreakdown {
  readonly totalKm: number;
  readonly includedKm: number;
  readonly billableKm: number;
  readonly ratePerKmEur: number;
  readonly travelCostEur: number;
  readonly hotelRequired: boolean;
  readonly hotelSupplementEur: number;
  readonly hotelTriggerKm: number;
  readonly hotelTriggerEndHour: number;
  readonly hotelReason: string | null;
  readonly totalLogisticsEur: number;
  readonly totalLogisticsCents: number;
  readonly eventEndTime: string | null;
}

export interface WaybillVehicleDescriptor {
  readonly unitCode: string;
  readonly plate: string | null;
  readonly model: string;
}

export interface WaybillDriverDescriptor {
  readonly name: string;
  readonly licenseClass: string | null;
  readonly phone: string | null;
}

export interface LogisticsDispatchReport {
  readonly waybillCode: string;
  readonly bookingId: string | null;
  readonly ssotVersion: typeof WAYBILL_SSOT_VERSION;
  readonly origin: WaybillOriginDescriptor;
  readonly destination: WaybillDestinationDescriptor;
  readonly logistics: WaybillLogisticsBreakdown;
  readonly vehicle: WaybillVehicleDescriptor;
  readonly driver: WaybillDriverDescriptor;
  readonly sha256Fingerprint: string;
  readonly calculatedAt: string;
}

export interface WaybillFingerprintInput {
  readonly waybillCode: string;
  readonly bookingId: string | null;
  readonly originGps: string;
  readonly destination: string;
  readonly totalKm: number;
  readonly includedKm: number;
  readonly billableKm: number;
  readonly ratePerKmEur: number;
  readonly travelCostEur: number;
  readonly hotelSupplementEur: number;
  readonly totalLogisticsCents: number;
  readonly vehicleUnitCode: string;
  readonly driverName: string;
}

export const DEFAULT_HUB_VEHICLE: WaybillVehicleDescriptor = Object.freeze({
  unitCode: 'EAR-FLEET-HUB-01',
  plate: null,
  model: 'Furgón Técnico Producción EAR OS (Hub Méntrida)',
});

export const DEFAULT_HUB_DRIVER: WaybillDriverDescriptor = Object.freeze({
  name: 'Operador Logístico Hub Méntrida',
  licenseClass: 'B',
  phone: null,
});

/**
 * Genera el motivo trazable del suplemento hotelero SSOT
 * (> 200 km o finalización >= 01:00 AM y < 12:00).
 */
export function buildHotelReason(
  logistics: SovereignLogistics,
  eventEndTime?: string | null,
): string | null {
  if (!logistics.requiresHotel) {
    return null;
  }

  const distanceExceeded = logistics.distanceKm > LOGISTICA_KM_HOTEL;
  const parsedEndHour = parseEndHour(eventEndTime);
  const lateFinish =
    parsedEndHour !== undefined &&
    parsedEndHour >= HORA_FIN_HOTEL &&
    parsedEndHour < 12;

  const reasons: string[] = [];
  if (distanceExceeded) {
    reasons.push(
      `distancia (${logistics.distanceKm} km) > ${LOGISTICA_KM_HOTEL} km SSOT`,
    );
  }
  if (lateFinish && typeof eventEndTime === 'string') {
    reasons.push(
      `finalización (${eventEndTime}) >= 0${HORA_FIN_HOTEL}:00 AM SSOT`,
    );
  }

  const detail =
    reasons.length > 0
      ? reasons.join(' y ')
      : `criterio de pernocta SSOT (> ${LOGISTICA_KM_HOTEL} km o >= 0${HORA_FIN_HOTEL}:00 AM)`;

  return `Suplemento hotelero SSOT (+${SUPLEMENTO_HOTEL_EUR.toFixed(2)} €) activado por ${detail}.`;
}

/**
 * Calcula la huella criptográfica SHA-256 determinista (64 hex)
 * de la Hoja de Ruta vinculada al SSOT vigente.
 */
export function computeWaybillSha256(input: WaybillFingerprintInput): string {
  const canonicalPayload = JSON.stringify({
    ssotVersion: WAYBILL_SSOT_VERSION,
    waybillCode: input.waybillCode,
    bookingId: input.bookingId,
    originGps: input.originGps,
    destination: input.destination,
    totalKm: input.totalKm,
    includedKm: input.includedKm,
    billableKm: input.billableKm,
    ratePerKmEur: input.ratePerKmEur,
    travelCostEur: input.travelCostEur,
    hotelSupplementEur: input.hotelSupplementEur,
    totalLogisticsCents: input.totalLogisticsCents,
    vehicleUnitCode: input.vehicleUnitCode,
    driverName: input.driverName,
  });

  return crypto.createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
}

/**
 * Construye el desglose logístico canónico consumiendo exclusivamente
 * `computeSovereignLogistics` y las constantes selladas del SSOT.
 */
export function buildWaybillLogisticsBreakdown(params: {
  readonly distanceKm: number;
  readonly eventEndTime?: string | null;
  readonly franchiseKm?: number;
}): WaybillLogisticsBreakdown {
  const effectiveFranchiseKm = params.franchiseKm ?? LOGISTICA_KM_EXENTOS;
  const sovereign = computeSovereignLogistics(
    params.distanceKm,
    params.eventEndTime ?? undefined,
    { franchiseKm: effectiveFranchiseKm },
  );
  const totalLogisticsCents = Math.round(sovereign.totalLogistics * 100);

  return {
    totalKm: sovereign.distanceKm,
    includedKm: sovereign.franchiseKm,
    billableKm: sovereign.billableKm,
    ratePerKmEur: LOGISTICA_EUR_PER_KM,
    travelCostEur: sovereign.travelCost,
    hotelRequired: sovereign.requiresHotel,
    hotelSupplementEur: sovereign.hotelSupplement,
    hotelTriggerKm: LOGISTICA_KM_HOTEL,
    hotelTriggerEndHour: HORA_FIN_HOTEL,
    hotelReason: buildHotelReason(sovereign, params.eventEndTime),
    totalLogisticsEur: sovereign.totalLogistics,
    totalLogisticsCents,
    eventEndTime: params.eventEndTime ?? null,
  };
}

/**
 * Despacha una Hoja de Ruta estructurada con validación estricta Zod `.strict()`,
 * origen canónico Hub Méntrida, cálculo logístico SSOT y huella SHA-256.
 */
export function dispatchLogisticsRoute(
  rawInput: LogisticsCalculationInput,
): LogisticsDispatchReport {
  const parsed = LogisticsCalculationInputSchema.parse(rawInput);

  const distanceKm = parsed.distanceKm ?? parsed.roundTripKm ?? 0;
  const waybillCode =
    parsed.waybillCode ??
    `WB-EAR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const bookingId = parsed.bookingId ?? null;

  const origin: WaybillOriginDescriptor = {
    hubId: 'HUB_MENTRIDA',
    label: parsed.originHub ?? `Hub Méntrida (Km 0) · ${HUB_MENTRIDA_ADDRESS.full}`,
    address: HUB_MENTRIDA_ADDRESS,
    coordinates: HUB_MENTRIDA_COORDINATES,
  };

  const destination: WaybillDestinationDescriptor = {
    municipality: parsed.destinationMunicipality,
    address: parsed.destinationAddress ?? parsed.destinationMunicipality,
    coordinates: parsed.destinationCoordinates ?? null,
  };

  const logistics = buildWaybillLogisticsBreakdown({
    distanceKm,
    eventEndTime: parsed.eventEndTime ?? null,
    franchiseKm: parsed.franchiseKm,
  });

  const vehicle: WaybillVehicleDescriptor = parsed.vehicle
    ? {
        unitCode: parsed.vehicle.unitCode,
        plate: parsed.vehicle.plate ?? null,
        model: parsed.vehicle.model,
      }
    : DEFAULT_HUB_VEHICLE;

  const driver: WaybillDriverDescriptor = parsed.driver
    ? {
        name: parsed.driver.name,
        licenseClass: parsed.driver.licenseClass ?? null,
        phone: parsed.driver.phone ?? null,
      }
    : DEFAULT_HUB_DRIVER;

  const sha256Fingerprint = computeWaybillSha256({
    waybillCode,
    bookingId,
    originGps: HUB_MENTRIDA_ADDRESS.gps,
    destination: destination.address,
    totalKm: logistics.totalKm,
    includedKm: logistics.includedKm,
    billableKm: logistics.billableKm,
    ratePerKmEur: logistics.ratePerKmEur,
    travelCostEur: logistics.travelCostEur,
    hotelSupplementEur: logistics.hotelSupplementEur,
    totalLogisticsCents: logistics.totalLogisticsCents,
    vehicleUnitCode: vehicle.unitCode,
    driverName: driver.name,
  });

  return {
    waybillCode,
    bookingId,
    ssotVersion: WAYBILL_SSOT_VERSION,
    origin,
    destination,
    logistics,
    vehicle,
    driver,
    sha256Fingerprint,
    calculatedAt: new Date().toISOString(),
  };
}
