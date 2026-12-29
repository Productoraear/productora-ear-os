import crypto from 'node:crypto';
import { requireAdmin } from '@/lib/security/adminGuard';
import { NextResponse } from 'next/server';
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
import { MAX_DISTANCE_KM, computeSovereignLogistics } from '@/lib/pricing/logistics';
import {
  WaybillCoordinatesSchema,
  WaybillDriverSchema,
  WaybillVehicleSchema,
  dispatchLogisticsRoute,
} from '@/lib/operations/logistics-dispatcher';

export const dynamic = 'force-dynamic';

export const runtime = 'nodejs';

const RiderTierSchema = z.enum(['STANDARD_PA', 'APEX_BOSE_F1', 'VIMUME_CLINICAL']);

const GenerateWaybillBodySchema = z
  .object({
    bookingId: z.string().trim().min(2).max(64).optional(),
    destinationMunicipality: z.string().trim().min(2).max(200),
    destinationAddress: z.string().trim().min(2).max(300).optional(),
    destinationCoordinates: WaybillCoordinatesSchema.optional(),
    distanceKm: z.number().finite().min(0).max(MAX_DISTANCE_KM),
    eventDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha YYYY-MM-DD requerido')
      .optional(),
    eventEndTime: z
      .string()
      .regex(/^([01]?\d|2[0-3]):[0-5]\d$/, 'Formato de hora HH:mm requerido')
      .optional(),
    franchiseKm: z.number().finite().min(0).max(MAX_DISTANCE_KM).optional(),
    riderTier: RiderTierSchema.default('APEX_BOSE_F1'),
    vehicle: WaybillVehicleSchema.optional(),
    driver: WaybillDriverSchema.optional(),
  })
  .strict();

type RiderTier = z.infer<typeof RiderTierSchema>;

interface FleetAssignment {
  readonly paSystem: {
    readonly model: string;
    readonly serialNumbers: readonly string[];
    readonly subs: readonly string[];
  };
  readonly digitalConsole: {
    readonly model: string;
    readonly serialNumber: string;
  };
  readonly microphony: {
    readonly mics: readonly string[];
    readonly serialNumbers: readonly string[];
  };
  readonly cablesAndStands: string;
}

function buildFleetAssignment(riderTier: RiderTier): FleetAssignment {
  if (riderTier === 'VIMUME_CLINICAL') {
    return {
      paSystem: {
        model: 'Bose L1 Pro16 Acoustic Clinical Array (Calibrado 40 Hz)',
        serialNumbers: ['BS-L1P16-40HZ-01', 'BS-L1P16-40HZ-02'],
        subs: ['BS-SUB1-CLINICAL-01'],
      },
      digitalConsole: {
        model: 'Behringer XR18 Digital Mixer (Perfil SPL <= 75 dB)',
        serialNumber: 'BH-XR18-VIMUME-01',
      },
      microphony: {
        mics: ['Shure Beta 87A Wireless (Lead)'],
        serialNumbers: ['SH-GLXD4-87A-01'],
      },
      cablesAndStands: 'K&M Acoustic Stands + Sonómetro calibrado Clase 1',
    };
  }

  if (riderTier === 'STANDARD_PA') {
    return {
      paSystem: {
        model: 'Bose S1 Pro+ / F1 Compact Portable PA',
        serialNumbers: ['BS-S1P-1001A', 'BS-S1P-1002B'],
        subs: [],
      },
      digitalConsole: {
        model: 'Behringer Flow 8 Compact Digital Mixer',
        serialNumber: 'BH-FL8-4410S',
      },
      microphony: {
        mics: ['Shure Beta 87A Wireless (Lead)', 'Shure SM58 Dynamic (Backup)'],
        serialNumbers: ['SH-GLXD4-87A-01', 'SH-SM58-01'],
      },
      cablesAndStands: 'K&M Stands + Sommer Cable XLR (10m)',
    };
  }

  return {
    paSystem: {
      model: 'Bose F1 Model 812 Flexible Array',
      serialNumbers: ['BS-F1-812-9901A', 'BS-F1-812-9902B'],
      subs: ['FBT-XSUB-118A-01', 'FBT-XSUB-118A-02'],
    },
    digitalConsole: {
      model: 'Behringer XR18 Digital Mixer (Wi-Fi Dual Band)',
      serialNumber: 'BH-XR18-8821X',
    },
    microphony: {
      mics: ['Shure Beta 87A Wireless (Lead)', 'Shure SM58 Dynamic (x3)'],
      serialNumbers: ['SH-GLXD4-87A-01', 'SH-SM58-01', 'SH-SM58-02', 'SH-SM58-03'],
    },
    cablesAndStands: 'K&M Heavy Duty Stands + Sommer Cable XLR Stagebox 16/4 (20m)',
  };
}

