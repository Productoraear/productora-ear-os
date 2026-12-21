/**
 * ════════════════════════════════════════════════════════════════════════════
 * SCRIPTS/VERIFY_PRESUPUESTO_BLOCK6.TS — VERIFICADOR INTEGRAL BLOQUE 6 (151-180)
 * ════════════════════════════════════════════════════════════════════════════
 * Modos:
 *   1. Offline determinista (por defecto):
 *      node ./node_modules/tsx/dist/cli.mjs scripts/verify_presupuesto_block6.ts
 *   2. Offline + Sondas HTTP en vivo:
 *      node ./node_modules/tsx/dist/cli.mjs scripts/verify_presupuesto_block6.ts --live=http://127.0.0.1:3007
 *
 * Verifica:
 *   - Los 5 invariantes del Bloque 6 (PDF/llamada bloqueados, fechas imposibles y 409,
 *     techo 1.000.000 €, B2G > 14.250 € + IVA, cupones y suelo 350 € Edwin).
 *   - Contratos Zod HTTP 200 y errores estructurados con enum PresupuestoErrorCodeSchema.
 *   - Céntimos enteros (Math.round), cero Math.min silencioso en límites/cupones.
 *   - Purga de jerga interna en /presupuesto y /api/dossier/pdf.
 *   - Compatibilidad retrospectiva BespokePricer, showTinderMatcher === false por defecto,
 *     y VerifactuN8nPayloadSchema estricto sin PII.
 * ════════════════════════════════════════════════════════════════════════════
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import {
  DEFAULT_VARENO_EDITORIAL_CONFIG,
  VarenoEditorialConfigSchema,
} from '@/lib/config/vareno-editorial-constants';
import { matchBlackBoxPack } from '@/lib/presupuesto/blackbox-matcher';
import {
  computeAcousticGuidance,
  computeOptionComparison,
  computeTravelAndLodging,
  evaluateB2gLcsp,
  findForbiddenJargon,
  resolvePaymentRouting,
  validateRealEventDate,
} from '@/lib/presupuesto/presupuesto-engine';
import { validarCuponAfiliado, type AfiliadoCupon } from '@/lib/pricing/solista-pricing';
import {
  B2G_MINOR_CONTRACT_CEILING_CENTS,
  CreateQuoteRequestSchema,
  CreateQuoteResponseSchema,
  EXPLORATION_SENTINEL_DATE,
  GetQuoteResponseSchema,
  LegacyBespokeLockSchema,
  MAX_QUOTE_TOTAL_CENTS,
  MatchProvidersResponseSchema,
  MultiLockRequestSchema,
  MultiLockResponseSchema,
  PresupuestoApiErrorSchema,
  PresupuestoErrorCodeSchema,
  QuoteActionRequestSchema,
  QuoteActionResponseSchema,
  SOLISTA_FLOOR_CENTS,
  VERIFACTU_MIN_TOTAL_CENTS,
  ValidateCouponResponseSchema,
  VarenoConfigEnvelopeSchema,
  VerifactuN8nPayloadSchema,
} from '@/lib/schemas/presupuesto-contract';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

interface CheckRecord {
  readonly id: string;
  readonly ok: boolean;
  readonly detail: string;
}

const checks: CheckRecord[] = [];

function record(id: string, ok: boolean, detail: string): void {
  checks.push({ id, ok: Boolean(ok), detail });
}

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function stripScriptsAndStyles(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isUuid(val: unknown): boolean {
  return (
    typeof val === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val)
  );
}

function containsPii(serialized: string): boolean {
  const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(serialized);
  const hasPersonalPhone = /(?<!\d)(?:(?:\+34|0034)\s*)?[67]\d{2}[\s-]?\d{3}[\s-]?\d{3}(?!\d)/.test(
    serialized.replace(/\+?34\s*693\s*693\s*048/g, '')
  );
  return hasEmail || hasPersonalPhone;
}

async function runOfflineSuite(): Promise<void> {
  /* ── 1. Enum estricto de errorCode y Zod schemas ────────────────────────── */
  const expectedCodes = [
    'INVALID_EVENT_DATE',
    'INVALID_COUPON',
    'FLOOR_VIOLATION',
    'OUT_OF_BOUNDS_QUOTE',
    'PAYMENT_REQUIRED',
    'SLOT_CONFLICT',
    'SERVICE_UNAVAILABLE',
    'INVALID_PAYLOAD',
    'INVALID_PRESUPUESTO_INPUT',
  ] as const;
  const codesMatch =
    PresupuestoErrorCodeSchema.options.length === expectedCodes.length &&
    expectedCodes.every((code) => PresupuestoErrorCodeSchema.options.includes(code));
  record(
    'OFFLINE_ERROR_CODE_ENUM',
    codesMatch,
    `Enum exacto de 9 códigos: ${PresupuestoErrorCodeSchema.options.join(', ')}`
  );

  const errParse = PresupuestoApiErrorSchema.safeParse({
    ok: false,
    errorCode: 'PAYMENT_REQUIRED',
    error: 'Pago requerido',
    traceId: crypto.randomUUID(),
    alternatives: ['2027-06-20', 'Toledo'],
  });
  record(
    'OFFLINE_API_ERROR_SCHEMA',
    errParse.success,
    'PresupuestoApiErrorSchema valida errores estructurados con traceId UUID.'
  );

  /* ── 2. Invariante 1: PDF y llamada bloqueados hasta pago + aprobación ──── */
  const pdfRouteSrc = readRepoFile('src/app/api/dossier/pdf/route.ts');
  const quotesRouteSrc = readRepoFile('src/app/api/quotes/lock/route.ts');
  const pdfFailClosed =
    pdfRouteSrc.includes("if (!token && !sessionId && !(sigId && signedParam))") &&
    pdfRouteSrc.includes("'PAYMENT_REQUIRED'") &&
    pdfRouteSrc.includes("proposal.status !== 'pagado_aprobado'");
  const callFailClosed =
    quotesRouteSrc.includes("data.action === 'REQUEST_PRODUCER_CALL'") &&
    quotesRouteSrc.includes("proposal.status !== 'pagado_aprobado'") &&
    quotesRouteSrc.includes("'PAYMENT_REQUIRED'");

  const getQuoteSchemaCheck = GetQuoteResponseSchema.safeParse({
    ok: true,
    quoteToken: 'earq_1234567890abcdef',
    status: 'reservado_2h',
    reservationExpiresAt: new Date(Date.now() + 7200_000).toISOString(),
    input: {
      occasion: 'boda',
      roleContext: 'boda',
      optionMode: 'pack_llave_en_mano',
      exploring: false,
      eventDate: '2027-06-19',
      endHour: 22,
      province: 'Madrid',
      pax: 120,
      distanceKm: 45,
      clientProvidesLodging: false,
    },
    pricing: {
      baseCents: 1000000,
      travelCents: 0,
      lodgingCents: 0,
      discountCents: 0,
      vatCents: 210000,
      totalCents: 1210000,
      depositCents: 10000,
      packSavingsCents: 80000,
    },
    items: [
      {
        id: 'finca-1',
        label: 'Finca Madrid',
        category: 'finca',
        totalCents: 1000000,
        isEdwinAgudelo: false,
      },
    ],
    b2g: {
      isB2g: false,
      minorContractEligible: false,
      ceilingCents: B2G_MINOR_CONTRACT_CEILING_CENTS,
      notice: null,
    },
    paymentApproved: false,
    pdfUnlocked: false,
    callUnlocked: false,
    traceId: crypto.randomUUID(),
  });
  record(
    'OFFLINE_INV1_PDF_AND_CALL_GATED',
    pdfFailClosed && callFailClosed && getQuoteSchemaCheck.success,
    'PDF y solicitud de llamada fail-closed con PAYMENT_REQUIRED hasta status pagado_aprobado.'
  );

  /* ── 3. Invariante 2: Fechas imposibles / pasadas y exploración ────────── */
  const refToday = new Date(Date.UTC(2026, 11, 16));
  const feb31 = validateRealEventDate('2026-02-31', false, refToday);
  const apr31 = validateRealEventDate('2026-04-31', false, refToday);
  const nonLeap = validateRealEventDate('2026-02-29', false, refToday);
  const pastDate = validateRealEventDate('2025-01-10', false, refToday);
  const leapValid = validateRealEventDate('2028-02-29', false, refToday);
  const exploringEmpty = validateRealEventDate('', true, refToday);
  record(
    'OFFLINE_INV2_DATE_VALIDATION',
    !feb31.ok &&
      feb31.errorCode === 'INVALID_EVENT_DATE' &&
      !apr31.ok &&
      apr31.errorCode === 'INVALID_EVENT_DATE' &&
      !nonLeap.ok &&
      !pastDate.ok &&
      leapValid.ok &&
      exploringEmpty.ok &&
      exploringEmpty.isoDate === EXPLORATION_SENTINEL_DATE,
    'Rechaza 2026-02-31, 2026-04-31, 2026-02-29 y pasadas con INVALID_EVENT_DATE; acepta bisiesto 2028-02-29 y centinela de exploración.'
  );

  /* ── 4. Invariante 3: Límite 1.000.000,00 € y verificación 2 pasos n8n ──── */
  const overMaxDefault = resolvePaymentRouting({
    roleContext: 'gran_produccion',
    exploring: false,
    baseCents: 90_000_000,
    totalCents: MAX_QUOTE_TOTAL_CENTS + 100,
    hasEdwinAgudelo: false,
    depositCents: 10_000,
  });
  const overMax2Step = resolvePaymentRouting({
    roleContext: 'b2g',
    exploring: false,
    baseCents: 90_000_000,
    totalCents: MAX_QUOTE_TOTAL_CENTS + 100,
    hasEdwinAgudelo: false,
    depositCents: 10_000,
    institutionalVerificationRequested: true,
    institutionalEntityName: 'Ayuntamiento de Prueba',
    institutionalTaxId: 'P2800001A',
  });
  record(
    'OFFLINE_INV3_MAX_QUOTE_BOUNDARY',
    !overMaxDefault.ok &&
      overMaxDefault.errorCode === 'OUT_OF_BOUNDS_QUOTE' &&
      overMax2Step.ok &&
      overMax2Step.routing.channel === 'institutional_n8n_2step',
    'Superar 1.000.000,00 € devuelve OUT_OF_BOUNDS_QUOTE por defecto y canal institutional_n8n_2step con verificación.'
  );

  /* ── 5. Invariante 4: B2G Art. 118 LCSP (> 14.250,00 € + IVA) ──────────── */
  const b2gMinor = evaluateB2gLcsp('b2g', B2G_MINOR_CONTRACT_CEILING_CENTS);
  const b2gExceeded = evaluateB2gLcsp('b2g', B2G_MINOR_CONTRACT_CEILING_CENTS + 100);
  const b2gRouting = resolvePaymentRouting({
    roleContext: 'b2g',
    exploring: false,
    baseCents: B2G_MINOR_CONTRACT_CEILING_CENTS + 100,
    totalCents: Math.round((B2G_MINOR_CONTRACT_CEILING_CENTS + 100) * 1.21),
    hasEdwinAgudelo: false,
    depositCents: 10_000,
  });
  record(
    'OFFLINE_INV4_B2G_LCSP_CEILING',
    b2gMinor.minorContractEligible === true &&
      b2gExceeded.minorContractEligible === false &&
      (b2gExceeded.notice ?? '').includes('Licitación abierta / Procedimiento ordinario') &&
      b2gRouting.ok &&
      b2gRouting.routing.channel === 'b2g_open_tender',
    'B2G <= 14.250 € elegible contrato menor; > 14.250 € (+ IVA) marca Licitación abierta / Procedimiento ordinario.'
  );

  /* ── 6. Invariante 5: Cupones, suelo 350,00 € Edwin y cero Math.min ────── */
  const mockAffiliates: readonly AfiliadoCupon[] = [
    { affiliateCode: 'EAR-EZKERTZA-2026', companyName: 'Ezkertza', status: 'ACTIVE_HOMOLOGATED' },
    { affiliateCode: 'EAR-INACTIVO-2026', companyName: 'Inactivo', status: 'INACTIVE' },
  ];
  const validCoupon = validarCuponAfiliado('ear-ezkertza-2026', mockAffiliates);
  const invalidCoupon = validarCuponAfiliado('MAL-FORMATO', mockAffiliates);
  const inactiveCoupon = validarCuponAfiliado('EAR-INACTIVO-2026', mockAffiliates);

  const edwinBelowFloor = computeOptionComparison({
    items: [
      {
        id: 'edwin',
        label: 'Edwin Agudelo',
        category: 'musica',
        providerSlug: 'edwin-agudelo',
        totalCents: 30_000,
        isEdwinAgudelo: true,
      },
    ],
    optionMode: 'seleccion_a_medida',
    distanceKm: 0,
    endHour: 22,
    clientProvidesLodging: false,
  });
  const edwinCouponBreach = computeOptionComparison({
    items: [
      {
        id: 'edwin',
        label: 'Edwin Agudelo',
        category: 'musica',
        providerSlug: 'edwin-agudelo',
        totalCents: 40_000,
        isEdwinAgudelo: true,
      },
    ],
    optionMode: 'seleccion_a_medida',
    distanceKm: 0,
    endHour: 22,
    clientProvidesLodging: false,
    discountCents: 20_000,
  });
  const edwinExactFloor = computeOptionComparison({
    items: [
      {
        id: 'edwin',
        label: 'Edwin Agudelo',
        category: 'musica',
        providerSlug: 'edwin-agudelo',
        totalCents: 55_000,
        isEdwinAgudelo: true,
      },
    ],
    optionMode: 'seleccion_a_medida',
    distanceKm: 0,
    endHour: 22,
    clientProvidesLodging: false,
    discountCents: 20_000,
  });

  const nonEdwinCouponNegativeAfterPack = computeOptionComparison({
    items: [
      {
        id: 'sonido-1',
        label: 'Sonido compacto',
        category: 'sonido',
        totalCents: 20_000,
        isEdwinAgudelo: false,
      },
    ],
    optionMode: 'pack_llave_en_mano',
    distanceKm: 0,
    endHour: 22,
    clientProvidesLodging: false,
    discountCents: 20_000,
  });

  const validateCouponSrc = readRepoFile('src/app/api/quote/validate-coupon/route.ts');
  const engineSrc = readRepoFile('src/lib/presupuesto/presupuesto-engine.ts');
  const multiLockSrc = readRepoFile('src/app/api/reservar/multi-lock/route.ts');
  const hasNoSilentMathMin =
    !validateCouponSrc.includes('Math.min') &&
    !engineSrc.includes('Math.min') &&
    !quotesRouteSrc.includes('Math.min') &&
    !multiLockSrc.includes('Math.min');

  record(
    'OFFLINE_INV5_COUPONS_AND_EDWIN_FLOOR',
    validCoupon.valido &&
      validCoupon.descuentoEur === 200 &&
      !invalidCoupon.valido &&
      !inactiveCoupon.valido &&
      !edwinBelowFloor.ok &&
      edwinBelowFloor.errorCode === 'FLOOR_VIOLATION' &&
      !edwinCouponBreach.ok &&
      edwinCouponBreach.errorCode === 'FLOOR_VIOLATION' &&
      edwinExactFloor.ok &&
      edwinExactFloor.pricing.baseCents === SOLISTA_FLOOR_CENTS &&
      edwinExactFloor.pricing.depositCents === Math.round(SOLISTA_FLOOR_CENTS * 0.5) &&
      !nonEdwinCouponNegativeAfterPack.ok &&
      nonEdwinCouponNegativeAfterPack.errorCode === 'INVALID_COUPON' &&
      hasNoSilentMathMin,
    'Cupones válidos/inválidos verificados; Edwin < 350,00 € lanza FLOOR_VIOLATION; no-Edwin con pack+cupón < 0 lanza INVALID_COUPON; cero Math.min.'
  );

  /* ── 6b. Reparaciones M1/M2: replay cross-quote, persistencia >2h, multi-lock IVA, paridad Bizum */
  const crossQuoteReplayGuarded =
    quotesRouteSrc.includes('otherClaimants') &&
    quotesRouteSrc.includes('claimedByAnotherProposal') &&
    quotesRouteSrc.includes('alreadyLinkedElsewhere');
  const committedLockPersistsPast2h =
    quotesRouteSrc.includes('CONFIRMED_LOCK_HORIZON') &&
    quotesRouteSrc.includes("state: 'COMMITTED'") &&
    quotesRouteSrc.includes("status: 'pagado_aprobado'");
  const multiLockPostVatCap =
    multiLockSrc.includes('const vatCents = Math.round(baseCents * VAT_RATE)') &&
    multiLockSrc.includes('const totalCents = baseCents + vatCents') &&
    multiLockSrc.includes('if (totalCents > MAX_QUOTE_TOTAL_CENTS)');
  const transferBizumParity =
    quotesRouteSrc.includes('const routingTotalCents =') &&
    quotesRouteSrc.includes('comparison.pricing.totalCents');

  record(
    'OFFLINE_REPAIRED_SECURITY_AND_PARITY_GUARDS',
    crossQuoteReplayGuarded &&
      committedLockPersistsPast2h &&
      multiLockPostVatCap &&
      transferBizumParity,
    'Guardas verificados: rechazo cross-quote replay, lock persistente post-confirmación, techo 1M€ post-IVA en multi-lock y paridad POST/PATCH Transferencia/Bizum.'
  );

  /* ── 7. Céntimos enteros, Option A vs B, desplazamiento y acústica ─────── */
  const twoItemsComparison = computeOptionComparison({
    items: [
      { id: 'finca', label: 'Finca', category: 'finca', totalCents: 350_000, isEdwinAgudelo: false },
      { id: 'catering', label: 'Catering', category: 'catering', totalCents: 650_000, isEdwinAgudelo: false },
    ],
    optionMode: 'pack_llave_en_mano',
    distanceKm: 220,
    endHour: 22,
    clientProvidesLodging: false,
  });
  const travelLateNight = computeTravelAndLodging(50, 1, false);
  const travelClientHosted = computeTravelAndLodging(250, 3, true);
  const acoustic = computeAcousticGuidance(120, false);

  const allIntegers =
    twoItemsComparison.ok &&
    Object.values(twoItemsComparison.pricing).every((v) => Number.isInteger(v)) &&
    twoItemsComparison.optionA.totalCents < twoItemsComparison.optionB.totalCents &&
    twoItemsComparison.packSavingsCents > 0;

  record(
    'OFFLINE_CENTS_OPTION_AB_LOGISTICS',
    Boolean(allIntegers) &&
      twoItemsComparison.ok &&
      twoItemsComparison.travelAndLodging.travelLabel ===
        'Desplazamiento según distancia real desde la base del proveedor' &&
      twoItemsComparison.travelAndLodging.lodgingRequired &&
      twoItemsComparison.travelAndLodging.lodgingCents === 8000 &&
      travelLateNight.lodgingRequired &&
      travelLateNight.lodgingCents === 8000 &&
      travelClientHosted.lodgingRequired &&
      travelClientHosted.lodgingCents === 0 &&
      acoustic.recommendedWatts === 1440 &&
      findForbiddenJargon(`${acoustic.headline} ${acoustic.description}`).length === 0,
    'Céntimos enteros exactos, Opción A < Opción B con ahorro positivo, dietas/alojamiento (>01:00 o >200km) y acústica sin W/pax.'
  );

  /* ── 8. Cero jerga prohibida en UI /presupuesto, BlackBox y PDF ────────── */
  const uiFiles = [
    'src/app/(public)/presupuesto/page.tsx',
    'src/features/presupuesto/ui/PresupuestoExperienceShell.tsx',
    'src/features/presupuesto/ui/BlackBoxConciergePanel.tsx',
    'src/components/presupuesto/DynamicRoleBreakdownPanel.tsx',
  ] as const;
  const jargonHits: string[] = [];
  for (const rel of uiFiles) {
    const src = readRepoFile(rel)
      .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/\.split\s*\(/g, '.(')
      .replace(/ear-os-ssot/g, '');
    const hits = findForbiddenJargon(src);
    if (hits.length > 0) {
      jargonHits.push(`${rel}: ${hits.join(', ')}`);
    }
  }
  const pdfPurgesJargon =
    pdfRouteSrc.includes('purgeInternalJargon') &&
    pdfRouteSrc.includes('s-class') &&
    pdfRouteSrc.includes('caja\\s+negra');
  const pageSrc = readRepoFile('src/app/(public)/presupuesto/page.tsx');
  const legacyCalculatorsUnmounted =
    !pageSrc.includes('MultiPricer') && !pageSrc.includes('CommercialEventCalculator');
  const blackBoxSample = matchBlackBoxPack({
    occasion: 'boda',
    date: '2027-06-19',
    provinceOrLocation: 'Madrid',
    pax: 120,
    targetBudgetEur: 12000,
  });
  const blackBoxJargon = findForbiddenJargon(JSON.stringify(blackBoxSample));
  record(
    'OFFLINE_NO_FORBIDDEN_JARGON',
    jargonHits.length === 0 &&
      legacyCalculatorsUnmounted &&
      pdfPurgesJargon &&
      blackBoxJargon.length === 0,
    jargonHits.length === 0 && blackBoxJargon.length === 0
      ? 'Cero jerga prohibida en copy UI /presupuesto, BlackBoxPack y PDF fail-closed.'
      : `Jerga detectada: ${[...jargonHits, ...blackBoxJargon].join(' | ')}`
  );

  /* ── 9. BespokePricer legacy + showTinderMatcher false + VeriFactu PII ── */
  const bespokeLegacy = LegacyBespokeLockSchema.safeParse({
    amount: 1450,
    eventDate: '2027-08-14',
    riderConfig: 'Bose F1 Model 812 + Subwoofers FBT + XR18 Digital',
    location: 'Madrid / Toledo',
  });
  const defaultVareno = VarenoEditorialConfigSchema.parse({});
  const verifactuOk = VerifactuN8nPayloadSchema.safeParse({
    event: 'quote.verifactu_registered',
    idempotencyKey: 'ear-quote-verify-0001',
    traceId: crypto.randomUUID(),
    quoteToken: 'earq_abc12345',
    roleContext: 'boda',
    occasion: 'boda',
    province: 'Madrid',
    eventDate: '2027-06-19',
    baseCents: 100000,
    vatCents: 21000,
    totalCents: 121000,
    depositCents: 10000,
    verifactuEligible: true,
    centralitaControl: '+34 693 693 048',
  });
  const verifactuWithPiiRejected = VerifactuN8nPayloadSchema.safeParse({
    event: 'quote.verifactu_registered',
    idempotencyKey: 'ear-quote-verify-0002',
    traceId: crypto.randomUUID(),
    quoteToken: 'earq_abc12346',
    roleContext: 'boda',
    occasion: 'boda',
    province: 'Madrid',
    eventDate: '2027-06-19',
    baseCents: 100000,
    vatCents: 21000,
    totalCents: 121000,
    depositCents: 10000,
    verifactuEligible: true,
    centralitaControl: '+34 693 693 048',
    email: 'cliente@example.com',
  });
  const verifactuBelow5Eur = VerifactuN8nPayloadSchema.safeParse({
    event: 'quote.verifactu_registered',
    idempotencyKey: 'ear-quote-verify-0003',
    traceId: crypto.randomUUID(),
    quoteToken: 'earq_abc12347',
    roleContext: 'particular',
    occasion: 'fiesta_privada',
    province: 'Madrid',
    eventDate: '2027-06-19',
    baseCents: 400,
    vatCents: 84,
    totalCents: VERIFACTU_MIN_TOTAL_CENTS,
    depositCents: 100,
    verifactuEligible: true,
    centralitaControl: '+34 693 693 048',
  });

  /* Validate other Zod contracts cleanly */
  const createReqOk = CreateQuoteRequestSchema.safeParse({
    idempotencyKey: 'ear-quote-test-12345',
    occasion: 'boda',
    roleContext: 'boda',
    optionMode: 'pack_llave_en_mano',
    exploring: false,
    eventDate: '2027-06-19',
    province: 'Madrid',
    pax: 120,
    totalBudgetCents: 1200000,
    items: [{ id: 'finca', label: 'Finca Madrid', category: 'finca', totalCents: 1200000 }],
  });
  const multiReqOk = MultiLockRequestSchema.safeParse({
    idempotencyKey: 'ear-multi-test-12345',
    eventDate: '2027-06-19',
    eventProvince: 'Madrid',
    pax: 120,
    roleContext: 'boda',
    items: [
      {
        providerSlug: 'finca-test',
        providerName: 'Finca Test',
        category: 'finca',
        province: 'Madrid',
        totalServiceCents: 300000,
      },
    ],
  });
  const actionReqOk = QuoteActionRequestSchema.safeParse({
    action: 'REQUEST_PRODUCER_CALL',
    quoteToken: 'earq_123456',
  });
  const actionResOk = QuoteActionResponseSchema.safeParse({
    ok: true,
    action: 'REQUEST_PRODUCER_CALL',
    quoteToken: 'earq_123456',
    status: 'pagado_aprobado',
    paymentApproved: true,
    pdfUnlocked: true,
    callUnlocked: true,
    message: 'Llamada registrada',
    traceId: crypto.randomUUID(),
  });
  const multiResOk = MultiLockResponseSchema.safeParse({
    ok: true,
    idempotentReplay: false,
    traceId: crypto.randomUUID(),
    sagaId: 'saga_1',
    state: 'PREPARED',
    twoStage: {
      totalServiceCents: 300000,
      totalRetentionHoldCents: 10000,
      totalStage2ConditionalCents: 290000,
      breakdowns: [
        {
          providerSlug: 'finca-test',
          providerName: 'Finca Test',
          category: 'finca',
          totalServiceCents: 300000,
          retentionHoldCents: 10000,
          stage2ConditionalCents: 290000,
          distanceKm: 0,
          captureMode: 'manual_hold',
        },
      ],
    },
    slaWindow: {
      createdAtIso: new Date().toISOString(),
      deadlineIso: new Date(Date.now() + 7200_000).toISOString(),
      timezone: 'Europe/Madrid',
      operationalMinutes: 120,
      operatingHoursLabel: '10:00 - 20:00',
      status: 'PENDING_ACCEPTANCE',
      escalationCandidateSlug: null,
    },
  });
  const couponResOk = ValidateCouponResponseSchema.safeParse({
    ok: true,
    valido: true,
    code: 'EAR-EZKERTZA-2026',
    afiliado: 'Ezkertza',
    discountCents: 20000,
    standardBaseCents: 55000,
    floorCents: 35000,
    traceId: crypto.randomUUID(),
  });
  const varenoEnvOk = VarenoConfigEnvelopeSchema.safeParse({
    ok: true,
    data: defaultVareno,
    config: defaultVareno,
    traceId: crypto.randomUUID(),
  });

  record(
    'OFFLINE_LEGACY_TINDER_AND_VERIFACTU',
    bespokeLegacy.success &&
      DEFAULT_VARENO_EDITORIAL_CONFIG.showTinderMatcher === false &&
      defaultVareno.showTinderMatcher === false &&
      verifactuOk.success &&
      !verifactuWithPiiRejected.success &&
      !verifactuBelow5Eur.success &&
      createReqOk.success &&
      multiReqOk.success &&
      actionReqOk.success &&
      actionResOk.success &&
      multiResOk.success &&
      couponResOk.success &&
      varenoEnvOk.success,
    'BespokePricer legacy OK, showTinderMatcher=false por defecto, Verifactu strict PII-free (>500 cts) y todos los schemas Zod OK.'
  );
}

