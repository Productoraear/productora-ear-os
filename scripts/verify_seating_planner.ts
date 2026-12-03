#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * VERIFY SEATING PLANNER — ARNÉS FALSABLE DEL LEAD MAGNET (FASE 2)
 * ════════════════════════════════════════════════════════════════════════════
 * Rol Pez Dorado: no lee la intención del código, sólo su comportamiento.
 * Ejecuta los módulos REALES (`src/lib/seating/*.ts`) vía `tsx` y comprueba:
 *   1. Aforo determinista: mismo input ⇒ mismo plano (enlace compartible).
 *   2. Round-trip del códec: encode → decode ⇒ plano idéntico.
 *   3. Token corrupto ⇒ SeatingPlanError (nunca un plano a medias).
 *   4. Validación de aforo: faltantes, exceso de aforo del espacio.
 *   5. Tope por tipología (nunca más asientos de los que caben).
 *   6. Query hostil (`?pax=abc`, `?pax=-5`, `?pax=99999`) ⇒ null.
 *
 * Exit 0 = todas las aserciones pasan. Exit 1 = alguna falla (se imprimen).
 * Sin red, sin BD, sin escrituras.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  CHAIR_STYLES,
  CLASSIC_FIXTURE_KINDS,
  DECOR_FIXTURE_KINDS,
  DECOR_PALETTE_CATALOG,
  ERGONOMIC_SEAT_CLEARANCE_M,
  ERGONOMIC_SEAT_WIDTH_M,
  FIXTURE_KINDS,
  FIXTURE_SPEC,
  FLOOR_MATERIALS,
  FLOOR_MATERIAL_SPECS,
  GRID_SNAP_OPTIONS_CM,
  GUEST_PITCH_M,
  GUEST_TAGS,
  LAYER_ORDER,
  MAX_ELEMENT_SCALE,
  MAX_SEATS_BY_SHAPE,
  MAX_TABLE_SEATS,
  MIN_CORRIDOR_CM,
  MIN_ELEMENT_SCALE,
  MIN_TABLE_SEATS,
  ROTATION_SNAP_OPTIONS_DEG,
  SeatingPlanError,
  TABLE_PRESETS,
  VANGUARD_FIXTURE_KINDS,
  addFixture,
  addGuest,
  addPresetTable,
  addTable,
  auditCorridorClearances,
  autoSeatGuests,
  bringElementToFront,
  buildDefaultPlan,
  canRedo,
  canUndo,
  createSeatingHistory,
  duplicateSelection,
  effectiveMetrics,
  fixtureMetrics,
  guestAtSeat,
  guestsOfTable,
  moveElement,
  nudgeTableSeats,
  pushHistoryState,
  redoHistory,
  removeElements,
  removeFixture,
  removeTable,
  resolveElementLayer,
  resolveFixtureHeightCm,
  rotateElement,
  rotatedBounds,
  scaleElement,
  seatCapacity,
  seatGuest,
  sendElementToBack,
  setElementLayer,
  setElementLocked,
  setFloorMaterial,
  setTableChairStyle,
  setTableSeats,
  setTableShape,
  snapMeters,
  snapRotationDeg,
  sortRenderablesByLayer,
  tableSeatRange,
  tallyGuests,
  toggleElementLocked,
  totalSeats,
  undoHistory,
  unseatGuest,
  unseatedGuests,
  updateGuest,
  validatePlan,
  type FloorMaterial,
} from '../src/lib/seating/seating-plan.ts';
import {
  buildBudgetHrefWithPlan,
  decodePlan,
  encodePlan,
  hashSeatingIntent,
  hashSeatingPlan,
  isSeatingPlanHash,
  readPaxFromQuery,
  readTokenFromHash,
} from '../src/lib/seating/seating-codec.ts';
import {
  DEFAULT_PRINT_OPTIONS,
  DEFAULT_SEATING_TARIFF,
  auditPlanElements,
  formatCents,
  hashValuation,
  pitchUtilisation,
  valuateSeating,
  type SeatingTariff,
} from '../src/lib/seating/seating-pricing.ts';

let passed = 0;
const failures: string[] = [];

function assert(condition: boolean, label: string): void {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(label);
}

function expectThrow(label: string, action: () => unknown): void {
  try {
    action();
    failures.push(`${label} (no lanzó)`);
  } catch (error) {
    assert(error instanceof SeatingPlanError, `${label} (error no tipado: ${String(error)})`);
  }
}

/**
 * Igual que `expectThrow`, pero admite cualquier error TIPADO.
 * El motor de valor rechaza tarifas inválidas con `RangeError` (es un fallo de
 * rango, no de esquema del plano), así que exigir `SeatingPlanError` sería
 * falsear la naturaleza del error para contentar al test.
 */
function expectTypedThrow(label: string, action: () => unknown): void {
  try {
    action();
    failures.push(`${label} (no lanzó)`);
  } catch (error) {
    assert(
      error instanceof RangeError || error instanceof TypeError || error instanceof SeatingPlanError,
      `${label} (error no tipado: ${String(error)})`,
    );
  }
}

/* 1 · Determinismo */
const a = buildDefaultPlan({ pax: 120, venueCapacity: 150, eventName: 'Boda' });
const b = buildDefaultPlan({ pax: 120, venueCapacity: 150, eventName: 'Boda' });
assert(encodePlan(a) === encodePlan(b), 'determinismo: mismo input ⇒ mismo token');
assert(totalSeats(a) >= 120, 'aforo: el plano por defecto cubre los 120 pax');
assert(a.tables.length === Math.ceil(120 / seatCapacity('round')), 'aforo: número de mesas = ceil(pax / capacidad)');

/* 2 · Round-trip */
const roundTrip = decodePlan(encodePlan(a));
assert(roundTrip.pax === a.pax, 'round-trip: pax');
assert(roundTrip.eventName === a.eventName, 'round-trip: nombre de evento');
assert(roundTrip.venueCapacity === a.venueCapacity, 'round-trip: aforo del espacio');
assert(roundTrip.tables.length === a.tables.length, 'round-trip: número de mesas');
assert(
  roundTrip.tables.every((table, index) => {
    const source = a.tables[index];
    return (
      source !== undefined &&
      table.label === source.label &&
      table.shape === source.shape &&
      table.seats === source.seats &&
      table.x === source.x &&
      table.y === source.y
    );
  }),
  'round-trip: cada mesa conserva etiqueta, tipo, asientos y posición',
);

/* 3 · Tokens corruptos */
expectThrow('token vacío', () => decodePlan(''));
expectThrow('token sin estructura', () => decodePlan('basura'));
expectThrow('token con referencia inexistente', () => decodePlan('z,80,0|Boda|0,r,10,1.5,1.5'));
expectThrow('token con tipología desconocida', () => decodePlan('0,80,0|Boda|0,X,10,1.5,1.5'));
expectThrow('token con aforo 0', () => decodePlan('0,0,0|Boda|'));

