import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  INCIDENT_STATUSES,
  RESERVATION_STATUSES,
  SUBRENTAL_STATUSES,
  appendStatusHistory,
  computeEffectiveWindow,
  computeKitAvailability,
  computeLinearDepreciation,
  computeSweepLineAvailability,
  resolveInheritedChecklist,
  type EquipmentAvailabilityResult,
  type KitAvailabilityResult,
  type LinearDepreciationResult,
  type StatusHistoryEntry,
} from '@/modules/rental-erp/engine';
import {
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * RFC-OPS-3 · SERVICIO DE INVENTARIO, KITS, RESERVAS, INCIDENCIAS Y SUBALQUILER
 * ════════════════════════════════════════════════════════════════════════════
 * - Todas las consultas y mutaciones exigen `tenantId` obligatorio.
 * - Cero floats en dinero: todo en céntimos enteros (`Int`).
 * - Reservas atómicas en `prisma.$transaction(..., { isolationLevel: 'Serializable' })`.
 */

export const EQUIPMENT_CONDITIONS = ['OK', 'FAIR', 'DAMAGED', 'RETIRED'] as const;
export const EQUIPMENT_CATEGORIES = [
  'SOUND_PA',
  'MIXER',
  'MICROPHONE',
  'LIGHTING',
  'CABLE',
  'STAGING',
  'VIDEO',
  'OTHER',
] as const;

export const CreateInventoryItemSchema = z
  .object({
    modelName: z.string().trim().min(2).max(160),
    serialNumber: z.string().trim().min(2).max(80),
    category: z.string().trim().min(2).max(40).default('SOUND_PA'),
    suitableForPax: z.number().int().min(1).max(50000).default(300),
    sku: z.string().trim().min(2).max(60).optional(),
    qrCode: z.string().trim().min(3).max(80).optional(),
    isSerialized: z.boolean().default(true),
    quantityTotal: z.number().int().min(1).max(10000).default(1),
    minStock: z.number().int().min(0).max(10000).default(0),
    bufferBeforeHours: z.number().int().min(0).max(240).default(12),
    bufferAfterHours: z.number().int().min(0).max(240).default(12),
    weightKg: z.number().finite().min(0).max(50000).optional(),
    powerWatts: z.number().int().min(0).max(500000).optional(),
    purchaseDate: z.string().datetime({ offset: true }).optional(),
    usefulLifeMonths: z.number().int().min(1).max(360).default(60),
    costCents: z.number().int().min(0).max(100_000_000).optional(),
    residualValueCents: z.number().int().min(0).max(100_000_000).default(0),
    dailyRateCents: z.number().int().min(0).max(100_000_000).default(0),
    replacementCents: z.number().int().min(0).max(100_000_000).optional(),
    condition: z.enum(EQUIPMENT_CONDITIONS).default('OK'),
    accessories: z.array(z.string().trim().min(1).max(120)).max(40).optional(),
    alternatives: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
    checklistOut: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
    checklistIn: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
  })
  .strict();

export const UpdateInventoryItemSchema = CreateInventoryItemSchema.partial()
  .extend({
    id: z.string().trim().min(1).max(120),
    isAvailable: z.boolean().optional(),
  })
  .strict();

export const CreateKitSchema = z
  .object({
    code: z.string().trim().min(2).max(60),
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(500).optional(),
    dailyCents: z.number().int().min(0).max(100_000_000).default(0),
    isActive: z.boolean().default(true),
    items: z
      .array(
        z
          .object({
            equipmentId: z.string().trim().min(1).max(120),
            quantity: z.number().int().min(1).max(1000),
          })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict();

export const CreateReservationSchema = z
  .object({
    eventId: z.string().trim().min(1).max(120),
    waybillId: z.string().trim().min(1).max(120).optional(),
    equipmentId: z.string().trim().min(1).max(120),
    quantity: z.number().int().min(1).max(10000).default(1),
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    status: z.enum(RESERVATION_STATUSES).default('RESERVED'),
    allowShortfallDraft: z.boolean().default(false),
  })
  .strict();

export const CreateSubrentalSchema = z
  .object({
    eventId: z.string().trim().min(1).max(120),
    equipmentId: z.string().trim().min(1).max(120),
    providerFichaKey: z.string().trim().min(1).max(160).optional(),
    supplierName: z.string().trim().min(2).max(160),
    quantity: z.number().int().min(1).max(10000).default(1),
    supplierCostCents: z.number().int().min(0).max(100_000_000),
    pickupAt: z.string().datetime({ offset: true }),
    returnAt: z.string().datetime({ offset: true }),
    status: z.enum(SUBRENTAL_STATUSES).default('TO_RECEIVE'),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const UpdateSubrentalSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    status: z.enum(SUBRENTAL_STATUSES),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const CreateIncidentSchema = z
  .object({
    equipmentId: z.string().trim().min(1).max(120),
    eventId: z.string().trim().min(1).max(120).optional(),
    waybillId: z.string().trim().min(1).max(120).optional(),
    severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
    detectedIn: z.enum(['DELIVERY', 'RETURN', 'WAREHOUSE']).default('RETURN'),
    blocksAvailability: z.boolean().default(true),
    affectedQty: z.number().int().min(1).max(10000).default(1),
    description: z.string().trim().min(3).max(1000),
    estimatedCostCents: z.number().int().min(0).max(100_000_000).optional(),
    chargeToClient: z.boolean().default(false),
    billableCents: z.number().int().min(0).max(100_000_000).optional(),
  })
  .strict();

export const UpdateIncidentSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    status: z.enum(INCIDENT_STATUSES),
    blocksAvailability: z.boolean().optional(),
    actualCostCents: z.number().int().min(0).max(100_000_000).optional(),
    billableCents: z.number().int().min(0).max(100_000_000).optional(),
  })
  .strict();

function buildQrCode(sku: string | undefined, serial: string): string {
  const base = (sku || serial)
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const suffix = crypto
    .createHash('sha256')
    .update(`${serial}:${Date.now()}`)
    .digest('hex')
    .slice(0, 6)
    .toUpperCase();
  return `EAR-EQ-${base || 'UNIT'}-${suffix}`;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
}

export interface InventoryItemWithMetrics {
  readonly id: string;
  readonly tenantId: string;
  readonly modelName: string;
  readonly serialNumber: string;
  readonly sku: string | null;
  readonly qrCode: string | null;
  readonly category: string;
  readonly isAvailable: boolean;
  readonly isSerialized: boolean;
  readonly quantityTotal: number;
  readonly minStock: number;
  readonly suitableForPax: number;
  readonly bufferBeforeHours: number;
  readonly bufferAfterHours: number;
  readonly weightKg: number | null;
  readonly powerWatts: number | null;
  readonly purchaseDate: string | null;
  readonly usefulLifeMonths: number | null;
  readonly costCents: number | null;
  readonly residualValueCents: number;
  readonly dailyRateCents: number;
  readonly replacementCents: number | null;
  readonly condition: string;
  readonly accessories: string[];
  readonly alternatives: string[];
  readonly checklistOut: string[];
  readonly checklistIn: string[];
  readonly openIncidentsQty: number;
  readonly depreciation: LinearDepreciationResult | null;
}

export async function listInventoryWithMetrics(tenantId: string): Promise<InventoryItemWithMetrics[]> {
  const scopedTenant = assertTenantId(tenantId);
  const rows = await prisma.equipmentInventory.findMany({
    where: scopeByTenant(scopedTenant),
    include: {
      incidents: {
        where: scopeByTenant(scopedTenant, {
          blocksAvailability: true,
          status: { in: ['OPEN', 'WAITING', 'REPAIRING', 'LOST'] },
        }),
        select: { affectedQty: true },
      },
    },
    orderBy: [{ category: 'asc' }, { modelName: 'asc' }],
  });

  return rows.map((row) => {
    const openIncidentsQty = row.incidents.reduce((sum, inc) => sum + inc.affectedQty, 0);
    return {
      id: row.id,
      tenantId: row.tenantId,
      modelName: row.modelName,
      serialNumber: row.serialNumber,
      sku: row.sku,
      qrCode: row.qrCode,
      category: row.category,
      isAvailable: row.isAvailable && openIncidentsQty < row.quantityTotal,
      isSerialized: row.isSerialized,
      quantityTotal: row.quantityTotal,
      minStock: row.minStock,
      suitableForPax: row.suitableForPax,
      bufferBeforeHours: row.bufferBeforeHours,
      bufferAfterHours: row.bufferAfterHours,
      weightKg: row.weightKg,
      powerWatts: row.powerWatts,
      purchaseDate: row.purchaseDate ? row.purchaseDate.toISOString() : null,
      usefulLifeMonths: row.usefulLifeMonths,
      costCents: row.costCents,
      residualValueCents: row.residualValueCents,
      dailyRateCents: row.dailyRateCents,
      replacementCents: row.replacementCents,
      condition: row.condition,
      accessories: asStringArray(row.accessoriesJson),
      alternatives: asStringArray(row.alternativesJson),
      checklistOut: resolveInheritedChecklist(row.category, 'OUT', asStringArray(row.checklistOutJson)),
      checklistIn: resolveInheritedChecklist(row.category, 'IN', asStringArray(row.checklistInJson)),
      openIncidentsQty,
      depreciation: computeLinearDepreciation({
        costCents: row.costCents,
        residualValueCents: row.residualValueCents,
        usefulLifeMonths: row.usefulLifeMonths,
        purchaseDate: row.purchaseDate,
      }),
    };
  });
}

export async function createInventoryItem(
  input: z.infer<typeof CreateInventoryItemSchema>,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const qrCode = input.qrCode ?? buildQrCode(input.sku, input.serialNumber);
  return prisma.equipmentInventory.create({
    data: {
      tenantId: scopedTenant,
      modelName: input.modelName,
      serialNumber: input.serialNumber,
      category: input.category.toUpperCase(),
      suitableForPax: input.suitableForPax,
      sku: input.sku ?? null,
      qrCode,
      isSerialized: input.isSerialized,
      quantityTotal: input.quantityTotal,
      minStock: input.minStock,
      bufferBeforeHours: input.bufferBeforeHours,
      bufferAfterHours: input.bufferAfterHours,
      weightKg: input.weightKg ?? null,
      powerWatts: input.powerWatts ?? null,
      purchaseDate: input.purchaseDate ? new Date(input.purchaseDate) : null,
      usefulLifeMonths: input.usefulLifeMonths,
      costCents: input.costCents ?? null,
      residualValueCents: input.residualValueCents,
      dailyRateCents: input.dailyRateCents,
      replacementCents: input.replacementCents ?? null,
      condition: input.condition,
      accessoriesJson: input.accessories ?? Prisma.JsonNull,
      alternativesJson: input.alternatives ?? Prisma.JsonNull,
      checklistOutJson: input.checklistOut ?? Prisma.JsonNull,
      checklistInJson: input.checklistIn ?? Prisma.JsonNull,
    },
  });
}

export async function updateInventoryItem(
  input: z.infer<typeof UpdateInventoryItemSchema>,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const existing = await prisma.equipmentInventory.findUnique({
    where: { id: input.id },
    select: { id: true, tenantId: true },
  });
  if (!existing) throw new Error('EQUIPMENT_NOT_FOUND');
  assertSameTenant(existing.tenantId, scopedTenant);

  const { id, purchaseDate, accessories, alternatives, checklistOut, checklistIn, ...rest } = input;
  return prisma.equipmentInventory.update({
    where: { id },
    data: {
      ...rest,
      ...(rest.category ? { category: rest.category.toUpperCase() } : {}),
      ...(purchaseDate !== undefined ? { purchaseDate: new Date(purchaseDate) } : {}),
      ...(accessories !== undefined ? { accessoriesJson: accessories } : {}),
      ...(alternatives !== undefined ? { alternativesJson: alternatives } : {}),
      ...(checklistOut !== undefined ? { checklistOutJson: checklistOut } : {}),
      ...(checklistIn !== undefined ? { checklistInJson: checklistIn } : {}),
    },
  });
}

export async function deleteInventoryItem(id: string, tenantId: string) {
  const scopedTenant = assertTenantId(tenantId);
  const existing = await prisma.equipmentInventory.findUnique({
    where: { id },
    select: { id: true, tenantId: true },
  });
  if (!existing) throw new Error('EQUIPMENT_NOT_FOUND');
  assertSameTenant(existing.tenantId, scopedTenant);
  return prisma.equipmentInventory.delete({ where: { id } });
}

export interface KitWithAvailability {
  readonly id: string;
  readonly tenantId: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly dailyCents: number;
  readonly isActive: boolean;
  readonly items: ReadonlyArray<{
    readonly equipmentId: string;
    readonly modelName: string;
    readonly sku: string | null;
    readonly quantity: number;
    readonly availableUnits: number;
  }>;
  readonly availability: KitAvailabilityResult;
}

export async function listKitsWithAvailability(
  startsAt: Date,
  endsAt: Date,
  tenantId: string,
): Promise<KitWithAvailability[]> {
  const scopedTenant = assertTenantId(tenantId);
  const kits = await prisma.equipmentKit.findMany({
    where: scopeByTenant(scopedTenant),
    include: {
      items: {
        include: {
          equipment: {
            include: {
              reservations: {
                where: scopeByTenant(scopedTenant, {
                  status: { in: ['RESERVED', 'PREPARED', 'PICKED_UP'] },
                  effectiveStart: { lt: endsAt },
                  effectiveEnd: { gt: startsAt },
                }),
              },
              subrentals: {
                where: scopeByTenant(scopedTenant, {
                  status: { in: ['RECEIVED', 'IN_PROGRESS'] },
                  pickupAt: { lt: endsAt },
                  returnAt: { gt: startsAt },
                }),
              },
              incidents: {
                where: scopeByTenant(scopedTenant, {
                  blocksAvailability: true,
                  status: { in: ['OPEN', 'WAITING', 'REPAIRING', 'LOST'] },
                }),
              },
            },
          },
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  return kits.map((kit) => {
    const componentInputs = kit.items.map((ki) => {
      const avail = computeSweepLineAvailability({
        equipmentId: ki.equipmentId,
        quantityTotal: ki.equipment.quantityTotal,
        bufferBeforeHours: ki.equipment.bufferBeforeHours,
        bufferAfterHours: ki.equipment.bufferAfterHours,
        startsAt,
        endsAt,
        requestedQty: ki.quantity,
        reservations: ki.equipment.reservations,
        subrents: ki.equipment.subrentals,
        blockingIncidents: ki.equipment.incidents,
        costCents: ki.equipment.costCents,
        residualValueCents: ki.equipment.residualValueCents,
        usefulLifeMonths: ki.equipment.usefulLifeMonths,
      });
      return {
        equipmentId: ki.equipmentId,
        modelName: ki.equipment.modelName,
        sku: ki.equipment.sku,
        quantity: ki.quantity,
        availableUnits: Math.max(0, avail.minRemaining),
      };
    });

    const availability = computeKitAvailability(
      componentInputs.map((c) => ({
        equipmentId: c.equipmentId,
        requiredPerKit: c.quantity,
        availableUnits: c.availableUnits,
      })),
    );

    return {
      id: kit.id,
      tenantId: kit.tenantId,
      code: kit.code,
      name: kit.name,
      description: kit.description,
      dailyCents: kit.dailyCents,
      isActive: kit.isActive,
      items: componentInputs,
      availability,
    };
  });
}

export async function createKit(input: z.infer<typeof CreateKitSchema>, tenantId: string) {
  const scopedTenant = assertTenantId(tenantId);
  const equipmentIds = input.items.map((i) => i.equipmentId);
  const found = await prisma.equipmentInventory.findMany({
    where: { id: { in: equipmentIds } },
    select: { id: true, tenantId: true },
  });
  for (const row of found) {
    assertSameTenant(row.tenantId, scopedTenant);
  }
  if (found.length !== new Set(equipmentIds).size) {
    throw new Error('EQUIPMENT_NOT_FOUND');
  }

  return prisma.equipmentKit.create({
    data: {
      tenantId: scopedTenant,
      code: input.code.toUpperCase(),
      name: input.name,
      description: input.description ?? null,
      dailyCents: input.dailyCents,
      isActive: input.isActive,
      items: {
        create: input.items.map((i) => ({
          equipmentId: i.equipmentId,
          quantity: i.quantity,
        })),
      },
    },
    include: { items: true },
  });
}

export async function deleteKit(id: string, tenantId: string) {
  const scopedTenant = assertTenantId(tenantId);
  const existing = await prisma.equipmentKit.findUnique({
    where: { id },
    select: { id: true, tenantId: true },
  });
  if (!existing) throw new Error('KIT_NOT_FOUND');
  assertSameTenant(existing.tenantId, scopedTenant);
  return prisma.equipmentKit.delete({ where: { id } });
}

export async function createSerializableReservation(
  input: z.infer<typeof CreateReservationSchema>,
  actorUserId: string,
  tenantId: string,
): Promise<
  | { readonly ok: true; readonly reservationId: string; readonly availability: EquipmentAvailabilityResult }
  | { readonly ok: false; readonly conflict: true; readonly availability: EquipmentAvailabilityResult }
> {
  const scopedTenant = assertTenantId(tenantId);
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);

  return prisma.$transaction(
    async (tx) => {
      const equipment = await tx.equipmentInventory.findUnique({
        where: { id: input.equipmentId },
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
      if (!equipment) throw new Error('EQUIPMENT_NOT_FOUND');
      assertSameTenant(equipment.tenantId, scopedTenant);

      const availability = computeSweepLineAvailability({
        equipmentId: equipment.id,
        quantityTotal: equipment.quantityTotal,
        bufferBeforeHours: equipment.bufferBeforeHours,
        bufferAfterHours: equipment.bufferAfterHours,
        startsAt,
        endsAt,
        requestedQty: input.quantity,
        reservations: equipment.reservations,
        subrents: equipment.subrentals,
        blockingIncidents: equipment.incidents,
        costCents: equipment.costCents,
        residualValueCents: equipment.residualValueCents,
        usefulLifeMonths: equipment.usefulLifeMonths,
      });

      const isCommitting = input.status !== 'DRAFT' && input.status !== 'CANCELLED';
      if (isCommitting && !availability.available && !input.allowShortfallDraft) {
        return { ok: false as const, conflict: true as const, availability };
      }

      const effectiveStatus = isCommitting && !availability.available ? 'DRAFT' : input.status;
      const { effectiveStart, effectiveEnd } = computeEffectiveWindow(
        startsAt,
        endsAt,
        equipment.bufferBeforeHours,
        equipment.bufferAfterHours,
      );
      const history: StatusHistoryEntry[] = appendStatusHistory([], effectiveStatus, actorUserId);

      const created = await tx.inventoryReservation.create({
        data: {
          tenantId: scopedTenant,
          eventId: input.eventId,
          waybillId: input.waybillId ?? null,
          equipmentId: equipment.id,
          quantity: input.quantity,
          startsAt,
          endsAt,
          effectiveStart,
          effectiveEnd,
          status: effectiveStatus,
          statusHistoryJson: history as unknown as Prisma.InputJsonValue,
        },
      });

      return { ok: true as const, reservationId: created.id, availability };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function listReservationsInWindow(
  windowStart: Date,
  windowEnd: Date,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  return prisma.inventoryReservation.findMany({
    where: scopeByTenant(scopedTenant, {
      status: { not: 'CANCELLED' },
      effectiveStart: { lt: windowEnd },
      effectiveEnd: { gt: windowStart },
    }),
    include: { equipment: { select: { modelName: true, sku: true } } },
    orderBy: { startsAt: 'asc' },
    take: 200,
  });
}

export interface ConflictRow {
  readonly equipmentId: string;
  readonly modelName: string;
  readonly sku: string | null;
  readonly category: string;
  readonly alternatives: string[];
  readonly availability: EquipmentAvailabilityResult;
}

export async function getConflictsAndShortagesOverview(
  windowStart: Date,
  windowEnd: Date,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const [items, subrentals, activeIncidentsCount] = await Promise.all([
    prisma.equipmentInventory.findMany({
      where: scopeByTenant(scopedTenant),
      include: {
        reservations: {
          where: scopeByTenant(scopedTenant, {
            status: { in: ['RESERVED', 'PREPARED', 'PICKED_UP'] },
            effectiveStart: { lt: windowEnd },
            effectiveEnd: { gt: windowStart },
          }),
        },
        subrentals: {
          where: scopeByTenant(scopedTenant, {
            status: { in: ['RECEIVED', 'IN_PROGRESS', 'TO_RECEIVE'] },
            pickupAt: { lt: windowEnd },
            returnAt: { gt: windowStart },
          }),
        },
        incidents: {
          where: scopeByTenant(scopedTenant, {
            blocksAvailability: true,
            status: { in: ['OPEN', 'WAITING', 'REPAIRING', 'LOST'] },
          }),
        },
      },
      orderBy: { modelName: 'asc' },
    }),
    prisma.subrentalOrder.findMany({
      where: scopeByTenant(scopedTenant),
      include: { equipment: { select: { modelName: true, sku: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.equipmentIncident.count({
      where: scopeByTenant(scopedTenant, {
        blocksAvailability: true,
        status: { in: ['OPEN', 'WAITING', 'REPAIRING', 'LOST'] },
      }),
    }),
  ]);

  const rows: ConflictRow[] = items.map((item) => {
    const peakRequested = item.reservations.reduce((m, r) => Math.max(m, r.quantity), 0);
    const availability = computeSweepLineAvailability({
      equipmentId: item.id,
      quantityTotal: item.quantityTotal,
      bufferBeforeHours: item.bufferBeforeHours,
      bufferAfterHours: item.bufferAfterHours,
      startsAt: windowStart,
      endsAt: windowEnd,
      requestedQty: Math.max(0, peakRequested > 0 ? 0 : item.minStock),
      reservations: item.reservations,
      subrents: item.subrentals,
      blockingIncidents: item.incidents,
      costCents: item.costCents,
      residualValueCents: item.residualValueCents,
      usefulLifeMonths: item.usefulLifeMonths,
    });
    return {
      equipmentId: item.id,
      modelName: item.modelName,
      sku: item.sku,
      category: item.category,
      alternatives: asStringArray(item.alternativesJson),
      availability,
    };
  });

  const shortages = rows.filter((r) => r.availability.minRemaining < 0 || r.availability.shortfall > 0);
  const missingUnits = shortages.reduce(
    (sum, r) =>
      sum + Math.max(r.availability.shortfall, r.availability.minRemaining < 0 ? Math.abs(r.availability.minRemaining) : 0),
    0,
  );

  return {
    tenantId: scopedTenant,
    windowStart: windowStart.toISOString(),
    windowEnd: windowEnd.toISOString(),
    summary: {
      totalItems: rows.length,
      shortageCount: shortages.length,
      missingUnits,
      activeIncidentsCount,
      activeSubrentalsCount: subrentals.filter(
        (s) => s.status === 'RECEIVED' || s.status === 'IN_PROGRESS' || s.status === 'TO_RECEIVE',
      ).length,
    },
    rows,
    subrentals: subrentals.map((s) => ({
      ...s,
      pickupAt: s.pickupAt.toISOString(),
      returnAt: s.returnAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
  };
}

export async function listIncidentsByTenant(tenantId: string) {
  const scopedTenant = assertTenantId(tenantId);
  return prisma.equipmentIncident.findMany({
    where: scopeByTenant(scopedTenant),
    include: { equipment: { select: { modelName: true, sku: true, serialNumber: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}

export async function createIncidentForTenant(
  input: z.infer<typeof CreateIncidentSchema>,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const eq = await prisma.equipmentInventory.findUnique({
    where: { id: input.equipmentId },
    select: { id: true, tenantId: true },
  });
  if (!eq) throw new Error('EQUIPMENT_NOT_FOUND');
  assertSameTenant(eq.tenantId, scopedTenant);

  const code = `INC-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  return prisma.equipmentIncident.create({
    data: {
      tenantId: scopedTenant,
      code,
      equipmentId: input.equipmentId,
      eventId: input.eventId ?? null,
      waybillId: input.waybillId ?? null,
      severity: input.severity,
      detectedIn: input.detectedIn,
      blocksAvailability: input.blocksAvailability,
      affectedQty: input.affectedQty,
      description: input.description,
      estimatedCostCents: input.estimatedCostCents ?? null,
      chargeToClient: input.chargeToClient,
      billableCents: input.billableCents ?? null,
      status: 'OPEN',
    },
  });
}

export async function updateIncidentForTenant(
  id: string,
  patch: Prisma.EquipmentIncidentUpdateInput,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const existing = await prisma.equipmentIncident.findUnique({
    where: { id },
    select: { id: true, tenantId: true },
  });
  if (!existing) throw new Error('INCIDENT_NOT_FOUND');
  assertSameTenant(existing.tenantId, scopedTenant);
  return prisma.equipmentIncident.update({ where: { id }, data: patch });
}

export async function listSubrentalsByTenant(tenantId: string) {
  const scopedTenant = assertTenantId(tenantId);
  return prisma.subrentalOrder.findMany({
    where: scopeByTenant(scopedTenant),
    include: { equipment: { select: { modelName: true, sku: true, category: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}

export async function createSubrentalForTenant(
  input: z.infer<typeof CreateSubrentalSchema>,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const eq = await prisma.equipmentInventory.findUnique({
    where: { id: input.equipmentId },
    select: { id: true, tenantId: true },
  });
  if (!eq) throw new Error('EQUIPMENT_NOT_FOUND');
  assertSameTenant(eq.tenantId, scopedTenant);

  return prisma.subrentalOrder.create({
    data: {
      tenantId: scopedTenant,
      eventId: input.eventId,
      equipmentId: input.equipmentId,
      providerFichaKey: input.providerFichaKey ?? null,
      supplierName: input.supplierName,
      quantity: input.quantity,
      supplierCostCents: input.supplierCostCents,
      pickupAt: new Date(input.pickupAt),
      returnAt: new Date(input.returnAt),
      status: input.status,
      notes: input.notes ?? null,
    },
  });
}

export async function updateSubrentalForTenant(
  input: z.infer<typeof UpdateSubrentalSchema>,
  tenantId: string,
) {
  const scopedTenant = assertTenantId(tenantId);
  const existing = await prisma.subrentalOrder.findUnique({
    where: { id: input.id },
    select: { id: true, tenantId: true },
  });
  if (!existing) throw new Error('SUBRENTAL_NOT_FOUND');
  assertSameTenant(existing.tenantId, scopedTenant);
  return prisma.subrentalOrder.update({
    where: { id: input.id },
    data: {
      status: input.status,
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });
}

/**
 * Consulta estrictamente privada de la BD interna `ProviderFicha` (11.450 filas)
 * para resolver subalquileres desde `/admin/almacen/conflictos`. Jamás expuesta al público.
 */
export async function searchPrivateProvidersForSubrental(query: string, category?: string) {
  const q = query.trim();
  if (q.length < 2) return [];
  return prisma.providerFicha.findMany({
    where: {
      AND: [
        {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { province: { contains: q, mode: 'insensitive' } },
            { municipality: { contains: q, mode: 'insensitive' } },
          ],
        },
        ...(category ? [{ category: { contains: category, mode: 'insensitive' as const } }] : []),
      ],
    },
    select: {
      key: true,
      name: true,
      category: true,
      province: true,
      municipality: true,
      phone: true,
    },
    take: 15,
    orderBy: { completeness: 'desc' },
  });
}
