import assert from 'node:assert/strict';
import {
  AcceptContractSchema,
  B2G_MINOR_CONTRACT_LIMIT_CENTS,
  DealRegistrationInputSchema,
  computeDealProtectedUntil,
  computeLeadDedupeHash,
  evaluateB2gThresholdAlert,
  evaluateRealtimeFraud,
  isDealConflictBlocked,
  maskContactIdentifier,
} from '../src/lib/affiliates/affiliate-enterprise-guard';

/**
 * RFC-005 · Bloque 8C.4 — Suite determinista de Deal Registration, Contratos y Antifraude Activo.
 */

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${name}`);
}

check('DealRegistrationInputSchema valida y rechaza claves extra / floats', () => {
  const ok = DealRegistrationInputSchema.safeParse({
    schemaVersion: 1,
    vertical: 'B2G_AYUNTAMIENTO',
    organizationName: 'Ayuntamiento Demo',
    contactEmailOrCif: 'P2800001A',
    estimatedBudgetCents: 1_500_000,
    notes: 'Fiestas patronales 2027',
  });
  assert.equal(ok.success, true);

  const badFloat = DealRegistrationInputSchema.safeParse({
    schemaVersion: 1,
    vertical: 'BODA_FINCA',
    organizationName: 'Finca X',
    contactEmailOrCif: 'a@b.es',
    estimatedBudgetCents: 100.5,
  });
  assert.equal(badFloat.success, false);

  const badExtra = DealRegistrationInputSchema.safeParse({
    schemaVersion: 1,
    vertical: 'BODA_FINCA',
    organizationName: 'Finca X',
    contactEmailOrCif: 'a@b.es',
    estimatedBudgetCents: 50000,
    evil: true,
  });
  assert.equal(badExtra.success, false);
});

check('leadDedupeHash normaliza y enmascara PII sin exponer email/CIF', () => {
  const h1 = computeLeadDedupeHash('  B-12345678 ');
  const h2 = computeLeadDedupeHash('b12345678');
  assert.equal(h1, h2);
  assert.equal(h1.length, 64);
  assert.equal(maskContactIdentifier('cliente@empresa.es'), 'cl***@empresa.es');
  assert.equal(maskContactIdentifier('B12345678'), 'B1***78');
});

check('isDealConflictBlocked detecta conflicto 409 con deal activo de otro afiliado', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const future = new Date(now.getTime() + 30 * 86_400_000);
  const past = new Date(now.getTime() - 2 * 86_400_000);

  assert.equal(
    isDealConflictBlocked({
      existingDeals: [{ affiliateId: 'AFF-1', status: 'APPROVED_PROTECTED', protectedUntil: future }],
      requestingAffiliateId: 'AFF-2',
      now,
    }),
    true,
  );
  assert.equal(
    isDealConflictBlocked({
      existingDeals: [{ affiliateId: 'AFF-1', status: 'APPROVED_PROTECTED', protectedUntil: past }],
      requestingAffiliateId: 'AFF-2',
      now,
    }),
    false,
  );
  assert.equal(
    isDealConflictBlocked({
      existingDeals: [{ affiliateId: 'AFF-1', status: 'PENDING_REVIEW', protectedUntil: null }],
      requestingAffiliateId: 'AFF-1',
      now,
    }),
    false,
  );
});

check('Protección 60-90 días y alerta B2G > 14.250 € SIN recorte Math.min', () => {
  const base = new Date('2026-12-22T00:00:00Z');
  const p60 = computeDealProtectedUntil(60, base);
  const p90 = computeDealProtectedUntil(90, base);
  assert.equal(Math.round((p60.getTime() - base.getTime()) / 86_400_000), 60);
  assert.equal(Math.round((p90.getTime() - base.getTime()) / 86_400_000), 90);

  assert.equal(evaluateB2gThresholdAlert('B2G_AYUNTAMIENTO', B2G_MINOR_CONTRACT_LIMIT_CENTS), false);
  assert.equal(evaluateB2gThresholdAlert('B2G_AYUNTAMIENTO', B2G_MINOR_CONTRACT_LIMIT_CENTS + 1), true);
  assert.equal(evaluateB2gThresholdAlert('CORPORATE_B2B', 5_000_000), false);
});

check('evaluateRealtimeFraud detecta clic <5s, ráfaga >20 clics y Brand Bidding', () => {
  const now = new Date('2026-12-22T12:00:10Z');
  const clean = evaluateRealtimeFraud({
    clickedAt: new Date(now.getTime() - 120_000),
    conversionAt: now,
    recentClicksIn60s: 2,
    utmSource: 'instagram',
    utmMedium: 'organic',
    utmTerm: 'bodas madrid',
  });
  assert.equal(clean.riskLevel, 'LOW');
  assert.equal(clean.recommendedStatus, 'ALLOW_AUTO');

  const fastClick = evaluateRealtimeFraud({
    clickedAt: new Date(now.getTime() - 2_000),
    conversionAt: now,
  });
  assert.equal(fastClick.riskLevel, 'HIGH_RISK');
  assert.ok(fastClick.flags.includes('IMPOSSIBLE_CLICK_SPEED'));
  assert.equal(fastClick.recommendedStatus, 'ESCROW_HOLD');

  const flood = evaluateRealtimeFraud({ recentClicksIn60s: 25 });
  assert.equal(flood.riskLevel, 'HIGH_RISK');
  assert.ok(flood.flags.includes('CLICK_FLOOD'));

  const brandBid = evaluateRealtimeFraud({
    utmSource: 'google',
    utmMedium: 'cpc',
    utmTerm: 'contratar edwin agudelo mariachi',
  });
  assert.equal(brandBid.riskLevel, 'HIGH_RISK');
  assert.ok(brandBid.flags.includes('BRAND_BIDDING_VIOLATION'));
  assert.equal(brandBid.recommendedStatus, 'IN_REVIEW');
});

check('AcceptContractSchema y gate conceptual CONTRACT_NOT_ACCEPTED', () => {
  assert.equal(AcceptContractSchema.safeParse({ schemaVersion: 1, termsVersion: 'v2026.1' }).success, true);
  assert.equal(AcceptContractSchema.safeParse({ schemaVersion: 1, termsVersion: 'v2026.1', extra: 1 }).success, false);
  const canRegisterDeal = (contractRequired: boolean, accepted: boolean) =>
    !contractRequired || accepted ? { ok: true } : { ok: false, http: 400, errorCode: 'CONTRACT_NOT_ACCEPTED' };
  assert.deepEqual(canRegisterDeal(true, false), { ok: false, http: 400, errorCode: 'CONTRACT_NOT_ACCEPTED' });
  assert.deepEqual(canRegisterDeal(true, true), { ok: true });
});

console.log(`VERIFY_8C4_ENTERPRISE=PASS (${passed}/${passed})`);
