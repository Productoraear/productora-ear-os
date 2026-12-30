import assert from 'node:assert/strict';
import {
  appendStatusHistory,
  computeKitAvailability,
  computeLinearDepreciation,
  computeSweepLineAvailability,
  computeWaybillSignatureHash,
  isValidReservationTransition,
  resolveInheritedChecklist,
} from '../src/lib/inventory/sweep-line-engine';

const h = (iso: string) => new Date(iso);

function run() {
  // 1. Solape parcial de buffers (bufferBefore=12h, bufferAfter=12h)
  const bufferOverlap = computeSweepLineAvailability({
    equipmentId: 'eq-bose-f1',
    quantityTotal: 2,
    bufferBeforeHours: 12,
    bufferAfterHours: 12,
    startsAt: h('2027-06-11T18:00:00Z'), // effStart = 2027-06-11T06:00:00Z
    endsAt: h('2027-06-12T02:00:00Z'),   // effEnd   = 2027-06-12T14:00:00Z
    requestedQty: 1,
    reservations: [
      {
        quantity: 2,
        effectiveStart: h('2027-06-10T00:00:00Z'),
        effectiveEnd: h('2027-06-11T12:00:00Z'), // solapa 6h con el bufferBefore!
        status: 'RESERVED',
      },
    ],
    subrents: [],
    blockingIncidents: [],
    costCents: 180_000, // 1.800 €
    residualValueCents: 0,
    usefulLifeMonths: 60,
  });
  assert.equal(bufferOverlap.available, false, 'Debe detectar solape parcial en bufferBefore');
  assert.equal(bufferOverlap.shortfall, 1, 'Debe faltar exactamente 1 unidad');
  assert.equal(bufferOverlap.conflictingPeriods.length, 1);
  assert.equal(bufferOverlap.monthlyDepreciationCents, 3_000, '180000 / 60 = 3000 céntimos/mes');
  console.log('PASS 1 | Solape parcial de buffers + depreciación mensual');

  // 2. Liberación exacta en el mismo timestamp (sin falso conflicto)
  const backToBack = computeSweepLineAvailability({
    equipmentId: 'eq-bose-f1',
    quantityTotal: 2,
    bufferBeforeHours: 0,
    bufferAfterHours: 0,
    startsAt: h('2027-06-11T12:00:00Z'),
    endsAt: h('2027-06-11T22:00:00Z'),
    requestedQty: 2,
    reservations: [
      {
        quantity: 2,
        effectiveStart: h('2027-06-10T12:00:00Z'),
        effectiveEnd: h('2027-06-11T12:00:00Z'),
        status: 'PREPARED',
      },
    ],
    subrents: [],
    blockingIncidents: [],
  });
  assert.equal(backToBack.available, true, 'Liberación en mismo instante no debe crear conflicto');
  assert.equal(backToBack.shortfall, 0);
  console.log('PASS 2 | Liberación back-to-back sin falso conflicto');

  // 3. Bloqueo por incidencia rota (blocksAvailability = true)
  const incidentBlock = computeSweepLineAvailability({
    equipmentId: 'eq-shure-mic',
    quantityTotal: 4,
    bufferBeforeHours: 0,
    bufferAfterHours: 0,
    startsAt: h('2027-07-01T10:00:00Z'),
    endsAt: h('2027-07-01T20:00:00Z'),
    requestedQty: 3,
    reservations: [],
    subrents: [],
    blockingIncidents: [
      { affectedQty: 2, blocksAvailability: true, status: 'REPAIRING' },
      { affectedQty: 1, blocksAvailability: false, status: 'OPEN' }, // no bloquea
      { affectedQty: 1, blocksAvailability: true, status: 'CLOSED' }, // cerrada, no bloquea
    ],
  });
  assert.equal(incidentBlock.blockedByIncidentQty, 2);
  assert.equal(incidentBlock.minRemaining, 2);
  assert.equal(incidentBlock.available, false);
  assert.equal(incidentBlock.shortfall, 1);
  console.log('PASS 3 | Bloqueo exacto por incidencia rota');

  // 4. Recuperación de stock por subalquiler recibido (RECEIVED suma, TO_RECEIVE no suma)
  const subrentRecovered = computeSweepLineAvailability({
    equipmentId: 'eq-shure-mic',
    quantityTotal: 4,
    bufferBeforeHours: 0,
    bufferAfterHours: 0,
    startsAt: h('2027-07-01T10:00:00Z'),
    endsAt: h('2027-07-01T20:00:00Z'),
    requestedQty: 3,
    reservations: [],
    subrents: [
      {
        quantity: 2,
        pickupAt: h('2027-07-01T08:00:00Z'),
        returnAt: h('2027-07-02T08:00:00Z'),
        status: 'RECEIVED',
      },
      {
        quantity: 5,
        pickupAt: h('2027-07-01T08:00:00Z'),
        returnAt: h('2027-07-02T08:00:00Z'),
        status: 'TO_RECEIVE', // aún no confirmado en almacén
      },
    ],
    blockingIncidents: [{ affectedQty: 2, blocksAvailability: true, status: 'OPEN' }],
  });
  assert.equal(subrentRecovered.subrentedConfirmedQty, 2);
  assert.equal(subrentRecovered.available, true, 'Subalquiler RECEIVED debe recuperar stock');
  assert.equal(subrentRecovered.shortfall, 0);
  console.log('PASS 4 | Recuperación de stock por subalquiler RECEIVED');

  // 5. Cálculo de kit por mínimo común de componentes
  const kitRes = computeKitAvailability([
    { equipmentId: 'bose-f1', requiredPerKit: 2, availableUnits: 5 }, // 2 kits
    { equipmentId: 'xr18', requiredPerKit: 1, availableUnits: 3 },    // 3 kits
    { equipmentId: 'shure', requiredPerKit: 4, availableUnits: 7 },   // 1 kit (cuello botella)
  ]);
  assert.equal(kitRes.maxAvailableKits, 1);
  assert.equal(kitRes.bottleneckEquipmentId, 'shure');
  console.log('PASS 5 | Kit calculado por mínimo común de componentes');

  // 6. Amortización lineal en céntimos enteros
  const dep = computeLinearDepreciation({
    costCents: 120_000,
    residualValueCents: 20_000,
    usefulLifeMonths: 50,
    purchaseDate: h('2026-01-01T00:00:00Z'),
    asOf: h('2026-11-01T00:00:00Z'), // 10 meses
  });
  assert.ok(dep !== null);
  assert.equal(dep.monthlyDepreciationCents, 2_000);
  assert.equal(dep.accumulatedDepreciationCents, 20_000);
  assert.equal(dep.netBookValueCents, 100_000);
  assert.equal(dep.fullyDepreciated, false);
  console.log('PASS 6 | Amortización lineal exacta en céntimos enteros');

  // 7. Checklist heredado + hash SHA-256 firma de albarán
  const listOut = resolveInheritedChecklist('SOUND_PA', 'OUT', ['Cable alimentación PowerCON/IEC', 'Atril plegable']);
  assert.equal(listOut.filter((x) => x.toLowerCase().includes('powercon')).length, 1, 'Sin duplicados');
  assert.ok(listOut.includes('Atril plegable'));
  const sig1 = computeWaybillSignatureHash({
    waybillId: 'wb-1',
    signedAtIso: '2026-12-30T14:00:00Z',
    signerName: 'Técnico Demo',
    itemQuantities: [{ id: 'b', qty: 2 }, { id: 'a', qty: 1 }],
  });
  const sig2 = computeWaybillSignatureHash({
    waybillId: 'wb-1',
    signedAtIso: '2026-12-30T14:00:00Z',
    signerName: 'Técnico Demo',
    itemQuantities: [{ id: 'a', qty: 1 }, { id: 'b', qty: 2 }],
  });
  assert.equal(sig1, sig2, 'SHA-256 determinista independiente del orden');
  assert.equal(sig1.length, 64);
  console.log('PASS 7 | Checklist heredado + SHA-256 firma de albarán');

  // 8. Transiciones de estado e historial
  assert.equal(isValidReservationTransition('DRAFT', 'RESERVED'), true);
  assert.equal(isValidReservationTransition('RESERVED', 'PREPARED'), true);
  assert.equal(isValidReservationTransition('PREPARED', 'PICKED_UP'), true);
  assert.equal(isValidReservationTransition('PICKED_UP', 'RETURNED'), true);
  assert.equal(isValidReservationTransition('RETURNED', 'CHECKED_IN'), true);
  assert.equal(isValidReservationTransition('DRAFT', 'PICKED_UP'), false);
  const hist = appendStatusHistory([], 'RESERVED', 'uid-admin-1');
  assert.equal(hist.length, 1);
  assert.equal(hist[0].status, 'RESERVED');
  console.log('PASS 8 | Transiciones de estado e historial verificadas');

  console.log('RFC_OPS1_UNIT_TESTS=8/8_PASS');
}

run();