/* 4 · Validación de aforo */
const tight = buildDefaultPlan({ pax: 30 });
const trimmed = { ...tight, tables: tight.tables.slice(0, 1) };
const trimmedValidation = validatePlan(trimmed);
assert(trimmedValidation.ok === false, 'validación: plano recortado no cubre el aforo');
assert(trimmedValidation.missingSeats > 0, 'validación: calcula los asientos que faltan');

const overflow = buildDefaultPlan({ pax: 30, venueCapacity: 10 });
const overflowValidation = validatePlan(overflow);
assert(overflowValidation.exceedsVenue === true, 'validación: detecta exceso sobre el aforo del espacio');
assert(overflowValidation.overflow > 0, 'validación: cuantifica el exceso');

/* 5 · Topes por tipología */
for (const shape of ['round', 'rectangular', 'presidential'] as const) {
  const capacity = seatCapacity(shape);
  assert(capacity >= 2 && capacity <= MAX_SEATS_BY_SHAPE[shape], `capacidad ${shape} dentro de rango`);
}

/* 6 · Query y hash hostiles */
assert(readPaxFromQuery('abc') === null, 'query: pax no numérico rechazado');
assert(readPaxFromQuery('-5') === null, 'query: pax negativo rechazado');
assert(readPaxFromQuery('99999') === null, 'query: pax fuera de rango rechazado');
assert(readPaxFromQuery('140') === 140, 'query: pax válido aceptado');
assert(readTokenFromHash('') === null, 'hash: sin prefijo ⇒ null');
assert(readTokenFromHash('#otra-cosa') === null, 'hash: prefijo ajeno ⇒ null');
assert(readTokenFromHash(`#plan=${encodeURIComponent(encodePlan(a))}`) === encodePlan(a), 'hash: token recuperado');

/* 7 · Separadores hostiles en valores libres (regresión cazada por este arnés) */
const hostile = buildDefaultPlan({ pax: 12, eventName: 'Boda · Finca | Mesa 1.2, ~x; y' });
const hostileBack = decodePlan(encodePlan(hostile));
assert(hostileBack.tables.length === hostile.tables.length, 'hostil: el número de mesas se conserva');
assert(
  hostileBack.tables.every((table, index) => hostile.tables[index]?.x === table.x && hostile.tables[index]?.y === table.y),
  'hostil: las coordenadas decimales sobreviven al viaje',
);

/* 8 · MOTOR DE VALOR: enteros en céntimos, cero flotantes */
const moneyPlan = buildDefaultPlan({ pax: 60, venueCapacity: 200, eventName: 'Boda' });
const moneyBase = valuateSeating({
  plan: moneyPlan,
  print: DEFAULT_PRINT_OPTIONS,
  tariff: DEFAULT_SEATING_TARIFF,
  payer: 'included',
});

assert(moneyBase.tables === moneyPlan.tables.length, 'valor: el número de mesas del desglose cuadra con el plano');
assert(moneyBase.seats === totalSeats(moneyPlan), 'valor: los asientos del desglose cuadran con el plano');
assert(
  Number.isInteger(moneyBase.breakdown.totalCents),
  'valor: el total es un entero de céntimos (cero coma flotante en dinero)',
);
assert(
  moneyBase.breakdown.totalCents === moneyBase.breakdown.subtotalCents - moneyBase.breakdown.discountCents,
  'valor: total = subtotal − descuento (identidad contable)',
);
assert(
  moneyBase.breakdown.subtotalCents === moneyBase.breakdown.lines.reduce((acc, line) => acc + line.amountCents, 0),
  'valor: el subtotal es la suma exacta de las líneas',
);
assert(
  moneyBase.breakdown.lines.every((line) => line.amountCents === line.unitCents * line.quantity),
  'valor: cada línea cumple unitario × cantidad = importe',
);

/* 9 · Palanca comercial: incluido con depósito ⇒ no se factura la herramienta */
assert(
  moneyBase.breakdown.lines.every((line) => line.key !== 'planner-tool'),
  'valor: con depósito el plano no genera línea de herramienta (INV-03: no hay segundo cobro)',
);
const moneyClient = valuateSeating({
  plan: moneyPlan,
  print: DEFAULT_PRINT_OPTIONS,
  tariff: DEFAULT_SEATING_TARIFF,
  payer: 'client',
});
assert(
  moneyClient.breakdown.lines.some((line) => line.key === 'planner-tool'),
  'valor: sin depósito la herramienta sí se factura',
);
assert(
  moneyClient.breakdown.totalCents === moneyBase.breakdown.totalCents + DEFAULT_SEATING_TARIFF.plannerToolCents,
  'valor: la diferencia entre ambas rutas es exactamente el precio de la herramienta',
);

/* 10 · Impresión: cantidad derivada del plano, nunca de un input libre */
const withCards = valuateSeating({
  plan: moneyPlan,
  print: { seatCards: true, tableCards: true },
  tariff: DEFAULT_SEATING_TARIFF,
  payer: 'included',
});
const seatLine = withCards.breakdown.lines.find((line) => line.key === 'seat-cards');
const tableLine = withCards.breakdown.lines.find((line) => line.key === 'table-cards');
assert(seatLine?.quantity === moneyBase.seats, 'valor: las etiquetas de sitio son 1 por asiento montado');
assert(tableLine?.quantity === moneyBase.tables, 'valor: los carteles son 1 por mesa');

/* 11 · Descuento por volumen: umbral exacto y redondeo a favor del cliente */
const highThreshold: SeatingTariff = { ...DEFAULT_SEATING_TARIFF, volumeThresholdTables: 100 };
const noDiscount = valuateSeating({
  plan: moneyPlan,
  print: DEFAULT_PRINT_OPTIONS,
  tariff: highThreshold,
  payer: 'included',
});
assert(noDiscount.breakdown.discountApplied === false, 'valor: sin llegar al umbral no hay descuento');
assert(noDiscount.breakdown.discountCents === 0, 'valor: descuento cero cuando no aplica');
assert(
  moneyBase.breakdown.discountApplied === (moneyBase.breakdown.lines.length > 0 &&
    moneyBase.tables >= DEFAULT_SEATING_TARIFF.volumeThresholdTables),
  'valor: el descuento se aplica exactamente al alcanzar el umbral de mesas',
);
if (moneyBase.breakdown.discountApplied) {
  const expected = Math.floor((moneyBase.breakdown.subtotalCents * DEFAULT_SEATING_TARIFF.volumeDiscountPct) / 100);
  assert(moneyBase.breakdown.discountCents === expected, 'valor: el descuento redondea hacia abajo (a favor del cliente)');
}

