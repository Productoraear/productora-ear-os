import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  assertSameTenant,
  assertTenantId,
  scopeByTenant,
} from '@/modules/rental-erp/tenant-context';

export const TAX_KINDS = [
  'IVA_21',
  'IVA_10',
  'IVA_7_5',
  'IVA_5',
  'IVA_4',
  'IVA_2',
  'IVA_0',
  'RET_19',
  'RET_15',
  'RET_7',
] as const;

export const DOC_SERIES = ['F', 'R', 'T', 'P', 'PF', 'CN', 'SCN', 'CT'] as const;
export const PAYMENT_METHODS = ['TRANSFER', 'CARD', 'SEPA', 'CASH', 'BIZUM'] as const;
export const INVOICE_PAYMENT_STATUSES = [
  'unpaid',
  'partially_paid',
  'paid',
  'overpaid',
  'overdue',
  'voided',
] as const;
export type InvoicePaymentStatus = (typeof INVOICE_PAYMENT_STATUSES)[number];

export function computeInvoicePaymentStatus(
  grossCents: number,
  totalPaidCents: number,
  status: string,
  dueDate?: Date | null,
): InvoicePaymentStatus {
  const s = status.toUpperCase();
  if (s === 'VOIDED' || s === 'CANCELLED') return 'voided';
  const gross = Math.round(grossCents);
  const paid = Math.round(totalPaidCents);
  if (gross > 0 && paid > gross) return 'overpaid';
  if (gross > 0 && paid === gross) return 'paid';
  if (paid > 0 && paid < gross) return 'partially_paid';
  if (dueDate && dueDate.getTime() < Date.now() && gross > 0) return 'overdue';
  return 'unpaid';
}

export const CANONICAL_TAX_PROFILES: ReadonlyArray<{
  taxKind: (typeof TAX_KINDS)[number];
  taxName: string;
  rateBps: number;
  isDefault: boolean;
}> = [
  { taxKind: 'IVA_21', taxName: 'IVA General 21%', rateBps: 2100, isDefault: true },
  { taxKind: 'IVA_10', taxName: 'IVA Reducido 10%', rateBps: 1000, isDefault: false },
  { taxKind: 'IVA_7_5', taxName: 'Tipo 7,5%', rateBps: 750, isDefault: false },
  { taxKind: 'IVA_5', taxName: 'IVA 5%', rateBps: 500, isDefault: false },
  { taxKind: 'IVA_4', taxName: 'IVA Superreducido 4%', rateBps: 400, isDefault: false },
  { taxKind: 'IVA_2', taxName: 'IVA 2%', rateBps: 200, isDefault: false },
  { taxKind: 'IVA_0', taxName: 'IVA Exento 0%', rateBps: 0, isDefault: false },
  { taxKind: 'RET_19', taxName: 'Retención 19%', rateBps: -1900, isDefault: false },
  { taxKind: 'RET_15', taxName: 'Retención Profesional 15%', rateBps: -1500, isDefault: false },
  { taxKind: 'RET_7', taxName: 'Retención Inicio 7%', rateBps: -700, isDefault: false },
];

export class FinanceDomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'FinanceDomainError';
    this.code = code;
    this.status = status;
  }
}

