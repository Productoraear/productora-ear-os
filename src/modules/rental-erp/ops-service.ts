import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  INCIDENT_STATUSES,
  RESERVATION_STATUSES,
  appendStatusHistory,
  buildOperationalOutboxAlerts,
  computeEffectiveWindow,
  computeSweepLineAvailability,
  computeThreeLayerProfitability,
  computeWaybillSignatureHash,
  evaluateFleetItvAlerts,
  isValidReservationTransition,
  type FleetItvAlertRow,
  type OperationalOutboxDraft,
  type ReservationStatus,
  type StatusHistoryEntry,
  type ThreeLayerProfitabilityResult,
} from '@/modules/rental-erp/engine';
import {
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * RFC-OPS-3 · ALBARANES QR, FIRMA, INCIDENCIAS FOTO, FLOTA ITV Y GANTT
 * ════════════════════════════════════════════════════════════════════════════
 * Aislamiento multi-tenant estricto: `tenantId` obligatorio en toda operación.
 */

export const ChecklistEntrySchema = z
  .object({
    label: z.string().trim().min(1).max(200),
    checked: z.boolean(),
  })
  .strict();

export const QrScanLogEntrySchema = z
  .object({
    code: z.string().trim().min(1).max(120),
    direction: z.enum(['OUT', 'IN']),
    scannedAt: z.string().datetime({ offset: true }),
    userId: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const CreateAlbaranSchema = z
  .object({
    referenceCode: z.string().trim().min(3).max(60).optional(),
    originLabel: z.string().trim().min(2).max(160).default('Nave Central'),
    destinationLabel: z.string().trim().min(2).max(160),
    startsAt: z.string().datetime({ offset: true }).optional(),
    notes: z.string().trim().max(1000).optional(),
    revenueCents: z.number().int().min(0).max(500_000_000).default(0),
    externalCostCents: z.number().int().min(0).max(500_000_000).default(0),
    internalCostCents: z.number().int().min(0).max(500_000_000).default(0),
    items: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(160),
            quantity: z.number().int().min(1).max(10000),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();

export const UpdateAlbaranSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    checklistOut: z.array(ChecklistEntrySchema).max(60).optional(),
    checklistIn: z.array(ChecklistEntrySchema).max(60).optional(),
    appendQrScan: QrScanLogEntrySchema.optional(),
    signerName: z.string().trim().min(2).max(120).optional(),
    signatureDataUrl: z
      .string()
      .trim()
      .max(600_000)
      .refine((v) => v.startsWith('data:image/png;base64,') || v.startsWith('data:image/jpeg;base64,'), {
        message: 'La firma debe ser un DataURL PNG o JPEG válido.',
      })
      .optional(),
    revenueCents: z.number().int().min(0).max(500_000_000).optional(),
    externalCostCents: z.number().int().min(0).max(500_000_000).optional(),
    internalCostCents: z.number().int().min(0).max(500_000_000).optional(),
    status: z.enum(['PENDING', 'QUEUED', 'DISPATCHED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED']).optional(),
  })
  .strict();

export const TransitionReservationSchema = z
  .object({
    reservationId: z.string().trim().min(1).max(120),
    nextStatus: z.enum(RESERVATION_STATUSES).optional(),
    swapEquipmentId: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const ImageMarkerSchema = z
  .object({
    url: z.string().trim().min(1).max(1_000_000),
    x: z.number().finite().min(0).max(100),
    y: z.number().finite().min(0).max(100),
    note: z.string().trim().min(1).max(240),
  })
  .strict();

export const UpdateIncidentOps2Schema = z
  .object({
    id: z.string().trim().min(1).max(120),
    status: z.enum(INCIDENT_STATUSES).optional(),
    blocksAvailability: z.boolean().optional(),
    estimatedCostCents: z.number().int().min(0).max(100_000_000).optional(),
    actualCostCents: z.number().int().min(0).max(100_000_000).optional(),
    billableCents: z.number().int().min(0).max(100_000_000).optional(),
    chargeToClient: z.boolean().optional(),
    description: z.string().trim().min(3).max(1000).optional(),
    imageMarkers: z.array(ImageMarkerSchema).max(40).optional(),
  })
  .strict();

export const UpsertFleetUnitSchema = z
  .object({
    id: z.string().trim().min(1).max(120).optional(),
    unitCode: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(160),
    registrationNumber: z.string().trim().max(32).optional(),
    payloadKg: z.number().int().min(0).max(40_000).optional(),
    seats: z.number().int().min(1).max(80).optional(),
    costPerKmCents: z.number().int().min(0).max(100_000).optional(),
    nextItvDate: z.string().datetime({ offset: true }).nullable().optional(),
    status: z.enum(['IDLE', 'ACTIVE', 'IN_TRANSIT', 'MAINTENANCE', 'INACTIVE']).default('IDLE'),
    currentLocation: z.string().trim().max(160).optional(),
  })
  .strict();

export interface AlbaranRowDto {
  readonly id: string;
  readonly tenantId: string;
  readonly referenceCode: string | null;
  readonly status: string;
  readonly originLabel: string | null;
  readonly destinationLabel: string | null;
  readonly startsAt: string | null;
  readonly notes: string | null;
  readonly signatureHash: string | null;
  readonly signatureDataUrl: string | null;
  readonly signedAt: string | null;
  readonly signerName: string | null;
  readonly checklistOut: Array<{ label: string; checked: boolean }>;
  readonly checklistIn: Array<{ label: string; checked: boolean }>;
  readonly qrScanLog: Array<{ code: string; direction: 'OUT' | 'IN'; scannedAt: string; userId?: string }>;
  readonly items: Array<{ id: string; name: string; quantity: number }>;
  readonly profitability: ThreeLayerProfitabilityResult;
  readonly reservations: Array<{
    readonly id: string;
    readonly eventId: string;
    readonly equipmentId: string;
    readonly modelName: string;
    readonly quantity: number;
    readonly status: string;
    readonly startsAt: string;
    readonly endsAt: string;
    readonly statusHistory: StatusHistoryEntry[];
  }>;
}

function safeArray<T>(raw: unknown): T[] {
  return Array.isArray(raw) ? (raw as T[]) : [];
}

export async function listAlbaranesWithReservations(tenantId: string): Promise<AlbaranRowDto[]> {
  const scopedTenant = assertTenantId(tenantId);
  const [waybills, allReservations] = await Promise.all([
    prisma.waybill.findMany({
      where: scopeByTenant(scopedTenant),
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
    prisma.inventoryReservation.findMany({
      where: scopeByTenant(scopedTenant),
      include: { equipment: { select: { modelName: true } } },
      orderBy: { startsAt: 'asc' },
      take: 200,
    }),
  ]);

  return waybills.map((w) => {
    const linked = allReservations
      .filter((r) => r.waybillId === w.id)
      .map((r) => ({
        id: r.id,
        eventId: r.eventId,
        equipmentId: r.equipmentId,
        modelName: r.equipment.modelName,
        quantity: r.quantity,
        status: r.status,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        statusHistory: safeArray<StatusHistoryEntry>(r.statusHistoryJson),
      }));

    return {
      id: w.id,
      tenantId: w.tenantId,
      referenceCode: w.referenceCode,
      status: w.status,
      originLabel: w.originLabel,
      destinationLabel: w.destinationLabel,
      startsAt: w.startsAt ? w.startsAt.toISOString() : null,
      notes: w.notes,
      signatureHash: w.signatureHash,
      signatureDataUrl: w.signatureDataUrl,
      signedAt: w.signedAt ? w.signedAt.toISOString() : null,
      signerName: w.signerName,
      checklistOut: safeArray<{ label: string; checked: boolean }>(w.checklistOutJson),
      checklistIn: safeArray<{ label: string; checked: boolean }>(w.checklistInJson),
      qrScanLog: safeArray<{ code: string; direction: 'OUT' | 'IN'; scannedAt: string; userId?: string }>(w.qrScanLogJson),
      items: w.items.map((it) => ({ id: it.id, name: it.name, quantity: it.quantity })),
      profitability: computeThreeLayerProfitability({
        virtualRevenueCents: w.revenueCents ?? 0,
        plannedExternalCostCents: w.externalCostCents ?? 0,
        plannedInternalCostCents: w.internalCostCents ?? 0,
      }),
      reservations: linked,
    };
  });
}

export async function createAlbaran(
  input: z.infer<typeof CreateAlbaranSchema>,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const ref =
    input.referenceCode ??
    `ALB-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  return prisma.waybill.create({
    data: {
      tenantId: scopedTenant,
      referenceCode: ref,
      status: 'PENDING',
      originLabel: input.originLabel,
      destinationLabel: input.destinationLabel,
      startsAt: input.startsAt ? new Date(input.startsAt) : new Date(),
      notes: input.notes ?? null,
      revenueCents: input.revenueCents,
      externalCostCents: input.externalCostCents,
      internalCostCents: input.internalCostCents,
      checklistOutJson: [
        { label: 'Recuento físico de bultos y flightcases', checked: false },
        { label: 'Cableado y accesorios incluidos', checked: false },
        { label: 'Verificación de encendido', checked: false },
      ],
      checklistInJson: [
        { label: 'Inspección física de retorno', checked: false },
        { label: 'Comprobar sin daños pendientes', checked: false },
      ],
      qrScanLogJson: [],
      items: { create: input.items },
    },
    include: { items: true },
  });
}

export async function updateAlbaranChecklistAndSignature(
  input: z.infer<typeof UpdateAlbaranSchema>,
  actorUserId: string,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const existing = await prisma.waybill.findUnique({
    where: { id: input.id },
    include: { items: true },
  });
  if (!existing) throw new Error('WAYBILL_NOT_FOUND');
  assertSameTenant(existing.tenantId, scopedTenant);

  const currentLog = safeArray<{ code: string; direction: 'OUT' | 'IN'; scannedAt: string; userId?: string }>(
    existing.qrScanLogJson,
  );
  const nextLog = input.appendQrScan
    ? [...currentLog, { ...input.appendQrScan, userId: input.appendQrScan.userId ?? actorUserId }]
    : undefined;

  let signaturePatch: {
    signatureDataUrl?: string;
    signerName?: string;
    signedAt?: Date;
    signatureHash?: string;
  } = {};

  if (input.signatureDataUrl) {
    const signedAt = new Date();
    const signerName = input.signerName?.trim() || 'Operador Autorizado';
    const signatureHash = computeWaybillSignatureHash({
      waybillId: existing.id,
      signedAtIso: signedAt.toISOString(),
      signerName,
      itemQuantities: existing.items.map((it) => ({ id: it.id, qty: it.quantity })),
    });
    signaturePatch = {
      signatureDataUrl: input.signatureDataUrl,
      signerName,
      signedAt,
      signatureHash,
    };
  }

  return prisma.waybill.update({
    where: { id: existing.id },
    data: {
      ...(input.checklistOut !== undefined ? { checklistOutJson: input.checklistOut } : {}),
      ...(input.checklistIn !== undefined ? { checklistInJson: input.checklistIn } : {}),
      ...(nextLog !== undefined ? { qrScanLogJson: nextLog } : {}),
      ...(input.revenueCents !== undefined ? { revenueCents: input.revenueCents } : {}),
      ...(input.externalCostCents !== undefined ? { externalCostCents: input.externalCostCents } : {}),
      ...(input.internalCostCents !== undefined ? { internalCostCents: input.internalCostCents } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...signaturePatch,
    },
    include: { items: true },
  });
}

export async function transitionOrSwapReservation(
  input: z.infer<typeof TransitionReservationSchema>,
  actorUserId: string,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const current = await tx.inventoryReservation.findUnique({
        where: { id: input.reservationId },
        include: { equipment: true },
      });
      if (!current) throw new Error('RESERVATION_NOT_FOUND');
      assertSameTenant(current.tenantId, scopedTenant);

      if (input.swapEquipmentId && input.swapEquipmentId !== current.equipmentId) {
        const targetEq = await tx.equipmentInventory.findUnique({
          where: { id: input.swapEquipmentId },
          include: {
            reservations: {
              where: scopeByTenant(scopedTenant, { status: { in: ['RESERVED', 'PREPARED', 'PICKED_UP'] } }),
            },
            subrentals: {
              where: scopeByTenant(scopedTenant, { status: { in: ['RECEIVED', 'IN_PROGRESS'] } }),
            },
            incidents: {
              where: scopeByTenant(scopedTenant, {
                blocksAvailability: true,
                status: { in: ['OPEN', 'WAITING', 'REPAIRING', 'LOST'] },
              }),
            },
          },
        });
        if (!targetEq) throw new Error('TARGET_EQUIPMENT_NOT_FOUND');
        assertSameTenant(targetEq.tenantId, scopedTenant);

        const availability = computeSweepLineAvailability({
          equipmentId: targetEq.id,
          quantityTotal: targetEq.quantityTotal,
          bufferBeforeHours: targetEq.bufferBeforeHours,
          bufferAfterHours: targetEq.bufferAfterHours,
          startsAt: current.startsAt,
          endsAt: current.endsAt,
          requestedQty: current.quantity,
          reservations: targetEq.reservations,
          subrents: targetEq.subrentals,
          blockingIncidents: targetEq.incidents,
        });
        if (!availability.available) {
          return { ok: false as const, errorCode: 'ALTERNATIVE_CONFLICT', availability };
        }

        const { effectiveStart, effectiveEnd } = computeEffectiveWindow(
          current.startsAt,
          current.endsAt,
          targetEq.bufferBeforeHours,
          targetEq.bufferAfterHours,
        );
        const updated = await tx.inventoryReservation.update({
          where: { id: current.id },
          data: {
            equipmentId: targetEq.id,
            effectiveStart,
            effectiveEnd,
            statusHistoryJson: appendStatusHistory(
              safeArray<StatusHistoryEntry>(current.statusHistoryJson),
              current.status as ReservationStatus,
              `${actorUserId}:swap->${targetEq.sku ?? targetEq.id}`,
            ) as unknown as Prisma.InputJsonValue,
          },
        });
        return { ok: true as const, reservation: updated, availability };
      }

      if (input.nextStatus) {
        const from = current.status as ReservationStatus;
        if (from !== input.nextStatus && !isValidReservationTransition(from, input.nextStatus)) {
          return {
            ok: false as const,
            errorCode: 'INVALID_STATUS_TRANSITION',
            from,
            to: input.nextStatus,
          };
        }
        const history = appendStatusHistory(
          safeArray<StatusHistoryEntry>(current.statusHistoryJson),
          input.nextStatus,
          actorUserId,
        );
        const updated = await tx.inventoryReservation.update({
          where: { id: current.id },
          data: {
            status: input.nextStatus,
            statusHistoryJson: history as unknown as Prisma.InputJsonValue,
          },
        });
        return { ok: true as const, reservation: updated };
      }

      return { ok: true as const, reservation: current };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export interface FleetUnitWithItvDto {
  readonly id: string;
  readonly tenantId: string;
  readonly unitCode: string;
  readonly name: string;
  readonly registrationNumber: string | null;
  readonly payloadKg: number | null;
  readonly seats: number | null;
  readonly costPerKmCents: number | null;
  readonly nextItvDate: string | null;
  readonly status: string;
  readonly currentLocation: string | null;
  readonly itvAlert: FleetItvAlertRow;
}

export async function listFleetWithItvAlerts(
  tenantId: string,
  asOf: Date = new Date(),
): Promise<{
  readonly tenantId: string;
  readonly vehicles: FleetUnitWithItvDto[];
  readonly alertsPreview: OperationalOutboxDraft[];
  readonly recentOutbox: Array<{
    readonly id: string;
    readonly slug: string;
    readonly status: string;
    readonly createdAt: string;
    readonly payload: unknown;
  }>;
}> {
  const scopedTenant = assertTenantId(tenantId);
  const tomorrowStart = new Date(asOf);
  tomorrowStart.setUTCHours(0, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrowStart.getTime() + 86_400_000);
  const dayAfter = new Date(tomorrowStart.getTime() + 2 * 86_400_000);

  const [units, todayDeliveriesCount, unassignedTomorrowCount, overdueSubrentals, allItems, recentOutbox] =
    await Promise.all([
      prisma.fleetUnit.findMany({
        where: scopeByTenant(scopedTenant),
        orderBy: { createdAt: 'asc' },
      }),
      prisma.waybill.count({
        where: scopeByTenant(scopedTenant, { startsAt: { gte: tomorrowStart, lt: tomorrowEnd } }),
      }),
      prisma.waybill.count({
        where: scopeByTenant(scopedTenant, { startsAt: { gte: tomorrowEnd, lt: dayAfter }, unitId: null }),
      }),
      prisma.subrentalOrder.findMany({
        where: scopeByTenant(scopedTenant, {
          status: { in: ['RECEIVED', 'IN_PROGRESS', 'TO_RETURN'] },
          returnAt: { lt: asOf },
        }),
        select: { id: true },
      }),
      prisma.equipmentInventory.findMany({
        where: scopeByTenant(scopedTenant, { minStock: { gt: 0 } }),
        select: { sku: true, serialNumber: true, quantityTotal: true, minStock: true },
      }),
      prisma.n8nOutboxEvent.findMany({
        where: { slug: { startsWith: 'ops/' } },
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: { id: true, slug: true, status: true, createdAt: true, payload: true },
      }),
    ]);

  const itvAlerts = evaluateFleetItvAlerts(units, asOf, 30);
  const itvMap = new Map(itvAlerts.map((a) => [a.id, a]));
  const itvDueSoonIds = itvAlerts
    .filter((a) => a.itvStatus === 'OVERDUE' || a.itvStatus === 'DUE_SOON')
    .map((a) => a.unitCode);
  const lowStockSkus = allItems
    .filter((i) => i.quantityTotal <= i.minStock)
    .map((i) => i.sku ?? i.serialNumber);

  const alertsPreview = buildOperationalOutboxAlerts({
    windowStart: asOf,
    todayDeliveriesCount,
    unassignedTomorrowCount,
    itvDueSoonIds,
    overdueSubrentalIds: overdueSubrentals.map((s) => s.id),
    lowStockSkus,
  });

  return {
    tenantId: scopedTenant,
    vehicles: units.map((u) => ({
      id: u.id,
      tenantId: u.tenantId,
      unitCode: u.unitCode ?? u.code ?? u.id,
      name: u.name ?? u.unitCode ?? u.id,
      registrationNumber: u.registrationNumber,
      payloadKg: u.payloadKg,
      seats: u.seats,
      costPerKmCents: u.costPerKmCents,
      nextItvDate: u.nextItvDate ? u.nextItvDate.toISOString() : null,
      status: u.status,
      currentLocation: u.currentLocation,
      itvAlert: itvMap.get(u.id)!,
    })),
    alertsPreview,
    recentOutbox: recentOutbox.map((o) => ({
      ...o,
      createdAt: o.createdAt.toISOString(),
    })),
  };
}

export async function upsertFleetUnit(
  input: z.infer<typeof UpsertFleetUnitSchema>,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const code = input.unitCode.toUpperCase();
  const existing = await prisma.fleetUnit.findUnique({
    where: { unitCode: code },
    select: { id: true, tenantId: true },
  });
  if (existing) {
    assertSameTenant(existing.tenantId, scopedTenant);
  }
  const nextItvDate =
    input.nextItvDate === null ? null : input.nextItvDate ? new Date(input.nextItvDate) : undefined;
  return prisma.fleetUnit.upsert({
    where: { unitCode: code },
    update: {
      name: input.name,
      registrationNumber: input.registrationNumber ?? null,
      payloadKg: input.payloadKg ?? null,
      seats: input.seats ?? null,
      costPerKmCents: input.costPerKmCents ?? null,
      ...(nextItvDate !== undefined ? { nextItvDate } : {}),
      status: input.status,
      currentLocation: input.currentLocation ?? null,
    },
    create: {
      tenantId: scopedTenant,
      unitCode: code,
      code,
      name: input.name,
      registrationNumber: input.registrationNumber ?? null,
      payloadKg: input.payloadKg ?? null,
      seats: input.seats ?? null,
      costPerKmCents: input.costPerKmCents ?? null,
      nextItvDate: nextItvDate ?? null,
      status: input.status,
      currentLocation: input.currentLocation ?? null,
    },
  });
}

export const OPERATIONAL_ALERT_CADENCES = [
  '07:00',
  '08:05',
  '08:15',
  '08:30',
  '09:05',
  'all',
] as const;

export type OperationalAlertCadence = (typeof OPERATIONAL_ALERT_CADENCES)[number];

export async function enqueueOperationalOutboxAlerts(
  actorUserId: string,
  cadence: OperationalAlertCadence = 'all',
  dryRun = false,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const overview = await listFleetWithItvAlerts(scopedTenant);
  const selected =
    cadence === 'all'
      ? overview.alertsPreview
      : overview.alertsPreview.filter((alert) => alert.cadenceTime === cadence);

  if (dryRun) {
    return {
      count: selected.length,
      dryRun: true as const,
      cadence,
      tenantId: scopedTenant,
      events: selected.map((alert) => ({
        id: null as string | null,
        slug: alert.slug,
        cadenceTime: alert.cadenceTime,
        title: alert.title,
        status: 'DRY_RUN',
        createdAt: new Date().toISOString(),
      })),
    };
  }

  const created = await Promise.all(
    selected.map((alert) =>
      prisma.n8nOutboxEvent.create({
        data: {
          slug: alert.slug,
          status: 'PENDING_RETRY',
          traceId: `ops-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          payload: {
            ...alert.payload,
            tenantId: scopedTenant,
            cadenceTime: alert.cadenceTime,
            title: alert.title,
            enqueuedBy: actorUserId,
          } as Prisma.InputJsonValue,
        },
        select: { id: true, slug: true, status: true, createdAt: true },
      }),
    ),
  );
  return { count: created.length, dryRun: false as const, cadence, tenantId: scopedTenant, events: created };
}