/* 12 · Aforo excedido: se cobra gestión extra, no se oculta */
const tightVenue = buildDefaultPlan({ pax: 120, venueCapacity: 20 });
const oversold = valuateSeating({
  plan: tightVenue,
  print: DEFAULT_PRINT_OPTIONS,
  tariff: DEFAULT_SEATING_TARIFF,
  payer: 'included',
});
assert(oversold.exceedsVenue === true, 'valor: detecta plano por encima del aforo del espacio');
assert(oversold.overflowGuests === totalSeats(tightVenue) - 20, 'valor: cuantifica los comensales sobre aforo');
assert(
  oversold.breakdown.lines.some((line) => line.key === 'overflow-guest'),
  'valor: el exceso de aforo genera su propia línea (no se regala)',
);
const noVenue = buildDefaultPlan({ pax: 120, venueCapacity: 0 });
assert(
  valuateSeating({ plan: noVenue, print: DEFAULT_PRINT_OPTIONS, tariff: DEFAULT_SEATING_TARIFF, payer: 'included' })
    .overflowGuests === 0,
  'valor: aforo 0 (sin declarar) no genera recargo',
);

/* 13 · Hash de cobro: determinista y sensible al dinero */
const moneyRepeat = valuateSeating({
  plan: moneyPlan,
  print: DEFAULT_PRINT_OPTIONS,
  tariff: DEFAULT_SEATING_TARIFF,
  payer: 'included',
});
assert(hashValuation(moneyBase) === hashValuation(moneyRepeat), 'hash: mismo plano ⇒ misma huella de cobro');
assert(hashValuation(moneyBase) !== hashValuation(moneyClient), 'hash: la huella cambia si cambia lo que se cobra');

/* 14 · Tarifario hostil: ningún negativo ni fracción entra al cobro */
expectTypedThrow('tarifa negativa', () =>
  valuateSeating({
    plan: moneyPlan,
    print: DEFAULT_PRINT_OPTIONS,
    tariff: { ...DEFAULT_SEATING_TARIFF, perTableCents: -100 },
    payer: 'included',
  }),
);
expectTypedThrow('tarifa fraccionaria', () =>
  valuateSeating({
    plan: moneyPlan,
    print: DEFAULT_PRINT_OPTIONS,
    tariff: { ...DEFAULT_SEATING_TARIFF, perTableCents: 18.5 },
    payer: 'included',
  }),
);
expectTypedThrow('descuento fuera de rango', () =>
  valuateSeating({
    plan: moneyPlan,
    print: DEFAULT_PRINT_OPTIONS,
    tariff: { ...DEFAULT_SEATING_TARIFF, volumeDiscountPct: 140 },
    payer: 'included',
  }),
);

/* 15 · Control total por elemento */
assert(auditPlanElements(moneyPlan).length === 0, 'elementos: un plano por defecto está limpio');
const firstTable = moneyPlan.tables[0]!;
const tampered = {
  ...moneyPlan,
  tables: [
    { ...firstTable, id: 'mesa-a', seats: MAX_SEATS_BY_SHAPE.round + 5 },
    { ...firstTable, id: 'mesa-b', x: -3 },
    { ...firstTable, id: 'mesa-c', label: '   ' },
  ],
};
const tamperedIssues = auditPlanElements(tampered);
assert(tamperedIssues.length === 3, 'elementos: detecta los tres defectos a la vez (no se detiene en el primero)');
assert(
  tamperedIssues.some((issue) => issue.code === 'SEATS_EXCEED_GEOMETRY'),
  'elementos: caza asientos por encima de la geometría',
);
assert(tamperedIssues.some((issue) => issue.code === 'NEGATIVE_COORDINATE'), 'elementos: caza coordenadas negativas');
assert(tamperedIssues.some((issue) => issue.code === 'EMPTY_LABEL'), 'elementos: caza mesas sin etiqueta');
assert(pitchUtilisation('round', 1) === 1, 'elementos: la mesa mínima reporta utilización plena sin exceso');
assert(pitchUtilisation('round', MAX_SEATS_BY_SHAPE.round) <= 1, 'elementos: la utilización nunca supera 1');

/* 16 · Formato monetario español */
assert(formatCents(35000) === '350,00', 'formato: 35000 céntimos ⇒ 350,00');
assert(formatCents(0) === '0,00', 'formato: el cero conserva los decimales');

/* ═══════════════════════════════════════════════════════════════════════════
 * 17 · CONTROL INDIVIDUAL DEL ELEMENTO (rotación, escala, plazas)
 * ═══════════════════════════════════════════════════════════════════════════ */
const base = buildDefaultPlan({ pax: 24, venueCapacity: 60, eventName: 'Boda' });
const firstId = base.tables[0]!.id;

const rotated = rotateElement(base, firstId, 90);
assert(rotated.tables[0]!.rotation === 90, 'rotación: fija 90° en la mesa objetivo');
assert(rotateElement(base, firstId, 450).tables[0]!.rotation === 90, 'rotación: normaliza 450° ⇒ 90°');
assert(rotateElement(base, firstId, -45).tables[0]!.rotation === 315, 'rotación: normaliza −45° ⇒ 315°');
assert(rotateElement(base, firstId, 0) === base, 'rotación: girar a la misma posición no muta (idempotencia)');
assert(rotateElement(base, 'inexistente', 90) === base, 'rotación: id desconocido no rompe el plano');

const scaledUp = scaleElement(base, firstId, 1.5);
assert(scaledUp.tables[0]!.scale === 1.5, 'escala: aplica 1,5 sobre la mesa');
assert(scaleElement(base, firstId, 99).tables[0]!.scale === MAX_ELEMENT_SCALE, 'escala: acota el techo');
assert(scaleElement(base, firstId, 0.01).tables[0]!.scale === MIN_ELEMENT_SCALE, 'escala: acota el suelo');
assert(scaleElement(base, firstId, 1) === base, 'escala: 100 % sobre 100 % no muta');

const bumped = nudgeTableSeats(base, firstId, 1);
assert(bumped.tables[0]!.seats === base.tables[0]!.seats + 1, 'plazas: +1 sube un asiento');
assert(
  nudgeTableSeats(base, firstId, 99).tables[0]!.seats === MAX_TABLE_SEATS,
  'plazas: el techo operativo es 12 en cualquier tipología',
);
assert(
  nudgeTableSeats(base, firstId, -99).tables[0]!.seats === MIN_TABLE_SEATS,
  'plazas: el suelo operativo es 2 (nunca una mesa sin plazas)',
);
for (const shape of ['round', 'rectangular', 'presidential'] as const) {
  const range = tableSeatRange(shape);
  assert(range.min === 2 && range.max <= 12, `plazas: rango 2–12 en ${shape}`);
}

/* El cambio de tipología conserva las plazas que la nueva geometría admite. */
const wide = setTableShape(base, firstId, 'presidential');
assert(wide.tables[0]!.shape === 'presidential', 'tipología: cambia a presidencial');
assert(wide.tables[0]!.seats <= MAX_TABLE_SEATS, 'tipología: recorta al techo operativo');

/* ═══════════════════════════════════════════════════════════════════════════
 * 18 · MOBILIARIO Y ZONAS DE EVENTO
 * ═══════════════════════════════════════════════════════════════════════════ */