export function formatBpsAsPercent(rateBps: number): string {
  const sign = rateBps < 0 ? '-' : '';
  const abs = Math.abs(Math.round(rateBps));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole},${frac}%`;
}

export function computeDocumentTotalsCents(
  netCents: number,
  taxBps: number,
  retentionBps = 0,
): { netCents: number; taxCents: number; retentionCents: number; grossCents: number } {
  const safeNet = Math.max(0, Math.round(netCents));
  const taxCents = Math.round((safeNet * Math.round(taxBps)) / 10_000);
  const retentionCents = Math.round((safeNet * Math.abs(Math.round(retentionBps))) / 10_000);
  const grossCents = safeNet + taxCents - retentionCents;
  return { netCents: safeNet, taxCents, retentionCents, grossCents };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function centsToXmlAmount(cents: number): string {
  const abs = Math.max(0, Math.round(cents));
  const euros = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  return `${euros}.${rem}`;
}

export interface SepaTransactionInput {
  id: string;
  counterpartyName: string;
  iban: string;
  bic?: string;
  amountCents: number;
  remittanceInfo: string;
  mandateId?: string;
  mandateSignedDate?: string;
}

export function generateSepaXml(input: {
  type: 'pain.008' | 'pain.001';
  initiatorName: string;
  initiatorIban: string;
  initiatorBic?: string;
  creditorId?: string;
  executionDate: string;
  transactions: readonly SepaTransactionInput[];
}): string {
  const msgId = `EAR-${Date.now()}-${randomBytes(2).toString('hex').toUpperCase()}`;
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const nbOfTxs = input.transactions.length;
  const ctrlSumCents = input.transactions.reduce((acc, t) => acc + Math.max(0, Math.round(t.amountCents)), 0);
  const ctrlSum = centsToXmlAmount(ctrlSumCents);
  const cleanIban = input.initiatorIban.replace(/\s+/g, '').toUpperCase();
  const bic = (input.initiatorBic || 'NOTPROVIDED').trim().toUpperCase();

  if (input.type === 'pain.001') {
    const txXml = input.transactions
      .map(
        (t) => `      <CdtTrfTxInf>
        <PmtId><EndToEndId>${escapeXml(t.id)}</EndToEndId></PmtId>
        <Amt><InstdAmt Ccy="EUR">${centsToXmlAmount(t.amountCents)}</InstdAmt></Amt>
        <Cdtr><Nm>${escapeXml(t.counterpartyName)}</Nm></Cdtr>
        <CdtrAcct><Id><IBAN>${escapeXml(t.iban.replace(/\s+/g, '').toUpperCase())}</IBAN></Id></CdtrAcct>
        <RmtInf><Ustrd>${escapeXml(t.remittanceInfo)}</Ustrd></RmtInf>
      </CdtTrfTxInf>`,
      )
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${escapeXml(msgId)}</MsgId>
      <CreDtTm>${nowIso}</CreDtTm>
      <NbOfTxs>${nbOfTxs}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <InitgPty><Nm>${escapeXml(input.initiatorName)}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${escapeXml(msgId)}-1</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <NbOfTxs>${nbOfTxs}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <ReqdExctnDt>${escapeXml(input.executionDate)}</ReqdExctnDt>
      <Dbtr><Nm>${escapeXml(input.initiatorName)}</Nm></Dbtr>
      <DbtrAcct><Id><IBAN>${escapeXml(cleanIban)}</IBAN></Id></DbtrAcct>
      <DbtrAgt><FinInstnId><BIC>${escapeXml(bic)}</BIC></FinInstnId></DbtrAgt>
${txXml}
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>`;
  }

  const txXml = input.transactions
    .map(
      (t) => `      <DrctDbtTxInf>
        <PmtId><EndToEndId>${escapeXml(t.id)}</EndToEndId></PmtId>
        <InstdAmt Ccy="EUR">${centsToXmlAmount(t.amountCents)}</InstdAmt>
        <DrctDbtTx>
          <MndtRltdInf>
            <MndtId>${escapeXml(t.mandateId || t.id)}</MndtId>
            <DtOfSgntr>${escapeXml(t.mandateSignedDate || input.executionDate)}</DtOfSgntr>
          </MndtRltdInf>
        </DrctDbtTx>
        <Dbtr><Nm>${escapeXml(t.counterpartyName)}</Nm></Dbtr>
        <DbtrAcct><Id><IBAN>${escapeXml(t.iban.replace(/\s+/g, '').toUpperCase())}</IBAN></Id></DbtrAcct>
        <RmtInf><Ustrd>${escapeXml(t.remittanceInfo)}</Ustrd></RmtInf>
      </DrctDbtTxInf>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.02">
  <CstmrDrctDbtInitn>
    <GrpHdr>
      <MsgId>${escapeXml(msgId)}</MsgId>
      <CreDtTm>${nowIso}</CreDtTm>
      <NbOfTxs>${nbOfTxs}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <InitgPty><Nm>${escapeXml(input.initiatorName)}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${escapeXml(msgId)}-1</PmtInfId>
      <PmtMtd>DD</PmtMtd>
      <NbOfTxs>${nbOfTxs}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl><LclInstrm><Cd>CORE</Cd></LclInstrm><SeqTp>OOFF</SeqTp></PmtTpInf>
      <ReqdColltnDt>${escapeXml(input.executionDate)}</ReqdColltnDt>
      <Cdtr><Nm>${escapeXml(input.initiatorName)}</Nm></Cdtr>
      <CdtrAcct><Id><IBAN>${escapeXml(cleanIban)}</IBAN></Id></CdtrAcct>
      <CdtrAgt><FinInstnId><BIC>${escapeXml(bic)}</BIC></FinInstnId></CdtrAgt>
      <CdtrSchmeId><Id><PrvtId><Othr><Id>${escapeXml(input.creditorId || 'ES00000000000000')}</Id><SchmeNm><Prtry>SEPA</Prtry></SchmeNm></Othr></PrvtId></Id></CdtrSchmeId>
${txXml}
    </PmtInf>
  </CstmrDrctDbtInitn>
</Document>`;
}