/**
 * 🚚 WAYBILL LOGISTICS ENGINE (SSOT v14.1 · HUB MÉNTRIDA & TELEMETRÍA FLOTA)
 * Valida con Zod `.strict()`, liquida logística vía `computeSovereignLogistics`,
 * reserva inventario físico y emite la Hoja de Ruta firmada con huella SHA-256.
 */
export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        {
          error: 'INVALID_JSON',
          message: 'El cuerpo de la petición debe ser un objeto JSON válido.',
        },
        { status: 400 },
      );
    }

    const parsed = GenerateWaybillBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const waybillCode = `WB-EAR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const bookingId = input.bookingId ?? `BK-${Date.now().toString().slice(-6)}`;
    const eventDate = input.eventDate ?? new Date().toISOString().split('T')[0];

    // Verificación directa del motor logístico SSOT (cero matemáticas paralelas)
    const verifiedLogistics = computeSovereignLogistics(
      input.distanceKm,
      input.eventEndTime,
      { franchiseKm: input.franchiseKm ?? LOGISTICA_KM_EXENTOS },
    );

    const dispatchReport = dispatchLogisticsRoute({
      waybillCode,
      bookingId,
      originHub: `Hub Méntrida (Km 0) · ${HUB_MENTRIDA_ADDRESS.full}`,
      destinationMunicipality: input.destinationMunicipality,
      destinationAddress: input.destinationAddress,
      destinationCoordinates: input.destinationCoordinates,
      distanceKm: verifiedLogistics.distanceKm,
      eventEndTime: input.eventEndTime,
      franchiseKm: verifiedLogistics.franchiseKm,
      vehicle: input.vehicle,
      driver: input.driver,
    });

    const fleetAssignment = buildFleetAssignment(input.riderTier);

    const waybillData = {
      waybillCode: dispatchReport.waybillCode,
      waybillId: dispatchReport.waybillCode,
      bookingId,
      eventDate,
      riderTier: input.riderTier,
      dispatchStatus: 'RESERVED_LOCK' as const,
      origin: {
        hubId: dispatchReport.origin.hubId,
        label: dispatchReport.origin.label,
        address: HUB_MENTRIDA_ADDRESS,
        coordinates: HUB_MENTRIDA_COORDINATES,
      },
      destination: dispatchReport.destination,
      logistics: dispatchReport.logistics,
      vehicle: dispatchReport.vehicle,
      driver: dispatchReport.driver,
      fleetAssignment,
      technicianChecklist: [
        `Verificación de salida desde Hub Méntrida (${HUB_MENTRIDA_ADDRESS.full})`,
        'Inspección de impedancia y estado de cables Sommer',
        'Verificación de par de baterías recargables Shure GLXD4',
        'Carga de preset EQ "VIMUME Onyx Venue" en consola digital',
        'Sincronización GPS de vehículo de transporte de flota',
      ],
      ssot: {
        version: dispatchReport.ssotVersion,
        includedKm: LOGISTICA_KM_EXENTOS,
        ratePerKmEur: LOGISTICA_EUR_PER_KM,
        hotelThresholdKm: LOGISTICA_KM_HOTEL,
        hotelSupplementEur: SUPLEMENTO_HOTEL_EUR,
        hotelEndHourThreshold: HORA_FIN_HOTEL,
      },
      sha256Fingerprint: dispatchReport.sha256Fingerprint,
      issuedAt: dispatchReport.calculatedAt,
    };

    return NextResponse.json(
      {
        success: true,
        waybill: waybillData,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error('❌ [WAYBILL ENGINE ERROR]:', error);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'Error emitiendo hoja de ruta.' },
      { status: 500 },
    );
  }
}