const withFloor = addFixture(base, 'dancefloor');
assert(withFloor.fixtures.length === 1, 'mobiliario: añade la pista de baile');
assert(withFloor.fixtures[0]!.kind === 'dancefloor', 'mobiliario: conserva el tipo');
const withStage = addFixture(withFloor, 'stage');
assert(withStage.fixtures.length === 2, 'mobiliario: admite varios objetos');
assert(withStage.fixtures[1]!.id !== withStage.fixtures[0]!.id, 'mobiliario: ids únicos');
assert(removeFixture(withStage, withStage.fixtures[0]!.id).fixtures.length === 1, 'mobiliario: elimina por id');
assert(removeFixture(withStage, 'inexistente') === withStage, 'mobiliario: borrar id desconocido es idempotente');
for (const kind of ['dancefloor', 'cakeTable', 'bar', 'stage'] as const) {
  const spec = FIXTURE_SPEC[kind];
  assert(spec.width > 0 && spec.height > 0 && spec.label.length > 0, `mobiliario: ${kind} tiene huella y nombre`);
}

/* Rotación y escala también aplican al mobiliario (mismo operador). */
assert(rotateElement(withFloor, withFloor.fixtures[0]!.id, 45).fixtures[0]!.rotation === 45, 'mobiliario: rota');
assert(scaleElement(withFloor, withFloor.fixtures[0]!.id, 1.2).fixtures[0]!.scale === 1.2, 'mobiliario: escala');

/* ═══════════════════════════════════════════════════════════════════════════
 * 19 · INVITADOS: ALTA, ASIGNACIÓN, COLISIÓN Y DESALOJO
 * ═══════════════════════════════════════════════════════════════════════════ */
const withGuests = addGuest(addGuest(base, { name: 'Ana', tag: 'novia' }), { name: 'Luis', tag: 'novio' });
assert(withGuests.guests.length === 2, 'invitados: se añaden dos');
assert(addGuest(withGuests, { name: 'Ana', tag: 'amigos' }) === withGuests, 'invitados: rechaza duplicado exacto');
assert(addGuest(withGuests, { name: '   ', tag: 'amigos' }) === withGuests, 'invitados: rechaza nombre vacío');
assert(withGuests.guests.every((guest) => guest.tableId === null), 'invitados: recién alta sin asiento');

const guestA = withGuests.guests[0]!.id;
const guestB = withGuests.guests[1]!.id;
const seatedA = seatGuest(withGuests, guestA, firstId, 0);
assert(seatedA.guests[0]!.tableId === firstId && seatedA.guests[0]!.seatIndex === 0, 'invitados: sienta en el asiento 0');
assert(seatGuest(seatedA, guestA, firstId, 0) === seatedA, 'invitados: sentar en la misma silla es idempotente');

const collided = seatGuest(seatedA, guestB, firstId, 0);
assert(collided.guests[1]!.tableId === firstId, 'invitados: el segundo ocupa la silla');
assert(collided.guests[0]!.tableId === null, 'invitados: el desalojado vuelve a la lista (nunca dos en una silla)');

assert(seatGuest(withGuests, guestA, firstId, 99) === withGuests, 'invitados: rechaza un asiento que no existe');
assert(seatGuest(withGuests, guestA, 'mesa-inexistente', 0) === withGuests, 'invitados: rechaza una mesa inexistente');

const backToList = unseatGuest(seatedA, guestA);
assert(backToList.guests[0]!.tableId === null, 'invitados: liberar silla los devuelve a la lista');
assert(unseatGuest(backToList, guestA) === backToList, 'invitados: liberar dos veces es idempotente');

/* RSVP y etiquetas. */
const confirmed = updateGuest(withGuests, guestA, { rsvp: 'confirmed' });
assert(confirmed.guests[0]!.rsvp === 'confirmed', 'invitados: marca RSVP confirmado');
assert(updateGuest(confirmed, guestA, { rsvp: 'confirmed' }) === confirmed, 'invitados: RSVP idempotente');
assert(GUEST_TAGS.length === 5, 'invitados: las cinco etiquetas de la directiva');

/* Bajar plazas NO borra invitados: los deja en la lista sin mesa. */
const fullTable = seatGuest(seatGuest(withGuests, guestA, firstId, 0), guestB, firstId, 1);
const shrunk = setTableSeats(fullTable, firstId, MIN_TABLE_SEATS);
assert(shrunk.guests.length === 2, 'plazas: recortar la mesa no borra ningún invitado');
assert(
  shrunk.guests.filter((guest) => guest.tableId === firstId).length <= MIN_TABLE_SEATS,
  'plazas: ningún invitado queda en un asiento que ya no existe',
);

/* Borrar la mesa libera a sus comensales en lugar de perderlos. */
const dropped = removeTable(fullTable, firstId);
assert(dropped.guests.length === 2, 'mesa: eliminarla conserva a los invitados');
assert(dropped.guests.every((guest) => guest.tableId === null), 'mesa: eliminarla los devuelve a la lista');

/* ═══════════════════════════════════════════════════════════════════════════
 * 20 · CONTADOR DE AFORO EN VIVO
 * ═══════════════════════════════════════════════════════════════════════════ */
const tally = tallyGuests(seatedA);
assert(tally.listed === 2, 'contador: cuenta los anotados');
assert(tally.seated === 1, 'contador: cuenta los sentados');
assert(tally.freeSeats === totalSeats(seatedA) - 1, 'contador: libres = asientos montados − sentados');
assert(
  validatePlan(seatedA).unseatedGuests === 1,
  'contador: validatePlan declara cuántos invitados siguen sin asiento',
);

/* ═══════════════════════════════════════════════════════════════════════════
 * 21 · AUTO-COLOCACIÓN DETERMINISTA
 * ═══════════════════════════════════════════════════════════════════════════ */
const autoPlan = autoSeatGuests(withGuests);
assert(autoPlan.guests.every((guest) => guest.tableId !== null), 'auto-sentado: coloca a todos si hay sitio');
assert(encodePlan(autoSeatGuests(withGuests)) === encodePlan(autoPlan), 'auto-sentado: determinista (mismo token)');
assert(autoSeatGuests(autoPlan) === autoPlan, 'auto-sentado: sin pendientes no muta');

const crowded = {
  ...buildDefaultPlan({ pax: 8 }),
  guests: Array.from({ length: 40 }, (_unused, index) => ({
    id: `invitado-${index + 1}`,
    name: `Invitado ${index + 1}`,
    tag: 'amigos' as const,
    rsvp: 'pending' as const,
    tableId: null,
    seatIndex: null,
  })),
};
const forced = autoSeatGuests(crowded);
assert(
  forced.guests.filter((guest) => guest.tableId !== null).length === totalSeats(crowded),
  'auto-sentado: sin sitio, sólo coloca hasta el aforo (los demás siguen en la lista)',
);

/* ═══════════════════════════════════════════════════════════════════════════
 * 22 · GEOMETRÍA EFECTIVA Y CAJA ROTADA (INV-18)
 * ═══════════════════════════════════════════════════════════════════════════ */
