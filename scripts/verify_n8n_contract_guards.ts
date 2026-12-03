/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS DE GUARDAS SSOT DEL CONTRATO N8N (WF-01 … WF-05)
 * ════════════════════════════════════════════════════════════════════════════
 * Ejecutado por `scripts/verify_n8n_workflows.cjs` (puerta G10). Importa el
 * contrato TypeScript REAL y comprueba que las guardas binarias responden tal y
 * como exige el SSOT. Sin red, sin base de datos: matemáticas y Zod.
 *
 * Ejecutar: node ./node_modules/tsx/dist/cli.mjs scripts/verify_n8n_contract_guards.ts
 * Exit 0 ⇒ todas las guardas se comportan como el contrato promete.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
  CENTRALITA_WHATSAPP_URL,
  DEPOSITO_CENTS,
  N8N_CONTRACT_LIMITS,
  N8N_SOVEREIGN_WORKFLOW_IDS,
  N8nWorkflowPayloadSchema,
  TECHO_B2G_LEGAL_CENTS,
  TECHO_B2G_PREVENTIVO_CENTS,
  TARIFA_BASE_SOLISTA_CENTS,
  Wf01LeadIngestedSchema,
  Wf02PaymentDispatchedSchema,
  Wf03B2gDossierSchema,
  Wf04PriceLockExpiredSchema,
  Wf05ProviderHomologationSchema,
  centsToEur,
  computeCanonicalSplitCents,
  validateAcousticWatts,
  validateB2gCeiling,
  validatePacienteCeroDeposit,
  validatePeajeHomologation,
  validateSplitSumsToTotal,
  validateWorkflowBusinessRules,
} from '../src/lib/automation/n8n-workflow-contracts';

let passed: number = 0;
let failed: number = 0;
const failures: string[] = [];

