import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ClawbackEventInputSchema,
  computeDisputeWonReinstateDelta,
  computeIncrementalClawbackCents,
  isPayoutBlockedByClawback,
  netCommissionAgainstClawbackDebt,
  resolveOriginalCommissionCents,
} from '../src/lib/affiliates/affiliate-clawback-engine';
import { filterExportablePayouts } from '../src/lib/affiliates/affiliate-ops-engine';

/**
 * RFC-005 · Bloque 8C.1 — Suite determinista de invariantes financieros (clawbacks).
 * Cubre:
 *  1. Reembolso total exacto al céntimo.
 *  2. Múltiples reembolsos parciales secuenciales (3 x 33,33%) cerrando al céntimo exacto sin sobre-descuento.
 *  3. Rechazo fail-closed si el reembolso excede el pedido (`EXCEEDS_COMMISSION_CENTS`).
 *  4. Ciclo completo de disputa: `DISPUTE_HOLD` + `DISPUTE_WON_REINSTATE` (reintegro exacto) + idempotencia.
 *  5. Bloqueo estricto de payout/exportación CSV cuando `clawbackBalanceCents > 0`.
 *  6. Compensación neta de deuda contra nueva comisión aprobada.
 *  7. Validación Zod `.strict()` rechazando claves extra y floats.
 */

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${name}`);
}

check('Reembolso total (100% de 10.000 cts comisión sobre 100.000 cts)', () => {
  const res = computeIncrementalClawbackCents({
    commissionCents: 10_000,
    totalOrderCents: 100_000,
    cumulativeRefundedCents: 100_000,
    alreadyClawedBackCents: 0,
  });
  assert.equal(res.ok, true);
  assert.equal(res.deltaCents, 10_000);
  assert.equal(res.fullyReversed, true);
});

check('Tres reembolsos parciales exactos (33.333 + 33.333 + 33.334) suman 10.000 cts exactos', () => {
  const r1 = computeIncrementalClawbackCents({
    commissionCents: 10_000,
    totalOrderCents: 100_000,
    cumulativeRefundedCents: 33_333,
    alreadyClawedBackCents: 0,
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.deltaCents, 3_333);
  assert.equal(r1.fullyReversed, false);

  const r2 = computeIncrementalClawbackCents({
    commissionCents: 10_000,
    totalOrderCents: 100_000,
    cumulativeRefundedCents: 66_666,
    alreadyClawedBackCents: r1.deltaCents,
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.deltaCents, 3_334);
  assert.equal(r2.fullyReversed, false);

  const r3 = computeIncrementalClawbackCents({
    commissionCents: 10_000,
    totalOrderCents: 100_000,
    cumulativeRefundedCents: 100_000,
    alreadyClawedBackCents: r1.deltaCents + r2.deltaCents,
  });
  assert.equal(r3.ok, true);
  assert.equal(r3.deltaCents, 3_333);
  assert.equal(r3.fullyReversed, true);
  assert.equal(r1.deltaCents + r2.deltaCents + r3.deltaCents, 10_000);
});

check('Rechaza reembolso mayor al total del pedido (fail-closed sin Math.min)', () => {
  const res = computeIncrementalClawbackCents({
    commissionCents: 5_000,
    totalOrderCents: 50_000,
    cumulativeRefundedCents: 50_001,
    alreadyClawedBackCents: 0,
  });
  assert.equal(res.ok, false);
  assert.equal(res.errorCode, 'EXCEEDS_COMMISSION_CENTS');
});

check('Idempotencia lógica de mismo reembolso acumulado devuelve deltaCents = 0', () => {
  const res = computeIncrementalClawbackCents({
    commissionCents: 10_000,
    totalOrderCents: 100_000,
    cumulativeRefundedCents: 50_000,
    alreadyClawedBackCents: 5_000,
  });
  assert.equal(res.ok, true);
  assert.equal(res.deltaCents, 0);
  assert.equal(res.fullyReversed, false);
});

check('Disputa ganada reintegra exactamente el hold previo y segundo reintegro da 0', () => {
  const d1 = computeDisputeWonReinstateDelta({ heldCents: 7_500, alreadyReinstatedCents: 0 });
  assert.equal(d1, -7_500);
  const d2 = computeDisputeWonReinstateDelta({ heldCents: 7_500, alreadyReinstatedCents: 7_500 });
  assert.equal(d2, 0);
});

check('isPayoutBlockedByClawback bloquea cualquier saldo deudor > 0', () => {
  assert.equal(isPayoutBlockedByClawback(0), false);
  assert.equal(isPayoutBlockedByClawback(1), true);
  assert.equal(isPayoutBlockedByClawback(10_000), true);
});

check('filterExportablePayouts bloquea afiliado con clawbackBalanceCents > 0', () => {
  const out = filterExportablePayouts([
    {
      affiliateCode: 'AFF-CLEAN',
      holderLabel: 'Clean Partner',
      status: 'APPROVED',
      holdUntil: null,
      ibanChangedAt: null,
      kycVerified: true,
      ibanRaw: 'ES9121000418450200051332',
      bic: 'CAIXESBBXXX',
      amountCents: 10_000,
      clawbackBalanceCents: 0,
    },
    {
      affiliateCode: 'AFF-DEBT',
      holderLabel: 'Debt Partner',
      status: 'APPROVED',
      holdUntil: null,
      ibanChangedAt: null,
      kycVerified: true,
      ibanRaw: 'ES9121000418450200051332',
      bic: 'CAIXESBBXXX',
      amountCents: 10_000,
      clawbackBalanceCents: 2_500,
    },
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0]?.affiliateCode, 'AFF-CLEAN');
});

check('netCommissionAgainstClawbackDebt compensa deuda exacta antes de pagar', () => {
  const partial = netCommissionAgainstClawbackDebt({ commissionCents: 8_000, clawbackBalanceCents: 3_000 });
  assert.deepEqual(partial, { payableCents: 5_000, remainingDebtCents: 0, offsetCents: 3_000 });

  const fullOffset = netCommissionAgainstClawbackDebt({ commissionCents: 3_000, clawbackBalanceCents: 8_000 });
  assert.deepEqual(fullOffset, { payableCents: 0, remainingDebtCents: 5_000, offsetCents: 3_000 });
});

check('ClawbackEventInputSchema rechaza floats y claves desconocidas (.strict)', () => {
  const good = ClawbackEventInputSchema.safeParse({
    schemaVersion: 1,
    stripeEventId: 'evt_123456',
    orderRef: 'ord_abc',
    refundedCents: 5000,
    totalOrderCents: 50000,
    reason: 'REFUND',
    traceId: 'trace-12345678',
  });
  assert.equal(good.success, true);

  const badFloat = ClawbackEventInputSchema.safeParse({
    schemaVersion: 1,
    stripeEventId: 'evt_123456',
    orderRef: 'ord_abc',
    refundedCents: 50.5,
    totalOrderCents: 50000,
    reason: 'REFUND',
    traceId: 'trace-12345678',
  });
  assert.equal(badFloat.success, false);

  const badExtra = ClawbackEventInputSchema.safeParse({
    schemaVersion: 1,
    stripeEventId: 'evt_123456',
    orderRef: 'ord_abc',
    refundedCents: 5000,
    totalOrderCents: 50000,
    reason: 'DISPUTE',
    traceId: 'trace-12345678',
    extra: 'evil',
  });
  assert.equal(badExtra.success, false);
});

check('Regresión #1/#2/#3: PAID_LOCKED no infla originalCommissionCents + Serializable + updateMany condicional', () => {
  // En PAID_LOCKED los clawbacks previos fueron a deuda del perfil, no a la atribución
  assert.equal(
    resolveOriginalCommissionCents({
      status: 'PAID_LOCKED',
      attributionCommissionCents: 10_000,
      alreadyClawedBackCents: 5_000,
    }),
    10_000,
  );
  // En APPROVED los clawbacks previos sí se descontaron de la atribución
  assert.equal(
    resolveOriginalCommissionCents({
      status: 'APPROVED',
      attributionCommissionCents: 5_000,
      alreadyClawedBackCents: 5_000,
    }),
    10_000,
  );

  const src = fs.readFileSync(
    path.join(process.cwd(), 'src/lib/affiliates/affiliate-clawback-engine.ts'),
    'utf8',
  );
  assert.ok(src.includes("isolationLevel: 'Serializable'"));
  assert.ok(src.includes("status: { not: 'PAID_LOCKED' }"));
  assert.ok(src.includes('updatedAttr.count === 0'));
});

console.log(`VERIFY_8C1_CLAWBACK=PASS (${passed}/${passed})`);
