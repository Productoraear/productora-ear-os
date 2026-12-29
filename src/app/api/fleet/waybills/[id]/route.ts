import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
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
import { computeSovereignLogistics } from '@/lib/pricing/logistics';
import {
  DEFAULT_HUB_DRIVER,
  DEFAULT_HUB_VEHICLE,
  WAYBILL_SSOT_VERSION,
  buildHotelReason,
  computeWaybillSha256,
} from '@/lib/operations/logistics-dispatcher';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';

export const dynamic = 'force-dynamic';

const WaybillParamsSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(3, 'Identificador de hoja de ruta demasiado corto')
      .max(128, 'Identificador de hoja de ruta demasiado largo')
      .regex(/^[a-zA-Z0-9_-]+$/, 'Identificador de hoja de ruta inválido'),
  })
  .strict();

const WaybillQuerySchema = z
  .object({
    eventEndTime: z
      .string()
      .regex(/^([01]?\d|2[0-3]):[0-5]\d$/, 'Formato de hora HH:mm requerido')
      .optional(),
  })
  .strict();

/**
 * 🛰️ API: GET /api/fleet/waybills/[id]
 * Recupera el detalle estructurado de una hoja de ruta con origen Hub Méntrida,
 * liquidación logística canónica SSOT (`computeSovereignLogistics`) y huella SHA-256.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const resolvedParams = await context.params;
    const parsedParams = WaybillParamsSchema.safeParse(resolvedParams);

    if (!parsedParams.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          issues: parsedParams.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    const url = new URL(req.url);
    const rawQuery: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      rawQuery[key] = value;
    });

    const parsedQuery = WaybillQuerySchema.safeParse(rawQuery);
    if (!parsedQuery.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          issues: parsedQuery.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    const { id } = parsedParams.data;
    const { eventEndTime } = parsedQuery.data;

    const waybill = await prisma.waybill.findFirst({
      where: {
        OR: [{ id }, { referenceCode: id }],
      },
      include: {
        unit: true,
        items: true,
        artistProfile: {
          select: {
            id: true,
            displayName: true,
            slug: true,
          },
        },
        providerProfile: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        clientProfile: true,
      },
    });

    if (!waybill) {
      return NextResponse.json(
        { error: 'WAYBILL_NOT_FOUND', message: 'Hoja de ruta no encontrada.' },
        { status: 404 },
      );
    }

    const waybillCode = waybill.referenceCode ?? waybill.id;
    const distanceKm =
      waybill.distanceMeters !== null && Number.isFinite(waybill.distanceMeters)
        ? Math.max(0, Math.round((waybill.distanceMeters / 1000) * 10) / 10)
        : 0;

    const sovereignLogistics = computeSovereignLogistics(
      distanceKm,
      eventEndTime,
      { franchiseKm: LOGISTICA_KM_EXENTOS },
    );
    const totalLogisticsCents = Math.round(sovereignLogistics.totalLogistics * 100);

    const originCoordinates = {
      latitude: waybill.originLat ?? HUB_MENTRIDA_COORDINATES.latitude,
      longitude: waybill.originLng ?? HUB_MENTRIDA_COORDINATES.longitude,
    };

    const destinationAddress =
      waybill.destination ?? waybill.destinationLabel ?? 'Destino pendiente de asignación';
    const destinationCoordinates =
      waybill.destinationLat !== null && waybill.destinationLng !== null
        ? {
            latitude: waybill.destinationLat,
            longitude: waybill.destinationLng,
          }
        : null;

    const vehicle = {
      unitCode:
        waybill.unit?.unitCode ?? waybill.unit?.code ?? DEFAULT_HUB_VEHICLE.unitCode,
      plate: DEFAULT_HUB_VEHICLE.plate,
      model: DEFAULT_HUB_VEHICLE.model,
      status: waybill.unit?.status ?? 'ASSIGNED',
      currentLocation: waybill.unit?.currentLocation ?? HUB_MENTRIDA_ADDRESS.municipality,
    };

    const driver = {
      name:
        waybill.artistProfile?.displayName ??
        waybill.providerProfile?.name ??
        DEFAULT_HUB_DRIVER.name,
      licenseClass: DEFAULT_HUB_DRIVER.licenseClass,
      phone: DEFAULT_HUB_DRIVER.phone,
    };

    const originGps = `${originCoordinates.latitude}, ${originCoordinates.longitude}`;
    const sha256Fingerprint = computeWaybillSha256({
      waybillCode,
      bookingId: waybill.bookingId,
      originGps,
      destination: destinationAddress,
      totalKm: sovereignLogistics.distanceKm,
      includedKm: sovereignLogistics.franchiseKm,
      billableKm: sovereignLogistics.billableKm,
      ratePerKmEur: LOGISTICA_EUR_PER_KM,
      travelCostEur: sovereignLogistics.travelCost,
      hotelSupplementEur: sovereignLogistics.hotelSupplement,
      totalLogisticsCents,
      vehicleUnitCode: vehicle.unitCode,
      driverName: driver.name,
    });

    return NextResponse.json(
      {
        ...waybill,
        waybillCode,
        origin: {
          hubId: 'HUB_MENTRIDA' as const,
          label:
            waybill.originLabel ??
            `Hub Méntrida (Km 0) · ${HUB_MENTRIDA_ADDRESS.full}`,
          address: HUB_MENTRIDA_ADDRESS,
          coordinates: originCoordinates,
        },
        destination: {
          municipality: waybill.destinationLabel ?? destinationAddress,
          address: destinationAddress,
          coordinates: destinationCoordinates,
        },
        logistics: {
          totalKm: sovereignLogistics.distanceKm,
          includedKm: sovereignLogistics.franchiseKm,
          billableKm: sovereignLogistics.billableKm,
          ratePerKmEur: LOGISTICA_EUR_PER_KM,
          travelCostEur: sovereignLogistics.travelCost,
          hotelRequired: sovereignLogistics.requiresHotel,
          hotelSupplementEur: sovereignLogistics.hotelSupplement,
          hotelTriggerKm: LOGISTICA_KM_HOTEL,
          hotelTriggerEndHour: HORA_FIN_HOTEL,
          hotelReason: buildHotelReason(sovereignLogistics, eventEndTime),
          totalLogisticsEur: sovereignLogistics.totalLogistics,
          totalLogisticsCents,
          eventEndTime: eventEndTime ?? null,
        },
        vehicle,
        driver,
        ssot: {
          version: WAYBILL_SSOT_VERSION,
          includedKm: LOGISTICA_KM_EXENTOS,
          ratePerKmEur: LOGISTICA_EUR_PER_KM,
          hotelThresholdKm: LOGISTICA_KM_HOTEL,
          hotelSupplementEur: SUPLEMENTO_HOTEL_EUR,
          hotelEndHourThreshold: HORA_FIN_HOTEL,
        },
        sha256Fingerprint,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error('❌ [WAYBILL DETAIL ERROR]:', error);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'Error recuperando hoja de ruta.' },
      { status: 500 },
    );
  }
}