assert(effectiveMetrics(scaledUp.tables[0]!).width === 2.7, 'geometría: escala 1,5 sobre 1,8 m ⇒ 2,7 m');
assert(fixtureMetrics(withFloor.fixtures[0]!).width === 5, 'geometría: la pista mide 5 m de ancho nominal');
const box = { width: 2, height: 1 };
assert(rotatedBounds(box, 90).width === 1 && rotatedBounds(box, 90).height === 2, 'geometría: 90° intercambia ancho y alto');
assert(rotatedBounds(box, 0).width === 2 && rotatedBounds(box, 0).height === 1, 'geometría: sin giro conserva la caja');
assert(rotatedBounds(box, 45).width > 2, 'geometría: a 45° la caja crece (no se recorta)');

/* Consultas de presentación: quién está en cada silla. */
assert(guestAtSeat(seatedA, firstId, 0)?.name === 'Ana', 'presentación: devuelve el ocupante del asiento');
assert(guestAtSeat(seatedA, firstId, 1) === null, 'presentación: asiento libre ⇒ null');
assert(guestsOfTable(seatedA, firstId).length === 1, 'presentación: lista los sentados de una mesa');
assert(unseatedGuests(seatedA).length === 1, 'presentación: lista los pendientes de mesa');

/* ═══════════════════════════════════════════════════════════════════════════
 * 23 · CÓDEC v2: MOBILIARIO, INVITADOS Y ROTACIÓN SOBREVIVEN AL VIAJE
 * ═══════════════════════════════════════════════════════════════════════════ */
const rich = autoSeatGuests(addFixture(rotateElement(withGuests, firstId, 90), 'bar'));
const richRoundTrip = decodePlan(encodePlan(rich));
assert(richRoundTrip.fixtures.length === 1, 'códec v2: conserva el mobiliario');
assert(richRoundTrip.fixtures[0]!.kind === 'bar', 'códec v2: conserva el tipo de mobiliario');
assert(richRoundTrip.guests.length === 2, 'códec v2: conserva los invitados');
assert(
  richRoundTrip.guests.every((guest) => guest.tableId !== null && guest.seatIndex !== null),
  'códec v2: conserva la asignación de asiento',
);
assert(richRoundTrip.tables[0]!.rotation === 90, 'códec v2: conserva la rotación');
assert(richRoundTrip.tables[0]!.scale === rich.tables[0]!.scale, 'códec v2: conserva la escala');
assert(
  encodePlan(decodePlan(encodePlan(rich))) === encodePlan(rich),
  'códec v2: encode→decode→encode es estable (idempotencia del token)',
);

/* Un token v1 (cabecera de 3 celdas, filas de 5) sigue leyéndose. */
const legacyToken = decodePlan('0,80,0|Boda|0,r,10,1.5,1.5');
assert(legacyToken.tables.length === 1, 'códec v1: lee un enlace antiguo');
assert(legacyToken.tables[0]!.rotation === 0 && legacyToken.tables[0]!.scale === 1, 'códec v1: rotación 0 y escala 1 por defecto');
assert(legacyToken.fixtures.length === 0 && legacyToken.guests.length === 0, 'códec v1: sin mobiliario ni invitados');

/* Una etiqueta desconocida en el token es un esquema inválido, no un invitado. */
expectTypedThrow('códec v2: rechaza un invitado con etiqueta desconocida', () =>
  decodePlan('0,10,0,2|Boda|0,r,4,1,1,0,1||0,Z,0,-,-'),
);

/* ═══════════════════════════════════════════════════════════════════════════
 * 24 · SUTURA TRANSACCIONAL: HASH ESTABLE Y SIN DATOS EN CLARO (INV-14)
 * ═══════════════════════════════════════════════════════════════════════════ */
assert(
  hashSeatingPlan(base) === hashSeatingPlan(buildDefaultPlan({ pax: 24, venueCapacity: 60, eventName: 'Boda' })),
  'hash: mismo plano ⇒ mismo hash (idempotencia)',
);
assert(hashSeatingPlan(base) !== hashSeatingPlan(rotated), 'hash: girar una mesa cambia el plano');
assert(hashSeatingPlan(base) !== hashSeatingPlan(withGuests), 'hash: añadir invitados cambia el plano');
assert(
  hashSeatingIntent(base) === hashSeatingIntent(rotated),
  'intención: girar no cambia la huella operativa (mismo negocio)',
);
assert(hashSeatingIntent(base) !== hashSeatingIntent(withGuests), 'intención: cambiar invitados sí cambia la huella');

const href = buildBudgetHrefWithPlan(rich);
assert(href.startsWith('/presupuesto?'), 'sutura: aterriza en /presupuesto');
assert(href.includes('seatingPlan='), 'sutura: lleva el hash del plano');
assert(href.includes('leadMagnet=true'), 'sutura: marca el lead magnet');
assert(href.includes('seatingIntent='), 'sutura: lleva la huella operativa');
assert(!href.includes('Ana') && !href.includes('Luis'), 'sutura: NINGÚN nombre de invitado viaja en la URL (INV-14)');
const hashParam = new URLSearchParams(href.split('?')[1]).get('seatingPlan');
assert(isSeatingPlanHash(hashParam), 'sutura: el hash tiene forma válida');
assert(!isSeatingPlanHash('<script>'), 'sutura: rechaza una query manipulada');

/* ═══════════════════════════════════════════════════════════════════════════
 * 25 · SISTEMA DE 6 CAPAS CAD (floor < structure < furniture < seating < decor < overhead)
 * ═══════════════════════════════════════════════════════════════════════════ */
assert(
  LAYER_ORDER.join(',') === 'floor,structure,furniture,seating,decor,overhead',
  'capas: orden estricto de 6 capas floor < structure < furniture < seating < decor < overhead',
);

// Insertamos en orden inverso al esperado para demostrar que sortRenderablesByLayer ordena estrictamente.
let layeredPlan = buildDefaultPlan({ pax: 16, venueCapacity: 60, eventName: 'Capas CAD 6' });
layeredPlan = addFixture(layeredPlan, 'lighting-truss'); // overhead
layeredPlan = addFixture(layeredPlan, 'photocall'); // decor
layeredPlan = addFixture(layeredPlan, 'sofa-chester'); // furniture
layeredPlan = addFixture(layeredPlan, 'bedouin-10x15'); // structure
layeredPlan = addFixture(layeredPlan, 'aisle-white'); // floor
const trussId = layeredPlan.fixtures[0]!.id;
const photocallId = layeredPlan.fixtures[1]!.id;
const sofaId = layeredPlan.fixtures[2]!.id;
const bedouinId = layeredPlan.fixtures[3]!.id;
const carpetId = layeredPlan.fixtures[4]!.id;
const table1Id = layeredPlan.tables[0]!.id;
const table2Id = layeredPlan.tables[1]!.id;

assert(resolveElementLayer(layeredPlan.fixtures[4]!) === 'floor', 'capas: alfombra resuelve a floor');
assert(resolveElementLayer(layeredPlan.fixtures[3]!) === 'structure', 'capas: carpa beduina resuelve a structure');
assert(resolveElementLayer(layeredPlan.fixtures[2]!) === 'furniture', 'capas: sofá Chester resuelve a furniture');
assert(resolveElementLayer(layeredPlan.tables[0]!) === 'seating', 'capas: mesa resuelve a seating');
assert(resolveElementLayer(layeredPlan.fixtures[1]!) === 'decor', 'capas: photocall resuelve a decor');
assert(resolveElementLayer(layeredPlan.fixtures[0]!) === 'overhead', 'capas: truss resuelve a overhead');

