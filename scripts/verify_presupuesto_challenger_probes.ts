/**
 * Gate 2 Empirical Challenger Probes — Bloque 6 (/presupuesto)
 *
 * Usage:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_presupuesto_challenger_probes.ts
 *
 * Non-destructive: cleans up any test DB records created during concurrency/gate probes.
 */

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { listActiveAffiliateCoupons } from '@/lib/affiliate/affiliate-registry';
import {
  assertNoForbiddenJargon,
  computeAcousticGuidance,
  computeOptionComparison,
  computeTravelAndLodging,
  evaluateB2gLcsp,
  findForbiddenJargon,
  resolvePaymentRouting,
  validateRealEventDate,
} from '@/lib/presupuesto/presupuesto-engine';
import { matchBlackBoxPack } from '@/lib/presupuesto/blackbox-matcher';
import { prisma } from '@/lib/prisma';
import {
  CreateQuoteRequestSchema,
  CreateQuoteResponseSchema,
  MatchProvidersResponseSchema,
  PresupuestoApiErrorSchema,
  VerifactuN8nPayloadSchema,
  type QuoteLineItemInput,
} from '@/lib/schemas/presupuesto-contract';
import { GET as matchProvidersGET } from '@/app/api/proveedores/match/route';
import { POST as validateCouponPOST } from '@/app/api/quote/validate-coupon/route';
import {
  GET as quotesLockGET,
  PATCH as quotesLockPATCH,
  POST as quotesLockPOST,
} from '@/app/api/quotes/lock/route';
import { POST as multiLockPOST } from '@/app/api/reservar/multi-lock/route';
import { GET as dossierPdfGET } from '@/app/api/dossier/pdf/route';

interface ProbeOutcome {
  readonly id: string;
  readonly status: 'PASS' | 'FAIL' | 'WARN';
  readonly detail: string;
}

const outcomes: ProbeOutcome[] = [];
const RUN_ID = crypto.randomUUID().slice(0, 8);
const createdIdempotencyKeys: string[] = [];
const createdQuoteTokens: string[] = [];
const createdLegacyLedgerIds: string[] = [];

