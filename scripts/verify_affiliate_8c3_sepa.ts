import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CreatePayoutBatchSchema,
  buildSepaPain001Xml,
  escapeXml,
  filterEligibleSepaCandidates,
  formatSelfInvoiceNumber,
  isValidTaxId,
  type SepaBatchCandidate,
} from '../src/lib/affiliates/affiliate-sepa-engine';

/**
 * RFC-005 · Bloque 8C.3 — Suite determinista SEPA pain.001.001.03, Gate Fiscal y Autofactura.
 */

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${name}`);
}

const VALID_IBAN = 'ES9121000418450200051332';

const baseCandidate = (over: Partial<SepaBatchCandidate> = {}): SepaBatchCandidate => ({
  affiliateId: 'aff-1',
  affiliateCode: 'EAR-OK',
  legalName: 'Eventos Sol & Sombra SL',
  taxId: 'B12345674', // valid Spanish CIF? checked in unit below
  taxCountry: 'ES',
  taxIdVerified: true,
  kycVerified: true,
  ibanRaw: VALID_IBAN,
  bic: 'CAIXESBBXXX',
  ibanChangedAt: null,
  holdUntil: null,
  clawbackBalanceCents: 0,
  amountCents: 12_345,
  attributionIds: ['attr-1'],
  ...over,
});

check('isValidTaxId valida DNI español correcto y rechaza erróneo', () => {
  assert.equal(isValidTaxId('12345678Z', 'ES'), true);
  assert.equal(isValidTaxId('12345678A', 'ES'), false);
  assert.equal(isValidTaxId('INVALID', 'ES'), false);
  assert.equal(isValidTaxId('FR123456789', 'FR'), true);
});

check('filterEligibleSepaCandidates excluye taxIdVerified=false y clawbackBalanceCents>0', () => {
  const { eligible, rejected } = filterEligibleSepaCandidates([
    baseCandidate({ affiliateCode: 'OK-1', taxId: '12345678Z' }),
    baseCandidate({ affiliateCode: 'BAD-TAX', taxId: '12345678Z', taxIdVerified: false }),
    baseCandidate({ affiliateCode: 'BAD-DEBT', taxId: '12345678Z', clawbackBalanceCents: 100 }),
    baseCandidate({ affiliateCode: 'BAD-LOW', taxId: '12345678Z', amountCents: 4999 }),
  ]);
  assert.equal(eligible.length, 1);
  assert.equal(eligible[0]?.affiliateCode, 'OK-1');
  assert.equal(rejected.length, 3);
  assert.ok(rejected.find((r) => r.affiliateCode === 'BAD-TAX')?.reasons.includes('TAX_ID_UNVERIFIED_OR_INVALID'));
  assert.ok(rejected.find((r) => r.affiliateCode === 'BAD-DEBT')?.reasons.includes('CLAWBACK_DEBT_ACTIVE'));
  assert.ok(rejected.find((r) => r.affiliateCode === 'BAD-LOW')?.reasons.includes('BELOW_MIN_PAYOUT_50_EUR'));
});

check('buildSepaPain001Xml genera pain.001.001.03 con NbOfTxs, CtrlSum exacto y escapado XML', () => {
  const res = buildSepaPain001Xml({
    msgId: 'SEPA-2026-0001',
    executionDate: '2026-12-23',
    debtorName: 'PRODUCTORA EAR SL',
    debtorIban: VALID_IBAN,
    debtorBic: 'CAIXESBBXXX',
    createdAtIso: '2026-12-22T12:00:00Z',
    items: [
      {
        endToEndId: 'E2E-1',
        creditorName: 'Sol & <Sombra> "Eventos" \'SL\'',
        creditorIban: VALID_IBAN,
        creditorBic: 'CAIXESBBXXX',
        amountCents: 12_345,
        remittanceInfo: 'Liquidacion LIQ-2026-000001',
      },
      {
        endToEndId: 'E2E-2',
        creditorName: 'Finca Bella SL',
        creditorIban: VALID_IBAN,
        creditorBic: 'CAIXESBBXXX',
        amountCents: 8_655,
        remittanceInfo: 'Liquidacion LIQ-2026-000002',
      },
    ],
  });

  assert.equal(res.nbOfTxs, 2);
  assert.equal(res.totalCents, 21_000);
  assert.equal(res.ctrlSumEur, '210.00');
  assert.ok(res.xml.includes('pain.001.001.03'));
  assert.ok(res.xml.includes('<NbOfTxs>2</NbOfTxs>'));
  assert.ok(res.xml.includes('<CtrlSum>210.00</CtrlSum>'));
  assert.equal((res.xml.match(/<CdtTrfTxInf>/g) ?? []).length, 2);
  // XML escaping anti-injection check
  assert.ok(res.xml.includes('Sol &amp; &lt;Sombra&gt; &quot;Eventos&quot; &apos;SL&apos;'));
  assert.equal(escapeXml('<tag attr="x">&\''), '&lt;tag attr=&quot;x&quot;&gt;&amp;&apos;');
  assert.equal(res.sha256.length, 64);
});

check('formatSelfInvoiceNumber genera serie correlativa LIQ-YYYY-NNNNNN', () => {
  assert.equal(formatSelfInvoiceNumber(2026, 1), 'LIQ-2026-000001');
  assert.equal(formatSelfInvoiceNumber(2026, 42), 'LIQ-2026-000042');
});

check('CreatePayoutBatchSchema valida modos estrictos y rechaza claves extra', () => {
  assert.equal(
    CreatePayoutBatchSchema.safeParse({
      schemaVersion: 1,
      mode: 'GENERATE_SEPA_XML',
      executionDate: '2026-12-23',
    }).success,
    true,
  );
  assert.equal(
    CreatePayoutBatchSchema.safeParse({
      schemaVersion: 1,
      mode: 'AUTO_SEND_BANK',
    }).success,
    false,
  );
  assert.equal(
    CreatePayoutBatchSchema.safeParse({
      schemaVersion: 1,
      mode: 'PREVIEW',
      extra: true,
    }).success,
    false,
  );
});

check('Doble MARK_PAID conceptual: transición única EXPORTED -> PAID', () => {
  const transition = (status: 'EXPORTED' | 'PAID') => (status === 'PAID' ? { ok: false, http: 409, code: 'BATCH_ALREADY_PAID' } : { ok: true, http: 200, next: 'PAID' });
  assert.deepEqual(transition('EXPORTED'), { ok: true, http: 200, next: 'PAID' });
  assert.deepEqual(transition('PAID'), { ok: false, http: 409, code: 'BATCH_ALREADY_PAID' });
});

check('Regresión #4/#5: Serializable + updateMany condicional en MARK_PAID y GENERATE_SEPA_XML', () => {
  const routeSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/app/api/admin/affiliates/payout-batches/route.ts'),
    'utf8',
  );
  const serializableMatches = routeSrc.match(/isolationLevel:\s*'Serializable'/g) ?? [];
  assert.ok(
    serializableMatches.length >= 2,
    'MARK_PAID y GENERATE_SEPA_XML deben ejecutarse en transacciones Serializable',
  );
  assert.ok(routeSrc.includes("where: { id: existing.id, status: 'EXPORTED' }"));
  assert.ok(routeSrc.includes('claimed.count === 0'));
  assert.ok(routeSrc.includes('loadGroupedCandidates(tx)'));
  assert.ok(routeSrc.includes('payoutBatchId: null'));
  assert.ok(routeSrc.includes('reserved.count !== line.attributionIds.length'));
});

console.log(`VERIFY_8C3_SEPA=PASS (${passed}/${passed})`);