const sortedInitial = sortRenderablesByLayer(layeredPlan);
const posOf = (list: readonly { readonly id: string }[], id: string): number =>
  list.findIndex((item) => item.id === id);

assert(posOf(sortedInitial, carpetId) < posOf(sortedInitial, bedouinId), 'capas: floor < structure');
assert(posOf(sortedInitial, bedouinId) < posOf(sortedInitial, sofaId), 'capas: structure < furniture');
assert(posOf(sortedInitial, sofaId) < posOf(sortedInitial, table1Id), 'capas: furniture < seating');
assert(posOf(sortedInitial, table1Id) < posOf(sortedInitial, photocallId), 'capas: seating < decor');
assert(posOf(sortedInitial, photocallId) < posOf(sortedInitial, trussId), 'capas: decor < overhead');

/* Traer al frente / Enviar al fondo operan DENTRO de la capa sin romper la jerarquía. */
const table1Front = bringElementToFront(layeredPlan, { id: table1Id });
const sortedAfterFront = sortRenderablesByLayer(table1Front);
assert(
  posOf(sortedAfterFront, table1Id) > posOf(sortedAfterFront, table2Id),
  'orden Z: bringElementToFront coloca mesa-1 por delante de mesa-2',
);
assert(
  bringElementToFront(table1Front, table1Id) === table1Front,
  'orden Z: bringElementToFront es idempotente si ya está al frente de su capa',
);

const table1Back = sendElementToBack(table1Front, table1Id);
const sortedAfterBack = sortRenderablesByLayer(table1Back);
assert(
  posOf(sortedAfterBack, table1Id) < posOf(sortedAfterBack, table2Id),
  'orden Z: sendElementToBack coloca mesa-1 por detrás de mesa-2',
);
assert(
  sendElementToBack(table1Back, table1Id) === table1Back,
  'orden Z: sendElementToBack es idempotente si ya está al fondo de su capa',
);

const carpetFront = bringElementToFront(addFixture(layeredPlan, 'dancefloor'), carpetId);
const sortedCarpetFront = sortRenderablesByLayer(carpetFront);
assert(
  posOf(sortedCarpetFront, carpetId) < posOf(sortedCarpetFront, bedouinId),
  'capas: bringElementToFront en floor nunca salta encima de structure/seating',
);

const tableMovedToDecor = setElementLayer(layeredPlan, table1Id, 'decor');
assert(resolveElementLayer(tableMovedToDecor.tables[0]!) === 'decor', 'capas: setElementLayer cambia capa explícitamente');
assert(setElementLayer(tableMovedToDecor, table1Id, 'decor') === tableMovedToDecor, 'capas: setElementLayer es idempotente');

/* Códec v2 preserva capa, zOrder, locked, chairStyle, diameterCm y heightCm. */
const customLayered = setElementLocked(
  bringElementToFront(setElementLayer(layeredPlan, photocallId, 'overhead'), photocallId),
  bedouinId,
  true,
);
const customWithChair = setTableChairStyle(customLayered, table1Id, 'crossback');
const customRoundTrip = decodePlan(encodePlan(customWithChair));
assert(resolveElementLayer(customRoundTrip.fixtures[1]!) === 'overhead', 'códec v2: conserva la capa personalizada');
assert(customRoundTrip.fixtures[1]!.zOrder === customWithChair.fixtures[1]!.zOrder, 'códec v2: conserva zOrder');
assert(customRoundTrip.fixtures[3]!.locked === true, 'códec v2: conserva bandera locked en carpa');
assert(customRoundTrip.tables[0]!.chairStyle === 'crossback', 'códec v2: conserva chairStyle en mesa');
assert(
  encodePlan(decodePlan(encodePlan(customWithChair))) === encodePlan(customWithChair),
  'códec v2: round-trip con 6 capas, zOrder, locked y chairStyle es estable',
);

/* ═══════════════════════════════════════════════════════════════════════════
 * 26 · MOTOR DE DESHACER / REHACER (UNDO / REDO INMUTABLE)
 * ═══════════════════════════════════════════════════════════════════════════ */
const hist0 = createSeatingHistory(base);
assert(hist0.past.length === 0 && hist0.future.length === 0, 'historial: nace con past y future vacíos');
assert(canUndo(hist0) === false && canRedo(hist0) === false, 'historial: canUndo y canRedo son false al inicio');
assert(undoHistory(hist0) === hist0 && redoHistory(hist0) === hist0, 'historial: undo/redo vacío es idempotente');
assert(pushHistoryState(hist0, base) === hist0, 'historial: push idéntico no ensucia past');

const step1Plan = addTable(base, 'rectangular');
const hist1 = pushHistoryState(hist0, step1Plan);
assert(hist1.past.length === 1 && hist1.present === step1Plan && hist1.future.length === 0, 'historial: push #1 registra past');
assert(canUndo(hist1) === true && canRedo(hist1) === false, 'historial: tras push se puede deshacer y no rehacer');

const step2Plan = addFixture(step1Plan, 'pergola');
const hist2 = pushHistoryState(hist1, step2Plan);
assert(hist2.past.length === 2 && hist2.present === step2Plan, 'historial: push #2 acumula en past');

const undone1 = undoHistory(hist2);
assert(undone1.present === step1Plan, 'historial: undo #1 vuelve a step1');
assert(undone1.past.length === 1 && undone1.future.length === 1, 'historial: undo mueve present a future');
assert(canUndo(undone1) === true && canRedo(undone1) === true, 'historial: permite undo y redo');

const undone2 = undoHistory(undone1);
assert(undone2.present === base && undone2.past.length === 0 && undone2.future.length === 2, 'historial: undo #2 vuelve a base');

const redone1 = redoHistory(undone2);
assert(redone1.present === step1Plan && redone1.past.length === 1 && redone1.future.length === 1, 'historial: redo #1 restaura step1');

const branchedPlan = moveElement(step1Plan, firstId, 4.5, 5.0);
const branched = pushHistoryState(redone1, branchedPlan);
assert(branched.future.length === 0 && branched.present === branchedPlan, 'historial: nueva acción limpia la rama future');

let capped = createSeatingHistory(base);
for (let step = 1; step <= 5; step += 1) {
  capped = pushHistoryState(capped, moveElement(capped.present, firstId, step, step), 3);
}
assert(capped.past.length === 3, 'historial: respeta maxDepth truncando estados antiguos');

/* ═══════════════════════════════════════════════════════════════════════════
 * 27 · PRECISIÓN CAD: SNAP 10/25/50/0 CM · ROTACIÓN 15/45/90 · LOCKED · CTRL+D · PASILLOS < 60 CM
 * ═══════════════════════════════════════════════════════════════════════════ */