function record(id: string, ok: boolean, detail: string): void {
  outcomes.push({ id, status: ok ? 'PASS' : 'FAIL', detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id} :: ${detail}`);
}

function warn(id: string, detail: string): void {
  outcomes.push({ id, status: 'WARN', detail });
  console.log(`WARN  ${id} :: ${detail}`);
}

function makeReq(url: string, init?: { method?: string; body?: unknown }): NextRequest {
  const method = init?.method ?? 'GET';
  const headers = new Headers();
  if (init?.body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  return new NextRequest(url, {
    method,
    headers,
    ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
}

function makeQuotePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const idempotencyKey = `probe-ch-${RUN_ID}-${crypto.randomUUID().slice(0, 8)}`;
  createdIdempotencyKeys.push(idempotencyKey);
  const items: QuoteLineItemInput[] = [
    {
      id: 'item-1',
      label: 'Servicio musical de prueba',
      category: 'musica',
      providerSlug: 'edwin-agudelo',
      providerName: 'Edwin Agudelo',
      totalCents: 55000,
      isEdwinAgudelo: true,
    },
  ];
  return {
    idempotencyKey,
    occasion: 'boda',
    roleContext: 'particular',
    optionMode: 'pack_llave_en_mano',
    exploring: false,
    eventDate: '2031-08-19',
    endHour: 22,
    province: 'Madrid',
    pax: 100,
    totalBudgetCents: 55000,
    distanceKm: 50,
    clientProvidesLodging: false,
    isOutdoor: false,
    preselectedConfirmed: true,
    items,
    ...overrides,
  };
}

function collectStrings(value: unknown, acc: string[] = []): string[] {
  if (typeof value === 'string') {
    acc.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, acc);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>)) {
      collectStrings(v, acc);
    }
  }
  return acc;
}

function checkNoJargonDeep(id: string, value: unknown): void {
  const strings = collectStrings(value);
  const hits: string[] = [];
  for (const s of strings) {
    const found = findForbiddenJargon(s);
    if (found.length > 0) {
      hits.push(`${found.join(',')} in "${s.slice(0, 120)}"`);
    }
  }
  record(
    id,
    hits.length === 0,
    hits.length === 0 ? `0 forbidden jargon terms across ${strings.length} strings` : hits.join(' | ')
  );
}

let dbReachableGlobal = false;

async function cleanupTestDbRecords(): Promise<void> {
  if (!dbReachableGlobal) return;
  try {
    if (createdQuoteTokens.length > 0) {
      await prisma.productionEvent.deleteMany({
        where: {
          OR: createdQuoteTokens.map((qt) => ({
            metadata: { path: ['quoteToken'], equals: qt },
          })),
        },
      });
      await prisma.proposal.deleteMany({
        where: { token: { in: createdQuoteTokens } },
      });
    }
    if (createdIdempotencyKeys.length > 0) {
      await prisma.productionEvent.deleteMany({
        where: {
          OR: createdIdempotencyKeys.map((ik) => ({
            metadata: { path: ['idempotencyKey'], equals: ik },
          })),
        },
      });
      await prisma.proposal.deleteMany({
        where: { templateId: { in: createdIdempotencyKeys } },
      });
      await prisma.sagaTransaction.deleteMany({
        where: { correlationId: { in: createdIdempotencyKeys } },
      });
    }
    if (createdLegacyLedgerIds.length > 0) {
      await prisma.commissionLedger.deleteMany({
        where: { id: { in: createdLegacyLedgerIds } },
      });
    }
  } catch (err: unknown) {
    console.warn('[CLEANUP] Skipped or partial:', err instanceof Error ? err.message : 'UNKNOWN');
  }
}

async function run(): Promise<void> {
  // Load .env.local if DATABASE_URL not yet set
  if (!process.env.DATABASE_URL) {
    const envLocalPath = path.join(process.cwd(), '.env.local');
    if (fs.existsSync(envLocalPath)) {
      const lines = fs.readFileSync(envLocalPath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
        if (m && !process.env[m[1]]) {
          process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
        }
      }
    }
  }

  let dbReachable = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbReachable = true;
  } catch {
    dbReachable = false;
  }
  dbReachableGlobal = dbReachable;
  console.log(`INFO  DB_REACHABLE=${dbReachable} RUN_ID=${RUN_ID}`);

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. BOUNDARY & CALENDAR PROBES
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n── 1. BOUNDARY & CALENDAR PROBES ──');
  {
    const ref2024 = new Date('2024-01-15T00:00:00.000Z');
    const ref2026 = new Date('2026-12-16T00:00:00.000Z');

    const leap2024Future = validateRealEventDate('2024-02-29', false, ref2024);
    record('1.1_LEAP_2024_VALID_WHEN_FUTURE', leap2024Future.ok && leap2024Future.isoDate === '2024-02-29', JSON.stringify(leap2024Future));

    const leap2024Past = validateRealEventDate('2024-02-29', false, ref2026);
    record('1.2_LEAP_2024_REJECTED_WHEN_PAST', !leap2024Past.ok && leap2024Past.errorCode === 'INVALID_EVENT_DATE', JSON.stringify(leap2024Past));

    const leap2024Exploring = validateRealEventDate('2024-02-29', true, ref2026);
    record('1.3_LEAP_2024_ALLOWED_WHEN_EXPLORING', leap2024Exploring.ok && leap2024Exploring.isoDate === '2024-02-29', JSON.stringify(leap2024Exploring));

    const leap2028 = validateRealEventDate('2028-02-29', false, ref2026);
    record('1.4_LEAP_2028_VALID_FUTURE', leap2028.ok && leap2028.isoDate === '2028-02-29', JSON.stringify(leap2028));

    for (const badDate of ['2026-02-29', '2026-02-31', '2026-04-31']) {
      const resClosed = validateRealEventDate(badDate, false, ref2026);
      const resExp = validateRealEventDate(badDate, true, ref2026);
      record(
        `1.5_IMPOSSIBLE_${badDate}`,
        !resClosed.ok && resClosed.errorCode === 'INVALID_EVENT_DATE' && !resExp.ok && resExp.errorCode === 'INVALID_EVENT_DATE',
        `closed=${JSON.stringify(resClosed)} exploring=${JSON.stringify(resExp)}`
      );
    }

    const pastDate = validateRealEventDate('2026-12-15', false, ref2026);
    record('1.6_PAST_DATE_REJECTED', !pastDate.ok && pastDate.errorCode === 'INVALID_EVENT_DATE', JSON.stringify(pastDate));

    const sentinelEmpty = validateRealEventDate('', true, ref2026);
    record(
      '1.7_EXPLORING_SENTINEL_EMPTY',
      sentinelEmpty.ok && sentinelEmpty.isoDate === '2099-12-31' && sentinelEmpty.isSentinel === true,
      JSON.stringify(sentinelEmpty)
    );

    const sentinelExplicit = validateRealEventDate('2099-12-31', true, ref2026);
    record(
      '1.8_EXPLORING_SENTINEL_EXPLICIT',
      sentinelExplicit.ok && sentinelExplicit.isoDate === '2099-12-31' && sentinelExplicit.isSentinel === true,
      JSON.stringify(sentinelExplicit)
    );

    // Route-level date rejections
    for (const badDate of ['2026-02-29', '2026-02-31', '2026-04-31', '2020-01-15']) {
      const rQuote = await quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: makeQuotePayload({ eventDate: badDate }) }));
      const jQuote = (await rQuote.json()) as { errorCode?: string };
      const pQuote = PresupuestoApiErrorSchema.safeParse(jQuote);
      record(
        `1.9_ROUTE_QUOTES_LOCK_BAD_DATE_${badDate}`,
        rQuote.status === 400 && jQuote.errorCode === 'INVALID_EVENT_DATE' && pQuote.success,
        `status=${rQuote.status} code=${jQuote.errorCode}`
      );

      const rLegacy = await quotesLockPOST(
        makeReq('http://localhost/api/quotes/lock', {
          method: 'POST',
          body: { amount: 550, eventDate: badDate, location: 'Madrid' },
        })
      );
      const jLegacy = (await rLegacy.json()) as { errorCode?: string };
      record(
        `1.10_ROUTE_LEGACY_LOCK_BAD_DATE_${badDate}`,
        rLegacy.status === 400 && jLegacy.errorCode === 'INVALID_EVENT_DATE',
        `status=${rLegacy.status} code=${jLegacy.errorCode}`
      );

      const rMatch = await matchProvidersGET(makeReq(`http://localhost/api/proveedores/match?provincia=Madrid&fecha=${badDate}`));
      const jMatch = (await rMatch.json()) as { errorCode?: string };
      record(
        `1.11_ROUTE_MATCH_BAD_DATE_${badDate}`,
        rMatch.status === 400 && jMatch.errorCode === 'INVALID_EVENT_DATE',
        `status=${rMatch.status} code=${jMatch.errorCode}`
      );

      const rMulti = await multiLockPOST(
        makeReq('http://localhost/api/reservar/multi-lock', {
          method: 'POST',
          body: {
            idempotencyKey: `probe-ml-${RUN_ID}-${badDate}`,
            eventDate: badDate,
            eventProvince: 'Madrid',
            pax: 100,
            items: [
              {
                providerSlug: 'finca-test',
                providerName: 'Finca Test',
                category: 'finca',
                province: 'Madrid',
                totalServiceCents: 200000,
                providerRequiredDepositCents: 10000,
              },
            ],
          },
        })
      );
      const jMulti = (await rMulti.json()) as { errorCode?: string };
      record(
        `1.12_ROUTE_MULTI_LOCK_BAD_DATE_${badDate}`,
        rMulti.status === 400 && jMulti.errorCode === 'INVALID_EVENT_DATE',
        `status=${rMulti.status} code=${jMulti.errorCode}`
      );
    }

    // endHour boundaries: 0, 1, 2, 6, 23, 24
    const endHourCases: Array<{ hour: number; expectLodging: boolean; expectCents: number }> = [
      { hour: 0, expectLodging: false, expectCents: 0 },
      { hour: 1, expectLodging: true, expectCents: 8000 },
      { hour: 2, expectLodging: true, expectCents: 8000 },
      { hour: 6, expectLodging: true, expectCents: 8000 },
      { hour: 23, expectLodging: false, expectCents: 0 },
      { hour: 24, expectLodging: false, expectCents: 0 },
    ];
    for (const tc of endHourCases) {
      const res = computeTravelAndLodging(50, tc.hour, false);
      record(
        `1.13_END_HOUR_${tc.hour}`,
        res.lodgingRequired === tc.expectLodging && res.lodgingCents === tc.expectCents,
        `lodgingRequired=${res.lodgingRequired} lodgingCents=${res.lodgingCents}`
      );
    }
    const schemaEndHour24 = CreateQuoteRequestSchema.safeParse(makeQuotePayload({ endHour: 24 }));
    record('1.14_SCHEMA_REJECTS_END_HOUR_24', !schemaEndHour24.success, `success=${schemaEndHour24.success}`);

    // distanceKm boundaries: 100, 101, 200, 201
    const distCases = [
      { km: 100, travelCents: 0, lodgingRequired: false, lodgingCents: 0 },
      { km: 101, travelCents: 50, lodgingRequired: false, lodgingCents: 0 },
      { km: 200, travelCents: 5000, lodgingRequired: false, lodgingCents: 0 },
      { km: 201, travelCents: 5050, lodgingRequired: true, lodgingCents: 8000 },
    ];
    for (const dc of distCases) {
      const res = computeTravelAndLodging(dc.km, 22, false);
      record(
        `1.15_DISTANCE_KM_${dc.km}`,
        res.travelCents === dc.travelCents && res.lodgingRequired === dc.lodgingRequired && res.lodgingCents === dc.lodgingCents,
        `travelCents=${res.travelCents} lodgingRequired=${res.lodgingRequired} lodgingCents=${res.lodgingCents}`
      );
    }
    const dist201Exempt = computeTravelAndLodging(201, 22, true);
    record(
      '1.16_DISTANCE_201_CLIENT_LODGING_EXEMPT',
      dist201Exempt.lodgingRequired && dist201Exempt.lodgingExemptedByClient && dist201Exempt.lodgingCents === 0,
      `lodgingCents=${dist201Exempt.lodgingCents}`
    );

    // VeriFactu 500 vs 501 boundary
    const vfBase = {
      event: 'quote.verifactu_registered' as const,
      idempotencyKey: `probe-vf-${RUN_ID}`,
      traceId: crypto.randomUUID(),
      quoteToken: 'earq_probe123456',
      roleContext: 'particular' as const,
      occasion: 'boda' as const,
      province: 'Madrid',
      eventDate: '2031-08-19',
      baseCents: 413,
      vatCents: 87,
      depositCents: 100,
      verifactuEligible: true as const,
      centralitaControl: '+34 693 693 048',
    };
    const vf500 = VerifactuN8nPayloadSchema.safeParse({ ...vfBase, totalCents: 500 });
    const vf501 = VerifactuN8nPayloadSchema.safeParse({ ...vfBase, baseCents: 414, totalCents: 501 });
    record('1.17_VERIFACTU_SCHEMA_500_VS_501', !vf500.success && vf501.success, `500=${vf500.success} 501=${vf501.success}`);

    // Transfer/Bizum 150000 vs 150001 boundary
    const tb150000 = resolvePaymentRouting({
      roleContext: 'empresa',
      exploring: false,
      baseCents: 123967,
      totalCents: 150000,
      hasEdwinAgudelo: false,
      depositCents: 10000,
    });
    const tb150001 = resolvePaymentRouting({
      roleContext: 'empresa',
      exploring: false,
      baseCents: 123968,
      totalCents: 150001,
      hasEdwinAgudelo: false,
      depositCents: 10000,
    });
    record(
      '1.18_TRANSFER_BIZUM_150000_VS_150001',
      tb150000.ok &&
        tb150000.routing.channel === 'stripe_direct' &&
        tb150000.routing.transferBizumEligible === false &&
        tb150001.ok &&
        tb150001.routing.channel === 'transfer_bizum_eligible' &&
        tb150001.routing.transferBizumEligible === true,
      `150000=${tb150000.ok ? tb150000.routing.channel : 'ERR'} 150001=${tb150001.ok ? tb150001.routing.channel : 'ERR'}`
    );

    // B2G LCSP Art. 118 1425000 vs 1425001 boundary
    const b2gAt = evaluateB2gLcsp('b2g', 1425000);
    const b2gOver = evaluateB2gLcsp('b2g', 1425001);
    const routeB2gAt = resolvePaymentRouting({
      roleContext: 'b2g',
      exploring: false,
      baseCents: 1425000,
      totalCents: 1724250,
      hasEdwinAgudelo: false,
      depositCents: 10000,
    });
    const routeB2gOver = resolvePaymentRouting({
      roleContext: 'b2g',
      exploring: false,
      baseCents: 1425001,
      totalCents: 1724251,
      hasEdwinAgudelo: false,
      depositCents: 10000,
    });
    record(
      '1.19_B2G_LCSP_1425000_VS_1425001',
      b2gAt.minorContractEligible === true &&
        b2gOver.minorContractEligible === false &&
        Boolean(b2gOver.notice?.includes('Licitación abierta / Procedimiento ordinario')) &&
        routeB2gAt.ok &&
        routeB2gAt.routing.channel === 'transfer_bizum_eligible' &&
        routeB2gOver.ok &&
        routeB2gOver.routing.channel === 'b2g_open_tender',
      `1425000=${b2gAt.minorContractEligible}/${routeB2gAt.ok ? routeB2gAt.routing.channel : 'ERR'} 1425001=${b2gOver.minorContractEligible}/${routeB2gOver.ok ? routeB2gOver.routing.channel : 'ERR'}`
    );

    // 100_000_000 vs 100_000_001 OUT_OF_BOUNDS_QUOTE
    const boundAt = resolvePaymentRouting({
      roleContext: 'gran_produccion',
      exploring: false,
      baseCents: 82644628,
      totalCents: 100000000,
      hasEdwinAgudelo: false,
      depositCents: 10000,
    });
    const boundOver = resolvePaymentRouting({
      roleContext: 'gran_produccion',
      exploring: false,
      baseCents: 82644629,
      totalCents: 100000001,
      hasEdwinAgudelo: false,
      depositCents: 10000,
    });
    record(
      '1.20_QUOTE_BOUND_100M_VS_100M_PLUS_1',
      boundAt.ok && !boundOver.ok && boundOver.errorCode === 'OUT_OF_BOUNDS_QUOTE',
      `100M=${boundAt.ok} 100M+1=${boundOver.ok ? 'OK' : boundOver.errorCode}`
    );

    // Route-level 100_000_001 on POST /api/quotes/lock
    const rOver100M = await quotesLockPOST(
      makeReq('http://localhost/api/quotes/lock', {
        method: 'POST',
        body: makeQuotePayload({
          roleContext: 'gran_produccion',
          occasion: 'gran_produccion',
          totalBudgetCents: 100000001,
          items: [
            {
              id: 'gp-1',
              label: 'Producción festival',
              category: 'servicios',
              providerSlug: 'prod-test',
              totalCents: 82644629, // * 1.21 = 100000001
              isEdwinAgudelo: false,
            },
          ],
        }),
      })
    );
    const jOver100M = (await rOver100M.json()) as { errorCode?: string };
    record(
      '1.21_ROUTE_QUOTES_LOCK_100M_PLUS_1',
      rOver100M.status === 400 && jOver100M.errorCode === 'OUT_OF_BOUNDS_QUOTE',
      `status=${rOver100M.status} code=${jOver100M.errorCode}`
    );

    // Route-level multi-lock 100_000_001 and VAT boundary check (90M base -> 108.9M with VAT!)
    const rMultiOver100M = await multiLockPOST(
      makeReq('http://localhost/api/reservar/multi-lock', {
        method: 'POST',
        body: {
          idempotencyKey: `probe-ml-100m-${RUN_ID}`,
          eventDate: '2031-09-10',
          eventProvince: 'Madrid',
          pax: 1000,
          roleContext: 'gran_produccion',
          items: [
            {
              providerSlug: 'prod-100m',
              providerName: 'Prod 100M',
              category: 'servicios',
              province: 'Madrid',
              totalServiceCents: 100000001,
              providerRequiredDepositCents: 10000,
            },
          ],
        },
      })
    );
    const jMultiOver100M = (await rMultiOver100M.json()) as { errorCode?: string };
    record(
      '1.22_ROUTE_MULTI_LOCK_BASE_100M_PLUS_1',
      rMultiOver100M.status === 400 && jMultiOver100M.errorCode === 'OUT_OF_BOUNDS_QUOTE',
      `status=${rMultiOver100M.status} code=${jMultiOver100M.errorCode}`
    );

    // Check multi-lock 90M base (108.9M with VAT -> must reject with 400 OUT_OF_BOUNDS_QUOTE)
    const rMulti90M = await multiLockPOST(
      makeReq('http://localhost/api/reservar/multi-lock', {
        method: 'POST',
        body: {
          idempotencyKey: `probe-ml-90m-${RUN_ID}`,
          eventDate: '2031-09-11',
          eventProvince: 'Madrid',
          pax: 1000,
          roleContext: 'gran_produccion',
          exploring: true,
          items: [
            {
              providerSlug: 'prod-90m',
              providerName: 'Prod 90M',
              category: 'servicios',
              province: 'Madrid',
              totalServiceCents: 90000000,
              providerRequiredDepositCents: 10000,
            },
          ],
        },
      })
    );
    const jMulti90M = (await rMulti90M.json()) as { errorCode?: string };
    record(
      '1.23_MULTI_LOCK_VAT_CEILING_CHECK',
      rMulti90M.status === 400 && jMulti90M.errorCode === 'OUT_OF_BOUNDS_QUOTE',
      `status=${rMulti90M.status} code=${jMulti90M.errorCode}`
    );

    if (dbReachable) {
      // Test exact 500 vs 501 VeriFactu trigger in POST /api/quotes/lock
      // base 413 + vat 87 = 500; base 414 + vat 87 = 501
      const p500 = makeQuotePayload({
        exploring: true,
        eventDate: '',
        totalBudgetCents: 35000,
        items: [
          {
            id: 'vf-500',
            label: 'Item micro 4.13',
            category: 'servicios',
            providerSlug: 'prov-vf-500',
            totalCents: 413,
            isEdwinAgudelo: false,
          },
        ],
      });
      const r500 = await quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: p500 }));
      const j500 = (await r500.json()) as { quoteToken?: string; pricing?: { totalCents: number }; n8nVerifactuDispatched?: boolean };
      if (j500.quoteToken) createdQuoteTokens.push(j500.quoteToken);

      const p501 = makeQuotePayload({
        exploring: true,
        eventDate: '',
        totalBudgetCents: 35000,
        items: [
          {
            id: 'vf-501',
            label: 'Item micro 4.14',
            category: 'servicios',
            providerSlug: 'prov-vf-501',
            totalCents: 414,
            isEdwinAgudelo: false,
          },
        ],
      });
      const r501 = await quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: p501 }));
      const j501 = (await r501.json()) as { quoteToken?: string; pricing?: { totalCents: number }; n8nVerifactuDispatched?: boolean };
      if (j501.quoteToken) createdQuoteTokens.push(j501.quoteToken);

      record(
        '1.24_LIVE_VERIFACTU_500_VS_501',
        r500.status === 200 &&
          j500.pricing?.totalCents === 500 &&
          j500.n8nVerifactuDispatched === false &&
          r501.status === 200 &&
          j501.pricing?.totalCents === 501 &&
          j501.n8nVerifactuDispatched === true,
        `500: total=${j500.pricing?.totalCents} dispatched=${j500.n8nVerifactuDispatched} | 501: total=${j501.pricing?.totalCents} dispatched=${j501.n8nVerifactuDispatched}`
      );

      // Test B2G 1425000 vs 1425001 in POST /api/quotes/lock
      const pB2gAt = makeQuotePayload({
        occasion: 'ayuntamiento_b2g',
        roleContext: 'b2g',
        exploring: true,
        eventDate: '',
        totalBudgetCents: 1425000,
        b2g: { dir3Code: 'L01451688', organoGestor: 'Ayto Test', faceEnabled: true },
        items: [
          {
            id: 'b2g-at',
            label: 'Servicio B2G exacto 14250',
            category: 'musica',
            providerSlug: 'prov-b2g-at',
            totalCents: 1425000,
            isEdwinAgudelo: false,
          },
        ],
      });
      const rB2gAt = await quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: pB2gAt }));
      const jB2gAt = (await rB2gAt.json()) as { quoteToken?: string; b2g?: { minorContractEligible: boolean }; paymentRouting?: { channel: string } };
      if (jB2gAt.quoteToken) createdQuoteTokens.push(jB2gAt.quoteToken);

      const pB2gOver = makeQuotePayload({
        occasion: 'ayuntamiento_b2g',
        roleContext: 'b2g',
        exploring: true,
        eventDate: '',
        totalBudgetCents: 1425001,
        b2g: { dir3Code: 'L01451688', organoGestor: 'Ayto Test', faceEnabled: true },
        items: [
          {
            id: 'b2g-over',
            label: 'Servicio B2G 14250.01',
            category: 'musica',
            providerSlug: 'prov-b2g-over',
            totalCents: 1425001,
            isEdwinAgudelo: false,
          },
        ],
      });
      const rB2gOver = await quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: pB2gOver }));
      const jB2gOver = (await rB2gOver.json()) as { quoteToken?: string; b2g?: { minorContractEligible: boolean; notice: string | null }; paymentRouting?: { channel: string } };
      if (jB2gOver.quoteToken) createdQuoteTokens.push(jB2gOver.quoteToken);

      record(
        '1.25_LIVE_B2G_1425000_VS_1425001',
        rB2gAt.status === 200 &&
          jB2gAt.b2g?.minorContractEligible === true &&
          rB2gOver.status === 200 &&
          jB2gOver.b2g?.minorContractEligible === false &&
          Boolean(jB2gOver.b2g?.notice?.includes('Licitación abierta / Procedimiento ordinario')) &&
          jB2gOver.paymentRouting?.channel === 'b2g_open_tender',
        `1425000=${jB2gAt.b2g?.minorContractEligible}/${jB2gAt.paymentRouting?.channel} 1425001=${jB2gOver.b2g?.minorContractEligible}/${jB2gOver.paymentRouting?.channel}`
      );

      // Verify parity: totalBudgetCents > 150000 while pricing.totalCents <= 150000 -> POST must NOT advertise transfer_bizum_eligible
      const pBizumDiscrepancy = makeQuotePayload({
        occasion: 'corporativo',
        roleContext: 'empresa',
        exploring: true,
        eventDate: '',
        totalBudgetCents: 200000,
        items: [
          {
            id: 'tb-disc',
            label: 'Servicio empresa 1000 EUR',
            category: 'musica',
            providerSlug: 'prov-tb-disc',
            totalCents: 100000, // + 21% VAT = 121000 <= 150000
            isEdwinAgudelo: false,
          },
        ],
      });
      const rTbDisc = await quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: pBizumDiscrepancy }));
      const jTbDisc = (await rTbDisc.json()) as {
        quoteToken?: string;
        paymentRouting?: { channel: string; transferBizumEligible?: boolean };
      };
      if (jTbDisc.quoteToken) createdQuoteTokens.push(jTbDisc.quoteToken);

      const rPatchTb = jTbDisc.quoteToken
        ? await quotesLockPATCH(
            makeReq('http://localhost/api/quotes/lock', {
              method: 'PATCH',
              body: { action: 'REQUEST_TRANSFER_BIZUM', quoteToken: jTbDisc.quoteToken, method: 'bizum' },
            })
          )
        : null;
      record(
        '1.26_TRANSFER_BIZUM_POST_PATCH_PARITY',
        rTbDisc.status === 200 &&
          jTbDisc.paymentRouting?.channel === 'stripe_direct' &&
          jTbDisc.paymentRouting?.transferBizumEligible === false &&
          rPatchTb?.status === 400,
        `postChannel=${jTbDisc.paymentRouting?.channel} eligible=${jTbDisc.paymentRouting?.transferBizumEligible} patchStatus=${rPatchTb?.status}`
      );
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. COUPON & FLOOR ANTI-PICARESCA PROBES
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n── 2. COUPON & FLOOR ANTI-PICARESCA PROBES ──');
  {
    const couponBadCases = [
      { id: '2.1_COUPON_EMPTY', body: { code: '' } },
      { id: '2.2_COUPON_WHITESPACE', body: { code: '   ' } },
      { id: '2.3_COUPON_INVALID_FORMAT', body: { code: 'DESCUENTO100' } },
      { id: '2.4_COUPON_UNKNOWN', body: { code: 'EAR-NOEXISTE-9999' } },
      { id: '2.5_COUPON_STACKED', body: { code: 'EAR-TEST-1234', appliedCodes: ['EAR-OTRO-5678'] } },
    ];
    for (const c of couponBadCases) {
      const res = await validateCouponPOST(
        makeReq('http://localhost/api/quote/validate-coupon', { method: 'POST', body: c.body })
      );
      const json = (await res.json()) as { errorCode?: string };
      const parsedErr = PresupuestoApiErrorSchema.safeParse(json);
      record(c.id, res.status === 400 && json.errorCode === 'INVALID_COUPON' && parsedErr.success, `status=${res.status} code=${json.errorCode}`);
    }

    // Active coupon floor check (if registry has an active coupon)
    const activeCoupons = listActiveAffiliateCoupons();
    if (activeCoupons.length > 0) {
      const activeCode = activeCoupons[0].affiliateCode;
      for (const baseCents of [35000, 40000]) {
        const res = await validateCouponPOST(
          makeReq('http://localhost/api/quote/validate-coupon', {
            method: 'POST',
            body: { code: activeCode, artistSlug: 'edwin-agudelo', baseCents },
          })
        );
        const json = (await res.json()) as { errorCode?: string };
        record(
          `2.6_COUPON_ROUTE_FLOOR_VIOLATION_${baseCents}`,
          res.status === 400 && json.errorCode === 'FLOOR_VIOLATION',
          `code=${activeCode} base=${baseCents} status=${res.status} errorCode=${json.errorCode}`
        );
      }
      const res550 = await validateCouponPOST(
        makeReq('http://localhost/api/quote/validate-coupon', {
          method: 'POST',
          body: { code: activeCode, artistSlug: 'edwin-agudelo', baseCents: 55000 },
        })
      );
      record(`2.7_COUPON_ROUTE_VALID_55000`, res550.status === 200, `status=${res550.status}`);
    } else {
      warn('2.6_NO_ACTIVE_COUPON_IN_DISK_REGISTRY', 'src/data/affiliates_registered.json absent or empty; route-level active coupon FLOOR_VIOLATION skipped (tested at engine level below)');
    }

    // Engine-level anti-picaresca (no Math.min clamping)
    const floor350WithDiscount = computeOptionComparison({
      items: [{ id: 'ed', label: 'Edwin', category: 'musica', providerSlug: 'edwin-agudelo', totalCents: 35000, isEdwinAgudelo: true }],
      optionMode: 'pack_llave_en_mano',
      distanceKm: 0,
      endHour: 22,
      clientProvidesLodging: false,
      discountCents: 20000,
    });
    record(
      '2.8_ENGINE_FLOOR_350_DISCOUNT_REJECTED',
      !floor350WithDiscount.ok && floor350WithDiscount.errorCode === 'FLOOR_VIOLATION',
      JSON.stringify(floor350WithDiscount)
    );

    const floor400WithDiscount = computeOptionComparison({
      items: [{ id: 'ed', label: 'Edwin', category: 'musica', providerSlug: 'edwin-agudelo', totalCents: 40000, isEdwinAgudelo: true }],
      optionMode: 'pack_llave_en_mano',
      distanceKm: 0,
      endHour: 22,
      clientProvidesLodging: false,
      discountCents: 20000,
    });
    record(
      '2.9_ENGINE_FLOOR_400_DISCOUNT_REJECTED',
      !floor400WithDiscount.ok && floor400WithDiscount.errorCode === 'FLOOR_VIOLATION',
      JSON.stringify(floor400WithDiscount)
    );

    const floor34999 = computeOptionComparison({
      items: [{ id: 'ed', label: 'Edwin', category: 'musica', providerSlug: 'edwin-agudelo', totalCents: 34999, isEdwinAgudelo: true }],
      optionMode: 'pack_llave_en_mano',
      distanceKm: 0,
      endHour: 22,
      clientProvidesLodging: false,
      discountCents: 0,
    });
    record(
      '2.10_ENGINE_UNDER_350_REJECTED',
      !floor34999.ok && floor34999.errorCode === 'FLOOR_VIOLATION',
      JSON.stringify(floor34999)
    );

    const nonEdwinPackNegativeGuard = computeOptionComparison({
      items: [{ id: 'finca-micro', label: 'Finca Micro', category: 'finca', totalCents: 20000, isEdwinAgudelo: false }],
      optionMode: 'pack_llave_en_mano',
      distanceKm: 0,
      endHour: 22,
      clientProvidesLodging: false,
      discountCents: 20000, // 20000 * 0.95 = 19000 -> 19000 - 20000 = -1000 < 0
    });
    record(
      '2.11_NON_EDWIN_PACK_COUPON_NON_NEGATIVE',
      !nonEdwinPackNegativeGuard.ok && nonEdwinPackNegativeGuard.errorCode === 'INVALID_COUPON',
      JSON.stringify(nonEdwinPackNegativeGuard)
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. FAIL-CLOSED GATE & IMMUTABILITY PROBES
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n── 3. FAIL-CLOSED GATE & IMMUTABILITY PROBES ──');
  {
    const pdfNoCred = await dossierPdfGET(makeReq('http://localhost/api/dossier/pdf'));
    const jPdfNoCred = (await pdfNoCred.json()) as { errorCode?: string };
    record(
      '3.1_PDF_NO_CREDENTIAL',
      pdfNoCred.status === 401 && jPdfNoCred.errorCode === 'PAYMENT_REQUIRED',
      `status=${pdfNoCred.status} code=${jPdfNoCred.errorCode}`
    );

    const pdfBareLocation = await dossierPdfGET(makeReq('http://localhost/api/dossier/pdf?location=Madrid&total=1450'));
    const jPdfBare = (await pdfBareLocation.json()) as { errorCode?: string };
    record(
      '3.2_PDF_BARE_LOCATION',
      pdfBareLocation.status === 401 && jPdfBare.errorCode === 'PAYMENT_REQUIRED',
      `status=${pdfBareLocation.status} code=${jPdfBare.errorCode}`
    );

    const pdfInvalidSession = await dossierPdfGET(makeReq('http://localhost/api/dossier/pdf?session_id=cs_test_forged_0000'));
    const jPdfInvalidSession = (await pdfInvalidSession.json()) as { errorCode?: string };
    if (!dbReachable && pdfInvalidSession.status === 503 && jPdfInvalidSession.errorCode === 'SERVICE_UNAVAILABLE') {
      warn(
        '3.3_PDF_INVALID_STRIPE_SESSION',
        'Returned 503 SERVICE_UNAVAILABLE (fail-closed) because prisma.commissionLedger lookup runs before Stripe session check and DB is unreachable'
      );
    } else {
      record(
        '3.3_PDF_INVALID_STRIPE_SESSION',
        (pdfInvalidSession.status === 401 || pdfInvalidSession.status === 403) && jPdfInvalidSession.errorCode === 'PAYMENT_REQUIRED',
        `status=${pdfInvalidSession.status} code=${jPdfInvalidSession.errorCode}`
      );
    }

    const pdfUnsignedSig = await dossierPdfGET(makeReq('http://localhost/api/dossier/pdf?sigId=sig_forged_123'));
    const jPdfUnsignedSig = (await pdfUnsignedSig.json()) as { errorCode?: string };
    record(
      '3.4_PDF_SIG_WITHOUT_SIGNED_TRUE',
      pdfUnsignedSig.status === 401 && jPdfUnsignedSig.errorCode === 'PAYMENT_REQUIRED',
      `status=${pdfUnsignedSig.status} code=${jPdfUnsignedSig.errorCode}`
    );

    const callNoToken = await quotesLockPATCH(
      makeReq('http://localhost/api/quotes/lock', { method: 'PATCH', body: { action: 'REQUEST_PRODUCER_CALL' } })
    );
    const jCallNoToken = (await callNoToken.json()) as { errorCode?: string };
    record(
      '3.5_CALL_NO_TOKEN',
      callNoToken.status === 401 && jCallNoToken.errorCode === 'PAYMENT_REQUIRED',
      `status=${callNoToken.status} code=${jCallNoToken.errorCode}`
    );

    const confirmInvalidSession = await quotesLockPATCH(
      makeReq('http://localhost/api/quotes/lock', {
        method: 'PATCH',
        body: { action: 'CONFIRM_PAYMENT', stripeSessionId: 'cs_test_forged_999999' },
      })
    );
    const jConfirmInvalid = (await confirmInvalidSession.json()) as { errorCode?: string };
    record(
      '3.6_CONFIRM_PAYMENT_INVALID_SESSION',
      confirmInvalidSession.status === 403 && jConfirmInvalid.errorCode === 'PAYMENT_REQUIRED',
      `status=${confirmInvalidSession.status} code=${jConfirmInvalid.errorCode}`
    );

    if (dbReachable) {
      const pdfUnknownToken = await dossierPdfGET(makeReq(`http://localhost/api/dossier/pdf?token=earq_forged_${RUN_ID}`));
      const jPdfUnknownToken = (await pdfUnknownToken.json()) as { errorCode?: string };
      record(
        '3.7_PDF_FORGED_UNKNOWN_TOKEN',
        pdfUnknownToken.status === 401 && jPdfUnknownToken.errorCode === 'PAYMENT_REQUIRED',
        `status=${pdfUnknownToken.status} code=${jPdfUnknownToken.errorCode}`
      );

      const pdfUnknownSig = await dossierPdfGET(makeReq(`http://localhost/api/dossier/pdf?sigId=sig_forged_${RUN_ID}&signed=true`));
      const jPdfUnknownSig = (await pdfUnknownSig.json()) as { errorCode?: string };
      record(
        '3.8_PDF_FORGED_SIG_ID',
        pdfUnknownSig.status === 403 && jPdfUnknownSig.errorCode === 'PAYMENT_REQUIRED',
        `status=${pdfUnknownSig.status} code=${jPdfUnknownSig.errorCode}`
      );

      // Create real unpaid quote in DB and test gates
      const createRes = await quotesLockPOST(
        makeReq('http://localhost/api/quotes/lock', {
          method: 'POST',
          body: makeQuotePayload({ exploring: true, eventDate: '' }),
        })
      );
      const createJson = (await createRes.json()) as { quoteToken?: string; quoteId?: string };
      const unpaidToken = createJson.quoteToken ?? '';
      if (unpaidToken) createdQuoteTokens.push(unpaidToken);

      const pdfUnpaid = await dossierPdfGET(makeReq(`http://localhost/api/dossier/pdf?token=${encodeURIComponent(unpaidToken)}`));
      const jPdfUnpaid = (await pdfUnpaid.json()) as { errorCode?: string };
      record(
        '3.9_PDF_UNPAID_PROPOSAL_TOKEN',
        pdfUnpaid.status === 403 && jPdfUnpaid.errorCode === 'PAYMENT_REQUIRED',
        `status=${pdfUnpaid.status} code=${jPdfUnpaid.errorCode}`
      );

      const callUnpaid = await quotesLockPATCH(
        makeReq('http://localhost/api/quotes/lock', {
          method: 'PATCH',
          body: { action: 'REQUEST_PRODUCER_CALL', quoteToken: unpaidToken },
        })
      );
      const jCallUnpaid = (await callUnpaid.json()) as { errorCode?: string };
      record(
        '3.10_CALL_UNPAID_PROPOSAL_TOKEN',
        callUnpaid.status === 403 && jCallUnpaid.errorCode === 'PAYMENT_REQUIRED',
        `status=${callUnpaid.status} code=${jCallUnpaid.errorCode}`
      );

      // Mark proposal as pagado_aprobado in DB (strictly for probe, cleaned up in finally) and verify immutability + unlock
      if (unpaidToken) {
        await prisma.proposal.update({
          where: { token: unpaidToken },
          data: { status: 'pagado_aprobado', closedAt: new Date() },
        });

        const patchRelink = await quotesLockPATCH(
          makeReq('http://localhost/api/quotes/lock', {
            method: 'PATCH',
            body: {
              action: 'LINK_CHECKOUT_INTENT',
              quoteToken: unpaidToken,
              linkedOrderId: 'HACK-REDUCE',
              linkedPriceLockHash: '0x00',
            },
          })
        );
        const jRelink = (await patchRelink.json()) as { errorCode?: string };
        record(
          '3.11_IMMUTABILITY_POST_PAYMENT_LINK_REJECTED',
          patchRelink.status === 400 && jRelink.errorCode === 'OUT_OF_BOUNDS_QUOTE',
          `status=${patchRelink.status} code=${jRelink.errorCode}`
        );

        const patchAdjustArbitrary = await quotesLockPATCH(
          makeReq('http://localhost/api/quotes/lock', {
            method: 'PATCH',
            body: {
              action: 'ADJUST_PRICE_DOWN',
              quoteToken: unpaidToken,
              totalCents: 100,
            },
          })
        );
        const jAdjustArbitrary = (await patchAdjustArbitrary.json()) as { errorCode?: string };
        record(
          '3.12_IMMUTABILITY_POST_PAYMENT_DOWNWARD_ACTION_REJECTED',
          patchAdjustArbitrary.status === 400 && jAdjustArbitrary.errorCode === 'OUT_OF_BOUNDS_QUOTE',
          `status=${patchAdjustArbitrary.status} code=${jAdjustArbitrary.errorCode}`
        );

        const pdfPaid = await dossierPdfGET(makeReq(`http://localhost/api/dossier/pdf?token=${encodeURIComponent(unpaidToken)}`));
        const pdfPaidHtml = await pdfPaid.text();
        const pdfJargon = findForbiddenJargon(pdfPaidHtml);
        record(
          '3.13_PDF_PAID_PROPOSAL_UNLOCKED_AND_JARGON_FREE',
          pdfPaid.status === 200 && pdfPaidHtml.includes('PRODUCTORA EAR') && pdfJargon.length === 0,
          `status=${pdfPaid.status} jargon=${pdfJargon.join(',') || 'none'}`
        );
      }

      // 3.14 Committed booking persists past 2h window (no expiry leak)
      const committedSlug = `probe-committed-${RUN_ID}`;
      const committedDate = '2031-12-18';
      const pCommit = makeQuotePayload({
        eventDate: committedDate,
        items: [
          {
            id: 'commit-1',
            label: 'Reserva Confirmada >2h',
            category: 'finca',
            providerSlug: committedSlug,
            totalCents: 200000,
            isEdwinAgudelo: false,
          },
        ],
      });
      const rCommit = await quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: pCommit }));
      const jCommit = (await rCommit.json()) as { quoteToken?: string; idempotencyKey?: string };
      if (jCommit.quoteToken) createdQuoteTokens.push(jCommit.quoteToken);

      if (jCommit.quoteToken && jCommit.idempotencyKey) {
        const past3h = new Date(Date.now() - 3 * 60 * 60 * 1000);
        await prisma.proposal.update({
          where: { token: jCommit.quoteToken },
          data: { status: 'pagado_aprobado', validUntil: past3h, closedAt: past3h },
        });
        await prisma.sagaTransaction.updateMany({
          where: { correlationId: jCommit.idempotencyKey },
          data: { state: 'COMMITTED', timeoutAt: past3h },
        });

        const rCollideAfter2h = await quotesLockPOST(
          makeReq('http://localhost/api/quotes/lock', {
            method: 'POST',
            body: makeQuotePayload({
              eventDate: committedDate,
              items: [
                {
                  id: 'commit-2',
                  label: 'Intento tras 2h',
                  category: 'finca',
                  providerSlug: committedSlug,
                  totalCents: 200000,
                  isEdwinAgudelo: false,
                },
              ],
            }),
          })
        );
        const jCollideAfter2h = (await rCollideAfter2h.json()) as { quoteToken?: string; errorCode?: string };
        if (jCollideAfter2h.quoteToken) createdQuoteTokens.push(jCollideAfter2h.quoteToken);
        record(
          '3.14_COMMITTED_BOOKING_PERSISTS_PAST_2H',
          rCollideAfter2h.status === 409 && jCollideAfter2h.errorCode === 'SLOT_CONFLICT',
          `status=${rCollideAfter2h.status} code=${jCollideAfter2h.errorCode}`
        );
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. CONCURRENCY & IDEMPOTENCY PROBES (DB REACHABLE)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n── 4. CONCURRENCY & IDEMPOTENCY PROBES ──');
  if (!dbReachable) {
    warn('4.0_DB_UNREACHABLE', 'PostgreSQL not reachable in this shell; concurrency & idempotency DB probes skipped');
  } else {
    // 4.1 Simultaneous POST /api/quotes/lock with SAME idempotencyKey
    const sharedKey = `probe-idem-${RUN_ID}-${crypto.randomUUID().slice(0, 8)}`;
    createdIdempotencyKeys.push(sharedKey);
    const samePayload = makeQuotePayload({
      idempotencyKey: sharedKey,
      eventDate: '2031-10-12',
      items: [
        {
          id: 'conc-idem-1',
          label: 'Edwin Agudelo Gala',
          category: 'musica',
          providerSlug: `probe-artist-idem-${RUN_ID}`,
          totalCents: 55000,
          isEdwinAgudelo: false,
        },
      ],
    });
    const [resA, resB] = await Promise.all([
      quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: samePayload })),
      quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: samePayload })),
    ]);
    const [jsonA, jsonB] = (await Promise.all([resA.json(), resB.json()])) as Array<{
      ok?: boolean;
      idempotentReplay?: boolean;
      quoteToken?: string;
      quoteId?: string;
    }>;
    if (jsonA.quoteToken) createdQuoteTokens.push(jsonA.quoteToken);
    if (jsonB.quoteToken && jsonB.quoteToken !== jsonA.quoteToken) createdQuoteTokens.push(jsonB.quoteToken);

    const dbCount = await prisma.proposal.count({ where: { templateId: sharedKey } });
    const oneCreatedOneReplay =
      (jsonA.idempotentReplay === false && jsonB.idempotentReplay === true) ||
      (jsonA.idempotentReplay === true && jsonB.idempotentReplay === false);
    record(
      '4.1_CONCURRENT_SAME_IDEMPOTENCY_KEY',
      resA.status === 200 &&
        resB.status === 200 &&
        Boolean(jsonA.quoteToken) &&
        jsonA.quoteToken === jsonB.quoteToken &&
        oneCreatedOneReplay &&
        dbCount === 1,
      `statuses=${resA.status}/${resB.status} tokens=${jsonA.quoteToken}/${jsonB.quoteToken} replays=${jsonA.idempotentReplay}/${jsonB.idempotentReplay} dbCount=${dbCount}`
    );

    // 4.2 Simultaneous POST /api/quotes/lock with DIFFERENT idempotencyKeys for SAME artist/date
    const conflictDate = '2031-11-22';
    const conflictSlug = `probe-artist-conflict-${RUN_ID}`;
    const p1 = makeQuotePayload({
      eventDate: conflictDate,
      items: [
        {
          id: 'conc-1',
          label: 'Actuación Exclusiva',
          category: 'musica',
          providerSlug: conflictSlug,
          totalCents: 55000,
          isEdwinAgudelo: false,
        },
      ],
    });
    const p2 = makeQuotePayload({
      eventDate: conflictDate,
      items: [
        {
          id: 'conc-2',
          label: 'Actuación Exclusiva',
          category: 'musica',
          providerSlug: conflictSlug,
          totalCents: 55000,
          isEdwinAgudelo: false,
        },
      ],
    });
    const [cRes1, cRes2] = await Promise.all([
      quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: p1 })),
      quotesLockPOST(makeReq('http://localhost/api/quotes/lock', { method: 'POST', body: p2 })),
    ]);
    const [cJson1, cJson2] = (await Promise.all([cRes1.json(), cRes2.json()])) as Array<{
      ok?: boolean;
      errorCode?: string;
      quoteToken?: string;
      alternatives?: string[];
    }>;
    if (cJson1.quoteToken) createdQuoteTokens.push(cJson1.quoteToken);
    if (cJson2.quoteToken) createdQuoteTokens.push(cJson2.quoteToken);

    const statuses = [cRes1.status, cRes2.status].sort((a, b) => a - b);
    const winner = cRes1.status === 200 ? cJson1 : cJson2;
    const loser = cRes1.status === 409 ? cJson1 : cJson2;
    record(
      '4.2_CONCURRENT_SLOT_CONFLICT',
      statuses[0] === 200 &&
        statuses[1] === 409 &&
        loser.errorCode === 'SLOT_CONFLICT' &&
        Array.isArray(loser.alternatives) &&
        loser.alternatives.length > 0 &&
        CreateQuoteResponseSchema.safeParse(winner).success,
      `statuses=${cRes1.status}/${cRes2.status} loserCode=${loser.errorCode} alts=${loser.alternatives?.length ?? 0}`
    );

    // 4.3 GET /api/quotes/lock?token=<winner>
    if (winner.quoteToken) {
      const getRes = await quotesLockGET(
        makeReq(`http://localhost/api/quotes/lock?token=${encodeURIComponent(winner.quoteToken)}`)
      );
      const getJson = (await getRes.json()) as { ok?: boolean; pdfUnlocked?: boolean; callUnlocked?: boolean };
      record(
        '4.3_GET_QUOTE_SHARE_LINK',
        getRes.status === 200 && getJson.ok === true && getJson.pdfUnlocked === false && getJson.callUnlocked === false,
        `status=${getRes.status} pdfUnlocked=${getJson.pdfUnlocked} callUnlocked=${getJson.callUnlocked}`
      );
    }

    // 4.4 Simultaneous POST /api/reservar/multi-lock with DIFFERENT idempotencyKeys for SAME provider/date
    const mlKey1 = `probe-ml-c1-${RUN_ID}-${crypto.randomUUID().slice(0, 6)}`;
    const mlKey2 = `probe-ml-c2-${RUN_ID}-${crypto.randomUUID().slice(0, 6)}`;
    createdIdempotencyKeys.push(mlKey1, mlKey2);
    const mlSlug = `probe-ml-provider-${RUN_ID}`;
    const mlDate = '2031-12-05';
    const makeMlBody = (ik: string) => ({
      idempotencyKey: ik,
      eventDate: mlDate,
      eventProvince: 'Madrid',
      pax: 120,
      roleContext: 'boda',
      items: [
        {
          providerSlug: mlSlug,
          providerName: 'Proveedor Concurrente',
          category: 'finca',
          province: 'Madrid',
          totalServiceCents: 250000,
          providerRequiredDepositCents: 10000,
        },
      ],
    });
    const [mlRes1, mlRes2] = await Promise.all([
      multiLockPOST(makeReq('http://localhost/api/reservar/multi-lock', { method: 'POST', body: makeMlBody(mlKey1) })),
      multiLockPOST(makeReq('http://localhost/api/reservar/multi-lock', { method: 'POST', body: makeMlBody(mlKey2) })),
    ]);
    const [mlJson1, mlJson2] = (await Promise.all([mlRes1.json(), mlRes2.json()])) as Array<{
      errorCode?: string;
    }>;
    const mlStatuses = [mlRes1.status, mlRes2.status].sort((a, b) => a - b);
    const mlLoser = mlRes1.status === 409 ? mlJson1 : mlJson2;
    record(
      '4.4_CONCURRENT_MULTI_LOCK_SLOT_CONFLICT',
      mlStatuses[0] === 200 && mlStatuses[1] === 409 && mlLoser.errorCode === 'SLOT_CONFLICT',
      `statuses=${mlRes1.status}/${mlRes2.status} loserCode=${mlLoser.errorCode}`
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. JARGON & PII SWEEP
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n── 5. JARGON & PII SWEEP ──');
  {
    const travel = computeTravelAndLodging(240, 2, false);
    const acoustic = computeAcousticGuidance(150, true);
    const b2g = evaluateB2gLcsp('b2g', 1500000);
    const cmp = computeOptionComparison({
      items: [
        { id: '1', label: 'Finca Elegante', category: 'finca', totalCents: 300000, isEdwinAgudelo: false },
        { id: '2', label: 'Edwin Agudelo', category: 'musica', providerSlug: 'edwin-agudelo', totalCents: 55000, isEdwinAgudelo: true },
      ],
      optionMode: 'pack_llave_en_mano',
      distanceKm: 240,
      endHour: 2,
      clientProvidesLodging: false,
    });
    const routing = resolvePaymentRouting({
      roleContext: 'empresa',
      exploring: false,
      baseCents: 350000,
      totalCents: 423500,
      hasEdwinAgudelo: true,
      depositCents: 37500,
    });
    const blackBox = matchBlackBoxPack({
      occasion: 'boda',
      date: '2027-06-19',
      provinceOrLocation: 'Madrid',
      pax: 120,
      targetBudgetEur: 12000,
    });

    checkNoJargonDeep('5.1_JARGON_ENGINE_OUTPUTS', { travel, acoustic, b2g, cmp, routing, blackBox });
    assertNoForbiddenJargon(JSON.stringify({ travel, acoustic, b2g, cmp, routing, blackBox }), 'engine');

    const matchRes = await matchProvidersGET(makeReq('http://localhost/api/proveedores/match?provincia=Madrid&pax=100'));
    const matchJson = await matchRes.json();
    const matchValid = MatchProvidersResponseSchema.safeParse(matchJson);
    record('5.2_MATCH_PROVIDERS_SCHEMA_200', matchRes.status === 200 && matchValid.success, `status=${matchRes.status}`);
    checkNoJargonDeep('5.3_JARGON_MATCH_PROVIDERS_RESPONSE', matchJson);

    // PII sweep on VerifactuN8nPayloadSchema
    const baseVerifactu = {
      event: 'quote.verifactu_registered' as const,
      idempotencyKey: `probe-pii-${RUN_ID}`,
      traceId: crypto.randomUUID(),
      quoteToken: 'earq_pii123456',
      roleContext: 'boda' as const,
      occasion: 'boda' as const,
      province: 'Madrid',
      eventDate: '2031-08-19',
      baseCents: 100000,
      vatCents: 21000,
      totalCents: 121000,
      depositCents: 10000,
      verifactuEligible: true as const,
      centralitaControl: '+34 693 693 048',
    };
    const cleanOk = VerifactuN8nPayloadSchema.safeParse(baseVerifactu).success;
    const piiFields = ['email', 'phone', 'clientEmail', 'clientPhone', 'clientName', 'customerEmail', 'ip'];
    const piiRejectedAll = piiFields.every(
      (field) => !VerifactuN8nPayloadSchema.safeParse({ ...baseVerifactu, [field]: 'pii@test.com' }).success
    );
    record(
      '5.4_VERIFACTU_STRICT_REJECTS_PII',
      cleanOk && piiRejectedAll,
      `cleanOk=${cleanOk} piiRejectedAll=${piiRejectedAll}`
    );
  }
}

run()
  .catch((err: unknown) => {
    console.error('CHALLENGER_PROBE_CRASH:', err);
    outcomes.push({
      id: 'UNHANDLED_CRASH',
      status: 'FAIL',
      detail: err instanceof Error ? err.message : 'UNKNOWN',
    });
  })
  .finally(async () => {
    await cleanupTestDbRecords();
    await prisma.$disconnect().catch(() => undefined);

    const passCount = outcomes.filter((o) => o.status === 'PASS').length;
    const warnCount = outcomes.filter((o) => o.status === 'WARN').length;
    const failCount = outcomes.filter((o) => o.status === 'FAIL').length;

    console.log(`\nSUMMARY: PASS=${passCount} WARN=${warnCount} FAIL=${failCount}`);
    if (failCount > 0) {
      process.exit(1);
    }
    process.exit(0);
  });
