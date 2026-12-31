import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

// Cargar .env y sobrescribir con .env.local (igual que scripts de BD Supabase)
const envPath = path.resolve(process.cwd(), '.env');
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: true });

import { prisma } from '@/lib/prisma';
import {
  CrossTenantError,
  ROOT_TENANT_ID,
  assertSameTenant,
  assertTenantId,
  createInventoryItem,
  createSerializableReservation,
  deleteInventoryItem,
  listAlbaranesWithReservations,
  listInventoryWithMetrics,
  scopeByTenant,
  updateInventoryItem,
} from '@/modules/rental-erp';

function assertCrossTenantThrown(err: unknown, label: string): void {
  assert.ok(
    err instanceof CrossTenantError && err.code === 'CROSS_TENANT_FORBIDDEN',
    `[${label}] Se esperaba CrossTenantError('CROSS_TENANT_FORBIDDEN'), recibido: ${String(err)}`,
  );
}

async function run(): Promise<void> {
  let passed = 0;

  // 1. Pruebas unitarias de contexto y protección anti-overwrite
  assert.equal(assertTenantId('ear-core'), 'ear-core');
  assert.throws(() => assertTenantId(''), /INVALID_TENANT_ID/);
  assert.throws(() => assertTenantId('bad tenant!'), /INVALID_TENANT_ID/);
  passed += 1;
  console.log('PASS [1/6] assertTenantId valida formato estricto');

  const scoped = scopeByTenant('tenant-a', { tenantId: 'tenant-evil', isAvailable: true });
  assert.equal(scoped.tenantId, 'tenant-a', 'scopeByTenant DEBE sobrescribir tenantId del caller');
  assert.equal(scoped.isAvailable, true);
  passed += 1;
  console.log('PASS [2/6] scopeByTenant bloquea spoofing de tenantId en where');

  assertSameTenant('tenant-a', 'tenant-a');
  let syncErr: unknown;
  try {
    assertSameTenant('tenant-b', 'tenant-a');
  } catch (e) {
    syncErr = e;
  }
  assertCrossTenantThrown(syncErr, 'assertSameTenant');
  passed += 1;
  console.log('PASS [3/6] assertSameTenant lanza CROSS_TENANT_FORBIDDEN');

  // 2. Roundtrip real en Supabase con 2 tenants temporales (limpieza garantizada)
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-org-a-${suffix}`;
  const tenantB = `tmp-org-b-${suffix}`;
  let itemAId: string | null = null;
  let itemBId: string | null = null;
  let waybillAId: string | null = null;

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'Test Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'Test Tenant B', planTier: 'PRO', isActive: true },
      ],
    });

    const itemA = await createInventoryItem(
      {
        modelName: 'Altavoz Aislado A',
        serialNumber: `SN-A-${suffix}`,
        sku: `SKU-A-${suffix}`,
        category: 'SOUND_PA',
        suitableForPax: 200,
        isSerialized: true,
        quantityTotal: 2,
        minStock: 0,
        bufferBeforeHours: 4,
        bufferAfterHours: 4,
        usefulLifeMonths: 60,
        residualValueCents: 0,
        dailyRateCents: 9000,
        condition: 'OK',
      },
      tenantA,
    );
    itemAId = itemA.id;

    const itemB = await createInventoryItem(
      {
        modelName: 'Altavoz Aislado B',
        serialNumber: `SN-B-${suffix}`,
        sku: `SKU-B-${suffix}`,
        category: 'SOUND_PA',
        suitableForPax: 200,
        isSerialized: true,
        quantityTotal: 2,
        minStock: 0,
        bufferBeforeHours: 4,
        bufferAfterHours: 4,
        usefulLifeMonths: 60,
        residualValueCents: 0,
        dailyRateCents: 12000,
        condition: 'OK',
      },
      tenantB,
    );
    itemBId = itemB.id;

    const listA = await listInventoryWithMetrics(tenantA);
    const listB = await listInventoryWithMetrics(tenantB);
    assert.equal(listA.length, 1);
    assert.equal(listB.length, 1);
    assert.equal(listA[0].id, itemAId);
    assert.equal(listB[0].id, itemBId);
    passed += 1;
    console.log('PASS [4/6] Listados aislados por tenant (A=1, B=1, cero cruce)');

    // Mutación cruzada: Tenant A intenta editar o borrar recurso de Tenant B
    let updateErr: unknown;
    try {
      await updateInventoryItem({ id: itemBId, modelName: 'Hackeado' }, tenantA);
    } catch (e) {
      updateErr = e;
    }
    assertCrossTenantThrown(updateErr, 'updateInventoryItem');

    let deleteErr: unknown;
    try {
      await deleteInventoryItem(itemBId, tenantA);
    } catch (e) {
      deleteErr = e;
    }
    assertCrossTenantThrown(deleteErr, 'deleteInventoryItem');

    // Reserva cruzada: Tenant A intenta reservar equipo de Tenant B
    const now = new Date();
    const later = new Date(now.getTime() + 2 * 3_600_000);
    let reserveErr: unknown;
    try {
      await createSerializableReservation(
        {
          eventId: `evt-${suffix}`,
          equipmentId: itemBId,
          quantity: 1,
          startsAt: now.toISOString(),
          endsAt: later.toISOString(),
          status: 'RESERVED',
          allowShortfallDraft: false,
        },
        'verify-actor',
        tenantA,
      );
    } catch (e) {
      reserveErr = e;
    }
    assertCrossTenantThrown(reserveErr, 'createSerializableReservation');
    passed += 1;
    console.log('PASS [5/6] Mutaciones y reservas cross-tenant rechazadas con CROSS_TENANT_FORBIDDEN');

    // Aislamiento en albaranes + integridad del tenant raíz ear-core
    const wbA = await prisma.waybill.create({
      data: {
        tenantId: tenantA,
        referenceCode: `ALB-T-${suffix}`,
        status: 'PENDING',
        originLabel: 'Nave A',
        destinationLabel: 'Evento A',
      },
    });
    waybillAId = wbA.id;

    const albaranesA = await listAlbaranesWithReservations(tenantA);
    const albaranesB = await listAlbaranesWithReservations(tenantB);
    assert.equal(albaranesA.length, 1);
    assert.equal(albaranesB.length, 0);

    const earCoreItems = await prisma.equipmentInventory.count({ where: { tenantId: ROOT_TENANT_ID } });
    assert.ok(earCoreItems >= 16, `Se esperaban >= 16 equipos en ear-core, encontrados ${earCoreItems}`);
    passed += 1;
    console.log(`PASS [6/6] Albaranes aislados y tenant raíz ear-core intacto (${earCoreItems} equipos)`);
  } finally {
    if (waybillAId) await prisma.waybill.deleteMany({ where: { id: waybillAId } });
    if (itemAId) await prisma.equipmentInventory.deleteMany({ where: { id: itemAId } });
    if (itemBId) await prisma.equipmentInventory.deleteMany({ where: { id: itemBId } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }

  console.log(`RFC_OPS3_MULTITENANT_RESULT=${passed}/6 PASS`);
}

run().catch((err) => {
  console.error('RFC_OPS3_MULTITENANT_FAIL:', err);
  process.exit(1);
});
