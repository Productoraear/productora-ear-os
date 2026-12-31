import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: true });

import { prisma } from '@/lib/prisma';
import { CrossTenantError } from '@/modules/rental-erp/tenant-context';
import {
  computeSweepLineAvailability,
  resolveCollectionHierarchyChecklist,
} from '@/modules/rental-erp/engine';
import {
  SpacesStockDomainError,
  createAndExecuteStockTransfer,
  createCollection,
  createSerializedItem,
  createSpace,
  createUnavailability,
  createWarehouseLocation,
  getResourceCalendarOverview,
  getStockOperationsOverview,
  listSerializedItems,
  listSpacesOverview,
  recordStockAddition,
  recordStockCount,
  resolveItemCombinedChecklist,
  updateSerializedItem,
  updateSpace,
  updateUnavailabilityState,
} from '@/modules/rental-erp/spaces-stock-service';

async function run(): Promise<void> {
  // 1. Motor puro: Sweep-line con ResourceUnavailability
  const start = new Date('2027-07-01T10:00:00.000Z');
  const end = new Date('2027-07-03T10:00:00.000Z');
  const availBlocked = computeSweepLineAvailability({
    equipmentId: 'eq-1',
    quantityTotal: 3,
    bufferBeforeHours: 0,
    bufferAfterHours: 0,
    startsAt: start,
    endsAt: end,
    requestedQty: 2,
    reservations: [],
    subrents: [],
    blockingIncidents: [],
    unavailabilities: [
      {
        startsAt: new Date('2027-07-02T00:00:00.000Z'),
        endsAt: new Date('2027-07-02T23:00:00.000Z'),
        quantity: 2,
        state: 'active',
      },
      {
        startsAt: new Date('2027-07-01T00:00:00.000Z'),
        endsAt: new Date('2027-07-03T00:00:00.000Z'),
        quantity: 3,
        state: 'resolved', // no debe bloquear
      },
    ],
  });
  assert.equal(availBlocked.blockedByUnavailabilityQty, 2);
  assert.equal(availBlocked.minRemaining, 1);
  assert.equal(availBlocked.shortfall, 1);
  assert.equal(availBlocked.available, false);
  console.log('PASS [1/6] Sweep-line bloquea exactamente por ResourceUnavailability activa e ignora resolved');

  // 2. Herencia jerárquica de checklists (padre -> hijo -> artículo, sin duplicados)
  const merged = resolveCollectionHierarchyChecklist(
    [['Cable alimentación', 'Revisión estética'], ['Revisión estética', 'Prueba de sonido']],
    ['Funda acolchada', 'prueba de sonido'],
  );
  assert.equal(merged.length, 4);
  assert.deepEqual(
    merged.map((m) => m.label),
    ['Cable alimentación', 'Revisión estética', 'Prueba de sonido', 'Funda acolchada'],
  );
  console.log('PASS [2/6] Herencia combinada de checklists padre -> hijo -> artículo deduplicada');

  // 3. Roundtrip en Supabase con 2 tenants temporales
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-ops8-a-${suffix}`;
  const tenantB = `tmp-ops8-b-${suffix}`;

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'OPS8 Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'OPS8 Tenant B', planTier: 'PRO', isActive: true },
      ],
    });

    const parentCol = await createCollection(
      { name: 'Audio', entityType: 'item', checklistOut: ['Cable IEC', 'Estado chasis'] },
      tenantA,
    );
    const childCol = await createCollection(
      { name: 'Altavoces PA', entityType: 'item', parentId: parentCol.id, checklistOut: ['Rejilla frontal'] },
      tenantA,
    );
    assert.equal(childCol.depth, 1);
    assert.equal(childCol.path, 'audio/altavoces-pa');

    const eq = await prisma.equipmentInventory.create({
      data: {
        tenantId: tenantA,
        modelName: 'Bose Test OPS8',
        serialNumber: `SN-OPS8-${suffix}`,
        category: 'SOUND_PA',
        collectionId: childCol.id,
        quantityTotal: 5,
        dailyRateCents: 9000,
        checklistOutJson: ['Bolsa accesorios'],
      },
    });

    const resolved = await resolveItemCombinedChecklist(eq.id, tenantA);
    assert.equal(resolved.checklistOut.length, 4);
    console.log('PASS [3/6] RentalCollection jerárquico y checklist heredado resuelto desde BD');

    const ser = await createSerializedItem(
      {
        equipmentId: eq.id,
        code: `U-OPS8-${suffix}`,
        serialNumber: `SER-${suffix}`,
        status: 'available',
        condition: 'OK',
        inventoryType: 'rental',
        costCents: 120000,
        residualValueCents: 0,
        usefulLifeMonths: 60,
        ownedPercentBps: 5000,
        purchaseDate: '2026-01-01T00:00:00.000Z',
      },
      tenantA,
    );
    await updateSerializedItem({ id: ser.id, status: 'reserved' }, tenantA);
    const serList = await listSerializedItems(tenantA, eq.id);
    assert.equal(serList.length, 1);
    assert.ok(serList[0].ownedNetBookValueCents !== null && serList[0].ownedNetBookValueCents > 0);
    console.log('PASS [4/6] SerializedItem individual con depreciación lineal y ownedPercentBps');

    // Espacios + ubicaciones + entradas + recuento + transferencia atómica
    const wh1 = await createSpace({ name: `Nave Norte ${suffix}`, isWarehouse: true, dailyRateCents: 0, depositValueCents: 0, bufferBeforeHours: 0, bufferAfterHours: 0 }, tenantA);
    const wh2 = await createSpace({ name: `Nave Sur ${suffix}`, isWarehouse: true, dailyRateCents: 0, depositValueCents: 0, bufferBeforeHours: 0, bufferAfterHours: 0 }, tenantA);
    const sala = await createSpace({ name: `Sala Gala ${suffix}`, isWarehouse: false, capacity: 200, dailyRateCents: 45000, depositValueCents: 10000, bufferBeforeHours: 4, bufferAfterHours: 4 }, tenantA);
    assert.equal(sala.isWarehouse, false);
    const loc = await createWarehouseLocation({ spaceId: wh1.id, aisle: 'b', rack: '03', level: '2' }, tenantA);
    assert.equal(loc.code, 'PB-E03-N2');

    await recordStockAddition(
      { equipmentId: eq.id, spaceId: wh1.id, variantName: 'DEFAULT', stockType: 'rental', quantity: 10, unitCostCents: 50000, reason: 'Compra inicial' },
      tenantA,
      'ops8@test.local',
    );
    const cnt = await recordStockCount(
      { equipmentId: eq.id, spaceId: wh1.id, variantName: 'DEFAULT', stockType: 'rental', countedQty: 8, reason: 'Merma verificada' },
      tenantA,
      'ops8@test.local',
    );
    assert.equal(cnt.expectedQty, 10);
    assert.equal(cnt.deltaQty, -2);

    await createAndExecuteStockTransfer(
      { equipmentId: eq.id, fromSpaceId: wh1.id, toSpaceId: wh2.id, variantName: 'DEFAULT', stockType: 'rental', quantity: 3 },
      tenantA,
      'ops8@test.local',
    );
    await assert.rejects(
      () =>
        createAndExecuteStockTransfer(
          { equipmentId: eq.id, fromSpaceId: wh1.id, toSpaceId: wh2.id, variantName: 'DEFAULT', stockType: 'rental', quantity: 99 },
          tenantA,
        ),
      SpacesStockDomainError,
    );
    const opsA = await getStockOperationsOverview(tenantA);
    const entry1 = opsA.bulkEntries.find((b) => b.spaceId === wh1.id);
    const entry2 = opsA.bulkEntries.find((b) => b.spaceId === wh2.id);
    assert.equal(entry1?.quantity, 5);
    assert.equal(entry2?.quantity, 3);
    console.log('PASS [5/6] RentalSpace + WarehouseLocation + StockAddition + StockCount + StockTransfer atómico');

    // Indisponibilidad + aislamiento cross-tenant
    const blk = await createUnavailability(
      {
        resourceType: 'item',
        resourceId: eq.id,
        startsAt: new Date(Date.now() + 3600_000).toISOString(),
        endsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        quantity: 2,
        absenceType: 'maintenance',
      },
      tenantA,
    );
    const calA = await getResourceCalendarOverview(tenantA);
    const rowA = calA.itemRows.find((r) => r.id === eq.id);
    assert.equal(rowA?.blockedByUnavailabilityQty, 2);
    await updateUnavailabilityState({ id: blk.id, state: 'resolved' }, tenantA);

    const spacesB = await listSpacesOverview(tenantB);
    assert.equal(spacesB.collections.length, 0);
    await assert.rejects(() => updateSpace({ id: wh1.id, isActive: false }, tenantB), CrossTenantError);
    await assert.rejects(() => updateSerializedItem({ id: ser.id, status: 'lost' }, tenantB), CrossTenantError);
    await assert.rejects(() => updateUnavailabilityState({ id: blk.id, state: 'cancelled' }, tenantB), CrossTenantError);
    console.log('PASS [6/6] ResourceUnavailability integrada en calendario y aislamiento cross-tenant 100%');
  } finally {
    await prisma.resourceUnavailability.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.stockTransfer.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.stockCount.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.stockAddition.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.bulkStockEntry.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.serializedItem.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.warehouseLocation.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalSpace.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.equipmentInventory.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalCollection.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('VERIFY_RFC_OPS8_FAILED:', err);
  process.exit(1);
});