async function fetchJsonWithTimeout(
  url: string,
  init?: RequestInit
): Promise<{ status: number; text: string; json: unknown }> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, text, json };
}

async function runLiveSuite(baseUrl: string): Promise<void> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const runNonce = crypto.randomUUID().slice(0, 8);
  const createdIdempotencyKeys: string[] = [];
  const createdQuoteTokens: string[] = [];
  const createdLedgerIds: string[] = [];

  try {
    /* ── L1: GET /presupuesto -> 200, VARENO 01..05, Opción A/B, 0 jerga ─── */
    const pageRes = await fetch(`${cleanBase}/presupuesto`, {
      signal: AbortSignal.timeout(15000),
    });
    const pageHtml = await pageRes.text();
    const visibleText = stripScriptsAndStyles(pageHtml);
    const hasSteps01to05 =
      visibleText.includes('01 ·') &&
      visibleText.includes('02 ·') &&
      visibleText.includes('03 ·') &&
      visibleText.includes('04 ·') &&
      visibleText.includes('05 ·');
    const hasOptionAB =
      visibleText.includes('Opción A') && visibleText.includes('Opción B');
    const pageJargon = findForbiddenJargon(visibleText);
    record(
      'LIVE_GET_PRESUPUESTO_200',
      pageRes.status === 200 && hasSteps01to05 && hasOptionAB && pageJargon.length === 0,
      `HTTP ${pageRes.status} · pasos 01..05=${String(hasSteps01to05)} · Opción A/B=${String(hasOptionAB)} · jerga=${pageJargon.length === 0 ? '0' : pageJargon.join(',')}`
    );

    /* ── L2: GET /api/proveedores/match -> 200 + Zod ─────────────────────── */
    const matchRes = await fetchJsonWithTimeout(
      `${cleanBase}/api/proveedores/match?provincia=Madrid&pax=100`
    );
    const matchParsed = MatchProvidersResponseSchema.safeParse(matchRes.json);
    record(
      'LIVE_GET_PROVEEDORES_MATCH_200',
      matchRes.status === 200 &&
        matchParsed.success &&
        !containsPii(matchRes.text),
      `HTTP ${matchRes.status} · Zod=${String(matchParsed.success)} · total=${matchParsed.success ? matchParsed.data.total : 'N/A'}`
    );

    /* ── L3: GET /api/dossier/pdf fail-closed (401/403 PAYMENT_REQUIRED) ──── */
    const pdfTargets = [
      `${cleanBase}/api/dossier/pdf?token=sin-pago`,
      `${cleanBase}/api/dossier/pdf?location=Madrid&total=1450`,
      `${cleanBase}/api/dossier/pdf`,
    ];
    const pdfStatuses: string[] = [];
    let pdfAllBlocked = true;
    for (const target of pdfTargets) {
      const r = await fetchJsonWithTimeout(target);
      const err = PresupuestoApiErrorSchema.safeParse(r.json);
      const ok =
        (r.status === 401 || r.status === 403) &&
        err.success &&
        err.data.errorCode === 'PAYMENT_REQUIRED';
      if (!ok) pdfAllBlocked = false;
      pdfStatuses.push(`${new URL(target).search || '(bare)'}=>${r.status}:${err.success ? err.data.errorCode : 'INVALID'}`);
    }
    record(
      'LIVE_DOSSIER_PDF_PAYMENT_REQUIRED',
      pdfAllBlocked,
      pdfStatuses.join(' | ')
    );

    /* ── L4: PATCH /api/quotes/lock REQUEST_PRODUCER_CALL sin pago -> 401/403 */
    const callNoToken = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'REQUEST_PRODUCER_CALL' }),
    });
    const callNoTokenErr = PresupuestoApiErrorSchema.safeParse(callNoToken.json);
    record(
      'LIVE_PATCH_PRODUCER_CALL_BLOCKED',
      (callNoToken.status === 401 || callNoToken.status === 403) &&
        callNoTokenErr.success &&
        callNoTokenErr.data.errorCode === 'PAYMENT_REQUIRED',
      `HTTP ${callNoToken.status} · errorCode=${callNoTokenErr.success ? callNoTokenErr.data.errorCode : 'INVALID'}`
    );

    /* ── L5: POST /api/quotes/lock fechas imposibles (legacy & Bloque 6) ──── */
    const badDates = ['2026-02-31', '2026-04-31'] as const;
    let datesAll400 = true;
    const dateDetails: string[] = [];
    for (const badDate of badDates) {
      const legacyRes = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: 550,
          eventDate: badDate,
          location: 'Madrid',
        }),
      });
      const legacyErr = PresupuestoApiErrorSchema.safeParse(legacyRes.json);
      const legacyOk =
        legacyRes.status === 400 &&
        legacyErr.success &&
        legacyErr.data.errorCode === 'INVALID_EVENT_DATE';

      const b6Res = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: `probe-date-${runNonce}-${badDate}`,
          occasion: 'boda',
          roleContext: 'boda',
          optionMode: 'pack_llave_en_mano',
          exploring: false,
          eventDate: badDate,
          province: 'Madrid',
          pax: 100,
          totalBudgetCents: 1200000,
          items: [
            {
              id: 'finca-1',
              label: 'Finca Madrid',
              category: 'finca',
              totalCents: 1200000,
            },
          ],
        }),
      });
      const b6Err = PresupuestoApiErrorSchema.safeParse(b6Res.json);
      const b6Ok =
        b6Res.status === 400 &&
        b6Err.success &&
        b6Err.data.errorCode === 'INVALID_EVENT_DATE';

      if (!legacyOk || !b6Ok) datesAll400 = false;
      dateDetails.push(
        `${badDate}[legacy=${legacyRes.status}:${legacyErr.success ? legacyErr.data.errorCode : 'ERR'},b6=${b6Res.status}:${b6Err.success ? b6Err.data.errorCode : 'ERR'}]`
      );
    }
    record('LIVE_INVALID_EVENT_DATE_400', datesAll400, dateDetails.join(' | '));

    /* ── L6: POST /api/quotes/lock doble reserva simultánea -> 200 + 409 ─── */
    const testSlug = `probe-venue-${runNonce}`;
    const testSlotDate = '2031-08-17';
    const key1 = `probe-slot-a-${runNonce}`;
    const key2 = `probe-slot-b-${runNonce}`;
    createdIdempotencyKeys.push(key1, key2);

    const makeSlotPayload = (key: string) =>
      JSON.stringify({
        idempotencyKey: key,
        occasion: 'boda',
        roleContext: 'boda',
        optionMode: 'pack_llave_en_mano',
        exploring: false,
        eventDate: testSlotDate,
        province: 'Madrid',
        pax: 110,
        totalBudgetCents: 450000,
        items: [
          {
            id: 'finca-slot',
            label: 'Finca Probe Slot',
            category: 'finca',
            providerSlug: testSlug,
            providerName: 'Finca Probe Slot',
            totalCents: 450000,
          },
        ],
      });

    const [slotA, slotB] = await Promise.all([
      fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: makeSlotPayload(key1),
      }),
      fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: makeSlotPayload(key2),
      }),
    ]);

    const pair = [slotA, slotB];
    const winner = pair.find((r) => r.status === 200);
    const loser = pair.find((r) => r.status === 409);
    const winnerParsed = winner ? CreateQuoteResponseSchema.safeParse(winner.json) : null;
    const loserParsed = loser ? PresupuestoApiErrorSchema.safeParse(loser.json) : null;
    if (winnerParsed?.success) {
      createdQuoteTokens.push(winnerParsed.data.quoteToken);
    }

    let callBlockedOnCreatedToken = false;
    if (winnerParsed?.success) {
      const unapprovedCallRes = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REQUEST_PRODUCER_CALL',
          quoteToken: winnerParsed.data.quoteToken,
        }),
      });
      const unapprovedCallErr = PresupuestoApiErrorSchema.safeParse(unapprovedCallRes.json);
      callBlockedOnCreatedToken =
        unapprovedCallRes.status === 403 &&
        unapprovedCallErr.success &&
        unapprovedCallErr.data.errorCode === 'PAYMENT_REQUIRED';
    }

    record(
      'LIVE_DOUBLE_BOOKING_409_SLOT_CONFLICT',
      Boolean(
        winnerParsed?.success &&
          loserParsed?.success &&
          loserParsed.data.errorCode === 'SLOT_CONFLICT' &&
          callBlockedOnCreatedToken
      ),
      `statuses=[${slotA.status},${slotB.status}] · loserError=${loserParsed?.success ? loserParsed.data.errorCode : 'NONE'} · unapprovedCall403=${String(callBlockedOnCreatedToken)}`
    );

    /* ── L7: POST /api/quotes/lock > 1.000.000,00 € -> 400 OUT_OF_BOUNDS ──── */
    const maxRes = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: `probe-max-${runNonce}`,
        occasion: 'gran_produccion',
        roleContext: 'gran_produccion',
        optionMode: 'seleccion_a_medida',
        exploring: false,
        eventDate: '2031-09-20',
        province: 'Madrid',
        pax: 2000,
        totalBudgetCents: 100000100,
        items: [
          {
            id: 'prod-max',
            label: 'Gran Producción',
            category: 'servicios',
            totalCents: 100000100,
          },
        ],
      }),
    });
    const maxErr = PresupuestoApiErrorSchema.safeParse(maxRes.json);
    record(
      'LIVE_OUT_OF_BOUNDS_QUOTE_400',
      maxRes.status === 400 && maxErr.success && maxErr.data.errorCode === 'OUT_OF_BOUNDS_QUOTE',
      `HTTP ${maxRes.status} · errorCode=${maxErr.success ? maxErr.data.errorCode : 'INVALID'}`
    );

    /* ── L8: POST /api/quotes/lock B2G > 14.250,00 € -> 200 open tender ───── */
    const b2gKey = `probe-b2g-${runNonce}`;
    createdIdempotencyKeys.push(b2gKey);
    const b2gRes = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: b2gKey,
        occasion: 'ayuntamiento_b2g',
        roleContext: 'b2g',
        optionMode: 'seleccion_a_medida',
        exploring: true,
        eventDate: '2031-10-12',
        province: 'Toledo',
        pax: 400,
        totalBudgetCents: 1600000,
        b2g: {
          dir3Code: 'L01451688',
          organoGestor: 'Concejalía de Cultura',
          faceEnabled: true,
        },
        items: [
          {
            id: 'b2g-1',
            label: 'Festival Municipal',
            category: 'musica',
            totalCents: 1600000,
          },
        ],
      }),
    });
    const b2gParsed = CreateQuoteResponseSchema.safeParse(b2gRes.json);
    if (b2gParsed.success) {
      createdQuoteTokens.push(b2gParsed.data.quoteToken);
    }
    record(
      'LIVE_B2G_OPEN_TENDER_200',
      b2gRes.status === 200 &&
        b2gParsed.success &&
        b2gParsed.data.b2g.isB2g &&
        b2gParsed.data.b2g.minorContractEligible === false &&
        (b2gParsed.data.b2g.notice ?? '').includes('Licitación abierta / Procedimiento ordinario') &&
        b2gParsed.data.paymentRouting.channel === 'b2g_open_tender',
      `HTTP ${b2gRes.status} · channel=${b2gParsed.success ? b2gParsed.data.paymentRouting.channel : 'ERR'} · minor=${b2gParsed.success ? String(b2gParsed.data.b2g.minorContractEligible) : 'ERR'}`
    );

    /* ── L9: Cupones inválidos/apilados y FLOOR_VIOLATION Edwin ───────────── */
    const badCouponRes = await fetchJsonWithTimeout(`${cleanBase}/api/quote/validate-coupon`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'EAR-NOEXISTE-999', artistSlug: 'edwin-agudelo' }),
    });
    const badCouponErr = PresupuestoApiErrorSchema.safeParse(badCouponRes.json);

    const stackedCouponRes = await fetchJsonWithTimeout(`${cleanBase}/api/quote/validate-coupon`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'EAR-TEST-1234',
        appliedCodes: ['EAR-OTRO-5678'],
        artistSlug: 'edwin-agudelo',
      }),
    });
    const stackedCouponErr = PresupuestoApiErrorSchema.safeParse(stackedCouponRes.json);

    const edwinFloorRes = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: `probe-floor-${runNonce}`,
        occasion: 'fiesta_privada',
        roleContext: 'particular',
        optionMode: 'seleccion_a_medida',
        exploring: true,
        eventDate: '2031-11-05',
        province: 'Madrid',
        pax: 60,
        totalBudgetCents: 35000,
        items: [
          {
            id: 'edwin-floor',
            label: 'Edwin Agudelo',
            category: 'musica',
            providerSlug: 'edwin-agudelo',
            totalCents: 30000,
            isEdwinAgudelo: true,
          },
        ],
      }),
    });
    const edwinFloorErr = PresupuestoApiErrorSchema.safeParse(edwinFloorRes.json);

    record(
      'LIVE_COUPON_AND_FLOOR_VIOLATION_400',
      badCouponRes.status === 400 &&
        badCouponErr.success &&
        badCouponErr.data.errorCode === 'INVALID_COUPON' &&
        stackedCouponRes.status === 400 &&
        stackedCouponErr.success &&
        stackedCouponErr.data.errorCode === 'INVALID_COUPON' &&
        edwinFloorRes.status === 400 &&
        edwinFloorErr.success &&
        edwinFloorErr.data.errorCode === 'FLOOR_VIOLATION',
      `badCoupon=${badCouponRes.status}:${badCouponErr.success ? badCouponErr.data.errorCode : 'ERR'} · stacked=${stackedCouponRes.status}:${stackedCouponErr.success ? stackedCouponErr.data.errorCode : 'ERR'} · edwinFloor=${edwinFloorRes.status}:${edwinFloorErr.success ? edwinFloorErr.data.errorCode : 'ERR'}`
    );

    /* ── L10: Idempotencia x2, traceId UUID, zero PII ─────────────────────── */
    const idemKey = `probe-idem-${runNonce}`;
    createdIdempotencyKeys.push(idemKey);
    const idemPayload = JSON.stringify({
      idempotencyKey: idemKey,
      occasion: 'corporativo',
      roleContext: 'empresa',
      optionMode: 'pack_llave_en_mano',
      exploring: true,
      eventDate: '',
      province: 'Barcelona',
      pax: 80,
      totalBudgetCents: 600000,
      items: [
        {
          id: 'corp-espacio',
          label: 'Espacio corporativo Barcelona',
          category: 'finca',
          totalCents: 350000,
        },
        {
          id: 'corp-sonido',
          label: 'Sonido corporativo',
          category: 'sonido',
          totalCents: 250000,
        },
      ],
    });

    const firstIdem = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: idemPayload,
    });
    const secondIdem = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: idemPayload,
    });

    const firstParsed = CreateQuoteResponseSchema.safeParse(firstIdem.json);
    const secondParsed = CreateQuoteResponseSchema.safeParse(secondIdem.json);
    if (firstParsed.success) {
      createdQuoteTokens.push(firstParsed.data.quoteToken);
    }

    const piiClean = !containsPii(firstIdem.text) && !containsPii(secondIdem.text);
    const idemValid =
      firstIdem.status === 200 &&
      secondIdem.status === 200 &&
      firstParsed.success &&
      secondParsed.success &&
      firstParsed.data.idempotentReplay === false &&
      secondParsed.data.idempotentReplay === true &&
      firstParsed.data.quoteToken === secondParsed.data.quoteToken &&
      isUuid(firstParsed.data.traceId) &&
      isUuid(secondParsed.data.traceId) &&
      piiClean;

    record(
      'LIVE_IDEMPOTENCY_TRACE_NO_PII',
      idemValid,
      `1stReplay=${firstParsed.success ? String(firstParsed.data.idempotentReplay) : 'ERR'} · 2ndReplay=${secondParsed.success ? String(secondParsed.data.idempotentReplay) : 'ERR'} · sameToken=${String(firstParsed.success && secondParsed.success && firstParsed.data.quoteToken === secondParsed.data.quoteToken)} · piiClean=${String(piiClean)}`
    );

    /* ── L11: Legacy BespokePricer compatible POST (valid future date) ────── */
    const legacyOkRes = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: 1450,
        eventDate: '2031-12-01',
        riderConfig: 'Bose F1 Model 812 + FBT Sub',
        location: 'Madrid / Toledo',
      }),
    });
    const legacyBody = legacyOkRes.json as {
      ok?: unknown;
      success?: unknown;
      priceLockHash?: unknown;
      ledgerId?: unknown;
    } | null;
    if (legacyBody && typeof legacyBody.ledgerId === 'string') {
      createdLedgerIds.push(legacyBody.ledgerId);
    }
    record(
      'LIVE_LEGACY_BESPOKE_PRICER_200',
      legacyOkRes.status === 200 &&
        legacyBody?.ok === true &&
        legacyBody?.success === true &&
        typeof legacyBody?.priceLockHash === 'string',
      `HTTP ${legacyOkRes.status} · hash=${typeof legacyBody?.priceLockHash === 'string' ? legacyBody.priceLockHash : 'NONE'}`
    );

    /* ── L12: multi-lock post-VAT 1M€ cap -> 400 OUT_OF_BOUNDS_QUOTE ─────── */
    const multiVatCapRes = await fetchJsonWithTimeout(`${cleanBase}/api/reservar/multi-lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: `probe-multivat-${runNonce}`,
        eventDate: '2031-12-05',
        eventProvince: 'Madrid',
        pax: 1500,
        roleContext: 'gran_produccion',
        exploring: true,
        items: [
          {
            providerSlug: `probe-multi-cap-${runNonce}`,
            providerName: 'Producción Gran Formato',
            category: 'servicios',
            province: 'Madrid',
            totalServiceCents: 85000000,
          },
        ],
      }),
    });
    const multiVatCapErr = PresupuestoApiErrorSchema.safeParse(multiVatCapRes.json);
    record(
      'LIVE_MULTILOCK_POST_VAT_1M_CAP_400',
      multiVatCapRes.status === 400 &&
        multiVatCapErr.success &&
        multiVatCapErr.data.errorCode === 'OUT_OF_BOUNDS_QUOTE',
      `HTTP ${multiVatCapRes.status} · errorCode=${multiVatCapErr.success ? multiVatCapErr.data.errorCode : 'INVALID'}`
    );

    /* ── L13: Transfer/Bizum POST vs PATCH parity (<= 1.500 € real total) ── */
    const parityKey = `probe-parity-${runNonce}`;
    createdIdempotencyKeys.push(parityKey);
    const parityPostRes = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: parityKey,
        occasion: 'corporativo',
        roleContext: 'empresa',
        optionMode: 'pack_llave_en_mano',
        exploring: false,
        eventDate: '2031-12-08',
        province: 'Madrid',
        pax: 40,
        totalBudgetCents: 200000,
        items: [
          {
            id: 'parity-item',
            label: 'Servicio empresa compacto',
            category: 'sonido',
            providerSlug: `probe-parity-prov-${runNonce}`,
            totalCents: 100000,
          },
        ],
      }),
    });
    const parityPostParsed = CreateQuoteResponseSchema.safeParse(parityPostRes.json);
    if (parityPostParsed.success) {
      createdQuoteTokens.push(parityPostParsed.data.quoteToken);
    }
    let parityPatchRejected = false;
    if (parityPostParsed.success) {
      const parityPatchRes = await fetchJsonWithTimeout(`${cleanBase}/api/quotes/lock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REQUEST_TRANSFER_BIZUM',
          quoteToken: parityPostParsed.data.quoteToken,
          method: 'transferencia',
        }),
      });
      const parityPatchErr = PresupuestoApiErrorSchema.safeParse(parityPatchRes.json);
      parityPatchRejected =
        parityPatchRes.status === 400 &&
        parityPatchErr.success &&
        parityPatchErr.data.errorCode === 'OUT_OF_BOUNDS_QUOTE';
    }
    record(
      'LIVE_TRANSFER_BIZUM_POST_PATCH_PARITY',
      parityPostRes.status === 200 &&
        parityPostParsed.success &&
        parityPostParsed.data.paymentRouting.channel === 'stripe_direct' &&
        parityPostParsed.data.paymentRouting.transferBizumEligible === false &&
        parityPatchRejected,
      `channel=${parityPostParsed.success ? parityPostParsed.data.paymentRouting.channel : 'ERR'} · patchRejected400=${String(parityPatchRejected)}`
    );
  } finally {
    /* Clean up synthetic probe DB rows so repeated runs remain deterministic */
    if (
      createdIdempotencyKeys.length > 0 ||
      createdQuoteTokens.length > 0 ||
      createdLedgerIds.length > 0
    ) {
      try {
        const { prisma } = await import('@/lib/prisma');
        if (createdQuoteTokens.length > 0) {
          await prisma.productionEvent.deleteMany({
            where: {
              OR: createdQuoteTokens.map((tok) => ({
                metadata: { path: ['quoteToken'], equals: tok },
              })),
            },
          });
          await prisma.proposal.deleteMany({
            where: { token: { in: createdQuoteTokens } },
          });
        }
        if (createdIdempotencyKeys.length > 0) {
          await prisma.sagaTransaction.deleteMany({
            where: { correlationId: { in: createdIdempotencyKeys } },
          });
        }
        if (createdLedgerIds.length > 0) {
          await prisma.commissionLedger.deleteMany({
            where: { id: { in: createdLedgerIds } },
          });
        }
        await prisma.$disconnect();
      } catch (cleanupErr: unknown) {
        console.warn(
          '[VERIFY_BLOCK6_CLEANUP] Warning:',
          cleanupErr instanceof Error ? cleanupErr.message : 'UNKNOWN'
        );
      }
    }
  }
}

async function main(): Promise<void> {
  const liveArg = process.argv.find((arg) => arg.startsWith('--live='));
  const liveUrl = liveArg ? liveArg.slice('--live='.length).trim() : null;

  await runOfflineSuite();

  if (liveUrl) {
    await runLiveSuite(liveUrl);
  }

  for (const c of checks) {
    console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.id}  ::  ${c.detail}`);
  }

  const failures = checks.filter((c) => !c.ok);
  console.log('');
  if (failures.length > 0) {
    console.error(
      `PRESUPUESTO_BLOCK6_VERIFICATION=FAIL checks=${checks.length} failures=${failures.length}`
    );
    process.exit(1);
  }
  console.log(
    `PRESUPUESTO_BLOCK6_VERIFICATION=PASS checks=${checks.length} failures=0${liveUrl ? ` live=${liveUrl}` : ' mode=offline'}`
  );
}

main().catch((err: unknown) => {
  console.error(
    '[VERIFY_BLOCK6_FATAL]',
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
