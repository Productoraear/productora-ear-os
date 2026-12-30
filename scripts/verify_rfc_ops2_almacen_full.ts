import assert from 'node:assert/strict';
import {
  buildOperationalOutboxAlerts,
  computeThreeLayerProfitability,
  computeWaybillSignatureHash,
  evaluateFleetItvAlerts,
  isValidReservationTransition,
} from '../src/lib/inventory/sweep-line-engine';
import { verifyCronSecret } from '../src/lib/security/cronSecretGuard';

function run() {
  // 1. Rentabilidad en 3 capas (Virtual / Prevista / Real) en céntimos enteros
  const prof = computeThreeLayerProfitability({
    virtualRevenueCents: 1_000_000, // 10.000,00 €
    plannedExternalCostCents: 250_000, // 2.500,00 €
    plannedInternalCostCents: 150_000, // 1.500,00 €
    actualRevenueCents: 1_000_000,
    actualExternalCostCents: 300_000, // 3.000,00 €
    actualInternalCostCents: 150_000,
  });
  assert.equal(prof.virtual.marginCents, 1_000_000);
  assert.equal(prof.virtual.marginPct, 100);
  assert.equal(prof.prevista.marginCents, 600_000);
  assert.equal(prof.prevista.marginPct, 60);
  assert.equal(prof.real.marginCents, 550_000);
  assert.equal(prof.real.marginPct, 55);
  console.log('PASS 1 | Rentabilidad 3 capas en céntimos enteros');

  // 2. Alertas ITV (<= 30 días, vencida, OK, sin fecha)
  const asOf = new Date('2026-12-30T12:00:00Z');
  const itvRows = evaluateFleetItvAlerts(
    [
      { id: 'v1', unitCode: 'VAN-1', name: 'Sprinter', registrationNumber: '1111-AAA', nextItvDate: new Date('2026-12-20T12:00:00Z') },
      { id: 'v2', unitCode: 'VAN-2', name: 'Daily', registrationNumber: '2222-BBB', nextItvDate: new Date('2027-01-13T12:00:00Z') },
      { id: 'v3', unitCode: 'VAN-3', name: 'Crafter', registrationNumber: '3333-CCC', nextItvDate: new Date('2027-06-30T12:00:00Z') },
      { id: 'v4', unitCode: 'VAN-4', name: 'Transit', registrationNumber: null, nextItvDate: null },
    ],
    asOf,
    30,
  );
  assert.equal(itvRows[0].itvStatus, 'OVERDUE');
  assert.equal(itvRows[1].itvStatus, 'DUE_SOON');
  assert.equal(itvRows[2].itvStatus, 'OK');
  assert.equal(itvRows[3].itvStatus, 'UNKNOWN');
  console.log('PASS 2 | Alertas ITV <= 30d / vencida / OK / sin fecha');

  // 3. Cadencia 5 alertas operativas para N8nOutboxEvent
  const alerts = buildOperationalOutboxAlerts({
    windowStart: asOf,
    todayDeliveriesCount: 3,
    unassignedTomorrowCount: 1,
    itvDueSoonIds: ['VAN-1', 'VAN-2'],
    overdueSubrentalIds: ['sr-1'],
    lowStockSkus: ['REF-PA-BOSE-F1'],
  });
  assert.equal(alerts.length, 5);
  assert.deepEqual(
    alerts.map((a) => a.cadenceTime),
    ['07:00', '08:05', '08:15', '08:30', '09:05'],
  );
  assert.equal(alerts[2].payload.count, 2);
  console.log('PASS 3 | Cadencia 5 alertas N8nOutboxEvent (07:00..09:05)');

  // 4. Firma de albarán SHA-256 tamper-evident
  const hBase = computeWaybillSignatureHash({
    waybillId: 'alb-ref',
    signedAtIso: '2026-12-30T15:00:00Z',
    signerName: 'Edwin CEO',
    itemQuantities: [{ id: 'it-1', qty: 2 }],
  });
  const hTampered = computeWaybillSignatureHash({
    waybillId: 'alb-ref',
    signedAtIso: '2026-12-30T15:00:00Z',
    signerName: 'Edwin CEO',
    itemQuantities: [{ id: 'it-1', qty: 3 }],
  });
  assert.notEqual(hBase, hTampered, 'Alterar cantidad debe invalidar signatureHash');
  console.log('PASS 4 | Firma de albarán SHA-256 sensible a manipulación');

  // 5. Ciclo completo de estados de reserva
  assert.equal(isValidReservationTransition('DRAFT', 'RESERVED'), true);
  assert.equal(isValidReservationTransition('RESERVED', 'PREPARED'), true);
  assert.equal(isValidReservationTransition('PREPARED', 'PICKED_UP'), true);
  assert.equal(isValidReservationTransition('PICKED_UP', 'RETURNED'), true);
  assert.equal(isValidReservationTransition('RETURNED', 'CHECKED_IN'), true);
  assert.equal(isValidReservationTransition('CHECKED_IN', 'DRAFT'), false);
  console.log('PASS 5 | Ciclo completo de estados verificado');

  // 6. Filtrado por cadencia + contrato fail-closed del guardián cron
  for (const cadence of ['07:00', '08:05', '08:15', '08:30', '09:05'] as const) {
    const filtered = alerts.filter((a) => a.cadenceTime === cadence);
    assert.equal(filtered.length, 1, `Cadencia ${cadence} debe producir exactamente 1 alerta`);
  }
  const prevSecret = process.env.CRON_SECRET;
  const prevSecondary = process.env.CRON_SECRET_SECONDARY;
  const prevLegacy = process.env.CRON_SECRET_LEGACY;
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    delete process.env.CRON_SECRET;
    delete process.env.CRON_SECRET_SECONDARY;
    delete process.env.CRON_SECRET_LEGACY;
    const noSecretVerdict = verifyCronSecret(new Request('http://localhost/api/cron/almacen-alerts'));
    assert.equal(noSecretVerdict.ok, false);
    assert.equal(noSecretVerdict.status, 503);

    process.env.CRON_SECRET = 'test-cron-secret-value-at-least-32-chars-012345';
    const badTokenVerdict = verifyCronSecret(
      new Request('http://localhost/api/cron/almacen-alerts', {
        headers: { authorization: 'Bearer wrong-token' },
      }),
    );
    assert.equal(badTokenVerdict.ok, false);
    assert.equal(badTokenVerdict.status, 401);

    const goodTokenVerdict = verifyCronSecret(
      new Request('http://localhost/api/cron/almacen-alerts', {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      }),
    );
    assert.equal(goodTokenVerdict.ok, true);
  } finally {
    if (prevNodeEnv === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV;
    else (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    if (prevSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevSecret;
    if (prevSecondary === undefined) delete process.env.CRON_SECRET_SECONDARY;
    else process.env.CRON_SECRET_SECONDARY = prevSecondary;
    if (prevLegacy === undefined) delete process.env.CRON_SECRET_LEGACY;
    else process.env.CRON_SECRET_LEGACY = prevLegacy;
  }
  console.log('PASS 6 | Filtrado por las 5 cadencias + verifyCronSecret fail-closed (503/401/200)');

  console.log('RFC_OPS2_UNIT_TESTS=6/6_PASS');
}

run();