assert(GRID_SNAP_OPTIONS_CM.join(',') === '10,25,50,0', 'snap: soporta 10, 25, 50 y 0 (libre) cm');
assert(snapMeters(1.24, 10) === 1.2, 'snap 10cm: 1.24 m ⇒ 1.2 m');
assert(snapMeters(1.38, 25) === 1.5, 'snap 25cm: 1.38 m ⇒ 1.5 m');
assert(snapMeters(1.38, 50) === 1.5, 'snap 50cm: 1.38 m ⇒ 1.5 m');
assert(snapMeters(1.37, 0) === 1.37, 'snap libre (0cm): conserva precisión centimétrica');

assert(ROTATION_SNAP_OPTIONS_DEG.join(',') === '15,45,90', 'rotación imantada: soporta 15°, 45° y 90°');
assert(snapRotationDeg(22, 15) === 15 && snapRotationDeg(23, 15) === 30, 'rotación imantada: paso 15°');
assert(snapRotationDeg(30, 45) === 45 && snapRotationDeg(70, 90) === 90, 'rotación imantada: pasos 45° y 90°');

/* Bloqueo (`locked`): impide mover, rotar, escalar o borrar accidentalmente una carpa/muro. */
const withWall = addFixture(base, 'wall');
const wallId = withWall.fixtures[0]!.id;
const lockedWall = toggleElementLocked(withWall, wallId);
assert(lockedWall.fixtures[0]!.locked === true, 'locked: activa bloqueo en muro');
assert(moveElement(lockedWall, wallId, 9, 9) === lockedWall, 'locked: impide mover un muro bloqueado');
assert(rotateElement(lockedWall, wallId, 90) === lockedWall, 'locked: impide rotar un muro bloqueado');
assert(scaleElement(lockedWall, wallId, 1.4) === lockedWall, 'locked: impide escalar un muro bloqueado');
assert(removeElements(lockedWall, [wallId]) === lockedWall, 'locked: impide borrar un muro bloqueado');
assert(toggleElementLocked(lockedWall, wallId).fixtures[0]!.locked === false, 'locked: desbloquea al alternar');

/* Duplicación rápida (`Ctrl+D` / `duplicateSelection`) */
const dupResult = duplicateSelection(lockedWall, [firstId, wallId], 0.6);
assert(dupResult.duplicatedIds.length === 2, 'Ctrl+D: duplica mesa y muro seleccionados');
assert(dupResult.plan.tables.length === lockedWall.tables.length + 1, 'Ctrl+D: añade la mesa clonada');
assert(dupResult.plan.fixtures.length === lockedWall.fixtures.length + 1, 'Ctrl+D: añade el fixture clonado');
const clonedWall = dupResult.plan.fixtures[1]!;
assert(clonedWall.locked === false, 'Ctrl+D: la copia nace desbloqueada para arrastrar al instante');
assert(clonedWall.x === lockedWall.fixtures[0]!.x + 0.6, 'Ctrl+D: desplaza la copia +0.6 m');

/* Auditoría automática de pasillos < 60 cm entre mesas y obstáculos */
assert(MIN_CORRIDOR_CM === 60, 'pasillos: umbral mínimo canónico de 60 cm');
const spaciousAudit = auditCorridorClearances(base);
assert(spaciousAudit.ok === true, 'pasillos: el plano por defecto cumple >= 60 cm');
const tightPlan = moveElement(base, base.tables[1]!.id, base.tables[0]!.x + 2.0, base.tables[0]!.y);
const tightAudit = auditCorridorClearances(tightPlan);
assert(tightAudit.ok === false && tightAudit.warnings.length >= 1, 'pasillos: detecta pasillo < 60 cm entre mesas');
assert(
  tightAudit.minClearanceCm !== null && tightAudit.minClearanceCm < 60,
  'pasillos: cuantifica distancia libre en centímetros (< 60 cm)',
);
// Una alfombra (floor) o guirnaldas (overhead) superpuestas sobre una mesa NO disparan falsa alerta de pasillo.
const withCarpetOverTable = moveElement(addFixture(base, 'aisle-white'), 'mobiliario-1', base.tables[0]!.x, base.tables[0]!.y);
assert(
  auditCorridorClearances(withCarpetOverTable).ok === true,
  'pasillos: alfombra en floor no dispara falso positivo de colisión con mesas',
);

/* ═══════════════════════════════════════════════════════════════════════════
 * 28 · 7 BIBLIOTECAS VECTORIALES (66 FIXTURE KINDS + 4 PRESETS DE MESA = 70)
 * ═══════════════════════════════════════════════════════════════════════════ */
assert(DECOR_PALETTE_CATALOG.length === 7, 'bibliotecas CAD: exactamente 7 pestañas');
assert(
  DECOR_PALETTE_CATALOG.map((tab) => tab.label).join('|') ===
    'Arquitectura|Mesas y Banquete|Sillería|Ceremonia y Flores|Puntos WOW|Iluminación y Sonido|Paisajismo y Chill-out',
  'bibliotecas CAD: los 7 títulos de biblioteca coinciden con la directiva',
);
assert(
  CLASSIC_FIXTURE_KINDS.every((kind, index) => FIXTURE_KINDS[index] === kind),
  'bibliotecas CAD: conserva índices 0..3 clásicos para retrocompatibilidad #plan=',
);
assert(TABLE_PRESETS.length === 4, 'mesas: 4 presets directos (Ø150, Ø180, Ø200, Imperial 200×100)');
assert(CHAIR_STYLES.length === 5, 'sillería: 5 estilos seleccionables (chiavari, crossback, tiffany, medallion, rustic-bench)');
assert(DECOR_FIXTURE_KINDS.length === 56, 'bibliotecas CAD: 56 elementos vectoriales repartidos en las 7 pestañas');
assert(FIXTURE_KINDS.length === 66, 'bibliotecas CAD: 66 FixtureKind totales (4 clásicos + 6 compat + 56 de 7 bibliotecas)');
assert(
  FIXTURE_KINDS.length + TABLE_PRESETS.length === 70,
  'bibliotecas CAD: 70 elementos vectoriales insertables totales (66 FixtureKind + 4 presets de mesa)',
);

const withPreset200 = addPresetTable(base, 'round-200', 'tiffany');
const presetTable = withPreset200.tables[withPreset200.tables.length - 1]!;
assert(
  presetTable.diameterCm === 200 && presetTable.seats === 12 && presetTable.chairStyle === 'tiffany',
  'mesas: preset Redonda Ø200 cm inserta 12 sillas con estilo Tiffany',
);

let allSixtySixPlan = buildDefaultPlan({ pax: 16, venueCapacity: 200, eventName: 'Suite 66 CAD' });
for (const kind of FIXTURE_KINDS) {
  const spec = FIXTURE_SPEC[kind];
  assert(
    spec.width > 0 && spec.height > 0 && spec.heightCm > 0 && spec.label.length > 0 && LAYER_ORDER.includes(spec.defaultLayer),
    `catálogo CAD: ${kind} tiene dimensiones, heightCm (${spec.heightCm}), etiqueta y capa válida`,
  );
  allSixtySixPlan = addFixture(allSixtySixPlan, kind);
}
assert(allSixtySixPlan.fixtures.length === 66, 'catálogo CAD: los 66 FixtureKind se insertan en el plano');