// --- SCHEMAS ZOD STRICT ---

export const UpsertFiscalSettingsSchema = z
  .object({
    legalName: z.string().trim().min(2).max(160),
    nif: z.string().trim().min(4).max(32),
    vat: z.string().trim().max(32).optional().nullable(),
    fiscalAddress: z.string().trim().min(4).max(240),
    paperSize: z.enum(['A4']).default('A4'),
    unitSystem: z.enum(['METRIC']).default('METRIC'),
  })
  .strict();

export const UpsertTaxProfileSchema = z
  .object({
    taxKind: z.enum(TAX_KINDS),
    taxName: z.string().trim().min(2).max(80),
    rateBps: z.number().int().min(-5000).max(5000),
    isDefault: z.boolean().default(false),
  })
  .strict();

export const CreateTreasuryAccountSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    iban: z.string().trim().max(40).optional().nullable(),
    isOpen: z.boolean().default(true),
    balanceCents: z.number().int().min(-1_000_000_000).max(1_000_000_000).default(0),
  })
  .strict();

export const CreateFiscalDocumentSchema = z
  .object({
    series: z.enum(DOC_SERIES).default('F'),
    customerName: z.string().trim().min(2).max(140),
    customerNif: z.string().trim().max(32).optional().nullable(),
    eventId: z.string().trim().max(120).optional().nullable(),
    netCents: z.number().int().min(0).max(500_000_000),
    taxKind: z.enum(TAX_KINDS).default('IVA_21'),
    retentionKind: z.enum(['NONE', 'RET_19', 'RET_15', 'RET_7']).default('NONE'),
    issuedAt: z.string().optional(),
  })
  .strict();

export const RecordPaymentLinkSchema = z
  .object({
    treasuryAccountId: z.string().trim().max(120).optional().nullable(),
    fiscalDocumentId: z.string().trim().max(120).optional().nullable(),
    eventId: z.string().trim().max(120).optional().nullable(),
    amountCents: z.number().int().min(1).max(500_000_000),
    method: z.enum(PAYMENT_METHODS).default('TRANSFER'),
    reference: z.string().trim().max(120).optional().nullable(),
  })
  .strict();

export const SetFiscalPeriodLockSchema = z
  .object({
    lockedUntil: z.string().min(8),
    notes: z.string().trim().max(300).optional().nullable(),
  })
  .strict();

