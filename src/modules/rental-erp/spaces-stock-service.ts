import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  computeLinearDepreciation,
  computeSweepLineAvailability,
  resolveCollectionHierarchyChecklist,
} from '@/modules/rental-erp/engine';
import {
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';

// =========================================================================
// VOCABULARIOS CERRADOS (RFC-OPS-8 · Paridad Filmo OS)
// =========================================================================

export const COLLECTION_ENTITY_TYPES = ['item', 'space', 'vehicle', 'staff', 'service'] as const;
export const SERIALIZED_STATUSES = [
  'available',
  'reserved',
  'in_use',
  'maintenance',
  'damaged',
  'lost',
  'retired',
] as const;
export const INVENTORY_TYPES = ['rental', 'sale', 'consumable'] as const;
export const UNAVAILABILITY_RESOURCE_TYPES = ['item', 'serializedItem', 'space', 'vehicle', 'staff'] as const;
export const UNAVAILABILITY_STATES = ['active', 'resolved', 'cancelled'] as const;
export const UNAVAILABILITY_ABSENCE_TYPES = [
  'maintenance',
  'repair',
  'internal_use',
  'inspection',
  'blocked',
  'other',
] as const;

export class SpacesStockDomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'SpacesStockDomainError';
    this.code = code;
    this.status = status;
  }
}

function slugSegment(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'grupo';
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
}

function parseDate(raw: string): Date {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    throw new SpacesStockDomainError('INVALID_DATE', `Fecha inválida: ${raw}`, 400);
  }
  return d;
}

// =========================================================================
// SCHEMAS ZOD .STRICT()
// =========================================================================

export const CreateCollectionSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    entityType: z.enum(COLLECTION_ENTITY_TYPES).default('item'),
    parentId: z.string().trim().max(120).optional().nullable(),
    checklistOut: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
    checklistIn: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
  })
  .strict();

