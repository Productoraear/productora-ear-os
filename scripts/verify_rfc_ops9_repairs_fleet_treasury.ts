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
  RepairsTreasuryDomainError,
  addIncidentComment,
  addPurchaseOrderLine,
  addVehicleServiceLog,
  closeCashSession,
  computeCashSessionDiscrepancyCents,
  computeConsignmentSplitCents,
  convertPurchaseRequestToPo,
  convertRepairTicket,
  createAndSettleConsignment,
  createLedgerAccount,
  createPurchaseOrderCustomType,
  createPurchaseRequest,
  createRentalPaymentMethod,
  createRepairTicket,
  getConsignmentsAndRequestsOverview,
  getExtendedFleetOverview,
  getTreasuryAdvancedOverview,
  listRepairTicketsOverview,
  normalizeIncidentKanbanStatus,
  openCashSession,
  reverseConsignmentSettlement,
  togglePurchaseOrderLock,
  updateFleetExtendedSpecs,
  updateRepairTicketStatus,
  voidSupplierInvoice,
} from '@/modules/rental-erp/repairs-treasury-service';

async function run(): Promise<void> {
  // 1. Funciones puras deterministas (céntimos enteros)
  assert.equal(normalizeIncidentKanbanStatus('draft'), 'draft');
  assert.equal(normalizeIncidentKanbanStatus('open'), 'open');
  assert.equal(normalizeIncidentKanbanStatus('waiting'), 'waiting');
  assert.equal(normalizeIncidentKanbanStatus('repairing'), 'repairing');
  assert.equal(normalizeIncidentKanbanStatus('complete'), 'complete');
  assert.equal(normalizeIncidentKanbanStatus('closed'), 'complete');
  assert.equal(normalizeIncidentKanbanStatus('invoiced'), 'complete');
  assert.equal(normalizeIncidentKanbanStatus('lost'), 'lost');
  assert.equal(normalizeIncidentKanbanStatus('unknown'), 'open');

  const split = computeConsignmentSplitCents(100_005, 2000);
  assert.equal(split.grossRevenueCents, 100_005);
  assert.equal(split.companyFeeCents, 20_001);
  assert.equal(split.ownerShareCents, 80_004);
  assert.equal(split.companyFeeCents + split.ownerShareCents, split.grossRevenueCents);

  const cashCalc = computeCashSessionDiscrepancyCents(50_000, 12_000, 4_500, 57_000);
  assert.equal(cashCalc.expectedClosingCents, 57_500);
  assert.equal(cashCalc.discrepancyCents, -500);
  console.log('PASS [1/6] Funciones puras RFC-OPS-9 (Kanban 6 estados, Split consignación, Arqueo de caja)');

  // 2. Roundtrip live en Supabase con 2 tenants aislados
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-ops9-a-${suffix}`;
  const tenantB = `tmp-ops9-b-${suffix}`;

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'OPS9 Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'OPS9 Tenant B', planTier: 'PRO', isActive: true },
      ],
    });

    // 2.1 Incidencias Kanban + comentarios + RepairTicket + 3 conversiones
    const eq = await prisma.equipmentInventory.create({
      data: {
        tenantId: tenantA,
        modelName: 'Foco LED OPS9',
        serialNumber: `SN-OPS9-${suffix}`,
        category: 'LIGHTING',
        quantityTotal: 4,
        dailyRateCents: 6000,
      },
    });
    const inc = await prisma.equipmentIncident.create({
      data: {
        tenantId: tenantA,
        code: `INC-OPS9-${suffix}`,
        equipmentId: eq.id,
        description: 'Conector DMX suelto',
        status: 'repairing',
        estimatedCostCents: 8500,
      },
    });
    await addIncidentComment(
      { incidentId: inc.id, authorName: 'Técnico Almacén', body: 'Pieza pedida a taller' },
      tenantA,
    );

    const rt1 = await createRepairTicket(
      {
        contactName: 'Cliente Gala OPS9',
        contactNif: 'B12345678',
        taxKind: 'IVA_21',
        sourceIncidentIds: [inc.id],
        lines: [{ description: 'Sustitución conector DMX', quantity: 2, unitPriceCents: 4500, incidentId: inc.id }],
      },
      tenantA,
    );
    assert.equal(rt1.subTotalCents, 9000);
    assert.equal(rt1.taxTotalCents, 1890);
    assert.equal(rt1.totalCents, 10890);

    await updateRepairTicketStatus({ id: rt1.id, status: 'sent' }, tenantA);
    const convInv = await convertRepairTicket(rt1.id, 'invoice', tenantA);
    assert.equal(convInv.kind, 'invoice');
    assert.ok(convInv.reference.startsWith('F'));

    const rt2 = await createRepairTicket(
      {
        contactName: 'Cliente Presu OPS9',
        taxKind: 'IVA_21',
        lines: [{ description: 'Revisión lámpara', quantity: 1, unitPriceCents: 5000 }],
      },
      tenantA,
    );
    const convQuote = await convertRepairTicket(rt2.id, 'quote', tenantA);
    assert.equal(convQuote.kind, 'quote');
    const convPo = await convertRepairTicket(rt2.id, 'purchase_order', tenantA);
    assert.equal(convPo.kind, 'purchase_order');

    const rtOverview = await listRepairTicketsOverview(tenantA);
    assert.equal(rtOverview.tickets.length, 2);
    assert.equal(rtOverview.incidents[0].commentsCount, 1);
    assert.equal(rtOverview.incidents[0].status, 'repairing');
    console.log('PASS [2/6] IncidentComment + RepairTicket + conversiones invoice/quote/purchase_order');

    // 2.2 Flota extendida + historial de servicios
    const vehicle = await prisma.fleetUnit.create({
      data: {
        tenantId: tenantA,
        name: 'Furgoneta OPS9',
        unitCode: `FUR-${suffix}`,
        registrationNumber: `1234-OPS`,
        status: 'ACTIVE',
      },
    });
    await updateFleetExtendedSpecs(
      {
        id: vehicle.id,
        widthCm: 210,
        heightCm: 260,
        lengthCm: 590,
        areaM2: 12.4,
        internalCostCents: 18000,
        fixedRateCents: 32000,
        subrentalCostCents: 24000,
        showInPlanner: true,
        tags: ['audio', 'larga'],
      },
      tenantA,
    );
    await addVehicleServiceLog(
      {
        vehicleId: vehicle.id,
        serviceType: 'itv',
        costCents: 5400,
        odometerKm: 84200,
        provider: 'ITV Toledo',
        notes: 'Favorable sin defectos',
      },
      tenantA,
    );
    const fleetOverview = await getExtendedFleetOverview(tenantA);
    assert.equal(fleetOverview.extendedSpecs[0].lengthCm, 590);
    assert.equal(fleetOverview.serviceLogs.length, 1);
    console.log('PASS [3/6] Flota extendida (dimensiones, costes, tags) + VehicleServiceLog');

    // 2.3 Solicitudes de compra + PO multi-línea + lock + void factura proveedor
    const customPoType = await createPurchaseOrderCustomType(
      { code: `taller-${suffix.slice(-4)}`, name: 'Taller Externo', description: 'Reparaciones externas' },
      tenantA,
    );
    assert.ok(customPoType.code.startsWith('TALLER-'));

    const pr = await createPurchaseRequest(
      { title: 'Pack XLR 10m', supplierName: 'Proveedor Cables', quantity: 20, estNetCents: 40000 },
      tenantA,
    );
    const poFromPr = await convertPurchaseRequestToPo(pr.id, tenantA);
    await addPurchaseOrderLine(
      {
        purchaseOrderId: poFromPr.id,
        lineType: 'STOCK_PURCHASE',
        description: 'Cable XLR Neutrik 10m',
        quantity: 20,
        unitCostCents: 2000,
      },
      tenantA,
    );
    await togglePurchaseOrderLock(poFromPr.id, true, tenantA);
    await assert.rejects(
      () =>
        addPurchaseOrderLine(
          {
            purchaseOrderId: poFromPr.id,
            lineType: 'CONSUMABLE',
            description: 'Intento tras lock',
            quantity: 1,
            unitCostCents: 1000,
          },
          tenantA,
        ),
      (err: unknown) => err instanceof RepairsTreasuryDomainError && err.code === 'PO_LOCKED',
    );
    console.log('PASS [4/6] PurchaseRequest -> PO multi-línea + PurchaseOrderCustomType + guardia PO_LOCKED');

    // 2.4 Consignación + doble liquidación bloqueada + reversión + voidSupplierInvoice
    const settled = await createAndSettleConsignment(
      {
        ownerName: 'Socio Audio OPS9',
        ownerNif: '12345678Z',
        periodLabel: '2026-12',
        grossRevenueCents: 100_000,
        commissionBps: 2000,
        lockedLineIds: [`line-ops9-${suffix}`],
      },
      tenantA,
    );
    assert.equal(settled.ownerShareCents, 80_000);
    assert.ok(settled.supplierInvoiceId);

    await assert.rejects(
      () =>
        createAndSettleConsignment(
          {
            ownerName: 'Socio Audio OPS9',
            grossRevenueCents: 50_000,
            commissionBps: 2000,
            lockedLineIds: [`line-ops9-${suffix}`],
          },
          tenantA,
        ),
      (err: unknown) =>
        err instanceof RepairsTreasuryDomainError && err.code === 'CONSIGNMENT_LINE_ALREADY_SETTLED',
    );
    await reverseConsignmentSettlement(settled.id, tenantA);
    if (settled.supplierInvoiceId) {
      const voided = await voidSupplierInvoice(settled.supplierInvoiceId, 'Reversión test', tenantA);
      assert.equal(voided.status, 'VOIDED');
    }
    const csgOverview = await getConsignmentsAndRequestsOverview(tenantA);
    assert.equal(csgOverview.settlements[0].status, 'reversed');
    console.log('PASS [5/6] ConsignmentSettlement + bloqueo doble liquidación + reversión + voidSupplierInvoice');

    // 2.5 Tesorería avanzada + Arqueos de caja + Métodos/Plan contable + CrossTenantError
    const acc = await prisma.treasuryAccount.create({
      data: {
        tenantId: tenantA,
        name: 'Caja Principal OPS9',
        accountType: 'CASH',
        balanceCents: 100_000,
      },
    });
    const session = await openCashSession(
      { treasuryAccountId: acc.id, openingBalanceCents: 30_000, notes: 'Apertura turno mañana' },
      tenantA,
      'ops9@test.local',
    );
    const closed = await closeCashSession(
      { id: session.id, cashInCents: 15_000, cashOutCents: 5_000, countedClosingCents: 39_800 },
      tenantA,
      'ops9@test.local',
    );
    assert.equal(closed.expectedClosingCents, 40_000);
    assert.equal(closed.discrepancyCents, -200);

    await createRentalPaymentMethod({ name: 'Bizum empresa', methodType: 'other', isDefault: false }, tenantA);
    await createLedgerAccount({ code: '705900', name: 'Alquiler especial', accountClass: 'income' }, tenantA);

    const trOverview = await getTreasuryAdvancedOverview(tenantA);
    assert.equal(trOverview.forecast.currentCashCents, 100_000);
    assert.equal(trOverview.forecast.buckets.length, 3);
    assert.ok(trOverview.paymentMethods.length >= 6);
    assert.ok(trOverview.ledgerAccounts.length >= 6);

    // Aislamiento estricto cross-tenant
    await assert.rejects(() => addIncidentComment({ incidentId: inc.id, authorName: 'Intruso', body: 'X' }, tenantB), CrossTenantError);
    await assert.rejects(() => updateRepairTicketStatus({ id: rt1.id, status: 'closed' }, tenantB), CrossTenantError);
    await assert.rejects(() => convertRepairTicket(rt1.id, 'invoice', tenantB), CrossTenantError);
    await assert.rejects(() => updateFleetExtendedSpecs({ id: vehicle.id, showInPlanner: false }, tenantB), CrossTenantError);
    await assert.rejects(() => addVehicleServiceLog({ vehicleId: vehicle.id, serviceType: 'repair', costCents: 100 }, tenantB), CrossTenantError);
    await assert.rejects(() => convertPurchaseRequestToPo(pr.id, tenantB), CrossTenantError);
    await assert.rejects(() => togglePurchaseOrderLock(poFromPr.id, false, tenantB), CrossTenantError);
    await assert.rejects(() => reverseConsignmentSettlement(settled.id, tenantB), CrossTenantError);
    await assert.rejects(() => closeCashSession({ id: session.id, cashInCents: 0, cashOutCents: 0, countedClosingCents: 0 }, tenantB), CrossTenantError);
    console.log('PASS [6/6] Arqueo de caja + Previsión 30/60/90d + Métodos/Plan contable + CrossTenantError 100%');
  } finally {
    await prisma.cashSession.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalPaymentMethod.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.ledgerAccount.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.treasuryAccount.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.consignmentSettlement.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.supplierInvoice.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.purchaseOrderLine.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.purchaseOrder.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.purchaseRequest.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.purchaseOrderCustomType.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.vehicleServiceLog.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.fleetUnit.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.repairTicketLine.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.repairTicket.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalFiscalDocument.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalQuote.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.companyTaxProfile.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.companyFiscalSettings.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.incidentComment.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.equipmentIncident.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.equipmentInventory.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('VERIFY_RFC_OPS9_FAILED:', err);
  process.exit(1);
});