export const SepaXmlRequestSchema = z
  .object({
    type: z.enum(['pain.008', 'pain.001']),
    initiatorName: z.string().trim().min(2).max(140),
    initiatorIban: z.string().trim().min(15).max(40),
    initiatorBic: z.string().trim().max(16).optional(),
    creditorId: z.string().trim().max(40).optional(),
    executionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    transactions: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(35),
            counterpartyName: z.string().trim().min(2).max(70),
            iban: z.string().trim().min(15).max(40),
            amountCents: z.number().int().min(1).max(500_000_000),
            remittanceInfo: z.string().trim().min(1).max(140),
            mandateId: z.string().trim().max(35).optional(),
            mandateSignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();

// --- SERVICIOS MULTI-TENANT ---

export async function ensureCanonicalTaxProfiles(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const existing = await prisma.companyTaxProfile.findMany({
    where: scopeByTenant(tid),
    select: { taxKind: true },
  });
  const have = new Set(existing.map((e) => e.taxKind));
  const missing = CANONICAL_TAX_PROFILES.filter((p) => !have.has(p.taxKind));
  if (missing.length > 0) {
    await prisma.companyTaxProfile.createMany({
      data: missing.map((p) => ({
        tenantId: tid,
        taxKind: p.taxKind,
        taxName: p.taxName,
        rateBps: p.rateBps,
        isDefault: p.isDefault,
      })),
      skipDuplicates: true,
    });
  }
  return prisma.companyTaxProfile.findMany({
    where: scopeByTenant(tid),
    orderBy: [{ isDefault: 'desc' }, { rateBps: 'desc' }],
  });
}

export async function assertNotFiscalLocked(tenantId: string, issuedAt: Date): Promise<void> {
  const tid = assertTenantId(tenantId);
  const lock = await prisma.fiscalPeriodLock.findUnique({ where: { tenantId: tid } });
  if (lock && issuedAt.getTime() <= lock.lockedUntil.getTime()) {
    throw new FinanceDomainError(
      'FISCAL_PERIOD_LOCKED',
      `Periodo cerrado hasta ${lock.lockedUntil.toISOString().slice(0, 10)}. Emite una factura rectificativa (serie R).`,
      409,
    );
  }
}

export async function getFinanceOverview(tenantId: string) {
  const tid = assertTenantId(tenantId);
  const [taxProfiles, fiscalSettings, accounts, documents, payments, periodLock, outboxEvents] =
    await Promise.all([
      ensureCanonicalTaxProfiles(tid),
      prisma.companyFiscalSettings.findUnique({ where: { tenantId: tid } }),
      prisma.treasuryAccount.findMany({ where: scopeByTenant(tid), orderBy: { createdAt: 'asc' } }),
      prisma.rentalFiscalDocument.findMany({
        where: scopeByTenant(tid),
        orderBy: { issuedAt: 'desc' },
        take: 200,
      }),
      prisma.rentalPaymentLink.findMany({
        where: scopeByTenant(tid),
        include: {
          treasuryAccount: { select: { name: true } },
          fiscalDocument: { select: { docNumber: true, series: true } },
        },
        orderBy: { paidAt: 'desc' },
        take: 100,
      }),
      prisma.fiscalPeriodLock.findUnique({ where: { tenantId: tid } }),
      prisma.n8nOutboxEvent.findMany({
        where: { slug: 'rental.verifactu.facturae_322' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

  const totalTreasuryCents = accounts.reduce((sum, a) => sum + a.balanceCents, 0);
  const validatedGrossCents = documents
    .filter((d) => d.status === 'VALIDATED' && d.series !== 'R')
    .reduce((sum, d) => sum + d.grossCents, 0);

  return {
    tenantId: tid,
    taxProfiles: taxProfiles.map((t) => ({
      ...t,
      ratePercentLabel: formatBpsAsPercent(t.rateBps),
    })),
    fiscalSettings,
    accounts,
    documents: documents.map((d) => ({
      ...d,
      paymentStatus: computeInvoicePaymentStatus(d.grossCents, d.totalPaidCents, d.status, d.dueDate),
      dueDate: d.dueDate ? d.dueDate.toISOString() : null,
      voidedAt: d.voidedAt ? d.voidedAt.toISOString() : null,
      issuedAt: d.issuedAt.toISOString(),
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    })),
    payments: payments.map((p) => ({
      ...p,
      paidAt: p.paidAt.toISOString(),
      createdAt: p.createdAt.toISOString(),
    })),
    periodLock: periodLock
      ? {
          lockedUntil: periodLock.lockedUntil.toISOString(),
          lockedByEmail: periodLock.lockedByEmail,
          notes: periodLock.notes,
        }
      : null,
    verifactuQueueCount: outboxEvents.length,
    totals: {
      totalTreasuryCents,
      validatedGrossCents,
    },
  };
}

export async function upsertCompanyFiscalSettings(
  input: z.infer<typeof UpsertFiscalSettingsSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.companyFiscalSettings.upsert({
    where: { tenantId: tid },
    create: {
      tenantId: tid,
      legalName: input.legalName,
      nif: input.nif,
      vat: input.vat ?? null,
      fiscalAddress: input.fiscalAddress,
      paperSize: input.paperSize,
      unitSystem: input.unitSystem,
    },
    update: {
      legalName: input.legalName,
      nif: input.nif,
      vat: input.vat ?? null,
      fiscalAddress: input.fiscalAddress,
      paperSize: input.paperSize,
      unitSystem: input.unitSystem,
    },
  });
}

export async function upsertTaxProfile(
  input: z.infer<typeof UpsertTaxProfileSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  if (input.isDefault) {
    await prisma.companyTaxProfile.updateMany({
      where: scopeByTenant(tid),
      data: { isDefault: false },
    });
  }
  return prisma.companyTaxProfile.upsert({
    where: { tenantId_taxKind: { tenantId: tid, taxKind: input.taxKind } },
    create: {
      tenantId: tid,
      taxKind: input.taxKind,
      taxName: input.taxName,
      rateBps: input.rateBps,
      isDefault: input.isDefault,
    },
    update: {
      taxName: input.taxName,
      rateBps: input.rateBps,
      isDefault: input.isDefault,
    },
  });
}

export async function createTreasuryAccount(
  input: z.infer<typeof CreateTreasuryAccountSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.treasuryAccount.create({
    data: {
      tenantId: tid,
      name: input.name,
      iban: input.iban ?? null,
      isOpen: input.isOpen,
      balanceCents: Math.round(input.balanceCents),
    },
  });
}

export async function nextDocNumber(tenantId: string, series: string): Promise<string> {
  const year = new Date().getUTCFullYear();
  const count = await prisma.rentalFiscalDocument.count({
    where: scopeByTenant(tenantId, { series }),
  });
  return `${series}-${year}-${String(count + 1).padStart(4, '0')}`;
}

export async function createFiscalDocument(
  input: z.infer<typeof CreateFiscalDocumentSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const profiles = await ensureCanonicalTaxProfiles(tid);
  const taxProfile = profiles.find((p) => p.taxKind === input.taxKind);
  const retProfile =
    input.retentionKind !== 'NONE' ? profiles.find((p) => p.taxKind === input.retentionKind) : null;

  const issuedAt = input.issuedAt ? new Date(input.issuedAt) : new Date();
  if (Number.isNaN(issuedAt.getTime())) {
    throw new FinanceDomainError('INVALID_DATE', 'Fecha de emisión inválida.', 400);
  }

  const totals = computeDocumentTotalsCents(
    input.netCents,
    taxProfile?.rateBps ?? 2100,
    retProfile?.rateBps ?? 0,
  );
  const docNumber = await nextDocNumber(tid, input.series);

  return prisma.rentalFiscalDocument.create({
    data: {
      tenantId: tid,
      series: input.series,
      docNumber,
      customerName: input.customerName,
      customerNif: input.customerNif ?? null,
      eventId: input.eventId ?? null,
      issuedAt,
      netCents: totals.netCents,
      taxCents: totals.taxCents,
      retentionCents: totals.retentionCents,
      grossCents: totals.grossCents,
      taxKind: input.taxKind,
      status: 'DRAFT',
      verifactuStatus: 'PENDING',
    },
  });
}

export async function validateFiscalDocument(documentId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const doc = await prisma.rentalFiscalDocument.findUnique({ where: { id: documentId } });
  if (!doc) {
    throw new FinanceDomainError('DOCUMENT_NOT_FOUND', 'Documento fiscal no encontrado.', 404);
  }
  assertSameTenant(doc.tenantId, tid);
  if (doc.status === 'VALIDATED') {
    return doc;
  }

  await assertNotFiscalLocked(tid, doc.issuedAt);

  return prisma.$transaction(
    async (tx) => {
      const outbox = await tx.n8nOutboxEvent.create({
        data: {
          slug: 'rental.verifactu.facturae_322',
          status: 'PENDING_RETRY',
          payload: {
            schemaVersion: 'Facturae-3.2.2',
            verifactuMode: 'QUEUED',
            tenantId: tid,
            docNumber: doc.docNumber,
            series: doc.series,
            customerName: doc.customerName,
            customerNif: doc.customerNif,
            netCents: doc.netCents,
            taxCents: doc.taxCents,
            retentionCents: doc.retentionCents,
            grossCents: doc.grossCents,
            issuedAt: doc.issuedAt.toISOString(),
          },
        },
        select: { id: true },
      });

      return tx.rentalFiscalDocument.update({
        where: { id: doc.id },
        data: {
          status: 'VALIDATED',
          verifactuStatus: 'QUEUED',
          outboxEventId: outbox.id,
        },
      });
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function updateOrDeleteLockedCheck(documentId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const doc = await prisma.rentalFiscalDocument.findUnique({ where: { id: documentId } });
  if (!doc) {
    throw new FinanceDomainError('DOCUMENT_NOT_FOUND', 'Documento fiscal no encontrado.', 404);
  }
  assertSameTenant(doc.tenantId, tid);
  if (doc.status === 'VALIDATED') {
    await assertNotFiscalLocked(tid, doc.issuedAt);
    throw new FinanceDomainError(
      'VALIDATED_DOCUMENT_IMMUTABLE',
      'Una factura validada no se edita ni se borra; emite una rectificativa (serie R).',
      409,
    );
  }
  return doc;
}

export async function rectifyFiscalDocument(documentId: string, tenantId: string) {
  const tid = assertTenantId(tenantId);
  const original = await prisma.rentalFiscalDocument.findUnique({ where: { id: documentId } });
  if (!original) {
    throw new FinanceDomainError('DOCUMENT_NOT_FOUND', 'Documento original no encontrado.', 404);
  }
  assertSameTenant(original.tenantId, tid);

  const rectNumber = await nextDocNumber(tid, 'R');
  return prisma.$transaction(
    async (tx) => {
      const rect = await tx.rentalFiscalDocument.create({
        data: {
          tenantId: tid,
          series: 'R',
          docNumber: rectNumber,
          customerName: original.customerName,
          customerNif: original.customerNif,
          eventId: original.eventId,
          issuedAt: new Date(),
          netCents: -Math.abs(original.netCents),
          taxCents: -Math.abs(original.taxCents),
          retentionCents: -Math.abs(original.retentionCents),
          grossCents: -Math.abs(original.grossCents),
          taxKind: original.taxKind,
          status: 'VALIDATED',
          rectifiesDocId: original.id,
          verifactuStatus: 'QUEUED',
        },
      });
      await tx.rentalFiscalDocument.update({
        where: { id: original.id },
        data: { status: 'RECTIFIED' },
      });
      return rect;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function voidFiscalDocument(
  documentId: string,
  reason: string | undefined,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  const doc = await prisma.rentalFiscalDocument.findUnique({ where: { id: documentId } });
  if (!doc) {
    throw new FinanceDomainError('DOCUMENT_NOT_FOUND', 'Documento fiscal no encontrado.', 404);
  }
  assertSameTenant(doc.tenantId, tid);
  if (doc.status === 'VOIDED') return doc;
  await assertNotFiscalLocked(tid, doc.issuedAt);
  return prisma.rentalFiscalDocument.update({
    where: { id: doc.id },
    data: {
      status: 'VOIDED',
      paymentStatus: 'voided',
      voidedAt: new Date(),
      voidReason: reason?.trim() || 'Anulación manual',
    },
  });
}

export async function recordRentalPaymentLink(
  input: z.infer<typeof RecordPaymentLinkSchema>,
  tenantId: string,
) {
  const tid = assertTenantId(tenantId);
  return prisma.$transaction(
    async (tx) => {
      if (input.treasuryAccountId) {
        const acct = await tx.treasuryAccount.findUnique({ where: { id: input.treasuryAccountId } });
        if (!acct) throw new FinanceDomainError('ACCOUNT_NOT_FOUND', 'Cuenta de tesorería no encontrada.', 404);
        assertSameTenant(acct.tenantId, tid);
        await tx.treasuryAccount.update({
          where: { id: acct.id },
          data: { balanceCents: { increment: Math.round(input.amountCents) } },
        });
      }
      if (input.fiscalDocumentId) {
        const doc = await tx.rentalFiscalDocument.findUnique({ where: { id: input.fiscalDocumentId } });
        if (!doc) throw new FinanceDomainError('DOCUMENT_NOT_FOUND', 'Factura vinculada no encontrada.', 404);
        assertSameTenant(doc.tenantId, tid);
        const nextPaid = doc.totalPaidCents + Math.round(input.amountCents);
        const nextPaymentStatus = computeInvoicePaymentStatus(doc.grossCents, nextPaid, doc.status, doc.dueDate);
        await tx.rentalFiscalDocument.update({
          where: { id: doc.id },
          data: {
            totalPaidCents: nextPaid,
            paymentStatus: nextPaymentStatus,
          },
        });
      }
      return tx.rentalPaymentLink.create({
        data: {
          tenantId: tid,
          treasuryAccountId: input.treasuryAccountId ?? null,
          fiscalDocumentId: input.fiscalDocumentId ?? null,
          eventId: input.eventId ?? null,
          amountCents: Math.round(input.amountCents),
          method: input.method,
          reference: input.reference ?? null,
        },
      });
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function setFiscalPeriodLock(
  input: z.infer<typeof SetFiscalPeriodLockSchema>,
  tenantId: string,
  actorEmail?: string,
) {
  const tid = assertTenantId(tenantId);
  const dt = new Date(input.lockedUntil);
  if (Number.isNaN(dt.getTime())) {
    throw new FinanceDomainError('INVALID_DATE', 'Fecha de cierre fiscal inválida.', 400);
  }
  return prisma.fiscalPeriodLock.upsert({
    where: { tenantId: tid },
    create: {
      tenantId: tid,
      lockedUntil: dt,
      lockedByEmail: actorEmail ?? null,
      notes: input.notes ?? null,
    },
    update: {
      lockedUntil: dt,
      lockedByEmail: actorEmail ?? null,
      notes: input.notes ?? null,
    },
  });
}