const allSixtySixRoundTrip = decodePlan(encodePlan(allSixtySixPlan));
assert(
  allSixtySixRoundTrip.fixtures.length === 66 &&
    allSixtySixRoundTrip.fixtures.every(
      (fixture, idx) =>
        fixture.kind === FIXTURE_KINDS[idx] &&
        resolveElementLayer(fixture) === FIXTURE_SPEC[FIXTURE_KINDS[idx]!].defaultLayer &&
        resolveFixtureHeightCm(fixture) === FIXTURE_SPEC[FIXTURE_KINDS[idx]!].heightCm,
    ),
  'catálogo CAD: los 66 elementos, sus 6 capas y sus heightCm sobreviven al códec #plan=',
);

/* ═══════════════════════════════════════════════════════════════════════════
 * 29 · SUITE VANGUARDISTA §2.B · 7 PAVIMENTOS · ERGONOMÍA · TOKEN BASE=378
 * ═══════════════════════════════════════════════════════════════════════════ */
assert(
  VANGUARD_FIXTURE_KINDS.join(',') === 'tent-transparent,entry-portico,masonry-wall,stone-column,moving-head,esparto-pouf',
  'vanguardia §2.B: los 6 nuevos FixtureKind están registrados en orden canónico',
);
assert(
  VANGUARD_FIXTURE_KINDS.every((kind, idx) => FIXTURE_KINDS[60 + idx] === kind),
  'vanguardia §2.B: los 6 nuevos FixtureKind ocupan índices 60..65 al final sin desplazar índices históricos 0..59',
);
assert(
  FIXTURE_KINDS[10] === 'bedouin-10x15' && FIXTURE_KINDS[20] === 'u-table' && FIXTURE_KINDS[59] === 'hedge-planter',
  'retrocompatibilidad #plan=: índices históricos 10, 20 y 59 intactos',
);
assert(
  FIXTURE_SPEC['tent-transparent'].defaultLayer === 'structure' && FIXTURE_SPEC['tent-transparent'].heightCm === 420,
  'vanguardia: tent-transparent (structure, H 420 cm)',
);
assert(
  FIXTURE_SPEC['entry-portico'].defaultLayer === 'structure' && FIXTURE_SPEC['entry-portico'].heightCm === 320,
  'vanguardia: entry-portico (structure, H 320 cm)',
);
assert(
  FIXTURE_SPEC['masonry-wall'].defaultLayer === 'structure' && FIXTURE_SPEC['masonry-wall'].heightCm === 280,
  'vanguardia: masonry-wall (structure, H 280 cm)',
);
assert(
  FIXTURE_SPEC['stone-column'].defaultLayer === 'structure' && FIXTURE_SPEC['stone-column'].heightCm === 350,
  'vanguardia: stone-column (structure, H 350 cm)',
);
assert(
  FIXTURE_SPEC['moving-head'].defaultLayer === 'overhead' && FIXTURE_SPEC['moving-head'].heightCm === 320,
  'vanguardia: moving-head (overhead, H 320 cm)',
);
assert(
  FIXTURE_SPEC['esparto-pouf'].defaultLayer === 'furniture' && FIXTURE_SPEC['esparto-pouf'].heightCm === 42,
  'vanguardia: esparto-pouf (furniture, H 42 cm)',
);

/* 7 Pavimentos arquitectónicos + setFloorMaterial + serialización sin penalizar plano base */
assert(
  FLOOR_MATERIALS.length === 7 &&
    FLOOR_MATERIALS.join(',') ===
      'obsidian-cad,oak-deck,walnut-deck,lawn-grass,microcement,wedding-carpet,caserio-stone',
  'pavimentos: exactamente 7 FloorMaterial canónicos',
);
for (const mat of FLOOR_MATERIALS) {
  const spec = FLOOR_MATERIAL_SPECS[mat];
  assert(
    spec.id === mat &&
      spec.label.length > 0 &&
      spec.baseHex.startsWith('#') &&
      spec.accentHex.startsWith('#') &&
      spec.strokeHex.startsWith('#'),
    `pavimentos: spec completo y válido para ${mat}`,
  );
}
assert(
  setFloorMaterial(base, 'obsidian-cad') === base,
  'pavimentos: setFloorMaterial con obsidian-cad sobre plano base es idempotente',
);
assert(
  encodePlan(a).length === 378,
  `códec retrocompatibilidad: token_chars base intacto en 378 (actual=${encodePlan(a).length})`,
);

for (const mat of FLOOR_MATERIALS) {
  const withMat = setFloorMaterial(base, mat);
  assert(
    setFloorMaterial(withMat, mat) === withMat,
    `pavimentos: setFloorMaterial(${mat}) es idempotente`,
  );
  const decodedMat = decodePlan(encodePlan(withMat));
  const expectedMat = mat === 'obsidian-cad' ? undefined : mat;
  assert(
    decodedMat.floorMaterial === expectedMat,
    `pavimentos: códec round-trip preserva ${mat}`,
  );
  assert(
    encodePlan(decodedMat) === encodePlan(withMat),
    `pavimentos: encode→decode→encode estable para ${mat}`,
  );
}
const switchedAndReset = setFloorMaterial(setFloorMaterial(base, 'oak-deck'), 'obsidian-cad');
assert(
  encodePlan(switchedAndReset) === encodePlan(base),
  'pavimentos: volver a obsidian-cad omite el campo y produce token idéntico al base',
);
assert(
  setFloorMaterial(base, 'invalido' as FloorMaterial) === base,
  'pavimentos: ignora valor desconocido sin mutar',
);

/* Ergonomía cenital de sillería (45 cm + 15 cm = 60 cm pitch de banquete) */
assert(ERGONOMIC_SEAT_WIDTH_M === 0.45, 'ergonomía: ancho de silla estándar 0.45 m (45 cm)');
assert(ERGONOMIC_SEAT_CLEARANCE_M === 0.15, 'ergonomía: holgura lateral estándar 0.15 m (15 cm)');
assert(
  Math.round((ERGONOMIC_SEAT_WIDTH_M + ERGONOMIC_SEAT_CLEARANCE_M) * 100) / 100 === GUEST_PITCH_M,
  'ergonomía: 45 cm + 15 cm equivale exactamente al pitch de servicio (0.60 m)',
);

/* Informe */
if (failures.length > 0) {
  console.error(`SEATING_PLANNER_VERIFY=FAIL passed=${passed} failed=${failures.length}`);
  for (const failure of failures) console.error(`  ❌ ${failure}`);
  process.exit(1);
}

console.log(`SEATING_PLANNER_VERIFY=PASS assertions=${passed}`);
console.log(`  mesas=${a.tables.length} pax=${a.pax} token_chars=${encodePlan(a).length}`);
process.exit(0);
