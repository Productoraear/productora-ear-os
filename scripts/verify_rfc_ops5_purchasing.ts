import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: true });

import { prisma } from '@/lib/prisma';
import {
  CrossTenantError,
  PurchasingDomainError,
  adjustConsignment,
  computeDisposalResultCents,
  computeNetBookValueCents,
  createEquipmentDisposal,
  createInventoryItem,
  createPurchaseOrder,
  createPurchaseOrderFromIncident,
  createSupplierInvoice,
  getPurchasingOverview,
  transitionPurchaseOrderStatus,
  updateSupplierInvoice,
} from '@/modules/rental-erp';

async function run(): Promise<void> {
  // 1. Funciones puras de valor contable y resultado de baja
  const nbv = computeNetBookValueCents({
    costCents: 120000,
    residualValueCents: 20000,
    purchaseDate: new Date('2025-01-01T00:00:00Z'),
    usefulLifeMonths: 50,
    asOfDate: new Date('2026-01-01T00:00:00Z'), // 12 meses: 100000 * 12 / 50 = 24000
  });
  assert.equal(nbv, 96000);
  assert.equal(computeDisposalResultCents(110000, 96000), 14000);
  assert.equal(computeDisposalResultCents(50000, 96000), -46000);
  console.log('PASS [1/5] Valor neto contable lineal y resultado de baja en céntimos enteros');

  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-ops5-a-${suffix}`;
  const tenantB = `tmp-ops5-b-${suffix}`;

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'OPS5 Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'OPS5 Tenant B', planTier: 'PRO', isActive: true },
      ],
    });

    const eqA = await createInventoryItem(
      {
        modelName: 'Subwoofer OPS5',
        serialNumber: `SN-OPS5-${suffix}`,
        sku: `SKU-OPS5-${suffix}`,
        category: 'SOUND_PA',
        suitableForPax: 400,
        isSerialized: false,
        quantityTotal: 5,
        minStock: 1,
        bufferBeforeHours: 6,
        bufferAfterHours: 6,
        costCents: 100000,
        usefulLifeMonths: 60,
        residualValueCents: 10000,
        dailyRateCents: 15000,
        condition: 'OK',
      },
      tenantA,
    );

    // 2. PO STOCK_PURCHASE -> RECEIVED incrementa stock exactamente una vez (idempotente)
    const po = await createPurchaseOrder(
      {
        type: 'STOCK_PURCHASE',
        supplierName: 'AudioPro Iberia',
        equipmentId: eqA.id,
        quantity: 3,
        approvedNetCents: 250000,
        approvedGrossCents: 302500,
      },
      tenantA,
    );
    await transitionPurchaseOrderStatus(po.id, 'APPROVED', tenantA);
    await transitionPurchaseOrderStatus(po.id, 'RECEIVED', tenantA);
    await transitionPurchaseOrderStatus(po.id, 'RECEIVED', tenantA); // idempotente
    const afterRecv = await prisma.equipmentInventory.findUniqueOrThrow({ where: { id: eqA.id } });
    assert.equal(afterRecv.quantityTotal, 8);
    console.log('PASS [2/5] Transición PO -> RECEIVED incrementa stock serializable (idempotente)');

    // 3. Conversión desde EquipmentIncident a PO(REPAIR)
    const inc = await prisma.equipmentIncident.create({
      data: {
        tenantId: tenantA,
        code: `INC-OPS5-${suffix}`,
        equipmentId: eqA.id,
        severity: 'HIGH',
        detectedIn: 'RETURN',
        blocksAvailability: true,
        affectedQty: 1,
        description: 'Cono dañado',
        estimatedCostCents: 35000,
        status: 'OPEN',
      },
    });
    const repairPo = await createPurchaseOrderFromIncident(
      { incidentId: inc.id, supplierName: 'SAT Oficial' },
      tenantA,
    );
    assert.equal(repairPo.type, 'REPAIR');
    assert.equal(repairPo.sourceIncidentId, inc.id);
    assert.equal(repairPo.approvedNetCents, 35000);
    console.log('PASS [3/5] Conversión 1-clic desde parte de daños a pedido de reparación');

    // 4. Facturas proveedor + consignas + bajas
    let badInvErr: unknown;
    try {
      await createSupplierInvoice(
        {
          purchaseOrderId: po.id,
          invoiceNumber: `BAD-${suffix}`,
          supplierName: 'AudioPro Iberia',
          netCents: 10000,
          taxCents: 2100,
          grossCents: 99999,
          dueDate: '2027-02-01',
        },
        tenantA,
      );
    } catch (e) {
      badInvErr = e;
    }
    assert.ok(badInvErr instanceof PurchasingDomainError && badInvErr.code === 'INVOICE_TOTAL_MISMATCH');

    const inv = await createSupplierInvoice(
      {
        purchaseOrderId: po.id,
        invoiceNumber: `FAC-${suffix}`,
        supplierName: 'AudioPro Iberia',
        netCents: 250000,
        taxCents: 52500,
        grossCents: 302500,
        dueDate: '2027-02-01',
      },
      tenantA,
    );
    const invPaid = await updateSupplierInvoice({ id: inv.id, status: 'VALIDATED', paymentStatus: 'PAID' }, tenantA);
    assert.equal(invPaid.status, 'VALIDATED');
    assert.equal(invPaid.paymentStatus, 'PAID');

    await adjustConsignment(eqA.id, 2, tenantA);
    const disp = await createEquipmentDisposal(
      { equipmentId: eqA.id, quantity: 1, reason: 'SOLD', proceedsCents: 110000 },
      tenantA,
    );
    assert.equal(disp.disposalResultCents, 110000 - disp.netBookValueAtDisposalCents);
    const afterDisp = await prisma.equipmentInventory.findUniqueOrThrow({ where: { id: eqA.id } });
    assert.equal(afterDisp.quantityTotal, 7);
    assert.equal(afterDisp.consignedUnits, 2);
    console.log('PASS [4/5] Facturas proveedor (net+tax=gross), consignas y bajas contables');

    // 5. Aislamiento cross-tenant Tenant B -> Tenant A
    const ovB = await getPurchasingOverview(tenantB);
    assert.equal(ovB.orders.length, 0);
    let crossErr: unknown;
    try {
      await transitionPurchaseOrderStatus(po.id, 'CANCELLED', tenantB);
    } catch (e) {
      crossErr = e;
    }
    assert.ok(crossErr instanceof CrossTenantError && crossErr.code === 'CROSS_TENANT_FORBIDDEN');
    console.log('PASS [5/5] Aislamiento cross-tenant (Tenant B bloqueado con CROSS_TENANT_FORBIDDEN)');

    console.log('RFC_OPS5_VERIFY=PASS (5/5)');
  } finally {
    await prisma.supplierInvoice.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.purchaseOrder.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.equipmentDisposal.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.equipmentIncident.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.equipmentInventory.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('RFC_OPS5_VERIFY=FAIL', err);
  process.exit(1);
});
