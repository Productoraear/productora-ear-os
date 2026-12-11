#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS V2 — ADVERSARIAL VERIFICATION SUITE: M3 B2B 2PC, BUY BOX & ESCROW
 * ════════════════════════════════════════════════════════════════════════════
 * Empirical verification of Probes 1–6 in an isolated OS temp directory:
 *   - Zero `: any`
 *   - Zero repo `.data/` pollution (`EAR_OFFLINE_B2B_ORDERS_STORE` in os.tmpdir())
 *   - Offline deterministic mode (no DB/n8n/external network dependency)
 * ════════════════════════════════════════════════════════════════════════════
 */

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import Stripe from 'stripe';

interface ProbeStats {
  passed: number;
  failed: number;
}

const stats: ProbeStats = { passed: 0, failed: 0 };

async function runCheck(label: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`  [PASS] ${label}`);
    stats.passed += 1;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`  [FAIL] ${label}: ${msg}`);
    stats.failed += 1;
  }
}

function signMetaWebhook(rawBody: string, secret: string): string {
  const digest = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return `sha256=${digest}`;
}

function buildMetaTextPayload(waId: string, messageId: string, text: string): Record<string, unknown> {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'waba-probe',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              contacts: [{ wa_id: waId, profile: { name: 'Probe User' } }],
              messages: [
                {
                  from: waId,
                  id: messageId,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: 'text',
                  text: { body: text },
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

/**
 * Código de rechazo cuando el ledger commissionLedger NO puede persistir (sin
 * base de datos accesible en este entorno). El webhook es fail-closed desde el
 * cierre P0-2 (auditoría AUDIT-STRIPE-READONLY-LIVE-PROBE-2026-12-11): un pago
 * cobrado sin fila contable NO puede responder 200. Con base de datos viva la
 * respuesta vuelve a ser 200.
 */
const LEDGER_PERSIST_FAILED = 'LEDGER_PERSIST_FAILED';

/**
 * ¿La respuesta es el rechazo esperado por indisponibilidad del ledger? Exige
 * el código público exacto, nunca un 500 genérico ni un mensaje interno.
 */
async function isLedgerDegraded(response: Response): Promise<boolean> {
  if (response.status !== 500) return false;
  const body = (await response.json()) as { errorCode?: string };
  return body.errorCode === LEDGER_PERSIST_FAILED;
}

async function main(): Promise<void> {
  const repoOfflineStorePath = path.join(process.cwd(), '.data', 'offline-b2b-orders.json');
  const repoOfflineExistedBefore = fs.existsSync(repoOfflineStorePath);

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ear_m3_b2b_2pc_'));
  const isolatedStorePath = path.join(tempDir, 'offline-b2b-orders.json');

  const prevEnv: Record<string, string | undefined> = {
    EAR_OFFLINE_B2B_ORDERS_STORE: process.env.EAR_OFFLINE_B2B_ORDERS_STORE,
    POSTGRES_PRISMA_URL: process.env.POSTGRES_PRISMA_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    N8N_BASE_URL: process.env.N8N_BASE_URL,
    N8N_WHATSAPP_WEBHOOK_URL: process.env.N8N_WHATSAPP_WEBHOOK_URL,
    BOOKING_TOKEN_SECRET: process.env.BOOKING_TOKEN_SECRET,
    WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET,
    WHATSAPP_WA_REF_SECRET: process.env.WHATSAPP_WA_REF_SECRET,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
  };

  try {
    process.env.EAR_OFFLINE_B2B_ORDERS_STORE = isolatedStorePath;
    delete process.env.POSTGRES_PRISMA_URL;
    delete process.env.DATABASE_URL;
    delete process.env.N8N_WHATSAPP_WEBHOOK_URL;
    process.env.N8N_BASE_URL = 'http://127.0.0.1:1';

    const bookingSecret = 'ear_probe_booking_token_secret_2026';
    const waAppSecret = 'ear_probe_whatsapp_app_secret_2026';
    const waRefSecret = 'ear_probe_whatsapp_wa_ref_secret_2026';
    const stripeSecretKey = 'sk_test_probe_51Adversarial0001';
    const stripeWebhookSecret = 'whsec_probe_51Adversarial0001';

    process.env.BOOKING_TOKEN_SECRET = bookingSecret;
    process.env.WHATSAPP_APP_SECRET = waAppSecret;
    process.env.WHATSAPP_WA_REF_SECRET = waRefSecret;
    process.env.STRIPE_SECRET_KEY = stripeSecretKey;
    process.env.STRIPE_WEBHOOK_SECRET = stripeWebhookSecret;

    const b2bOrch = await import('../src/lib/booking/b2b-orchestration');
    const tokenLib = await import('../src/lib/booking/acceptance-token');
    const waLib = await import('../src/lib/whatsapp/whatsapp-concierge');
    const contractEngine = await import('../src/lib/contracts/smartContractEngine');
    const geoPricer = await import('../src/lib/services/pricing/geo-pricer');
    const fichaProvider = await import('../src/lib/providers/fichaProvider');
    const contractsGenerateRoute = await import('../src/app/api/contracts/generate/route');
    const bookingRequestRoute = await import('../src/app/api/booking/request/route');
    const bookingAcceptRoute = await import('../src/app/api/booking/accept/route');
    const bookingRejectRoute = await import('../src/app/api/booking/reject/route');
    const whatsappWebhookRoute = await import('../src/app/api/webhooks/whatsapp-concierge/route');
    const stripeWebhookRoute = await import('../src/app/api/stripe/webhook/route');

    console.log('--- M3 ADVERSARIAL VERIFICATION (PROBES 1–12, TIER-5 REGRESSION) ---');

    // =========================================================================
    // PROBE 1: Default-Deny POST /api/contracts/generate
    // =========================================================================
    const probe1Order = await b2bOrch.createMultiProviderOrder({
      requestId: 'REQ-P1-001',
      title: 'Festival Bilbao Probe 1',
      eventDate: '2027-08-20',
      eventLocation: 'Bilbao',
      destinationCity: 'Bilbao',
      guestCount: 150,
      clientName: 'Planner Probe',
      clientEmail: 'planner@probe.es',
      clientPhone: '+34600000101',
      lines: [
        {
          id: 'p1-line-1',
          category: 'sonido',
          providerId: 'prov-p1-sound',
          providerName: 'Sonido P1',
          destinationText: 'Bilbao',
          priceEur: 900,
          customDepositEur: 150,
          ackCode: 'P1OK1',
        },
        {
          id: 'p1-line-2',
          category: 'servicios',
          providerId: 'prov-p1-cat',
          providerName: 'Catering P1',
          destinationText: 'Bilbao',
          priceEur: 2000,
          customDepositEur: 200,
          ackCode: 'P1OK2',
        },
      ],
    });
    const probe1OrderId = probe1Order.id ?? 'REQ-P1-001';

    await runCheck('Probe 1a: Forged inline b2bOrder against unconfirmed order -> 409', async () => {
      const req = new NextRequest('http://localhost:3000/api/contracts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: 'REQ-P1-001',
          b2bOrderId: probe1OrderId,
          providerAccepted: true,
          b2bOrder: {
            id: probe1OrderId,
            lines: [
              { id: 'p1-line-1', status: 'CONFIRMED' },
              { id: 'p1-line-2', status: 'CONFIRMED' },
            ],
          },
          client: { name: 'Planner Probe', email: 'planner@probe.es', phone: '+34600000101' },
          provider: { name: 'Sonido P1', email: 'sound@probe.es', phone: '+34600000102' },
          eventDetails: { date: '2027-08-20', location: 'Bilbao', city: 'Bilbao', estimatedPax: 150 },
          baseAmount: 2900,
        }),
      });
      const res = await contractsGenerateRoute.POST(req);
      const data = (await res.json()) as { success?: boolean; code?: string };
      assert.equal(res.status, 409);
      assert.equal(data.success, false);
      assert.equal(data.code, 'DEFAULT_DENY_PENDING_PROVIDER_OK');
    });

    await runCheck('Probe 1b: Unknown requestId & unknown b2bOrderId -> 409', async () => {
      const reqUnknownReq = new NextRequest('http://localhost:3000/api/contracts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: 'REQ-NONEXISTENT-999',
          client: { name: 'Planner', email: 'p@probe.es', phone: '+34600000103' },
          provider: { name: 'Prov', email: 'prov@probe.es', phone: '+34600000104' },
          eventDetails: { date: '2027-08-20', location: 'Bilbao', city: 'Bilbao' },
        }),
      });
      const res1 = await contractsGenerateRoute.POST(reqUnknownReq);
      assert.equal(res1.status, 409);

      const reqUnknownB2b = new NextRequest('http://localhost:3000/api/contracts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: 'REQ-NONEXISTENT-999',
          b2bOrderId: 'B2B-NONEXISTENT-999',
          client: { name: 'Planner', email: 'p@probe.es', phone: '+34600000103' },
          provider: { name: 'Prov', email: 'prov@probe.es', phone: '+34600000104' },
          eventDetails: { date: '2027-08-20', location: 'Bilbao', city: 'Bilbao' },
        }),
      });
      const res2 = await contractsGenerateRoute.POST(reqUnknownB2b);
      assert.equal(res2.status, 409);
    });

    await b2bOrch.recordBookingRequest({
      id: 'REQ-SINGLE-P1',
      requestId: 'REQ-SINGLE-P1',
      providerId: 'prov-single-p1',
      providerName: 'Artista P1',
      category: 'artistas',
      eventDate: '2027-09-01',
      eventLocation: 'Madrid',
      guests: 100,
      budgetEur: 550,
      depositEur: 100,
      clientName: 'Cliente Single',
      clientPhone: '+34600000105',
      status: 'PENDIENTE_PROVEEDOR',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7_200_000).toISOString(),
    });

    await runCheck('Probe 1c: Unconfirmed single BookingRequest -> 409', async () => {
      const req = new NextRequest('http://localhost:3000/api/contracts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: 'REQ-SINGLE-P1',
          providerAccepted: true,
          client: { name: 'Cliente Single', email: 'c@probe.es', phone: '+34600000105' },
          provider: { name: 'Artista P1', email: 'a@probe.es', phone: '+34600000106' },
          eventDetails: { date: '2027-09-01', location: 'Madrid', city: 'Madrid' },
        }),
      });
      const res = await contractsGenerateRoute.POST(req);
      assert.equal(res.status, 409);
    });

    await runCheck('Probe 1d: Succeeds (200, ACCEPTED_BY_PROVIDER) ONLY once all lines CONFIRMED', async () => {
      await b2bOrch.acknowledgeAndPersistB2bLine({
        orderId: probe1OrderId,
        lineId: 'p1-line-1',
        channel: 'PORTAL',
        command: 'OK',
      });
      // Still partial (line 2 PENDING) -> must still return 409
      const reqPartial = new NextRequest('http://localhost:3000/api/contracts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: 'REQ-P1-001',
          b2bOrderId: probe1OrderId,
          client: { name: 'Planner Probe', email: 'planner@probe.es', phone: '+34600000101' },
          provider: { name: 'Sonido P1', email: 'sound@probe.es', phone: '+34600000102' },
          eventDetails: { date: '2027-08-20', location: 'Bilbao', city: 'Bilbao', estimatedPax: 150 },
          baseAmount: 2900,
        }),
      });
      const resPartial = await contractsGenerateRoute.POST(reqPartial);
      assert.equal(resPartial.status, 409);

      // Confirm line 2
      await b2bOrch.acknowledgeAndPersistB2bLine({
        orderId: probe1OrderId,
        lineId: 'p1-line-2',
        channel: 'WHATSAPP',
        command: 'OK P1OK2',
      });

      const reqReady = new NextRequest('http://localhost:3000/api/contracts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: 'REQ-P1-001',
          b2bOrderId: probe1OrderId,
          client: { name: 'Planner Probe', email: 'planner@probe.es', phone: '+34600000101' },
          provider: { name: 'Sonido P1', email: 'sound@probe.es', phone: '+34600000102' },
          eventDetails: { date: '2027-08-20', location: 'Bilbao', city: 'Bilbao', estimatedPax: 150 },
          baseAmount: 2900,
        }),
      });
      const resReady = await contractsGenerateRoute.POST(reqReady);
      const jsonReady = (await resReady.json()) as {
        success?: boolean;
        contract?: { status?: string; sha256Hash?: string };
      };
      assert.equal(resReady.status, 200);
      assert.equal(jsonReady.success, true);
      assert.equal(jsonReady.contract?.status, 'ACCEPTED_BY_PROVIDER');
      assert.match(jsonReady.contract?.sha256Hash ?? '', /^[a-f0-9]{64}$/);
    });

    // =========================================================================
    // PROBE 2: Buy Box Failover ackCode Rotation & PROVIDER_SUPERSEDED
    // =========================================================================
    const probe2Order = await b2bOrch.createMultiProviderOrder({
      requestId: 'REQ-P2-001',
      title: 'Festival Sevilla Probe 2',
      eventDate: '2027-09-15',
      eventLocation: 'Sevilla',
      destinationCity: 'Sevilla',
      guestCount: 180,
      lines: [
        {
          id: 'p2-line-1',
          category: 'sonido',
          providerId: 'prov-p2-init-a',
          providerName: 'Sonido A',
          destinationText: 'Sevilla',
          priceEur: 1100,
          customDepositEur: 150,
          ackCode: 'P2ACKA',
        },
        {
          id: 'p2-line-2',
          category: 'servicios',
          providerId: 'prov-p2-cat-ok',
          providerName: 'Catering B',
          destinationText: 'Sevilla',
          priceEur: 3200,
          customDepositEur: 320,
          ackCode: 'P2ACKB',
        },
      ],
    });
    const probe2OrderId = probe2Order.id ?? 'REQ-P2-001';

    await b2bOrch.acknowledgeAndPersistB2bLine({
      orderId: probe2OrderId,
      lineId: 'p2-line-2',
      channel: 'PORTAL',
      command: 'OK',
    });

    const beforeFailover = await b2bOrch.getB2bOrder(probe2OrderId);
    const line2BeforeJson = JSON.stringify(beforeFailover?.lines.find((l) => l.id === 'p2-line-2'));
    const tokenA = tokenLib.signAcceptanceToken({
      requestId: 'REQ-P2-001',
      providerId: 'prov-p2-init-a',
      timestamp: Date.now(),
      slaMs: tokenLib.B2B_ACCEPTANCE_SLA_MS,
      orderId: probe2OrderId,
      lineId: 'p2-line-1',
    });
    assert.ok(tokenA, 'tokenA must be signed');

    let rotatedProviderId = '';
    await runCheck('Probe 2a: Reject line 1 rotates ackCode, switches provider, preserves confirmed line 2', async () => {
      const res = await bookingRejectRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/reject', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: tokenA, reason: 'RECHAZO' }),
        }),
      );
      const data = (await res.json()) as {
        success?: boolean;
        switched?: boolean;
        newProviderId?: string | null;
        order?: { lines?: Array<{ id: string; providerId: string; ackCode?: string | null }> };
      };
      assert.equal(res.status, 200);
      assert.equal(data.success, true);
      assert.equal(data.switched, true);
      assert.ok(data.newProviderId && data.newProviderId !== 'prov-p2-init-a');
      rotatedProviderId = data.newProviderId;

      const afterOrder = await b2bOrch.getB2bOrder(probe2OrderId);
      const line1After = afterOrder?.lines.find((l) => l.id === 'p2-line-1');
      const line2AfterJson = JSON.stringify(afterOrder?.lines.find((l) => l.id === 'p2-line-2'));
      assert.equal(line2AfterJson, line2BeforeJson);
      assert.ok(line1After?.ackCode && line1After.ackCode !== 'P2ACKA');
    });

    await runCheck('Probe 2b: Stale tokenA on GET/POST accept and POST reject (B2B) -> 409 PROVIDER_SUPERSEDED', async () => {
      const getRes = await bookingAcceptRoute.GET(
        new NextRequest(`http://localhost:3000/api/booking/accept?token=${encodeURIComponent(tokenA)}`),
      );
      const getJson = (await getRes.json()) as { code?: string };
      assert.equal(getRes.status, 409);
      assert.equal(getJson.code, 'PROVIDER_SUPERSEDED');

      const postAcceptRes = await bookingAcceptRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/accept', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: tokenA }),
        }),
      );
      const postAcceptJson = (await postAcceptRes.json()) as { code?: string };
      assert.equal(postAcceptRes.status, 409);
      assert.equal(postAcceptJson.code, 'PROVIDER_SUPERSEDED');

      const postRejectRes = await bookingRejectRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/reject', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: tokenA, reason: 'RECHAZO' }),
        }),
      );
      const postRejectJson = (await postRejectRes.json()) as { code?: string };
      assert.equal(postRejectRes.status, 409);
      assert.equal(postRejectJson.code, 'PROVIDER_SUPERSEDED');
    });

    await runCheck('Probe 2c: Stale token on single-booking GET/POST accept & POST reject -> 409 PROVIDER_SUPERSEDED', async () => {
      await b2bOrch.recordBookingRequest({
        id: 'REQ-SINGLE-P2',
        requestId: 'REQ-SINGLE-P2',
        providerId: 'prov-single-old',
        providerName: 'Sonido Old',
        category: 'sonido',
        eventDate: '2027-10-10',
        eventLocation: 'Madrid',
        guests: 120,
        budgetEur: 800,
        depositEur: 120,
        clientName: 'Cliente P2',
        clientPhone: '+34600000201',
        status: 'PENDIENTE_PROVEEDOR',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7_200_000).toISOString(),
      });
      const singleTokenOld = tokenLib.signAcceptanceToken({
        requestId: 'REQ-SINGLE-P2',
        providerId: 'prov-single-old',
        timestamp: Date.now(),
      });
      assert.ok(singleTokenOld);

      const rejectOldRes = await bookingRejectRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/reject', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: singleTokenOld, reason: 'RECHAZO' }),
        }),
      );
      assert.equal(rejectOldRes.status, 200);

      const getStale = await bookingAcceptRoute.GET(
        new NextRequest(`http://localhost:3000/api/booking/accept?token=${encodeURIComponent(singleTokenOld)}`),
      );
      assert.equal(getStale.status, 409);
      assert.equal(((await getStale.json()) as { code?: string }).code, 'PROVIDER_SUPERSEDED');

      const postAcceptStale = await bookingAcceptRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/accept', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: singleTokenOld }),
        }),
      );
      assert.equal(postAcceptStale.status, 409);
      assert.equal(((await postAcceptStale.json()) as { code?: string }).code, 'PROVIDER_SUPERSEDED');

      const postRejectStale = await bookingRejectRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/reject', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: singleTokenOld, reason: 'RECHAZO' }),
        }),
      );
      assert.equal(postRejectStale.status, 409);
      assert.equal(((await postRejectStale.json()) as { code?: string }).code, 'PROVIDER_SUPERSEDED');
    });

    await runCheck('Probe 2d: Stale WhatsApp "OK P2ACKA" -> ackProcessed: false, ACK_CODE_NOT_FOUND, createsStripeSession: false', async () => {
      const bodyStr = JSON.stringify(buildMetaTextPayload('34600000222', 'wamid-stale-ack-1', 'OK P2ACKA'));
      const res = await whatsappWebhookRoute.POST(
        new Request('http://localhost:3000/api/webhooks/whatsapp-concierge', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-hub-signature-256': signMetaWebhook(bodyStr, waAppSecret),
          },
          body: bodyStr,
        }),
      );
      const json = (await res.json()) as {
        ackProcessed?: boolean;
        reason?: string;
        createsStripeSession?: boolean;
      };
      assert.equal(res.status, 200);
      assert.equal(json.ackProcessed, false);
      assert.equal(json.reason, 'ACK_CODE_NOT_FOUND');
      assert.equal(json.createsStripeSession, false);
    });

    await runCheck('Probe 2e: Duplicate reject on UNFULFILLED line -> 409 B2B_LINE_NOT_PENDING (NOT 500)', async () => {
      const exhaustedOrder = await b2bOrch.createMultiProviderOrder({
        requestId: 'REQ-P2-EXH',
        title: 'Order Exhausted Probe',
        eventDate: '2027-09-20',
        eventLocation: 'Madrid',
        destinationCity: 'Madrid',
        lines: [
          {
            id: 'p2-exh-line',
            category: 'sonido',
            providerId: 'prov-last-candidate',
            destinationText: 'Madrid',
            priceEur: 500,
          },
        ],
      });
      const exhId = exhaustedOrder.id ?? 'REQ-P2-EXH';
      const loadedExh = await b2bOrch.getB2bOrder(exhId);
      assert.ok(loadedExh);
      loadedExh.lines[0].status = 'UNFULFILLED';
      await b2bOrch.persistB2bOrderUpdate(loadedExh, {
        lineId: 'p2-exh-line',
        action: 'FORCE_UNFULFILLED_TEST',
        actor: 'PROBE',
      });

      const dupRejectRes = await bookingRejectRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/reject', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            orderId: exhId,
            lineId: 'p2-exh-line',
            providerId: 'prov-last-candidate',
            reason: 'RECHAZO',
          }),
        }),
      );
      const dupJson = (await dupRejectRes.json()) as { code?: string; success?: boolean };
      assert.equal(dupRejectRes.status, 409);
      assert.equal(dupJson.success, false);
      assert.equal(dupJson.code, 'B2B_LINE_NOT_PENDING');
    });

    await runCheck('Probe 2f: Unauthenticated reject omitting BOTH token and providerId -> 400/401', async () => {
      const unauthRes = await bookingRejectRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/reject', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            orderId: probe2OrderId,
            lineId: 'p2-line-1',
            reason: 'RECHAZO',
          }),
        }),
      );
      const unauthJson = (await unauthRes.json()) as { code?: string; success?: boolean };
      assert.ok(unauthRes.status === 400 || unauthRes.status === 401, `Expected 400/401, got ${unauthRes.status}`);
      assert.equal(unauthJson.success, false);
      assert.equal(unauthJson.code, 'TOKEN_OR_PROVIDER_REQUIRED');
    });

    // =========================================================================
    // PROBE 3: Deposit Tamper Protection POST /api/booking/accept
    // =========================================================================
    await runCheck('Probe 3: Client customDepositEur/Pct/confirmedFeeEur tamper ignored; persisted 250 EUR & >= 100 EUR floor enforced', async () => {
      const p3Order = await b2bOrch.createMultiProviderOrder({
        requestId: 'REQ-P3-001',
        title: 'Deposit Tamper Order',
        eventDate: '2027-10-01',
        eventLocation: 'Valencia',
        destinationCity: 'Valencia',
        lines: [
          {
            id: 'p3-line-1',
            category: 'sonido',
            providerId: 'prov-p3-sound',
            destinationText: 'Valencia',
            priceEur: 1200,
            customDepositEur: 250,
            ackCode: 'P3OK1',
          },
        ],
      });
      const p3OrderId = p3Order.id ?? 'REQ-P3-001';
      const p3Token = tokenLib.signAcceptanceToken({
        requestId: 'REQ-P3-001',
        providerId: 'prov-p3-sound',
        timestamp: Date.now(),
        slaMs: tokenLib.B2B_ACCEPTANCE_SLA_MS,
        orderId: p3OrderId,
        lineId: 'p3-line-1',
      });
      assert.ok(p3Token);

      const res = await bookingAcceptRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/accept', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            token: p3Token,
            customDepositEur: 100,
            customDepositPct: 5,
            confirmedFeeEur: 50,
          }),
        }),
      );
      const json = (await res.json()) as { success?: boolean; depositAmountEur?: number };
      assert.equal(res.status, 200);
      assert.equal(json.success, true);
      assert.equal(json.depositAmountEur, 250);

      // Verify constitutional floor >= 100 EUR on single request with low persisted deposit
      await b2bOrch.recordBookingRequest({
        id: 'REQ-P3-FLOOR',
        requestId: 'REQ-P3-FLOOR',
        providerId: 'prov-p3-floor',
        providerName: 'Proveedor Floor',
        category: 'artistas',
        eventDate: '2027-10-05',
        eventLocation: 'Toledo',
        guests: 80,
        budgetEur: 400,
        depositEur: 40,
        clientName: 'Cliente Floor',
        clientPhone: '+34600000302',
        status: 'PENDIENTE_PROVEEDOR',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7_200_000).toISOString(),
      });
      const floorToken = tokenLib.signAcceptanceToken({
        requestId: 'REQ-P3-FLOOR',
        providerId: 'prov-p3-floor',
        timestamp: Date.now(),
      });
      assert.ok(floorToken);
      const floorRes = await bookingAcceptRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/accept', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            token: floorToken,
            customDepositEur: 20,
            customDepositPct: 1,
          }),
        }),
      );
      const floorJson = (await floorRes.json()) as { success?: boolean; depositAmountEur?: number };
      assert.equal(floorRes.status, 200);
      assert.equal(floorJson.depositAmountEur, 100);
    });

    // =========================================================================
    // PROBE 4: WhatsApp Bare Command, Inactive-Line Filter & M4 ASIN Preservation
    // =========================================================================
    await runCheck('Probe 4a: >1 PENDING lines + bare "OK" -> ackProcessed: false, ACK_CODE_REQUIRED, createsStripeSession: false', async () => {
      // probe2Order currently has p2-line-1 PENDING (rotatedProviderId) + create another PENDING order
      await b2bOrch.createMultiProviderOrder({
        requestId: 'REQ-P4-MULTI',
        title: 'Multi Pending Probe 4',
        eventDate: '2027-11-01',
        eventLocation: 'Madrid',
        destinationCity: 'Madrid',
        lines: [
          { id: 'p4-l1', category: 'sonido', providerId: 'prov-p4-1', priceEur: 600, ackCode: 'P4A1' },
          { id: 'p4-l2', category: 'servicios', providerId: 'prov-p4-2', priceEur: 900, ackCode: 'P4A2' },
        ],
      });

      const bodyStr = JSON.stringify(buildMetaTextPayload('34600000401', 'wamid-bare-multi', 'OK'));
      const res = await whatsappWebhookRoute.POST(
        new Request('http://localhost:3000/api/webhooks/whatsapp-concierge', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-hub-signature-256': signMetaWebhook(bodyStr, waAppSecret),
          },
          body: bodyStr,
        }),
      );
      const json = (await res.json()) as {
        ackProcessed?: boolean;
        reason?: string;
        createsStripeSession?: boolean;
      };
      assert.equal(res.status, 200);
      assert.equal(json.ackProcessed, false);
      assert.equal(json.reason, 'ACK_CODE_REQUIRED');
      assert.equal(json.createsStripeSession, false);
    });

    await runCheck('Probe 4b: Unauthenticated bare "OK" rejected (ACK_CODE_REQUIRED) even with 1 PENDING line; authenticated providerPhoneWaRef succeeds', async () => {
      // Confirm p2-line-1 and p4-l1 so ONLY p4-l2 remains PENDING across the entire store
      await b2bOrch.acknowledgeAndPersistB2bLine({
        orderId: probe2OrderId,
        lineId: 'p2-line-1',
        channel: 'PORTAL',
        command: 'OK',
      });
      await b2bOrch.acknowledgeAndPersistB2bLine({
        orderId: 'REQ-P4-MULTI',
        lineId: 'p4-l1',
        channel: 'PORTAL',
        command: 'OK',
      });
      assert.ok(rotatedProviderId.length > 0);

      // Unauthenticated sender texting bare "OK" MUST be rejected with ACK_CODE_REQUIRED
      const unauthBody = JSON.stringify(buildMetaTextPayload('34600000402', 'wamid-bare-single-unauth', 'OK'));
      const unauthRes = await whatsappWebhookRoute.POST(
        new Request('http://localhost:3000/api/webhooks/whatsapp-concierge', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-hub-signature-256': signMetaWebhook(unauthBody, waAppSecret),
          },
          body: unauthBody,
        }),
      );
      const unauthJson = (await unauthRes.json()) as {
        ackProcessed?: boolean;
        reason?: string;
        createsStripeSession?: boolean;
      };
      assert.equal(unauthRes.status, 200);
      assert.equal(unauthJson.ackProcessed, false);
      assert.equal(unauthJson.reason, 'ACK_CODE_REQUIRED');
      assert.equal(unauthJson.createsStripeSession, false);

      const orderStillPartial = await b2bOrch.getB2bOrder('REQ-P4-MULTI');
      assert.equal(orderStillPartial?.lines.find((l) => l.id === 'p4-l2')?.status, 'PENDING');

      // Explicit <CODE> still resolves cleanly
      const codeBody = JSON.stringify(buildMetaTextPayload('34600000402', 'wamid-code-single', 'OK P4A2'));
      const codeRes = await whatsappWebhookRoute.POST(
        new Request('http://localhost:3000/api/webhooks/whatsapp-concierge', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-hub-signature-256': signMetaWebhook(codeBody, waAppSecret),
          },
          body: codeBody,
        }),
      );
      const codeJson = (await codeRes.json()) as {
        ackProcessed?: boolean;
        lineId?: string;
        allConfirmed?: boolean;
        createsStripeSession?: boolean;
      };
      assert.equal(codeRes.status, 200);
      assert.equal(codeJson.ackProcessed, true);
      assert.equal(codeJson.lineId, 'p4-l2');
      assert.equal(codeJson.allConfirmed, true);
      assert.equal(codeJson.createsStripeSession, false);
    });

    await runCheck('Probe 4d: Bare "OK" authenticated via providerPhoneWaRef matches line cleanly', async () => {
      const phoneAuthOrder = await b2bOrch.createMultiProviderOrder({
        requestId: 'REQ-P4-PHONEAUTH',
        title: 'Phone Auth Probe',
        eventDate: '2027-11-15',
        eventLocation: 'Toledo',
        destinationCity: 'Toledo',
        lines: [
          {
            id: 'p4-phone-l1',
            category: 'sonido',
            providerId: 'prov-p4-phone',
            providerPhone: '34600000499',
            priceEur: 700,
            ackCode: 'P4PH1',
          },
        ],
      });
      const phoneBody = JSON.stringify(buildMetaTextPayload('34600000499', 'wamid-bare-phone-auth', 'OK'));
      const phoneRes = await whatsappWebhookRoute.POST(
        new Request('http://localhost:3000/api/webhooks/whatsapp-concierge', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-hub-signature-256': signMetaWebhook(phoneBody, waAppSecret),
          },
          body: phoneBody,
        }),
      );
      const phoneJson = (await phoneRes.json()) as {
        ackProcessed?: boolean;
        orderId?: string;
        lineId?: string;
        allConfirmed?: boolean;
      };
      assert.equal(phoneRes.status, 200);
      assert.equal(phoneJson.ackProcessed, true);
      assert.equal(phoneJson.orderId, phoneAuthOrder.id);
      assert.equal(phoneJson.lineId, 'p4-phone-l1');
      assert.equal(phoneJson.allConfirmed, true);
    });

    await runCheck('Probe 4c: Customer sentence "OK, quiero boda para 120 pax" does NOT trigger 2PC & preserves M4 ASIN', async () => {
      const bodyStr = JSON.stringify(
        buildMetaTextPayload('34600000403', 'wamid-customer-ok', 'OK, quiero boda para 120 pax'),
      );
      const res = await whatsappWebhookRoute.POST(
        new Request('http://localhost:3000/api/webhooks/whatsapp-concierge', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-hub-signature-256': signMetaWebhook(bodyStr, waAppSecret),
          },
          body: bodyStr,
        }),
      );
      const json = (await res.json()) as {
        ackProcessed?: boolean;
        createsStripeSession?: boolean;
        replyText?: string;
      };
      assert.equal(res.status, 200);
      assert.equal(json.ackProcessed, undefined);
      assert.equal(json.createsStripeSession, false);
      assert.ok((json.replyText ?? '').length > 0);

      const handoffUrl = waLib.buildWhatsAppHandoffUrl('34693693048', {
        pax: 120,
        city: 'Bilbao',
        asin: 'EAR-ASIN-ART-EDWIN_AGUDELO',
      });
      const decoded = decodeURIComponent(handoffUrl);
      assert.ok(handoffUrl.includes('&ref=EAR-ASIN-ART-EDWIN_AGUDELO'));
      assert.ok(decoded.includes('[Ref: EAR-ASIN-ART-EDWIN_AGUDELO]'));
    });

    // =========================================================================
    // PROBE 5: acknowledgeBookingLine Guard on REJECTED / UNFULFILLED / EXPIRED
    // =========================================================================
    await runCheck('Probe 5: acknowledgeBookingLine throws B2B_LINE_NOT_PENDING on REJECTED, UNFULFILLED, EXPIRED', () => {
      for (const badStatus of ['REJECTED', 'UNFULFILLED', 'EXPIRED']) {
        assert.throws(
          () => {
            b2bOrch.acknowledgeBookingLine({
              order: {
                id: 'ord-guard-p5',
                lines: [{ id: 'l-bad', providerId: 'p-1', status: badStatus, ackCode: 'OKP5' }],
              },
              lineId: 'l-bad',
              channel: 'WHATSAPP',
              command: 'OK OKP5',
            });
          },
          (err: unknown) => err instanceof Error && err.message.includes('B2B_LINE_NOT_PENDING'),
          `Expected B2B_LINE_NOT_PENDING for status ${badStatus}`,
        );
      }
    });

    // =========================================================================
    // PROBE 6: POST /api/stripe/webhook B2B_FESTIVAL_2PC_ESCROW (Zero Race!)
    // =========================================================================
    const probe6Order = await b2bOrch.createMultiProviderOrder({
      requestId: 'REQ-P6-ESCROW',
      title: 'Escrow Race Verification Order',
      eventDate: '2027-12-01',
      eventLocation: 'Madrid',
      destinationCity: 'Madrid',
      guestCount: 200,
      lines: [
        {
          id: 'p6-line-1',
          category: 'artistas',
          providerId: 'prov-p6-1',
          priceEur: 1500,
          customDepositEur: 250,
          ackCode: 'P6OK1',
        },
      ],
    });
    const probe6OrderId = probe6Order.id ?? 'REQ-P6-ESCROW';
    await b2bOrch.acknowledgeAndPersistB2bLine({
      orderId: probe6OrderId,
      lineId: 'p6-line-1',
      channel: 'PORTAL',
      command: 'OK',
    });

    const stripeSessionId = 'cs_test_b2b_escrow_probe6_001';
    const webhookPayloadObj = {
      id: 'evt_test_b2b_escrow_probe6_001',
      object: 'event',
      api_version: '2026-07-29.dahlia',
      created: Math.floor(Date.now() / 1000),
      livemode: false,
      type: 'checkout.session.completed',
      data: {
        object: {
          id: stripeSessionId,
          object: 'checkout.session',
          amount_total: 25000,
          currency: 'eur',
          customer_email: 'planner-escrow@probe.es',
          customer_details: { email: 'planner-escrow@probe.es' },
          metadata: {
            tipo: 'B2B_FESTIVAL_2PC_ESCROW',
            b2bOrderId: probe6OrderId,
            requestId: 'REQ-P6-ESCROW',
            totalEstimado: '1500',
            depositEur: '250',
          },
        },
      },
    };
    const webhookRawBody = JSON.stringify(webhookPayloadObj);
    const stripeSigHeader = Stripe.webhooks.generateTestHeaderString({
      payload: webhookRawBody,
      secret: stripeWebhookSecret,
    });

    await runCheck('Probe 6a: Signed Stripe webhook updates B2bOrder to PAID_ESCROW synchronously before returning 200 (0 setTimeout)', async () => {
      const res = await stripeWebhookRoute.POST(
        new NextRequest('http://localhost:3000/api/stripe/webhook', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'stripe-signature': stripeSigHeader,
          },
          body: webhookRawBody,
        }),
      );

      // El sujeto del probe es el 2PC: la orden B2B debe quedar en PAID_ESCROW
      // de forma SÍNCRONA. La fila del ledger commissionLedger es un requisito
      // independiente: si este entorno no tiene base de datos accesible, el
      // webhook es fail-closed (500 LEDGER_PERSIST_FAILED) pero la liquidación
      // B2B igualmente se ejecutó antes de cerrar la petición.
      const degraded = await isLedgerDegraded(res);
      if (degraded) {
        console.log('    [NOTA] Ledger no persiste en este entorno: webhook fail-closed (500 LEDGER_PERSIST_FAILED). Se valida la transición B2B.');
      } else {
        const json = (await res.json()) as { received?: boolean };
        assert.equal(res.status, 200);
        assert.equal(json.received, true);
      }

      // Immediate synchronous check (NO setTimeout delay!)
      const orderAfter = await b2bOrch.getB2bOrder(probe6OrderId);
      assert.equal(orderAfter?.status, 'PAID_ESCROW');
      assert.equal(orderAfter?.stripeSessionId, stripeSessionId);

      const persistedRaw = JSON.parse(fs.readFileSync(isolatedStorePath, 'utf8')) as {
        auditLogs?: Array<{ orderId: string; action: string; actor: string }>;
      };
      const escrowLogs = (persistedRaw.auditLogs ?? []).filter(
        (a) => a.orderId === probe6OrderId && a.action === 'B2B_ESCROW_PAID',
      );
      assert.equal(escrowLogs.length, 1);
      assert.equal(escrowLogs[0]?.actor, 'STRIPE');
    });

    await runCheck('Probe 6b: Re-sending identical Stripe webhook event is idempotent', async () => {
      const retrySigHeader = Stripe.webhooks.generateTestHeaderString({
        payload: webhookRawBody,
        secret: stripeWebhookSecret,
      });
      const res = await stripeWebhookRoute.POST(
        new NextRequest('http://localhost:3000/api/stripe/webhook', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'stripe-signature': retrySigHeader,
          },
          body: webhookRawBody,
        }),
      );
      const json = (await res.json()) as { received?: boolean };
      // Idempotencia del 2PC: el estado y el log de auditoría no se duplican. Si
      // el ledger no es persistible en este entorno, la respuesta es el rechazo
      // público fail-closed en lugar del acuse 200.
      const degraded = res.status === 500 && json.errorCode === 'LEDGER_PERSIST_FAILED';
      if (!degraded) {
        assert.equal(res.status, 200);
        assert.equal(json.received, true);
      } else {
        console.log('    [NOTA] Ledger no persiste en este entorno: reintento fail-closed (500 LEDGER_PERSIST_FAILED). Se valida la idempotencia B2B.');
      }

      const orderAfterRetry = await b2bOrch.getB2bOrder(probe6OrderId);
      assert.equal(orderAfterRetry?.status, 'PAID_ESCROW');
      assert.equal(orderAfterRetry?.stripeSessionId, stripeSessionId);

      const persistedRaw = JSON.parse(fs.readFileSync(isolatedStorePath, 'utf8')) as {
        auditLogs?: Array<{ orderId: string; action: string }>;
      };
      const escrowLogs = (persistedRaw.auditLogs ?? []).filter(
        (a) => a.orderId === probe6OrderId && a.action === 'B2B_ESCROW_PAID',
      );
      assert.equal(escrowLogs.length, 1, 'Idempotent retry must not duplicate B2B_ESCROW_PAID audit log');
    });

    // =========================================================================
    // PROBE 7 (P0-1): Contract Tampering, Mismatch & PAID_ESCROW Immutability
    // =========================================================================
    await runCheck('Probe 7a: POST /api/contracts/generate rejects mismatched b2bOrderId & requestId with 409', async () => {
      const req = new NextRequest('http://localhost:3000/api/contracts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: 'REQ-SPOOFED-999',
          b2bOrderId: probe1OrderId,
          client: { name: 'Planner Probe', email: 'planner@probe.es', phone: '+34600000101' },
          provider: { name: 'Sonido P1', email: 'sound@probe.es', phone: '+34600000102' },
          eventDetails: { date: '2027-08-20', location: 'Bilbao', city: 'Bilbao', estimatedPax: 150 },
        }),
      });
      const res = await contractsGenerateRoute.POST(req);
      const json = (await res.json()) as { success?: boolean; code?: string };
      assert.equal(res.status, 409);
      assert.equal(json.success, false);
      assert.equal(json.code, 'B2B_ORDER_REQUEST_MISMATCH');
    });

    await runCheck('Probe 7b: POST /api/contracts/generate ignores tampered baseAmount=1 & depositPaid=1, using persisted 2900/350', async () => {
      const req = new NextRequest('http://localhost:3000/api/contracts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: 'REQ-P1-001',
          b2bOrderId: probe1OrderId,
          baseAmount: 1,
          depositPaid: 1,
          customDepositEur: 1,
          client: { name: 'Planner Probe', email: 'planner@probe.es', phone: '+34600000101' },
          provider: { name: 'Sonido P1', email: 'sound@probe.es', phone: '+34600000102' },
          eventDetails: { date: '2027-08-20', location: 'Bilbao', city: 'Bilbao', estimatedPax: 150 },
        }),
      });
      const res = await contractsGenerateRoute.POST(req);
      const json = (await res.json()) as {
        success?: boolean;
        contract?: { financials?: { baseAmount?: number; depositDeducted?: number } };
      };
      assert.equal(res.status, 200);
      assert.equal(json.success, true);
      assert.equal(json.contract?.financials?.baseAmount, 2900);
      assert.equal(json.contract?.financials?.depositDeducted, 350);
    });

    await runCheck('Probe 7c: smartContractEngine.calculateContractFinancials prevents sub-100 EUR deposit bypass', () => {
      const fin = contractEngine.calculateContractFinancials(1, 1);
      assert.ok(fin.baseAmount >= 100, `Expected baseAmount >= 100, got ${fin.baseAmount}`);
      assert.ok(fin.depositDeducted >= 100, `Expected depositDeducted >= 100, got ${fin.depositDeducted}`);
    });

    await runCheck('Probe 7d: POST /api/contracts/generate post-PAID_ESCROW never downgrades PAID_ESCROW to CONTRACT_ISSUED', async () => {
      const req = new NextRequest('http://localhost:3000/api/contracts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          requestId: 'REQ-P6-ESCROW',
          b2bOrderId: probe6OrderId,
          client: { name: 'Escrow Planner', email: 'planner-escrow@probe.es', phone: '+34600000601' },
          provider: { name: 'Prov P6', email: 'p6@probe.es', phone: '+34600000602' },
          eventDetails: { date: '2027-12-01', location: 'Madrid', city: 'Madrid', estimatedPax: 200 },
        }),
      });
      const res = await contractsGenerateRoute.POST(req);
      assert.equal(res.status, 200);
      const orderAfter = await b2bOrch.getB2bOrder(probe6OrderId);
      assert.equal(orderAfter?.status, 'PAID_ESCROW');
      assert.ok(orderAfter?.contractId);
    });

    // =========================================================================
    // PROBE 8 (P0-2): Bare RECHAZO Hijack Rejection & Post-Escrow 2PC Lock
    // =========================================================================
    await runCheck('Probe 8a: Unauthenticated bare "RECHAZO" cannot hijack sole PENDING line -> ACK_CODE_REQUIRED', async () => {
      const p8Order = await b2bOrch.createMultiProviderOrder({
        requestId: 'REQ-P8-HIJACK',
        title: 'Hijack Guard Order',
        eventDate: '2027-12-10',
        eventLocation: 'Madrid',
        destinationCity: 'Madrid',
        lines: [
          {
            id: 'p8-line-1',
            category: 'sonido',
            providerId: 'prov-p8-real',
            providerPhone: '34600000801',
            priceEur: 800,
            ackCode: 'P8OK1',
          },
        ],
      });
      const attackerBody = JSON.stringify(buildMetaTextPayload('34699999999', 'wamid-attacker-reject', 'RECHAZO'));
      const res = await whatsappWebhookRoute.POST(
        new Request('http://localhost:3000/api/webhooks/whatsapp-concierge', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-hub-signature-256': signMetaWebhook(attackerBody, waAppSecret),
          },
          body: attackerBody,
        }),
      );
      const json = (await res.json()) as { ackProcessed?: boolean; reason?: string; switched?: boolean };
      assert.equal(res.status, 200);
      assert.equal(json.ackProcessed, false);
      assert.equal(json.reason, 'ACK_CODE_REQUIRED');
      const after = await b2bOrch.getB2bOrder(p8Order.id ?? 'REQ-P8-HIJACK');
      assert.equal(after?.lines[0]?.providerId, 'prov-p8-real');
      assert.equal(after?.lines[0]?.status, 'PENDING');
    });

    await runCheck('Probe 8b: Replay "OK <CODE>" & POST /api/booking/accept on PAID_ESCROW order are frozen (no downgrade)', async () => {
      const waReplayBody = JSON.stringify(buildMetaTextPayload('34600000602', 'wamid-escrow-replay', 'OK P6OK1'));
      const waRes = await whatsappWebhookRoute.POST(
        new Request('http://localhost:3000/api/webhooks/whatsapp-concierge', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-hub-signature-256': signMetaWebhook(waReplayBody, waAppSecret),
          },
          body: waReplayBody,
        }),
      );
      const waJson = (await waRes.json()) as { ackProcessed?: boolean };
      assert.equal(waRes.status, 200);
      assert.equal(waJson.ackProcessed, false);

      const acceptTokenP6 = tokenLib.signAcceptanceToken({
        requestId: 'REQ-P6-ESCROW',
        providerId: 'prov-p6-1',
        timestamp: Date.now(),
        slaMs: tokenLib.B2B_ACCEPTANCE_SLA_MS,
        orderId: probe6OrderId,
        lineId: 'p6-line-1',
      });
      assert.ok(acceptTokenP6);
      const acceptRes = await bookingAcceptRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/accept', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: acceptTokenP6 }),
        }),
      );
      const acceptJson = (await acceptRes.json()) as { code?: string };
      assert.equal(acceptRes.status, 409);
      assert.equal(acceptJson.code, 'B2B_ORDER_LOCKED');

      assert.throws(
        () =>
          b2bOrch.acknowledgeBookingLine({
            order: {
              id: probe6OrderId,
              status: 'PAID_ESCROW',
              lines: [{ id: 'p6-line-1', providerId: 'prov-p6-1', status: 'CONFIRMED', ackCode: 'P6OK1' }],
            },
            lineId: 'p6-line-1',
            channel: 'WHATSAPP',
            command: 'OK P6OK1',
          }),
        (err: unknown) => err instanceof Error && err.message.includes('B2B_ORDER_LOCKED'),
      );

      const finalOrder = await b2bOrch.getB2bOrder(probe6OrderId);
      assert.equal(finalOrder?.status, 'PAID_ESCROW');
    });

    // =========================================================================
    // PROBE 9 (P1-3): Concurrent Multi-Line Acks (Zero Lost Updates)
    // =========================================================================
    await runCheck('Probe 9: Concurrent acknowledgeAndPersistB2bLine across 3 lines loses zero confirmations', async () => {
      const concOrder = await b2bOrch.createMultiProviderOrder({
        requestId: 'REQ-P9-CONC',
        title: 'Concurrent Multi-Line Order',
        eventDate: '2027-12-15',
        eventLocation: 'Madrid',
        destinationCity: 'Madrid',
        lines: [
          { id: 'c-l1', category: 'sonido', providerId: 'p-c1', priceEur: 500, ackCode: 'C9OK1' },
          { id: 'c-l2', category: 'iluminacion', providerId: 'p-c2', priceEur: 600, ackCode: 'C9OK2' },
          { id: 'c-l3', category: 'servicios', providerId: 'p-c3', priceEur: 700, ackCode: 'C9OK3' },
        ],
      });
      const concId = concOrder.id ?? 'REQ-P9-CONC';

      await Promise.all([
        b2bOrch.acknowledgeAndPersistB2bLine({
          orderId: concId,
          lineId: 'c-l1',
          channel: 'WHATSAPP',
          command: 'OK C9OK1',
        }),
        b2bOrch.acknowledgeAndPersistB2bLine({
          orderId: concId,
          lineId: 'c-l2',
          channel: 'PORTAL',
          command: 'OK C9OK2',
        }),
        b2bOrch.acknowledgeAndPersistB2bLine({
          orderId: concId,
          lineId: 'c-l3',
          channel: 'WHATSAPP',
          command: 'OK C9OK3',
        }),
      ]);

      const after = await b2bOrch.getB2bOrder(concId);
      assert.ok(after);
      assert.equal(after.status, 'CONFIRMED');
      assert.equal(after.lines.filter((l) => l.status === 'CONFIRMED').length, 3);
    });

    // =========================================================================
    // PROBE 10 (P1-5): 80/10/10 Split Exact Cent Reconciliation
    // =========================================================================
    await runCheck('Probe 10: 80/10/10 split reconciles to the exact cent on prime/fractional totals', async () => {
      for (const sampleBase of [350, 353.33, 100.06, 999.99, 1234.57]) {
        const fin = contractEngine.calculateContractFinancials(sampleBase, 100);
        const sumCents =
          Math.round(fin.split.artistNet * 100) +
          Math.round(fin.split.earOsNet * 100) +
          Math.round(fin.split.vimumeNet * 100);
        assert.equal(sumCents, Math.round(fin.baseAmount * 100), `Contract split drift on ${sampleBase}`);
      }

      const geoQuote = await geoPricer.calculateEdwinAgudeloFormatPricing({
        destination: { lat: 39.469907, lng: -0.376288 },
        musiciansCount: 5,
      });
      const geoSplitCents =
        Math.round(geoQuote.split.providerAmount * 100) +
        Math.round(geoQuote.split.platformEarAmount * 100) +
        Math.round(geoQuote.split.affiliateVimumeAmount * 100);
      assert.equal(geoSplitCents, Math.round(geoQuote.totalAmount * 100), 'geo-pricer split cent drift');
    });

    // =========================================================================
    // PROBE 11 (P1-6): Under-Payment Escrow, customDepositPct<=100, Idempotent Accept & Reject Guard
    // =========================================================================
    await runCheck('Probe 11a: Stripe webhook rejects under-payment (< order.depositTotalEur) & unconfirmed B2B orders', async () => {
      const underOrder = await b2bOrch.createMultiProviderOrder({
        requestId: 'REQ-P11-UNDER',
        title: 'Underpayment Guard Order',
        eventDate: '2027-12-20',
        eventLocation: 'Madrid',
        destinationCity: 'Madrid',
        lines: [
          { id: 'u-l1', category: 'sonido', providerId: 'p-u1', priceEur: 2000, customDepositEur: 350, ackCode: 'U11OK' },
        ],
      });
      const underId = underOrder.id ?? 'REQ-P11-UNDER';

      // Unconfirmed order webhook -> must NOT set PAID_ESCROW
      const unconfPayload = JSON.stringify({
        id: 'evt_p11_unconf',
        object: 'event',
        api_version: '2026-07-29.dahlia',
        created: Math.floor(Date.now() / 1000),
        livemode: false,
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_p11_unconf',
            object: 'checkout.session',
            amount_total: 35000,
            currency: 'eur',
            customer_email: 'u@probe.es',
            metadata: { tipo: 'B2B_FESTIVAL_2PC_ESCROW', b2bOrderId: underId, requestId: 'REQ-P11-UNDER' },
          },
        },
      });
      await stripeWebhookRoute.POST(
        new NextRequest('http://localhost:3000/api/stripe/webhook', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'stripe-signature': Stripe.webhooks.generateTestHeaderString({ payload: unconfPayload, secret: stripeWebhookSecret }),
          },
          body: unconfPayload,
        }),
      );
      assert.equal((await b2bOrch.getB2bOrder(underId))?.status, 'PENDING_ACK');

      // Confirm line, then pay only 100 EUR instead of required 350 EUR -> must NOT set PAID_ESCROW
      await b2bOrch.acknowledgeAndPersistB2bLine({ orderId: underId, lineId: 'u-l1', channel: 'PORTAL', command: 'OK' });
      const underPayPayload = JSON.stringify({
        id: 'evt_p11_underpay',
        object: 'event',
        api_version: '2026-07-29.dahlia',
        created: Math.floor(Date.now() / 1000),
        livemode: false,
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_p11_underpay',
            object: 'checkout.session',
            amount_total: 10000,
            currency: 'eur',
            customer_email: 'u@probe.es',
            metadata: { tipo: 'B2B_FESTIVAL_2PC_ESCROW', b2bOrderId: underId, requestId: 'REQ-P11-UNDER' },
          },
        },
      });
      await stripeWebhookRoute.POST(
        new NextRequest('http://localhost:3000/api/stripe/webhook', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'stripe-signature': Stripe.webhooks.generateTestHeaderString({ payload: underPayPayload, secret: stripeWebhookSecret }),
          },
          body: underPayPayload,
        }),
      );
      assert.equal((await b2bOrch.getB2bOrder(underId))?.status, 'CONFIRMED');
    });

    await runCheck('Probe 11b: POST /api/booking/request enforces customDepositPct <= 100 (422)', async () => {
      const req = new NextRequest('http://localhost:3000/api/booking/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerId: 'prov-pct-test',
          providerName: 'Proveedor PCT',
          category: 'sonido',
          eventDate: '2027-12-28',
          eventLocation: 'Madrid',
          guests: 100,
          budgetEur: 1000,
          customDepositPct: 150,
          clientName: 'Cliente PCT',
          clientPhone: '+34600000999',
        }),
      });
      const res = await bookingRequestRoute.POST(req);
      const json = (await res.json()) as { invalidFields?: string[] };
      assert.equal(res.status, 422);
      assert.ok(json.invalidFields?.includes('customDepositPct'));
    });

    await runCheck('Probe 11c: POST /api/booking/accept idempotent B2B retry reuses checkoutUrl', async () => {
      const idemOrder = await b2bOrch.createMultiProviderOrder({
        requestId: 'REQ-P11-IDEM',
        title: 'Idempotent Checkout Reuse',
        eventDate: '2027-12-22',
        eventLocation: 'Madrid',
        destinationCity: 'Madrid',
        lines: [{ id: 'idem-l1', category: 'sonido', providerId: 'prov-idem', priceEur: 900, customDepositEur: 180 }],
      });
      const idemId = idemOrder.id ?? 'REQ-P11-IDEM';
      const idemToken = tokenLib.signAcceptanceToken({
        requestId: 'REQ-P11-IDEM',
        providerId: 'prov-idem',
        timestamp: Date.now(),
        slaMs: tokenLib.B2B_ACCEPTANCE_SLA_MS,
        orderId: idemId,
        lineId: 'idem-l1',
      });
      assert.ok(idemToken);

      const firstRes = await bookingAcceptRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/accept', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: idemToken }),
        }),
      );
      const firstJson = (await firstRes.json()) as { checkoutUrl?: string; allConfirmed?: boolean };
      assert.equal(firstRes.status, 200);
      assert.equal(firstJson.allConfirmed, true);
      assert.ok(firstJson.checkoutUrl?.includes('format=B2B') && firstJson.checkoutUrl.includes('deposit=180'));

      const secondRes = await bookingAcceptRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/accept', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: idemToken }),
        }),
      );
      const secondJson = (await secondRes.json()) as { checkoutUrl?: string };
      assert.equal(secondRes.status, 200);
      assert.equal(secondJson.checkoutUrl, firstJson.checkoutUrl);
    });

    await runCheck('Probe 11d: POST /api/booking/reject rejects already REJECTED_BY_PROVIDER / EXPIRADO single booking with 409', async () => {
      await b2bOrch.recordBookingRequest({
        id: 'REQ-P11-REJECTED',
        requestId: 'REQ-P11-REJECTED',
        providerId: 'prov-p11-rej',
        providerName: 'Proveedor Rej',
        category: 'sonido',
        eventDate: '2027-12-25',
        eventLocation: 'Madrid',
        guests: 80,
        budgetEur: 600,
        depositEur: 100,
        clientName: 'Cliente Rej',
        clientPhone: '+34600000991',
        status: 'REJECTED_BY_PROVIDER',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7_200_000).toISOString(),
      });
      const tok = tokenLib.signAcceptanceToken({
        requestId: 'REQ-P11-REJECTED',
        providerId: 'prov-p11-rej',
        timestamp: Date.now(),
      });
      assert.ok(tok);
      const res = await bookingRejectRoute.POST(
        new NextRequest('http://localhost:3000/api/booking/reject', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: tok, reason: 'RECHAZO' }),
        }),
      );
      const json = (await res.json()) as { code?: string };
      assert.equal(res.status, 409);
      assert.equal(json.code, 'BOOKING_NOT_PENDING');
    });

    // =========================================================================
    // PROBE 12 (P2-8): Real-ID Buy Box Pool Exhaustion (exhausted: true)
    // =========================================================================
    await runCheck('Probe 12: resolveBuyBoxFallback with all real sonido provider IDs excluded returns exhausted: true', () => {
      const realSoundFichas = fichaProvider.listFichasForBuyBox({
        onlyVerified: true,
        categories: ['sonido'],
      });
      assert.ok(realSoundFichas.length > 0, 'Expected real verified sonido fichas in catalog');
      const allRealIds = realSoundFichas.map((f) => f.key);
      const fallback = b2bOrch.resolveBuyBoxFallback({
        line: {
          id: 'p12-exhaust-line',
          category: 'sonido',
          providerId: allRealIds[0],
          destinationText: 'Teruel',
          excludeProviderIds: allRealIds,
        },
        reason: 'RECHAZO',
      });
      assert.equal(fallback.exhausted, true);
      assert.equal(fallback.ok, false);
      assert.equal(fallback.newProviderId, null);
    });

    // Verify repo .data/offline-b2b-orders.json was NOT touched by our isolated run
    if (!repoOfflineExistedBefore) {
      await runCheck('Repo cleanliness: .data/offline-b2b-orders.json remains absent', () => {
        assert.equal(fs.existsSync(repoOfflineStorePath), false);
      });
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  }

  console.log(`\nM3_B2B_2PC_SUMMARY: PASS=${stats.passed} FAIL=${stats.failed}`);
  if (stats.failed > 0) {
    process.exit(1);
  }
}

void main().catch((err: unknown) => {
  console.error('FATAL:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