export const CreateSerializedItemSchema = z
  .object({
    equipmentId: z.string().min(1),
    code: z.string().trim().min(2).max(80),
    serialNumber: z.string().trim().max(80).optional().nullable(),
    status: z.enum(SERIALIZED_STATUSES).default('available'),
    condition: z.enum(['OK', 'FAIR', 'DAMAGED', 'RETIRED']).default('OK'),
    inventoryType: z.enum(INVENTORY_TYPES).default('rental'),
    variantName: z.string().trim().max(80).optional().nullable(),
    warehouseId: z.string().trim().max(120).optional().nullable(),
    locationId: z.string().trim().max(120).optional().nullable(),
    costCents: z.number().int().min(0).max(500_000_000).optional().nullable(),
    residualValueCents: z.number().int().min(0).max(500_000_000).default(0),
    usefulLifeMonths: z.number().int().min(1).max(360).default(60),
    ownedPercentBps: z.number().int().min(0).max(10_000).default(10_000),
    purchaseDate: z.string().optional().nullable(),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const UpdateSerializedItemSchema = z
  .object({
    id: z.string().min(1),
    status: z.enum(SERIALIZED_STATUSES).optional(),
    condition: z.enum(['OK', 'FAIR', 'DAMAGED', 'RETIRED']).optional(),
    warehouseId: z.string().trim().max(120).optional().nullable(),
    locationId: z.string().trim().max(120).optional().nullable(),
    currentOrderId: z.string().trim().max(120).optional().nullable(),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const CreateSpaceSchema = z
  .object({
    name: z.string().trim().min(2).max(140),
    internalReference: z.string().trim().max(60).optional().nullable(),
    isWarehouse: z.boolean().default(false),
    collectionId: z.string().trim().max(120).optional().nullable(),
    building: z.string().trim().max(100).optional().nullable(),
    floor: z.number().int().min(-10).max(120).optional().nullable(),
    locationLabel: z.string().trim().max(200).optional().nullable(),
    description: z.string().trim().max(600).optional().nullable(),
    capacity: z.number().int().min(0).max(100_000).optional().nullable(),
    areaM2: z.number().finite().min(0).max(100_000).optional().nullable(),
    dimensions: z.string().trim().max(80).optional().nullable(),
    dailyRateCents: z.number().int().min(0).max(500_000_000).default(0),
    depositValueCents: z.number().int().min(0).max(500_000_000).default(0),
    bufferBeforeHours: z.number().int().min(0).max(240).default(0),
    bufferAfterHours: z.number().int().min(0).max(240).default(0),
  })
  .strict();

export const UpdateSpaceSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(2).max(140).optional(),
    isWarehouse: z.boolean().optional(),
    isActive: z.boolean().optional(),
    capacity: z.number().int().min(0).max(100_000).optional().nullable(),
    dailyRateCents: z.number().int().min(0).max(500_000_000).optional(),
  })
  .strict();

export const CreateWarehouseLocationSchema = z
  .object({
    spaceId: z.string().min(1),
    aisle: z.string().trim().min(1).max(20),
    rack: z.string().trim().min(1).max(20),
    level: z.string().trim().min(1).max(20),
    notes: z.string().trim().max(240).optional().nullable(),
  })
  .strict();

export const RecordStockAdditionSchema = z
  .object({
    equipmentId: z.string().min(1),
    spaceId: z.string().min(1),
    locationId: z.string().trim().max(120).optional().nullable(),
    variantName: z.string().trim().min(1).max(80).default('DEFAULT'),
    stockType: z.enum(INVENTORY_TYPES).default('rental'),
    quantity: z.number().int().min(1).max(10_000),
    unitCostCents: z.number().int().min(0).max(500_000_000).default(0),
    reason: z.string().trim().min(2).max(240).default('Entrada de stock'),
    referenceCode: z.string().trim().max(80).optional().nullable(),
  })
  .strict();

export const RecordStockCountSchema = z
  .object({
    equipmentId: z.string().min(1),
    spaceId: z.string().min(1),
    variantName: z.string().trim().min(1).max(80).default('DEFAULT'),
    stockType: z.enum(INVENTORY_TYPES).default('rental'),
    countedQty: z.number().int().min(0).max(100_000),
    reason: z.string().trim().min(2).max(240),
  })
  .strict();

export const CreateStockTransferSchema = z
  .object({
    equipmentId: z.string().min(1),
    fromSpaceId: z.string().min(1),
    toSpaceId: z.string().min(1),
    variantName: z.string().trim().min(1).max(80).default('DEFAULT'),
    stockType: z.enum(INVENTORY_TYPES).default('rental'),
    quantity: z.number().int().min(1).max(10_000),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const CreateUnavailabilitySchema = z
  .object({
    resourceType: z.enum(UNAVAILABILITY_RESOURCE_TYPES),
    resourceId: z.string().min(1),
    resourceName: z.string().trim().max(160).optional().nullable(),
    startsAt: z.string().min(4),
    endsAt: z.string().min(4),
    quantity: z.number().int().min(1).max(10_000).default(1),
    absenceType: z.enum(UNAVAILABILITY_ABSENCE_TYPES).default('maintenance'),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .strict();

export const UpdateUnavailabilityStateSchema = z
  .object({
    id: z.string().min(1),
    state: z.enum(UNAVAILABILITY_STATES),
  })
  .strict();

// =========================================================================
// COLECCIONES JERÁRQUICAS Y CHECKLISTS HEREDADOS
// =========================================================================

export async function listCollections(tenantId: string, entityType?: string) {
  const tid = assertTenantId(tenantId);
  return prisma.rentalCollection.findMany({
    where: scopeByTenant(tid, entityType ? { entityType } : undefined),
    orderBy: [{ entityType: 'asc' }, { path: 'asc' }],
  });
}

export async function createCollection(
  input: z.infer<typeof CreateCollectionSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  let depth = 0;
  let path = slugSegment(input.name);

  if (input.parentId) {
    const parent = await prisma.rentalCollection.findUnique({ where: { id: input.parentId } });
    if (!parent) {
      throw new SpacesStockDomainError('PARENT_COLLECTION_NOT_FOUND', 'Colección padre no encontrada.', 404);
    }
    assertSameTenant(parent.tenantId, tid);
    depth = parent.depth + 1;
    path = `${parent.path}/${slugSegment(input.name)}`;
  }

  return prisma.rentalCollection.create({
    data: {
      tenantId: tid,
      name: input.name,
      path,
      entityType: input.entityType,
      parentId: input.parentId ?? null,
      depth,
      checklistOutJson: input.checklistOut ?? [],
      checklistInJson: input.checklistIn ?? [],
    },
  });
}

export async function resolveItemCombinedChecklist(equipmentId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const item = await prisma.equipmentInventory.findUnique({ where: { id: equipmentId } });
  if (!item) throw new SpacesStockDomainError('ITEM_NOT_FOUND', 'Artículo no encontrado.', 404);
  assertSameTenant(item.tenantId, tid);

  const outChain: string[][] = [];
  const inChain: string[][] = [];
  let cursor = item.collectionId;
  const guard = new Set<string>();

  while (cursor && !guard.has(cursor)) {
    guard.add(cursor);
    const col = await prisma.rentalCollection.findUnique({ where: { id: cursor } });
    if (!col || col.tenantId !== tid) break;
    outChain.unshift(asStringArray(col.checklistOutJson));
    inChain.unshift(asStringArray(col.checklistInJson));
    cursor = col.parentId;
  }

  return {
    equipmentId: item.id,
    modelName: item.modelName,
    checklistOut: resolveCollectionHierarchyChecklist(outChain, asStringArray(item.checklistOutJson)),
    checklistIn: resolveCollectionHierarchyChecklist(inChain, asStringArray(item.checklistInJson)),
  };
}

// =========================================================================
// SERIALIZADOS INDIVIDUALES (QR/SN + AMORTIZACIÓN POR UNIDAD)
// =========================================================================

export async function listSerializedItems(tenantId: string, equipmentId?: string) {
  const tid = assertTenantId(tenantId);
  const rows = await prisma.serializedItem.findMany({
    where: scopeByTenant(tid, equipmentId ? { equipmentId } : undefined),
    include: { equipment: { select: { id: true, modelName: true, sku: true, category: true } } },
    orderBy: [{ equipmentId: 'asc' }, { code: 'asc' }],
    take: 300,
  });

  return rows.map((r) => {
    const dep = computeLinearDepreciation({
      costCents: r.costCents,
      residualValueCents: r.residualValueCents,
      usefulLifeMonths: r.usefulLifeMonths,
      purchaseDate: r.purchaseDate ?? r.depreciationStartDate,
    });
    const ownedNetBookValueCents = dep
      ? Math.round((dep.netBookValueCents * r.ownedPercentBps) / 10_000)
      : null;
    return {
      ...r,
      purchaseDate: r.purchaseDate?.toISOString() ?? null,
      depreciationStartDate: r.depreciationStartDate?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      depreciation: dep,
      ownedNetBookValueCents,
    };
  });
}

export async function createSerializedItem(
  input: z.infer<typeof CreateSerializedItemSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const eq = await prisma.equipmentInventory.findUnique({ where: { id: input.equipmentId } });
  if (!eq) throw new SpacesStockDomainError('ITEM_NOT_FOUND', 'Artículo no encontrado.', 404);
  assertSameTenant(eq.tenantId, tid);

  if (input.warehouseId) {
    const sp = await prisma.rentalSpace.findUnique({ where: { id: input.warehouseId } });
    if (!sp) throw new SpacesStockDomainError('SPACE_NOT_FOUND', 'Almacén no encontrado.', 404);
    assertSameTenant(sp.tenantId, tid);
  }

  const purchaseDate = input.purchaseDate ? parseDate(input.purchaseDate) : null;

  return prisma.serializedItem.create({
    data: {
      tenantId: tid,
      equipmentId: eq.id,
      code: input.code,
      serialNumber: input.serialNumber ?? null,
      status: input.status,
      condition: input.condition,
      inventoryType: input.inventoryType,
      variantName: input.variantName ?? null,
      warehouseId: input.warehouseId ?? null,
      locationId: input.locationId ?? null,
      costCents: input.costCents ?? null,
      residualValueCents: input.residualValueCents,
      usefulLifeMonths: input.usefulLifeMonths,
      ownedPercentBps: input.ownedPercentBps,
      purchaseDate,
      depreciationStartDate: purchaseDate,
      notes: input.notes ?? null,
    },
  });
}

export async function updateSerializedItem(
  input: z.infer<typeof UpdateSerializedItemSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.serializedItem.findUnique({ where: { id: input.id } });
  if (!existing) throw new SpacesStockDomainError('SERIALIZED_NOT_FOUND', 'Unidad serializada no encontrada.', 404);
  assertSameTenant(existing.tenantId, tid);

  return prisma.serializedItem.update({
    where: { id: existing.id },
    data: {
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.condition !== undefined ? { condition: input.condition } : {}),
      ...(input.warehouseId !== undefined ? { warehouseId: input.warehouseId } : {}),
      ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
      ...(input.currentOrderId !== undefined ? { currentOrderId: input.currentOrderId } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });
}

// =========================================================================
// ESPACIOS, ALMACENES (isWarehouse) Y UBICACIONES INTERNAS
// =========================================================================

export async function ensureDefaultWarehouse(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.rentalSpace.findFirst({
    where: scopeByTenant(tid, { isWarehouse: true }),
    orderBy: { createdAt: 'asc' },
  });
  if (existing) return existing;

  return prisma.rentalSpace.create({
    data: {
      tenantId: tid,
      name: 'Almacén Central',
      internalReference: 'WH-01',
      isWarehouse: true,
      locationLabel: 'Nave principal',
      isActive: true,
    },
  });
}

export async function listSpacesOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  await ensureDefaultWarehouse(tid);
  const [spaces, collections] = await Promise.all([
    prisma.rentalSpace.findMany({
      where: scopeByTenant(tid),
      include: {
        collection: { select: { id: true, name: true, path: true } },
        locations: { orderBy: { code: 'asc' } },
        bulkEntries: { select: { quantity: true } },
      },
      orderBy: [{ isWarehouse: 'desc' }, { name: 'asc' }],
    }),
    listCollections(tid),
  ]);

  return {
    tenantId: tid,
    spaces: spaces.map((s) => ({
      ...s,
      totalBulkUnits: s.bulkEntries.reduce((sum, b) => sum + b.quantity, 0),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
      locations: s.locations.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
    })),
    collections,
    summary: {
      totalSpaces: spaces.length,
      warehousesCount: spaces.filter((s) => s.isWarehouse).length,
      rentableSpacesCount: spaces.filter((s) => !s.isWarehouse).length,
      totalLocations: spaces.reduce((a, s) => a + s.locations.length, 0),
    },
  };
}

export async function createSpace(input: z.infer<typeof CreateSpaceSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  if (input.collectionId) {
    const col = await prisma.rentalCollection.findUnique({ where: { id: input.collectionId } });
    if (!col) throw new SpacesStockDomainError('COLLECTION_NOT_FOUND', 'Colección no encontrada.', 404);
    assertSameTenant(col.tenantId, tid);
  }
  return prisma.rentalSpace.create({
    data: {
      tenantId: tid,
      name: input.name,
      internalReference: input.internalReference ?? null,
      isWarehouse: input.isWarehouse,
      collectionId: input.collectionId ?? null,
      building: input.building ?? null,
      floor: input.floor ?? null,
      locationLabel: input.locationLabel ?? null,
      description: input.description ?? null,
      capacity: input.capacity ?? null,
      areaM2: input.areaM2 ?? null,
      dimensions: input.dimensions ?? null,
      dailyRateCents: input.dailyRateCents,
      depositValueCents: input.depositValueCents,
      bufferBeforeHours: input.bufferBeforeHours,
      bufferAfterHours: input.bufferAfterHours,
    },
  });
}

export async function updateSpace(input: z.infer<typeof UpdateSpaceSchema>, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const sp = await prisma.rentalSpace.findUnique({ where: { id: input.id } });
  if (!sp) throw new SpacesStockDomainError('SPACE_NOT_FOUND', 'Espacio no encontrado.', 404);
  assertSameTenant(sp.tenantId, tid);
  return prisma.rentalSpace.update({
    where: { id: sp.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.isWarehouse !== undefined ? { isWarehouse: input.isWarehouse } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
      ...(input.dailyRateCents !== undefined ? { dailyRateCents: input.dailyRateCents } : {}),
    },
  });
}

export async function createWarehouseLocation(
  input: z.infer<typeof CreateWarehouseLocationSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const space = await prisma.rentalSpace.findUnique({ where: { id: input.spaceId } });
  if (!space) throw new SpacesStockDomainError('SPACE_NOT_FOUND', 'Almacén no encontrado.', 404);
  assertSameTenant(space.tenantId, tid);
  const code = `P${input.aisle.toUpperCase()}-E${input.rack.toUpperCase()}-N${input.level.toUpperCase()}`;
  return prisma.warehouseLocation.create({
    data: {
      tenantId: tid,
      spaceId: space.id,
      aisle: input.aisle,
      rack: input.rack,
      level: input.level,
      code,
      notes: input.notes ?? null,
    },
  });
}

// =========================================================================
// STOCK A BULTOS, ENTRADAS, RECUENTOS Y TRANSFERENCIAS SERIALIZABLES
// =========================================================================

export async function getStockOperationsOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  await ensureDefaultWarehouse(tid);
  const [serializedItems, bulkEntries, additions, counts, transfers, spaces, equipment] =
    await Promise.all([
      listSerializedItems(tid),
      prisma.bulkStockEntry.findMany({
        where: scopeByTenant(tid),
        include: {
          equipment: { select: { id: true, modelName: true, sku: true } },
          space: { select: { id: true, name: true, isWarehouse: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 200,
      }),
      prisma.stockAddition.findMany({
        where: scopeByTenant(tid),
        include: { equipment: { select: { id: true, modelName: true, sku: true } } },
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
      prisma.stockCount.findMany({
        where: scopeByTenant(tid),
        include: { equipment: { select: { id: true, modelName: true, sku: true } } },
        orderBy: { countedAt: 'desc' },
        take: 150,
      }),
      prisma.stockTransfer.findMany({
        where: scopeByTenant(tid),
        include: { equipment: { select: { id: true, modelName: true, sku: true } } },
        orderBy: { transferredAt: 'desc' },
        take: 150,
      }),
      prisma.rentalSpace.findMany({
        where: scopeByTenant(tid),
        select: { id: true, name: true, isWarehouse: true },
        orderBy: { name: 'asc' },
      }),
      prisma.equipmentInventory.findMany({
        where: scopeByTenant(tid),
        select: { id: true, modelName: true, sku: true, quantityTotal: true },
        orderBy: { modelName: 'asc' },
      }),
    ]);

  const spaceMap = new Map(spaces.map((s) => [s.id, s.name]));

  return {
    tenantId: tid,
    serializedItems,
    bulkEntries: bulkEntries.map((b) => ({
      ...b,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    })),
    additions: additions.map((a) => ({
      ...a,
      spaceName: spaceMap.get(a.spaceId) ?? '—',
      createdAt: a.createdAt.toISOString(),
    })),
    counts: counts.map((c) => ({
      ...c,
      spaceName: spaceMap.get(c.spaceId) ?? '—',
      countedAt: c.countedAt.toISOString(),
    })),
    transfers: transfers.map((t) => ({
      ...t,
      fromSpaceName: spaceMap.get(t.fromSpaceId) ?? '—',
      toSpaceName: spaceMap.get(t.toSpaceId) ?? '—',
      transferredAt: t.transferredAt.toISOString(),
    })),
    spaces,
    equipment,
  };
}

export async function recordStockAddition(
  input: z.infer<typeof RecordStockAdditionSchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const [eq, space] = await Promise.all([
        tx.equipmentInventory.findUnique({ where: { id: input.equipmentId } }),
        tx.rentalSpace.findUnique({ where: { id: input.spaceId } }),
      ]);
      if (!eq) throw new SpacesStockDomainError('ITEM_NOT_FOUND', 'Artículo no encontrado.', 404);
      if (!space) throw new SpacesStockDomainError('SPACE_NOT_FOUND', 'Almacén no encontrado.', 404);
      assertSameTenant(eq.tenantId, tid);
      assertSameTenant(space.tenantId, tid);

      const entry = await tx.bulkStockEntry.upsert({
        where: {
          tenantId_equipmentId_spaceId_variantName_stockType: {
            tenantId: tid,
            equipmentId: eq.id,
            spaceId: space.id,
            variantName: input.variantName,
            stockType: input.stockType,
          },
        },
        create: {
          tenantId: tid,
          equipmentId: eq.id,
          spaceId: space.id,
          locationId: input.locationId ?? null,
          variantName: input.variantName,
          stockType: input.stockType,
          quantity: input.quantity,
        },
        update: {
          quantity: { increment: input.quantity },
        },
      });

      const addition = await tx.stockAddition.create({
        data: {
          tenantId: tid,
          equipmentId: eq.id,
          spaceId: space.id,
          locationId: input.locationId ?? null,
          quantity: input.quantity,
          unitCostCents: input.unitCostCents,
          reason: input.reason,
          referenceCode: input.referenceCode ?? null,
          actorEmail: actorEmail ?? null,
        },
      });

      return { entry, addition };
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function recordStockCount(
  input: z.infer<typeof RecordStockCountSchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      const [eq, space] = await Promise.all([
        tx.equipmentInventory.findUnique({ where: { id: input.equipmentId } }),
        tx.rentalSpace.findUnique({ where: { id: input.spaceId } }),
      ]);
      if (!eq) throw new SpacesStockDomainError('ITEM_NOT_FOUND', 'Artículo no encontrado.', 404);
      if (!space) throw new SpacesStockDomainError('SPACE_NOT_FOUND', 'Almacén no encontrado.', 404);
      assertSameTenant(eq.tenantId, tid);
      assertSameTenant(space.tenantId, tid);

      const existing = await tx.bulkStockEntry.findUnique({
        where: {
          tenantId_equipmentId_spaceId_variantName_stockType: {
            tenantId: tid,
            equipmentId: eq.id,
            spaceId: space.id,
            variantName: input.variantName,
            stockType: input.stockType,
          },
        },
      });
      const expectedQty = existing?.quantity ?? 0;
      const deltaQty = input.countedQty - expectedQty;

      await tx.bulkStockEntry.upsert({
        where: {
          tenantId_equipmentId_spaceId_variantName_stockType: {
            tenantId: tid,
            equipmentId: eq.id,
            spaceId: space.id,
            variantName: input.variantName,
            stockType: input.stockType,
          },
        },
        create: {
          tenantId: tid,
          equipmentId: eq.id,
          spaceId: space.id,
          variantName: input.variantName,
          stockType: input.stockType,
          quantity: input.countedQty,
        },
        update: {
          quantity: input.countedQty,
        },
      });

      const count = await tx.stockCount.create({
        data: {
          tenantId: tid,
          equipmentId: eq.id,
          spaceId: space.id,
          expectedQty,
          countedQty: input.countedQty,
          deltaQty,
          reason: input.reason,
          actorEmail: actorEmail ?? null,
        },
      });

      return count;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function createAndExecuteStockTransfer(
  input: z.infer<typeof CreateStockTransferSchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  if (input.fromSpaceId === input.toSpaceId) {
    throw new SpacesStockDomainError('SAME_SPACE', 'El almacén de origen y destino deben ser distintos.', 400);
  }

  return prisma.$transaction(
    async (tx) => {
      const [eq, fromSpace, toSpace] = await Promise.all([
        tx.equipmentInventory.findUnique({ where: { id: input.equipmentId } }),
        tx.rentalSpace.findUnique({ where: { id: input.fromSpaceId } }),
        tx.rentalSpace.findUnique({ where: { id: input.toSpaceId } }),
      ]);
      if (!eq) throw new SpacesStockDomainError('ITEM_NOT_FOUND', 'Artículo no encontrado.', 404);
      if (!fromSpace || !toSpace) {
        throw new SpacesStockDomainError('SPACE_NOT_FOUND', 'Almacén de origen o destino no encontrado.', 404);
      }
      assertSameTenant(eq.tenantId, tid);
      assertSameTenant(fromSpace.tenantId, tid);
      assertSameTenant(toSpace.tenantId, tid);

      const src = await tx.bulkStockEntry.findUnique({
        where: {
          tenantId_equipmentId_spaceId_variantName_stockType: {
            tenantId: tid,
            equipmentId: eq.id,
            spaceId: fromSpace.id,
            variantName: input.variantName,
            stockType: input.stockType,
          },
        },
      });

      if (!src || src.quantity < input.quantity) {
        throw new SpacesStockDomainError(
          'INSUFFICIENT_SOURCE_STOCK',
          `Stock insuficiente en ${fromSpace.name}. Disponible: ${src?.quantity ?? 0}.`,
          409,
        );
      }

      await tx.bulkStockEntry.update({
        where: { id: src.id },
        data: { quantity: { decrement: input.quantity } },
      });

      await tx.bulkStockEntry.upsert({
        where: {
          tenantId_equipmentId_spaceId_variantName_stockType: {
            tenantId: tid,
            equipmentId: eq.id,
            spaceId: toSpace.id,
            variantName: input.variantName,
            stockType: input.stockType,
          },
        },
        create: {
          tenantId: tid,
          equipmentId: eq.id,
          spaceId: toSpace.id,
          variantName: input.variantName,
          stockType: input.stockType,
          quantity: input.quantity,
        },
        update: {
          quantity: { increment: input.quantity },
        },
      });

      const code = `TRF-${new Date().getUTCFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;
      return tx.stockTransfer.create({
        data: {
          tenantId: tid,
          code,
          equipmentId: eq.id,
          fromSpaceId: fromSpace.id,
          toSpaceId: toSpace.id,
          quantity: input.quantity,
          status: 'completed',
          notes: input.notes ?? null,
          actorEmail: actorEmail ?? null,
        },
      });
    },
    { isolationLevel: 'Serializable' },
  );
}

// =========================================================================
// INDISPONIBILIDADES Y CALENDARIO DE ARTÍCULOS / VEHÍCULOS
// =========================================================================

export async function listUnavailabilities(tenantId: string, resourceType?: string) {
  const tid = assertTenantId(tenantId);
  const rows = await prisma.resourceUnavailability.findMany({
    where: scopeByTenant(tid, resourceType ? { resourceType } : undefined),
    orderBy: { startsAt: 'asc' },
    take: 250,
  });
  return rows.map((r) => ({
    ...r,
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function createUnavailability(
  input: z.infer<typeof CreateUnavailabilitySchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const startsAt = parseDate(input.startsAt);
  const endsAt = parseDate(input.endsAt);
  if (endsAt <= startsAt) {
    throw new SpacesStockDomainError('INVALID_RANGE', 'La fecha de fin debe ser posterior al inicio.', 400);
  }

  let resolvedName = input.resourceName ?? null;
  if (input.resourceType === 'item') {
    const eq = await prisma.equipmentInventory.findUnique({ where: { id: input.resourceId } });
    if (!eq) throw new SpacesStockDomainError('ITEM_NOT_FOUND', 'Artículo no encontrado.', 404);
    assertSameTenant(eq.tenantId, tid);
    resolvedName = resolvedName ?? eq.modelName;
  } else if (input.resourceType === 'vehicle') {
    const v = await prisma.fleetUnit.findUnique({ where: { id: input.resourceId } });
    if (!v) throw new SpacesStockDomainError('VEHICLE_NOT_FOUND', 'Vehículo no encontrado.', 404);
    assertSameTenant(v.tenantId, tid);
    resolvedName = resolvedName ?? v.name ?? v.unitCode ?? 'Vehículo';
  } else if (input.resourceType === 'space') {
    const sp = await prisma.rentalSpace.findUnique({ where: { id: input.resourceId } });
    if (!sp) throw new SpacesStockDomainError('SPACE_NOT_FOUND', 'Espacio no encontrado.', 404);
    assertSameTenant(sp.tenantId, tid);
    resolvedName = resolvedName ?? sp.name;
  }

  return prisma.resourceUnavailability.create({
    data: {
      tenantId: tid,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      resourceName: resolvedName,
      startsAt,
      endsAt,
      quantity: input.quantity,
      state: 'active',
      absenceType: input.absenceType,
      notes: input.notes ?? null,
    },
  });
}

export async function updateUnavailabilityState(
  input: z.infer<typeof UpdateUnavailabilityStateSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.resourceUnavailability.findUnique({ where: { id: input.id } });
  if (!existing) throw new SpacesStockDomainError('UNAVAILABILITY_NOT_FOUND', 'Bloqueo no encontrado.', 404);
  assertSameTenant(existing.tenantId, tid);
  return prisma.resourceUnavailability.update({
    where: { id: existing.id },
    data: { state: input.state },
  });
}

export async function getResourceCalendarOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const now = new Date();
  const windowEnd = new Date(now.getTime() + 14 * 86_400_000);

  const [items, vehicles, unavailabilities] = await Promise.all([
    prisma.equipmentInventory.findMany({
      where: scopeByTenant(tid),
      include: {
        reservations: {
          where: { effectiveEnd: { gte: now }, effectiveStart: { lte: windowEnd } },
        },
        subrentals: {
          where: { returnAt: { gte: now }, pickupAt: { lte: windowEnd } },
        },
        incidents: {
          where: { blocksAvailability: true },
        },
      },
      orderBy: { modelName: 'asc' },
      take: 100,
    }),
    prisma.fleetUnit.findMany({
      where: scopeByTenant(tid),
      orderBy: { name: 'asc' },
      take: 100,
    }),
    listUnavailabilities(tid),
  ]);

  const itemRows = items.map((item) => {
    const itemUnavail = unavailabilities
      .filter((u) => u.resourceType === 'item' && u.resourceId === item.id)
      .map((u) => ({
        startsAt: new Date(u.startsAt),
        endsAt: new Date(u.endsAt),
        quantity: u.quantity,
        state: u.state,
      }));
    const availability = computeSweepLineAvailability({
      equipmentId: item.id,
      quantityTotal: item.quantityTotal,
      bufferBeforeHours: item.bufferBeforeHours,
      bufferAfterHours: item.bufferAfterHours,
      startsAt: now,
      endsAt: windowEnd,
      requestedQty: 1,
      reservations: item.reservations,
      subrents: item.subrentals,
      blockingIncidents: item.incidents,
      unavailabilities: itemUnavail,
    });
    return {
      id: item.id,
      name: item.modelName,
      sku: item.sku,
      quantityTotal: item.quantityTotal,
      available: availability.available,
      minRemaining: availability.minRemaining,
      blockedByUnavailabilityQty: availability.blockedByUnavailabilityQty,
      blockedByIncidentQty: availability.blockedByIncidentQty,
    };
  });

  const vehicleRows = vehicles.map((v) => {
    const activeBlocks = unavailabilities.filter(
      (u) => u.resourceType === 'vehicle' && u.resourceId === v.id && u.state === 'active',
    );
    return {
      id: v.id,
      name: v.name ?? v.unitCode ?? 'Vehículo',
      registrationNumber: v.registrationNumber,
      status: v.status,
      activeBlocksCount: activeBlocks.length,
    };
  });

  return {
    tenantId: tid,
    itemRows,
    vehicleRows,
    unavailabilities,
    window: {
      from: now.toISOString(),
      to: windowEnd.toISOString(),
    },
  };
}

// Re-export Prisma helper safely if needed
export { Prisma };
