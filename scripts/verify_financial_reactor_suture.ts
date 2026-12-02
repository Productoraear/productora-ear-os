/**
 * ════════════════════════════════════════════════════════════════════════════
 * VERIFY FINANCIAL REACTOR SUTURE (SUBAGENTE 7 · IDEMPOTENCY · eIDAS · HAMILTON)
 * ════════════════════════════════════════════════════════════════════════════
 * Arnés verificable para:
 *  1. Deduplicación UUID v5 (EXECUTED_NEW + REPLAYED_DUPLICATE + CONFLICT_PAYLOAD_MISMATCH).
 *  2. Emisión y verificación eIDAS SHA-256 para fianza canónica 100,00 € (10000 céntimos)
 *     con cero PII cruda y guarda LCSP Art. 118.
 *  3. Split Soberano 80/10/10 por Mayor Resto (Largest Remainder / Hamilton)
 *     con 0 céntimos de deriva sobre 100 importes enteros (primos, impares y extremos).
 *  4. Auditoría de sutura y cero `any` en los 8 archivos propietarios del reactor financiero.
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_financial_reactor_suture.ts
 * ════════════════════════════════════════════════════════════════════════════
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  IdempotencyLedger,
  InMemoryIdempotencyStore,
  deriveIdempotencyUuidV5,
  type IdempotencyRequest,
} from '../src/lib/kernel/idempotency-ledger';
import {
  createEidasAuditEntry,
  verifyEidasAuditEntry,
  type EidasContractTerms,
} from '../src/lib/security/eidas-audit-trail';
import {
  allocateSovereignSplitCents,
  calculateSettlementBreakdown,
} from '../src/lib/finance/splitSettlementEngine';
import { DEPOSITO_STRIPE_EUR, LIMITE_SPL_DB } from '../src/lib/constants/ear-os-ssot';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');

interface CheckResult {
  readonly id: string;
  readonly ok: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function check(id: string, condition: boolean, detail: string): void {
  results.push({ id, ok: condition, detail });
}

const UUID_V5_RFC4122_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const HUNDRED_INTEGER_AMOUNTS_CENTS: readonly number[] = [
  0, 1, 2, 3, 5, 7, 11, 13, 17, 19,
  23, 29, 31, 37, 41, 43, 47, 53, 59, 61,
  67, 71, 73, 79, 83, 89, 97, 99, 100, 101,
  103, 107, 109, 113, 127, 131, 137, 139, 149, 151,
  157, 163, 167, 173, 179, 181, 191, 193, 197, 199,
  211, 223, 227, 229, 233, 239, 241, 251, 257, 263,
  269, 271, 277, 281, 283, 293, 307, 311, 313, 317,
  331, 337, 347, 349, 353, 359, 367, 373, 379, 383,
  389, 397, 401, 409, 419, 421, 999, 1001, 1999, 3333,
  7919, 10000, 10007, 35000, 35003, 55000, 99991, 123457, 1425000, 9999991,
];

async function runIdempotencySuite(): Promise<void> {
  const store = new InMemoryIdempotencyStore<{ readonly sessionId: string; readonly stripeKey: string }>();
  const ledger = new IdempotencyLedger(store);
  let stripeCalls = 0;

  const baseRequest: IdempotencyRequest = {
    domain: 'STRIPE_CHARGE',
    entityId: 'edwin-agudelo',
    operation: 'solista_deposit:visitor-alpha-001',
    eventDateIso: '2026-12-19',
    amountCents: Math.round(DEPOSITO_STRIPE_EUR * 100),
    currency: 'EUR',
    metadata: { formato: 'solista', distanciaKm: 42 },
  };

  const derivedKey = deriveIdempotencyUuidV5(baseRequest);
  const derivedKeyRepeat = deriveIdempotencyUuidV5(baseRequest);
  check(
    'IDEM_01_UUID_V5_DETERMINISTIC',
    UUID_V5_RFC4122_REGEX.test(derivedKey) && derivedKey === derivedKeyRepeat,
    `uuidV5=${derivedKey}`,
  );

  const first = await ledger.executeOnce(baseRequest, async (idempotencyKey: string) => {
    stripeCalls += 1;
    return { sessionId: `cs_test_${stripeCalls}`, stripeKey: idempotencyKey };
  });
  check(
    'IDEM_02_EXECUTED_NEW',
    first.outcome === 'EXECUTED_NEW' &&
      stripeCalls === 1 &&
      first.idempotencyKey === derivedKey &&
      first.result.stripeKey === derivedKey,
    `outcome=${first.outcome} calls=${stripeCalls} key=${first.idempotencyKey}`,
  );

  const replay = await ledger.executeOnce(baseRequest, async (idempotencyKey: string) => {
    stripeCalls += 1;
    return { sessionId: `cs_test_${stripeCalls}`, stripeKey: idempotencyKey };
  });
  check(
    'IDEM_03_REPLAYED_DUPLICATE',
    replay.outcome === 'REPLAYED_DUPLICATE' &&
      stripeCalls === 1 &&
      replay.result.sessionId === 'cs_test_1' &&
      replay.idempotencyKey === derivedKey,
    `outcome=${replay.outcome} calls=${stripeCalls} sessionId=${replay.outcome === 'REPLAYED_DUPLICATE' ? replay.result.sessionId : 'N/A'}`,
  );

  const tamperedRequest: IdempotencyRequest = {
    ...baseRequest,
    amountCents: 10100, // Conflicto deliberado: mismo scope, distinto importe
  };
  const conflict = await ledger.executeOnce(tamperedRequest, async (idempotencyKey: string) => {
    stripeCalls += 1;
    return { sessionId: `cs_test_${stripeCalls}`, stripeKey: idempotencyKey };
  });
  check(
    'IDEM_04_CONFLICT_PAYLOAD_MISMATCH',
    conflict.outcome === 'CONFLICT_PAYLOAD_MISMATCH' &&
      stripeCalls === 1 &&
      conflict.expectedSha256 !== conflict.receivedSha256,
    `outcome=${conflict.outcome} calls=${stripeCalls}`,
  );

  const otherVisitorKey = deriveIdempotencyUuidV5({
    ...baseRequest,
    operation: 'solista_deposit:visitor-beta-002',
  });
  check(
    'IDEM_05_VISITOR_ISOLATION',
    UUID_V5_RFC4122_REGEX.test(otherVisitorKey) && otherVisitorKey !== derivedKey,
    `alpha=${derivedKey.slice(0, 13)}... beta=${otherVisitorKey.slice(0, 13)}...`,
  );
}

function runEidasSuite(): void {
  const depositCents = Math.round(DEPOSITO_STRIPE_EUR * 100);
  const totalCents = 35_000; // 350,00 € suelo canónico Edwin Agudelo
  const split = allocateSovereignSplitCents(totalCents);
  const sealSecret = 'ear_os_eidas_seal_secret_test_2026_sha256';
  const rawEmail = 'pareja.confidencial@example.com';
  const rawIp = '198.51.100.77';

  const terms: EidasContractTerms = {
    contractId: 'EAR-SOLISTA-2026-12-19-001',
    vertical: 'bodas',
    providerSlug: 'edwin-agudelo',
    eventDateIso: '2026-12-19',
    totalCents,
    depositCents,
    currency: 'EUR',
    splitCents: {
      artistaCents: split.artistaCents,
      earOsCents: split.earOsCents,
      vimumeCents: split.vimumeCents,
    },
    acousticMaxSplDb: LIMITE_SPL_DB,
    termsVersion: 'EAR-OS-SSOT-v14.1',
    termsText:
      'Reserva vinculante Price-Lock 100,00 € (10000 céntimos) deducible al 100% sobre honorarios totales de 350,00 € con Split Soberano 80/10/10.',
  };

  const entry = createEidasAuditEntry({
    terms,
    signerIdentifier: rawEmail,
    clientIpOrUserAgent: rawIp,
    signatureLevel: 'AdES',
    sealSecret,
  });

  const serialized = JSON.stringify(entry);
  check(
    'EIDAS_01_SEAL_ISSUED_100EUR',
    depositCents === 10_000 &&
      entry.ssotCompliance.depositCanonicalEur === 100 &&
      entry.ssotCompliance.zeroFloatCentsVerified &&
      entry.ssotCompliance.splitSumsToTotal &&
      entry.termsSha256.length === 64 &&
      entry.evidenceChainHash.length === 64 &&
      entry.hmacSealSha256 !== null &&
      entry.hmacSealSha256.length === 64,
    `entryId=${entry.entryId} utc=${entry.timestampUtc} depositCents=${depositCents}`,
  );

  check(
    'EIDAS_02_ZERO_RAW_PII',
    !serialized.includes(rawEmail) && !serialized.includes(rawIp),
    `signerSha256=${entry.signerIdentitySha256.slice(0, 16)}...`,
  );

  const verified = verifyEidasAuditEntry(entry, terms, sealSecret);
  check(
    'EIDAS_03_VERIFY_VALID',
    verified.valid && verified.reasons.length === 0,
    `valid=${verified.valid} reasons=${verified.reasons.length}`,
  );

  const tamperedTerms: EidasContractTerms = {
    ...terms,
    depositCents: 9999,
  };
  const tamperedVerification = verifyEidasAuditEntry(entry, tamperedTerms, sealSecret);
  check(
    'EIDAS_04_TAMPER_DETECTED',
    !tamperedVerification.valid &&
      tamperedVerification.reasons.some((r) => r.includes('TERMS_SHA256_MISMATCH')),
    `valid=${tamperedVerification.valid} reasons=${tamperedVerification.reasons.join(' | ')}`,
  );

  let b2gRejected = false;
  try {
    const b2gExcessCents = 1_425_100; // 14.251,00 € > 14.250,00 € preventivo Art. 118 LCSP
    const b2gSplit = allocateSovereignSplitCents(b2gExcessCents);
    createEidasAuditEntry({
      terms: {
        ...terms,
        contractId: 'B2G-LCSP-OVER-CEILING',
        vertical: 'gobiernos',
        totalCents: b2gExcessCents,
        splitCents: {
          artistaCents: b2gSplit.artistaCents,
          earOsCents: b2gSplit.earOsCents,
          vimumeCents: b2gSplit.vimumeCents,
        },
      },
      signerIdentifier: rawEmail,
      clientIpOrUserAgent: rawIp,
    });
  } catch (err: unknown) {
    b2gRejected = err instanceof Error && err.message.includes('PRESUPUESTO_EXCEDE_MAXIMO_LEGAL');
  }
  check(
    'EIDAS_05_B2G_LCSP_CEILING_GUARD',
    b2gRejected,
    b2gRejected ? 'Rechazo fail-closed PRESUPUESTO_EXCEDE_MAXIMO_LEGAL verificado' : 'Fallo en guarda B2G',
  );
}

function runHamiltonSplitSuite(): void {
  check(
    'SPLIT_01_CORPUS_SIZE_100',
    HUNDRED_INTEGER_AMOUNTS_CENTS.length === 100,
    `count=${HUNDRED_INTEGER_AMOUNTS_CENTS.length}`,
  );

  let driftFailures = 0;
  let hamiltonBoundFailures = 0;

  for (const totalCents of HUNDRED_INTEGER_AMOUNTS_CENTS) {
    const split = allocateSovereignSplitCents(totalCents);
    const sum = split.artistaCents + split.earOsCents + split.vimumeCents;
    if (
      sum !== totalCents ||
      !Number.isInteger(split.artistaCents) ||
      !Number.isInteger(split.earOsCents) ||
      !Number.isInteger(split.vimumeCents) ||
      split.artistaCents < 0 ||
      split.earOsCents < 0 ||
      split.vimumeCents < 0
    ) {
      driftFailures += 1;
    }

    const artFloor = Math.floor((totalCents * 8000) / 10_000);
    const earFloor = Math.floor((totalCents * 1000) / 10_000);
    const vimFloor = Math.floor((totalCents * 1000) / 10_000);
    const boundsOk =
      (split.artistaCents === artFloor || split.artistaCents === artFloor + 1) &&
      (split.earOsCents === earFloor || split.earOsCents === earFloor + 1) &&
      (split.vimumeCents === vimFloor || split.vimumeCents === vimFloor + 1);
    if (!boundsOk) {
      hamiltonBoundFailures += 1;
    }
  }

  check(
    'SPLIT_02_ZERO_DRIFT_100_AMOUNTS',
    driftFailures === 0 && hamiltonBoundFailures === 0,
    `driftFailures=${driftFailures} hamiltonBoundFailures=${hamiltonBoundFailures} tested=${HUNDRED_INTEGER_AMOUNTS_CENTS.length}`,
  );

  // Caso canónico Hamilton: 7 céntimos -> exactos 5.6 / 0.7 / 0.7 -> resto mayor asigna +1 a earOs y vimume => 5 / 1 / 1
  const split7 = allocateSovereignSplitCents(7);
  check(
    'SPLIT_03_HAMILTON_LARGEST_REMAINDER_7CTS',
    split7.artistaCents === 5 && split7.earOsCents === 1 && split7.vimumeCents === 1,
    `7cts => artista=${split7.artistaCents} earOs=${split7.earOsCents} vimume=${split7.vimumeCents}`,
  );

  const breakdown350 = calculateSettlementBreakdown({ baseAmount: 350, applyIrpf: true, irpfRatePercent: 15 });
  check(
    'SPLIT_04_SETTLEMENT_350EUR_PARITY',
    breakdown350.artistGrossSplitEur === 280 &&
      breakdown350.earOsFeeEur === 35 &&
      breakdown350.vimumeDonationEur === 35 &&
      breakdown350.finalArtistNetPayoutEur === 238 &&
      breakdown350.splitCents.artistaCents === 28_000,
    `280/35/35 net=${breakdown350.finalArtistNetPayoutEur}€`,
  );

  let floatRejected = false;
  try {
    allocateSovereignSplitCents(100.5);
  } catch {
    floatRejected = true;
  }
  let negativeRejected = false;
  try {
    allocateSovereignSplitCents(-1);
  } catch {
    negativeRejected = true;
  }
  check(
    'SPLIT_05_FAIL_CLOSED_FLOAT_AND_NEGATIVE',
    floatRejected && negativeRejected,
    `floatRejected=${floatRejected} negativeRejected=${negativeRejected}`,
  );
}

function runStaticSutureAudit(): void {
  const idempotencyWiredFiles = [
    'src/app/actions/checkoutActions.ts',
    'src/app/actions/vipCheckoutActions.ts',
    'src/app/actions/mariachiCheckoutActions.ts',
    'src/app/actions/stripeBillingActions.ts',
    'src/app/api/reservar/solista/deposit/route.ts',
    'src/app/api/calendar/[kind]/[slug]/deposit/route.ts',
  ];
  const allOwnedProdFiles = [
    ...idempotencyWiredFiles,
    'src/app/api/stripe/webhook/route.ts',
    'src/lib/finance/splitSettlementEngine.ts',
  ];

  const anyViolations: string[] = [];
  for (const rel of allOwnedProdFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (/:\s*any\b|\bas\s+any\b/.test(content)) {
      anyViolations.push(rel);
    }
  }
  check(
    'SUTURE_01_ZERO_ANY_OWNED_FILES',
    anyViolations.length === 0,
    anyViolations.length === 0 ? `${allOwnedProdFiles.length}/8 archivos sin 'any'` : `any en: ${anyViolations.join(', ')}`,
  );

  const missingWiring: string[] = [];
  for (const rel of idempotencyWiredFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const hasLedger =
      content.includes('deriveIdempotencyUuidV5') &&
      content.includes('IdempotencyLedger') &&
      content.includes('InMemoryIdempotencyStore') &&
      content.includes('idempotencyKey: stripeIdempotencyKey');
    if (!hasLedger) {
      missingWiring.push(rel);
    }
  }
  check(
    'SUTURE_02_IDEMPOTENCY_WIRED_6_ENTRYPOINTS',
    missingWiring.length === 0,
    missingWiring.length === 0 ? '6/6 entrypoints conectados con UUID v5 -> Stripe' : `faltan: ${missingWiring.join(', ')}`,
  );

  const webhookContent = fs.readFileSync(path.join(ROOT, 'src/app/api/stripe/webhook/route.ts'), 'utf8');
  const webhookOk =
    webhookContent.includes('createEidasAuditEntry') &&
    webhookContent.includes('verifyEidasAuditEntry') &&
    webhookContent.includes('allocateSovereignSplitCents');
  check(
    'SUTURE_03_WEBHOOK_EIDAS_AND_HAMILTON',
    webhookOk,
    webhookOk ? 'webhook/route.ts conectado a eIDAS SHA-256 + Hamilton 80/10/10' : 'falta conexión eIDAS/Hamilton en webhook',
  );
}

async function main(): Promise<void> {
  await runIdempotencySuite();
  runEidasSuite();
  runHamiltonSplitSuite();
  runStaticSutureAudit();

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);

  console.log('\n=== VERIFY FINANCIAL REACTOR SUTURE (SUBAGENTE 7) ===');
  for (const item of results) {
    console.log(`  [${item.ok ? 'PASS' : 'FAIL'}] ${item.id} :: ${item.detail}`);
  }
  console.log(`\nRESUMEN: ${passed}/${results.length} verificaciones OK (${failed.length} fallos).`);

  process.exit(failed.length === 0 ? 0 : 1);
}

void main();
