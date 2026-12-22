import assert from 'node:assert/strict';
import {
  AttributionConfigSchema,
  SubIdsSchema,
  buildClickCookieOptions,
  buildDeduplicationKey,
  generateClickId,
  resolveMultiTouchAttribution,
  sanitizeSubIdsFromSearchParams,
  signClickIdCookieValue,
  verifyClickIdCookieValue,
} from '../src/lib/affiliates/affiliate-attribution-engine';

/**
 * RFC-005 · Bloque 8C.2 — Suite determinista de Tracking First-Party y Atribución Multi-Touch.
 */

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${name}`);
}

const SECRET = 'test-hmac-secret-for-8c2-verification';
const now = new Date('2026-12-22T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

check('FIRST_CLICK atribuye 100% al primer toque válido dentro de windowDays', () => {
  const res = resolveMultiTouchAttribution({
    model: 'FIRST_CLICK',
    windowDays: 30,
    totalCommissionCents: 10_000,
    touches: [
      { clickId: 'ear_cid_expired', affiliateId: 'AFF-OLD', clickedAt: daysAgo(45) },
      { clickId: 'ear_cid_first', affiliateId: 'AFF-A', clickedAt: daysAgo(10) },
      { clickId: 'ear_cid_last', affiliateId: 'AFF-B', clickedAt: daysAgo(2) },
    ],
    conversionAt: now,
  });
  assert.equal(res.attributed, true);
  assert.equal(res.source, 'FIRST_CLICK');
  assert.equal(res.allocations.length, 1);
  assert.equal(res.allocations[0]?.affiliateId, 'AFF-A');
  assert.equal(res.allocations[0]?.amountCents, 10_000);
});

check('LAST_CLICK atribuye 100% al último toque válido y respeta COUPON > CLICK', () => {
  const clickRes = resolveMultiTouchAttribution({
    model: 'LAST_CLICK',
    windowDays: 30,
    totalCommissionCents: 8_500,
    touches: [
      { clickId: 'ear_cid_1', affiliateId: 'AFF-A', clickedAt: daysAgo(10) },
      { clickId: 'ear_cid_2', affiliateId: 'AFF-B', clickedAt: daysAgo(1) },
    ],
    conversionAt: now,
  });
  assert.equal(clickRes.source, 'LAST_CLICK');
  assert.equal(clickRes.allocations[0]?.affiliateId, 'AFF-B');
  assert.equal(clickRes.allocations[0]?.amountCents, 8_500);

  const couponRes = resolveMultiTouchAttribution({
    model: 'LAST_CLICK',
    windowDays: 30,
    totalCommissionCents: 8_500,
    couponAffiliateId: 'AFF-COUPON',
    touches: [{ clickId: 'ear_cid_2', affiliateId: 'AFF-B', clickedAt: daysAgo(1) }],
    conversionAt: now,
  });
  assert.equal(couponRes.source, 'COUPON');
  assert.equal(couponRes.allocations[0]?.affiliateId, 'AFF-COUPON');
  assert.equal(couponRes.allocations[0]?.amountCents, 8_500);
});

check('LINEAR_SPLIT reparte 1.000 cts entre 3 toques con suma EXACTA (333 + 333 + 334)', () => {
  const res = resolveMultiTouchAttribution({
    model: 'LINEAR_SPLIT',
    windowDays: 90,
    totalCommissionCents: 1_000,
    touches: [
      { clickId: 'ear_cid_1', affiliateId: 'AFF-1', clickedAt: daysAgo(20) },
      { clickId: 'ear_cid_2', affiliateId: 'AFF-2', clickedAt: daysAgo(10) },
      { clickId: 'ear_cid_3', affiliateId: 'AFF-3', clickedAt: daysAgo(1) },
    ],
    conversionAt: now,
  });
  assert.equal(res.attributed, true);
  assert.equal(res.source, 'LINEAR_SPLIT');
  assert.deepEqual(
    res.allocations.map((a) => a.amountCents),
    [333, 333, 334],
  );
  const sum = res.allocations.reduce((acc, a) => acc + a.amountCents, 0);
  assert.equal(sum, 1_000);
});

check('Expiración estricta de windowDays devuelve NOT_CREDITED', () => {
  const res = resolveMultiTouchAttribution({
    model: 'LAST_CLICK',
    windowDays: 7,
    totalCommissionCents: 5_000,
    touches: [{ clickId: 'ear_cid_old', affiliateId: 'AFF-OLD', clickedAt: daysAgo(8) }],
    conversionAt: now,
  });
  assert.equal(res.attributed, false);
  assert.equal(res.source, 'NOT_CREDITED');
  assert.equal(res.allocations.length, 0);
});

check('Cookie ear_aff_cid firmada con HMAC-SHA-256 valida íntegra y rechaza manipulación', () => {
  const cid = generateClickId();
  assert.equal(cid.startsWith('ear_cid_'), true);
  const signed = signClickIdCookieValue(cid, SECRET);
  assert.equal(verifyClickIdCookieValue(signed, SECRET), cid);

  // Tampered clickId
  assert.equal(verifyClickIdCookieValue(signed.replace('ear_cid_', 'ear_cid_x'), SECRET), null);
  // Tampered signature
  const tamperedSig = `${signed.slice(0, -1)}${signed.endsWith('0') ? '1' : '0'}`;
  assert.equal(verifyClickIdCookieValue(tamperedSig, SECRET), null);
  // Wrong secret
  assert.equal(verifyClickIdCookieValue(signed, 'other-secret-key-value'), null);
});

check('sub1..sub5 sanitizan XSS/SQLi/CSV injection y buildDeduplicationKey es determinista', () => {
  const sp = new URLSearchParams('sub1=meta_ads&sub2=<script>&sub3==CMD()&sub4=finca-1&sub5=v2_ok');
  const clean = sanitizeSubIdsFromSearchParams(sp);
  assert.equal(clean.sub1, 'meta_ads');
  assert.equal(clean.sub2, undefined);
  assert.equal(clean.sub3, undefined);
  assert.equal(clean.sub4, 'finca-1');
  assert.equal(clean.sub5, 'v2_ok');

  assert.equal(SubIdsSchema.safeParse({ sub1: 'valid_1-a' }).success, true);
  assert.equal(SubIdsSchema.safeParse({ sub1: 'bad value!' }).success, false);
  assert.equal(AttributionConfigSchema.safeParse({ schemaVersion: 1, attributionModel: 'LINEAR_SPLIT', windowDays: 90 }).success, true);
  assert.equal(AttributionConfigSchema.safeParse({ schemaVersion: 1, attributionModel: 'LINEAR_SPLIT', windowDays: 0 }).success, false);

  const k1 = buildDeduplicationKey({ campaignId: 'camp-1', orderRef: 'ord-99', clickId: 'ear_cid_1' });
  const k2 = buildDeduplicationKey({ campaignId: 'CAMP-1', orderRef: 'ord-99', clickId: 'ear_cid_1' });
  assert.equal(k1, k2);
  assert.equal(buildClickCookieOptions(30, true).httpOnly, true);
  assert.equal(buildClickCookieOptions(30, true).maxAge, 30 * 86_400);
});

console.log(`VERIFY_8C2_ATTRIBUTION=PASS (${passed}/${passed})`);
