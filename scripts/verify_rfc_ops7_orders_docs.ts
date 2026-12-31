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
  computeInvoicePaymentStatus,
  recordRentalPaymentLink,
  voidFiscalDocument,
} from '@/modules/rental-erp/finance-service';
import {
  ORDER_LINE_RESOURCE_TYPES,
  ORDER_LINE_STATUSES,
  ORDER_RAW_STATUSES,
  ORDER_UI_BUCKETS,
  PROJECT_STATUSES,
  addOrderLine,
  bulkTransitionOrderStatus,
  computeLinesTaxBreakdown,
  computeOrderProfitability3Layers,
  computeOrderUtilizationStats,
  convertQuoteOrProformaToInvoice,
  convertQuoteToProforma,
  createContract,
  createCreditNote,
  createOrder,
  createProject,
  createProjectType,
  createQuote,
  createQuoteRevision,
  deriveOrderRawStatusFromLines,
  getOrdersOverview,
  getProjectsOverview,
  getSalesDocumentsOverview,
  linkOrderToProject,
  mapOrderRawStatusToBucket,
  registerOrderLineReturns,
  signContract,
  transitionContract,
  transitionOrderLineStatus,
  unlinkOrderFromProject,
  updateProject,
  validateCreditNote,
} from '@/modules/rental-erp/orders-docs-service';