function check(condition: boolean, message: string): void {
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${message}`);
  } else {
    failed += 1;
    failures.push(message);
    console.error(`  [FAIL] ${message}`);
  }
}

const SHA: string = 'a'.repeat(64);
const ISO: string = '2026-12-03T10:00:00+01:00';

console.log('── GUARDAS SSOT DEL CONTRATO N8N ──');

// ── 1. Constantes canónicas derivadas del SSOT ───────────────────────────────
check(DEPOSITO_CENTS === 10000, 'Depósito Price-Lock = 10.000 céntimos (100,00 €)');
check(TARIFA_BASE_SOLISTA_CENTS === 35000, 'Suelo solista = 35.000 céntimos (350,00 €)');
check(TECHO_B2G_PREVENTIVO_CENTS === 1425000, 'Techo preventivo B2G = 1.425.000 céntimos (14.250,00 €)');
check(TECHO_B2G_LEGAL_CENTS === 1500000, 'Techo legal B2G = 1.500.000 céntimos (15.000,00 €)');
check(
  CENTRALITA_WHATSAPP_URL === 'https://wa.me/34693693048',
  'Centralita oficial = https://wa.me/34693693048',
);
check(
  N8N_SOVEREIGN_WORKFLOW_IDS.length === 5,
  'El contrato declara exactamente 5 workflows soberanos',
);
check(
  N8N_CONTRACT_LIMITS.intakePath === '/api/webhooks/n8n/workflow-intake',
  'Ruta canónica del intake declarada en el contrato',
);

// ── 2. Conversión monetaria sin deriva ───────────────────────────────────────
check(centsToEur(10000) === 100, 'centsToEur(10000) = 100');
check(centsToEur(1425000) === 14250, 'centsToEur(1425000) = 14250');

// ── 3. Split 80/10/10 exacto ─────────────────────────────────────────────────
const split550: { artistaCents: number; earOsCents: number; vimumeCents: number } = computeCanonicalSplitCents(55000);
check(split550.artistaCents === 44000, 'Split 550 € · artista = 44.000 céntimos (80 %)');
check(split550.earOsCents === 5500, 'Split 550 € · EAR OS = 5.500 céntimos (10 %)');
check(split550.vimumeCents === 5500, 'Split 550 € · VIMUME = 5.500 céntimos (10 %)');
check(
  split550.artistaCents + split550.earOsCents + split550.vimumeCents === 55000,
  'Split 550 € suma exactamente el total',
);

// Residuo de redondeo: 333,33 € repartido sin perder un céntimo.
const splitOdd = computeCanonicalSplitCents(33333);
check(
  splitOdd.artistaCents + splitOdd.earOsCents + splitOdd.vimumeCents === 33333,
  'Split de importe impar (33.333 céntimos) suma exactamente el total',
);

check(
  validateSplitSumsToTotal(55000, { artistaCents: 44000, earOsCents: 5500, vimumeCents: 5500 }) === null,
  'Guarda de split acepta un reparto exacto',
);
const badSplit = validateSplitSumsToTotal(55000, { artistaCents: 44000, earOsCents: 5500, vimumeCents: 5499 });
check(badSplit !== null && badSplit.code === 'SPLIT_DOES_NOT_SUM_TO_TOTAL', 'Guarda de split rechaza un céntimo de deriva');

// ── 4. Techo B2G ─────────────────────────────────────────────────────────────
check(validateB2gCeiling(1425000) === null, 'Guarda B2G acepta exactamente el techo preventivo');
const ceilingBreach = validateB2gCeiling(1425001);
check(
  ceilingBreach !== null && ceilingBreach.code === 'PRESUPUESTO_EXCEDE_MAXIMO_LEGAL',
  'Guarda B2G rechaza un céntimo por encima del techo preventivo',
);

// ── 5. Peaje de homologación y rider acústico ────────────────────────────────
check(validatePeajeHomologation(10000) === null, 'Peaje de 100,00 € aceptado');
const peajeBreach = validatePeajeHomologation(9900);
check(peajeBreach !== null && peajeBreach.code === 'PEAJE_HOMOLOGACION_INVALID', 'Peaje de 99,00 € rechazado');
check(validateAcousticWatts(12) === null, 'Rider de 12 W/pax aceptado');
const acousticBreach = validateAcousticWatts(80);
check(
  acousticBreach !== null && acousticBreach.code === 'ACOUSTIC_RIDER_ABOVE_LIMIT',
  'Rider de 80 W/pax rechazado (Ley 37/2003)',
);

// ── 6. Validación Zod de los 5 esquemas ──────────────────────────────────────
const wf01 = {
  workflowId: 'WF-01',
  executionId: 'exec-1',
  emittedAt: ISO,
  leadId: 'LEAD-1',
  tunnel: 'A_CONVERSATIONAL',
  state: 'LEAD_INGESTED_AWAITING_CONCIERGE',
  contactName: 'Ana Pérez',
  contactPhone: '+34693693048',
  occasionSlug: 'boda',
  municipality: 'Méntrida',
  format: 'solista',
  distanceKmFromHub: 42.5,
  centralitaUrl: CENTRALITA_WHATSAPP_URL,
  requiresHuman: true,
};
check(Wf01LeadIngestedSchema.safeParse(wf01).success, 'WF-01 acepta un lead E.164 canónico');
check(
  !Wf01LeadIngestedSchema.safeParse({ ...wf01, contactPhone: '693 693 048' }).success,
  'WF-01 rechaza un teléfono sin formato E.164',
);
check(
  !Wf01LeadIngestedSchema.safeParse({ ...wf01, state: 'LEAD_WHATSAPP_SENT' }).success,
  'WF-01 rechaza un estado fuera del contrato',
);

const splitPayload = computeCanonicalSplitCents(55000);
const wf02 = {
  workflowId: 'WF-02',
  executionId: 'exec-2',
  emittedAt: ISO,
  stripeSessionId: 'cs_test_123456789',
  stripeEventId: 'evt_123456789',
  artistSlug: 'edwin-agudelo',
  totalCents: 55000,
  depositCents: DEPOSITO_CENTS,
  depositPct: 50,
  currency: 'EUR',
  split: splitPayload,
  invoiceNumber: 'EAR-2027-0001',
  vatRatePct: 21,
  clientName: 'Ana Pérez',
  clientEmail: 'ana@example.com',
  eventDate: '2027-06-12',
  repertoireTrackCount: 35,
  contractSha256: SHA,
};
check(Wf02PaymentDispatchedSchema.safeParse(wf02).success, 'WF-02 acepta una liquidación Paciente Cero correcta');
check(
  !Wf02PaymentDispatchedSchema.safeParse({ ...wf02, invoiceNumber: 'FAC-1' }).success,
  'WF-02 rechaza un número de factura fuera de la serie EAR-2027',
);
check(
  !Wf02PaymentDispatchedSchema.safeParse({ ...wf02, vatRatePct: 4 }).success,
  'WF-02 rechaza un IVA distinto de 21 % o 10 %',
);
check(
  validatePacienteCeroDeposit(wf02 as Parameters<typeof validatePacienteCeroDeposit>[0]) === null,
  'WF-02 · fianza 50 % + depósito 100 € del Paciente Cero es válida',
);
const badDeposit = validatePacienteCeroDeposit({
  ...wf02,
  depositPct: 100,
} as Parameters<typeof validatePacienteCeroDeposit>[0]);
check(
  badDeposit !== null && badDeposit.code === 'PACIENTE_CERO_DEPOSIT_PCT_INVALID',
  'WF-02 rechaza el 100 % de fianza para edwin-agudelo',
);
const belowFloor = validatePacienteCeroDeposit({
  ...wf02,
  totalCents: 30000,
} as Parameters<typeof validatePacienteCeroDeposit>[0]);
check(
  belowFloor !== null && belowFloor.code === 'SOLISTA_FLOOR_BREACHED',
  'WF-02 rechaza un total por debajo del suelo de 350,00 €',
);

// ── 7. WF-03 · B2G ──────────────────────────────────────────────────────────
const wf03 = {
  workflowId: 'WF-03',
  executionId: 'exec-3',
  emittedAt: ISO,
  dossierId: 'EXP-B2G-0001',
  state: 'READY_TO_FILE',
  municipalBody: 'Ayuntamiento de Toledo',
  cif: 'P4516800E',
  budgetCents: 1250000,
  cpvCode: '92300000-4',
  objectDescription: 'Circuito municipal de actuaciones musicales',
  dir3: { oficinaContable: 'L01451688', organoGestor: 'L01451688', unidadTramitadora: 'L01451688' },
  memoriaJustificativaSha256: SHA,
  exclusividadSha256: SHA,
  odsAligned: [3, 8, 11],
};
check(Wf03B2gDossierSchema.safeParse(wf03).success, 'WF-03 acepta un expediente completo con DIR3');
check(
  Wf03B2gDossierSchema.safeParse({ ...wf03, dir3: null }).success,
  'WF-03 acepta un expediente sin DIR3 (estado DIR3_MISSING)',
);
check(
  !Wf03B2gDossierSchema.safeParse({ ...wf03, cif: '12345678' }).success,
  'WF-03 rechaza un CIF sin formato español',
);
const b2gViolations = validateWorkflowBusinessRules(
  { ...wf03, budgetCents: 1500000 } as Parameters<typeof validateWorkflowBusinessRules>[0],
);
check(
  b2gViolations.some((violation) => violation.code === 'PRESUPUESTO_EXCEDE_MAXIMO_LEGAL'),
  'WF-03 bloquea un presupuesto de 15.000,00 € (supera el techo preventivo)',
);

// ── 8. WF-04 · Expiración 72 h ──────────────────────────────────────────────
const wf04 = {
  workflowId: 'WF-04',
  executionId: 'exec-4',
  emittedAt: ISO,
  orderId: 'order-1',
  previousState: 'PENDING_PRICE_LOCK',
  nextState: 'EXPIRED_RELEASED',
  eventDate: '2027-06-12',
  artistSlug: 'edwin-agudelo',
  ageHours: 72.5,
  releasedCalendarBlock: true,
  notifyClient: true,
};
check(Wf04PriceLockExpiredSchema.safeParse(wf04).success, 'WF-04 acepta una orden de 72,5 h');
check(
  !Wf04PriceLockExpiredSchema.safeParse({ ...wf04, ageHours: 71.9 }).success,
  'WF-04 rechaza una orden de 71,9 h en el esquema',
);
const earlyRelease = validateWorkflowBusinessRules(
  { ...wf04, ageHours: 71 } as Parameters<typeof validateWorkflowBusinessRules>[0],
);
check(
  earlyRelease.some((violation) => violation.code === 'PRICE_LOCK_NOT_EXPIRED'),
  'WF-04 guarda de negocio rechaza liberar antes de 72 h',
);

// ── 9. WF-05 · Homologación ─────────────────────────────────────────────────
const wf05 = {
  workflowId: 'WF-05',
  executionId: 'exec-5',
  emittedAt: ISO,
  providerId: 'prov-1',
  state: 'HOMOLOGATED',
  legalName: 'Bodegas Ejemplo SL',
  cif: 'B12345678',
  peajePaidCents: DEPOSITO_CENTS,
  peajeStripeSessionId: 'cs_test_987654321',
  category: 'catering',
  baseMunicipality: 'Méntrida',
  coverageRadiusKm: 120,
  acousticWattsPerPax: 12,
};
check(Wf05ProviderHomologationSchema.safeParse(wf05).success, 'WF-05 acepta un proveedor homologable');
const unpaidPeaje = validateWorkflowBusinessRules(
  { ...wf05, peajePaidCents: 0 } as Parameters<typeof validateWorkflowBusinessRules>[0],
);
check(
  unpaidPeaje.some((violation) => violation.code === 'PEAJE_HOMOLOGACION_INVALID'),
  'WF-05 rechaza un proveedor sin peaje de 100 €',
);

// ── 10. Unión discriminada ──────────────────────────────────────────────────
check(N8nWorkflowPayloadSchema.safeParse(wf01).success, 'Unión discriminada acepta WF-01');
check(N8nWorkflowPayloadSchema.safeParse(wf05).success, 'Unión discriminada acepta WF-05');
check(
  !N8nWorkflowPayloadSchema.safeParse({ ...wf01, workflowId: 'WF-99' }).success,
  'Unión discriminada rechaza un workflowId inexistente',
);
check(
  !N8nWorkflowPayloadSchema.safeParse({ ...wf01, campoIntruso: true }).success,
  'Unión discriminada rechaza campos intrusos (esquema .strict())',
);

// ── Resumen ─────────────────────────────────────────────────────────────────
console.log('\n═══════════════════════════════════════════════════════════');
console.log(` GUARDAS PASS : ${passed}`);
console.log(` GUARDAS FAIL : ${failed}`);
console.log(` RESULTADO    : ${failed === 0 ? 'PASS' : 'FAIL'}`);
console.log('═══════════════════════════════════════════════════════════');
if (failed > 0) {
  for (const item of failures) console.error(`   · ${item}`);
}
process.exit(failed === 0 ? 0 : 1);
