import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env');
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath, override: true });

import { prisma } from '@/lib/prisma';
import { CrossTenantError } from '@/modules/rental-erp/tenant-context';
import {
  autoDetectColumnMapping,
  commitInventoryImport,
  parseSpreadsheetBuffer,
} from '@/modules/rental-erp/importer-service';
import {
  CANONICAL_TAX_PROFILES,
  FinanceDomainError,
  computeDocumentTotalsCents,
  createFiscalDocument,
  createTreasuryAccount,
  generateSepaXml,
  getFinanceOverview,
  recordRentalPaymentLink,
  rectifyFiscalDocument,
  setFiscalPeriodLock,
  updateOrDeleteLockedCheck,
  validateFiscalDocument,
} from '@/modules/rental-erp/finance-service';
import {
  getPortalConfig,
  updatePortalConfig,
} from '@/modules/rental-erp/portal-config-service';

/** Construye un archivo ZIP/XLSX mínimo en memoria para probar el parser real sin deps externas. */
function buildStoredZip(files: Record<string, string>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.from(content, 'utf8');
    const compBuf = deflateRawSync(rawBuf);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(8, 8); // deflate
    localHdr.writeUInt32LE(compBuf.length, 18);
    localHdr.writeUInt32LE(rawBuf.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localParts.push(localHdr, nameBuf, compBuf);

    const cdHdr = Buffer.alloc(46);
    cdHdr.writeUInt32LE(0x02014b50, 0);
    cdHdr.writeUInt16LE(20, 4);
    cdHdr.writeUInt16LE(20, 6);
    cdHdr.writeUInt16LE(8, 10);
    cdHdr.writeUInt32LE(compBuf.length, 20);
    cdHdr.writeUInt32LE(rawBuf.length, 24);
    cdHdr.writeUInt16LE(nameBuf.length, 28);
    cdHdr.writeUInt32LE(offset, 42);
    centralParts.push(cdHdr, nameBuf);

    offset += localHdr.length + nameBuf.length + compBuf.length;
  }

  const cdBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

async function run(): Promise<void> {
  // 1. Parser CSV + TSV + XLSX real + auto-mapping
  const csv = 'modelo;categoria;cantidad;tarifa_dia;peso;potencia;coste\nMicro Inalambrico;MICROPHONE;2;35,50;0,8;15;390,00';
  const parsedCsv = parseSpreadsheetBuffer(Buffer.from(csv, 'utf8'), 'demo.csv');
  assert.equal(parsedCsv.format, 'CSV');
  assert.equal(parsedCsv.rows.length, 1);
  const mapping = autoDetectColumnMapping(parsedCsv.headers);
  assert.equal(mapping.modelo, 'modelo');
  assert.equal(mapping.tarifa_dia, 'tarifa_dia');

  const xlsxBuf = buildStoredZip({
    'xl/sharedStrings.xml':
      '<sst><si><t>Modelo</t></si><si><t>Categoria</t></si><si><t>Cantidad</t></si><si><t>Precio Dia</t></si><si><t>Mesa Digital X</t></si><si><t>MIXER</t></si></sst>',
    'xl/worksheets/sheet1.xml':
      '<worksheet><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row>' +
      '<row r="2"><c r="A2" t="s"><v>4</v></c><c r="B2" t="s"><v>5</v></c><c r="C2"><v>2</v></c><c r="D2"><v>120.5</v></c></row>' +
      '</sheetData></worksheet>',
  });
  const parsedXlsx = parseSpreadsheetBuffer(xlsxBuf, 'catalogo.xlsx');
  assert.equal(parsedXlsx.format, 'XLSX');
  assert.equal(parsedXlsx.rows.length, 1);
  assert.equal(parsedXlsx.rows[0]['Modelo'], 'Mesa Digital X');
  console.log('PASS [1/6] Parsing CSV + XLSX en memoria y auto-mapeo de columnas');

  // 2. Perfiles fiscales e importes en céntimos enteros
  assert.equal(CANONICAL_TAX_PROFILES.length, 10);
  const totals = computeDocumentTotalsCents(100000, 2100, -1500);
  assert.deepEqual(totals, { netCents: 100000, taxCents: 21000, retentionCents: 15000, grossCents: 106000 });
  console.log('PASS [2/6] 10 perfiles fiscales e integridad de cálculo en céntimos enteros');

  // 3. SEPA XML pain.008 y pain.001
  const pain008 = generateSepaXml({
    type: 'pain.008',
    initiatorName: 'Productora EAR SL',
    initiatorIban: 'ES9121000418450200051332',
    executionDate: '2027-01-20',
    transactions: [
      { id: 'T1', counterpartyName: 'Cliente A', iban: 'ES6621000418401234567891', amountCents: 12550, remittanceInfo: 'Alquiler sonido' },
    ],
  });
  assert.ok(pain008.includes('pain.008.001.02') && pain008.includes('<InstdAmt Ccy="EUR">125.50</InstdAmt>'));

  const pain001 = generateSepaXml({
    type: 'pain.001',
    initiatorName: 'Productora EAR SL',
    initiatorIban: 'ES9121000418450200051332',
    executionDate: '2027-01-21',
    transactions: [
      { id: 'T2', counterpartyName: 'Proveedor B', iban: 'ES6621000418401234567891', amountCents: 50000, remittanceInfo: 'Subalquiler foco' },
    ],
  });
  assert.ok(pain001.includes('pain.001.001.03') && pain001.includes('<InstdAmt Ccy="EUR">500.00</InstdAmt>'));
  console.log('PASS [3/6] Generación válida de XML SEPA pain.008 y pain.001');

  // 4. Roundtrip en Supabase con 2 tenants temporales
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const tenantA = `tmp-ops6-a-${suffix}`;
  const tenantB = `tmp-ops6-b-${suffix}`;
  let createdOutboxId: string | null = null;

  try {
    await prisma.rentalOrganization.createMany({
      data: [
        { id: tenantA, slug: tenantA, name: 'OPS6 Tenant A', planTier: 'PRO', isActive: true },
        { id: tenantB, slug: tenantB, name: 'OPS6 Tenant B', planTier: 'PRO', isActive: true },
      ],
    });

    // Dry-run = 0 escrituras; commit real = 1 escritura
    const dry = await commitInventoryImport(parsedCsv.rows, mapping, tenantA, { dryRun: true });
    assert.equal(dry.validCount, 1);
    assert.equal(dry.insertedCount, 0);
    const live = await commitInventoryImport(parsedCsv.rows, mapping, tenantA, { dryRun: false });
    assert.equal(live.insertedCount, 1);
    console.log('PASS [4/6] Importador CSV dryRun=0 escrituras y commit atómico serializable');

    // Documento fiscal -> Validate (N8nOutboxEvent VeriFactu) -> FiscalPeriodLock -> Rectificativa R
    const acct = await createTreasuryAccount({ name: 'Banco Principal', iban: 'ES9121000418450200051332', isOpen: true, balanceCents: 100000 }, tenantA);
    const doc = await createFiscalDocument(
      { series: 'F', customerName: 'Ayuntamiento Prueba', netCents: 100000, taxKind: 'IVA_21', retentionKind: 'NONE', issuedAt: '2026-06-15T10:00:00Z' },
      tenantA,
    );
    const validated = await validateFiscalDocument(doc.id, tenantA);
    assert.equal(validated.status, 'VALIDATED');
    assert.equal(validated.verifactuStatus, 'QUEUED');
    assert.ok(validated.outboxEventId);
    createdOutboxId = validated.outboxEventId;

    await recordRentalPaymentLink(
      { treasuryAccountId: acct.id, fiscalDocumentId: doc.id, amountCents: 121000, method: 'SEPA', reference: 'REM-01' },
      tenantA,
    );
    const acctAfter = await prisma.treasuryAccount.findUniqueOrThrow({ where: { id: acct.id } });
    assert.equal(acctAfter.balanceCents, 221000);

    await setFiscalPeriodLock({ lockedUntil: '2026-12-31' }, tenantA, 'ceo@ear.local');
    let lockErr: unknown;
    try {
      await updateOrDeleteLockedCheck(doc.id, tenantA);
    } catch (e) {
      lockErr = e;
    }
    assert.ok(lockErr instanceof FinanceDomainError && lockErr.code === 'FISCAL_PERIOD_LOCKED');

    const rect = await rectifyFiscalDocument(doc.id, tenantA);
    assert.equal(rect.series, 'R');
    assert.equal(rect.grossCents, -121000);
    console.log('PASS [5/6] Cierre fiscal, VeriFactu en N8nOutboxEvent, pago vinculado y rectificativa serie R');

    // Portal config persistido y aislamiento cross-tenant
    const cfg = await updatePortalConfig(
      {
        visibleSections: { Facturas: true, Mensajes: false },
        onlinePaymentsEnabled: false,
        digitalSignatureEnabled: true,
        digitalWaybillEnabled: true,
      },
      tenantA,
    );
    assert.equal(cfg.visibleSections.Mensajes, false);
    assert.equal(cfg.onlinePaymentsEnabled, false);
    const cfgB = await getPortalConfig(tenantB);
    assert.equal(cfgB.onlinePaymentsEnabled, true);

    const ovB = await getFinanceOverview(tenantB);
    assert.equal(ovB.documents.length, 0);
    let crossErr: unknown;
    try {
      await validateFiscalDocument(doc.id, tenantB);
    } catch (e) {
      crossErr = e;
    }
    assert.ok(crossErr instanceof CrossTenantError && crossErr.code === 'CROSS_TENANT_FORBIDDEN');
    console.log('PASS [6/6] Portal cliente configurable y aislamiento cross-tenant');

    console.log('RFC_OPS6_VERIFY=PASS (6/6)');
  } finally {
    if (createdOutboxId) {
      await prisma.n8nOutboxEvent.deleteMany({ where: { id: createdOutboxId } });
    }
    await prisma.rentalPaymentLink.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalFiscalDocument.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.treasuryAccount.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.fiscalPeriodLock.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.companyTaxProfile.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.companyFiscalSettings.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalPortalConfig.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.equipmentInventory.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } });
    await prisma.rentalOrganization.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('RFC_OPS6_VERIFY=FAIL', err);
  process.exit(1);
});