async function run(): Promise<void> {
  // 1. Vocabularios cerrados y mapeo 12 raw -> 7 UI buckets
  assert.equal(PROJECT_STATUSES.length, 8);
  assert.equal(ORDER_RAW_STATUSES.length, 12);
  assert.equal(ORDER_UI_BUCKETS.length, 7);
  assert.equal(ORDER_LINE_RESOURCE_TYPES.length, 10);
  assert.equal(ORDER_LINE_STATUSES.length, 9);
  assert.equal(mapOrderRawStatusToBucket('prepared_partially'), 'prepared');
  assert.equal(mapOrderRawStatusToBucket('picked_up'), 'in_use');
  assert.equal(mapOrderRawStatusToBucket('checked_in_partially'), 'returned');
  assert.equal(mapOrderRawStatusToBucket('checked_in'), 'completed');
  assert.equal(
    deriveOrderRawStatusFromLines(
      [{ resourceType: 'item', status: 'returned' }, { resourceType: 'service', status: 'picked_up' }],
      'picked_up',
    ),
    'returned_partially',
  );
  console.log('PASS [1/6] Vocabularios cerrados y mapeo 12 estados raw -> 7 buckets UI');

  // 2. Rentabilidad en 3 capas (Virtual / Prevista / Real) + utilizationStats en céntimos
  const sampleLines = [
    { resourceType: 'item', transactionType: 'rental', status: 'draft', quantity: 2, rentalDays: 2, unitPriceCents: 10000, unitInternalCostCents: 2000, unitExternalCostCents: 0 },
    { resourceType: 'vehicle', transactionType: 'rental', status: 'reserved', quantity: 1, rentalDays: 1, unitPriceCents: 15000, unitInternalCostCents: 4000, unitExternalCostCents: 0 },
    { resourceType: 'personnel', transactionType: 'rental', status: 'picked_up', quantity: 1, rentalDays: 1, unitPriceCents: 25000, unitInternalCostCents: 0, unitExternalCostCents: 12000 },
    { resourceType: 'custom', transactionType: 'sale', status: 'cancelled', quantity: 1, rentalDays: 1, unitPriceCents: 99900, unitInternalCostCents: 0, unitExternalCostCents: 0 },
  ];
  const prof = computeOrderProfitability3Layers(sampleLines);
  assert.equal(prof.virtual.revenueCents, 80000);
  assert.equal(prof.prevista.revenueCents, 40000);
  assert.equal(prof.real.revenueCents, 25000);
  assert.equal(prof.real.externalCostCents, 12000);
  assert.equal(prof.real.marginCents, 13000);
  assert.equal(prof.real.marginBps, 5200);

  const util = computeOrderUtilizationStats(sampleLines);
  assert.equal(util.item.totalUnits, 2);
  assert.equal(util.vehicle.activeUnits, 1);
  assert.equal(util.personnel.activeUnits, 1);
  assert.equal(util.service.totalUnits, 0);

  const tax = computeLinesTaxBreakdown(sampleLines, 2100, 10000, 5000, 20000);
  assert.equal(tax.subTotalCents, 80000);
  assert.equal(tax.netCents, 75000);
  assert.equal(tax.taxesCents, 15750);
  assert.equal(tax.grossCents, 110750);
  console.log('PASS [2/6] Rentabilidad 3 capas (Virtual/Prevista/Real), utilizationStats y fiscalidad Int');

  // 3. Estados de cobro de facturas (6 estados)
  assert.equal(computeInvoicePaymentStatus(10000, 0, 'DRAFT', null), 'unpaid');
  assert.equal(computeInvoicePaymentStatus(10000, 4000, 'VALIDATED', null), 'partially_paid');
  assert.equal(computeInvoicePaymentStatus(10000, 10000, 'VALIDATED', null), 'paid');
  assert.equal(computeInvoicePaymentStatus(10000, 12000, 'VALIDATED', null), 'overpaid');
  assert.equal(computeInvoicePaymentStatus(10000, 0, 'VALIDATED', new Date(Date.now() - 86_400_000)), 'overdue');
  assert.equal(computeInvoicePaymentStatus(10000, 0, 'VOIDED', null), 'voided');
  console.log('PASS [3/6] Máquina de 6 estados de cobro de facturas');

  // 4. Roundtrip real en Supabase con 2 tenants aislados
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-ops7-a-${suffix}`;
  const tenantB = `tmp-ops7-b-${suffix}`;
  const createdOutboxIds: string[] = [];

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'OPS7 Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'OPS7 Tenant B', planTier: 'PRO', isActive: true },
      ],
    });

    const pType = await createProjectType({ name: 'Festival OPS7', color: '#E5412D' }, tenantA);
    const project = await createProject(
      {
        name: 'Gira Verano 2027',
        color: '#050609',
        projectTypeId: pType.id,
        contactName: 'Ayuntamiento Prueba',
        startDate: '2027-06-01',
        endDate: '2027-06-03',
        status: 'confirmed',
      },
      tenantA,
    );
    await updateProject({ id: project.id, status: 'in_progress' }, tenantA);

    const order = await createOrder(
      {
        customerName: 'Escenario Principal SL',
        startDate: '2027-06-01',
        endDate: '2027-06-03',
        discountCents: 0,
        insuranceCents: 0,
        depositCents: 0,
        taxKind: 'IVA_21',
        lines: [
          {
            resourceType: 'item',
            transactionType: 'rental',
            itemName: 'Line Array Bose',
            quantity: 2,
            unitPriceCents: 15000,
            unitInternalCostCents: 3000,
            unitExternalCostCents: 0,
            addedDuringDelivery: false,
            free: false,
          },
        ],
      },
      tenantA,
    );
    await linkOrderToProject(project.id, order.id, tenantA);
    const withService = await addOrderLine(
      {
        orderId: order.id,
        resourceType: 'personnel',
        transactionType: 'rental',
        itemName: 'Técnico FOH',
        quantity: 1,
        unitPriceCents: 25000,
        unitInternalCostCents: 0,
        unitExternalCostCents: 12000,
        addedDuringDelivery: false,
        free: false,
      },
      tenantA,
    );
    assert.equal(withService.lines.length, 2);

    const reserved = await bulkTransitionOrderStatus(order.id, 'reserve', tenantA, 'ops7@test.local');
    assert.equal(reserved.status, 'reserved');
    const picked = await transitionOrderLineStatus(
      { lineId: withService.lines[0].id, status: 'picked_up', note: 'Carga muelle 1' },
      tenantA,
      'ops7@test.local',
    );
    const hist0 = picked.lines.find((l) => l.id === withService.lines[0].id)?.statusHistoryJson as Array<unknown>;
    assert.ok(Array.isArray(hist0) && hist0.length >= 3);
    const returned = await registerOrderLineReturns(
      { orderId: order.id, lineIds: [withService.lines[0].id], targetStatus: 'checked_in', note: 'OK' },
      tenantA,
      'ops7@test.local',
    );
    assert.equal(returned.status, 'checked_in_partially');
    await unlinkOrderFromProject(order.id, tenantA);
    await linkOrderToProject(project.id, order.id, tenantA);
    console.log('PASS [4/6] Roundtrip Proyectos + Trabajos + Líneas polimórficas + statusHistoryJson[]');

    // 5. Documentos versionados: Quote v1 -> v2 (superseded) -> Proforma -> Factura -> Cobro -> Void, Contrato firmado SHA-256, CreditNote VeriFactu
    const q1 = await createQuote(
      {
        customerName: 'Escenario Principal SL',
        orderId: order.id,
        projectId: project.id,
        discountCents: 0,
        taxKind: 'IVA_21',
        lines: [
          {
            resourceType: 'item',
            transactionType: 'rental',
            itemName: 'Sonorización Festival',
            quantity: 1,
            rentalDays: 2,
            unitPriceCents: 50000,
            free: false,
          },
        ],
      },
      tenantA,
    );
    const q2 = await createQuoteRevision(q1.id, tenantA);
    assert.equal(q2.versionNumber, 2);
    const q1Reload = await prisma.rentalQuote.findUnique({ where: { id: q1.id } });
    assert.equal(q1Reload?.operativeStatus, 'superseded');

    const pf = await convertQuoteToProforma(q2.id, tenantA);
    const inv = await convertQuoteOrProformaToInvoice('proforma', pf.id, tenantA);
    assert.equal(inv.paymentStatus, 'unpaid');
    await recordRentalPaymentLink(
      { fiscalDocumentId: inv.id, amountCents: 50000, method: 'TRANSFER', reference: 'OPS7-PARTIAL' },
      tenantA,
    );
    const invPartial = await prisma.rentalFiscalDocument.findUnique({ where: { id: inv.id } });
    assert.equal(invPartial?.paymentStatus, 'partially_paid');
    await voidFiscalDocument(inv.id, 'Prueba de anulación', tenantA);
    const invVoided = await prisma.rentalFiscalDocument.findUnique({ where: { id: inv.id } });
    assert.equal(invVoided?.paymentStatus, 'voided');

    const contract = await createContract(
      { customerName: 'Escenario Principal SL', orderId: order.id, projectId: project.id, grossCents: 121000 },
      tenantA,
    );
    await transitionContract(contract.id, 'validate', tenantA);
    const signed = await signContract(
      { id: contract.id, signerName: 'Edwin Agudelo', signatureDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' },
      tenantA,
    );
    assert.equal(signed.signed, true);
    assert.ok(signed.signatureHash && signed.signatureHash.length === 64);

    const cn = await createCreditNote(
      { customerName: 'Escenario Principal SL', fiscalDocumentId: inv.id, netCents: 10000, taxKind: 'IVA_21', reason: 'Ajuste' },
      tenantA,
    );
    const cnVal = await validateCreditNote(cn.id, tenantA);
    assert.equal(cnVal.verifactuStatus, 'QUEUED');
    if (cnVal.outboxEventId) createdOutboxIds.push(cnVal.outboxEventId);
    console.log('PASS [5/6] Quote v1->v2(superseded), Proforma->Factura(paymentStatus/void), Contrato firmado SHA-256 y Abono VeriFactu');

    // 6. Aislamiento cross-tenant estricto
    const [bProj, bOrd, bDocs] = await Promise.all([
      getProjectsOverview(tenantB),
      getOrdersOverview(tenantB),
      getSalesDocumentsOverview(tenantB),
    ]);
    assert.equal(bProj.projects.length, 0);
    assert.equal(bOrd.orders.length, 0);
    assert.equal(bDocs.quotes.length, 0);

    await assert.rejects(() => updateProject({ id: project.id, status: 'completed' }, tenantB), CrossTenantError);
    await assert.rejects(() => bulkTransitionOrderStatus(order.id, 'cancel', tenantB), CrossTenantError);
    await assert.rejects(() => createQuoteRevision(q2.id, tenantB), CrossTenantError);
    await assert.rejects(
      () => signContract({ id: contract.id, signerName: 'Attacker', signatureDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==' }, tenantB),
      CrossTenantError,
    );
    await assert.rejects(() => validateCreditNote(cn.id, tenantB), CrossTenantError);
    console.log('PASS [6/6] Aislamiento cross-tenant 100% fail-closed (CrossTenantError en todas las entidades)');
  } finally {
    if (createdOutboxIds.length > 0) {
      await prisma.n8nOutboxEvent.deleteMany({ where: { id: { in: createdOutboxIds } } });
    }
    await prisma.rentalDocumentLine.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalCreditNote.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalContract.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalProforma.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalQuote.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalPaymentLink.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalFiscalDocument.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.companyTaxProfile.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrderLine.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrder.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalProject.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalProjectType.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('VERIFY_RFC_OPS7_FAILED:', err);
  process.exit(1);
});
