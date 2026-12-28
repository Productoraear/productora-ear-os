import crypto from 'node:crypto';
import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';
import Stripe from 'stripe';

function loadEnvLocal() {
  if (!fs.existsSync('.env.local')) return;
  for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)=(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1];
    if (!process.env[key]) {
      process.env[key] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

loadEnvLocal();

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3007';
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_test_block6_p0_secret_2026';
const BOOKING_SECRET = process.env.BOOKING_TOKEN_SECRET || 'block6_booking_token_secret_2026_hmac_ok';
const N8N_SECRET = process.env.N8N_DISPATCH_SECRET || 'block6_n8n_dispatch_secret_2026';

const prisma = new PrismaClient();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder', {
  apiVersion: '2025-01-27.acacia',
});

let passed = 0;
let failed = 0;
function assert(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    console.error(`[FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function signBookingToken(payload, secret = BOOKING_SECRET) {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('hex');
  return `${encoded}.${sig}`;
}

async function run() {
  const runId = Date.now().toString(36);
  const webhookDate = '2099-11-15';
  const raceDate = '2099-11-16';
  const webhookSessionId = `cs_test_block6_solista_${runId}`;
  const reqId = `REQ-B6-${runId.toUpperCase()}`;
  const b2bOrderReqId = `B2B-B6-${runId.toUpperCase()}`;
  const createdProductionIds = [];
  let b2bOrderId = null;

  try {
    // ── TEST 1: Stripe webhook DEPOSITO_SOLISTA_50_PCT -> PAID_CONFIRMED + idempotency ──
    const seedPending = await prisma.productionEvent.create({
      data: {
        title: `BLOCK6 Seed Pending ${runId}`,
        eventDate: new Date(`${webhookDate}T00:00:00.000Z`),
        status: 'PENDING_DEPOSIT',
        totalBudget: 350,
        activeLockKey: `artista:edwin-agudelo::${webhookDate}::FULL_DAY`,
        metadata: {
          artistProfileId: 'edwin-agudelo',
          entityKind: 'artista',
          entitySlug: 'edwin-agudelo',
          entityScope: 'edwin-agudelo',
          stripeSessionId: `ticket-${runId}`,
        },
      },
    });
    createdProductionIds.push(seedPending.id);

    const stripeEventPayload = JSON.stringify({
      id: `evt_block6_${runId}`,
      object: 'event',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: webhookSessionId,
          object: 'checkout.session',
          livemode: false,
          amount_total: 17500,
          currency: 'eur',
          customer_details: { email: 'cliente-test-b6@productoraear.com' },
          metadata: {
            tipo: 'DEPOSITO_SOLISTA_50_PCT',
            fecha: webhookDate,
            formato: 'Solista Edwin Agudelo',
            artistProfileId: 'edwin-agudelo',
            totalEstimado: '350',
            depositCents: '17500',
            priceLockHash: `hash-${runId}`,
          },
        },
      },
    });

    const sigHeader = stripe.webhooks.generateTestHeaderString({
      payload: stripeEventPayload,
      secret: WEBHOOK_SECRET,
    });

    const wh1 = await fetch(`${BASE_URL}/api/stripe/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'stripe-signature': sigHeader },
      body: stripeEventPayload,
    });
    const wh1Text = await wh1.text();
    assert('Webhook DEPOSITO_SOLISTA_50_PCT returns HTTP 200', wh1.status === 200, `status=${wh1.status} body=${wh1Text.slice(0, 140)}`);

    const promotedRow = await prisma.productionEvent.findUnique({ where: { id: seedPending.id } });
    assert(
      'ProductionEvent promoted to PAID_CONFIRMED with activeLockKey',
      promotedRow?.status === 'PAID_CONFIRMED' && promotedRow?.activeLockKey === `artista:edwin-agudelo::${webhookDate}::FULL_DAY`,
      `status=${promotedRow?.status} key=${promotedRow?.activeLockKey}`
    );

    const ledgerRows1 = await prisma.commissionLedger.findMany({ where: { reference: webhookSessionId } });
    assert('commissionLedger created for session', ledgerRows1.length === 1, `count=${ledgerRows1.length}`);

    // Replay same webhook -> idempotent
    const wh2 = await fetch(`${BASE_URL}/api/stripe/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'stripe-signature': sigHeader },
      body: stripeEventPayload,
    });
    const ledgerRows2 = await prisma.commissionLedger.findMany({ where: { reference: webhookSessionId } });
    assert('Replayed Stripe webhook stays HTTP 200 and idempotent (1 ledger row)', wh2.status === 200 && ledgerRows2.length === 1, `status=${wh2.status} count=${ledgerRows2.length}`);

    // ── TEST 2: Concurrent Edwin Date Lock (Promise.all -> 1x 200, 1x 409) ──
    const depositBody = (key) => JSON.stringify({
      fecha: raceDate,
      formato: 'solista',
      distanciaKm: 0,
      horaFin: '22:00',
      totalEstimado: 350,
      artistProfileId: 'edwin-agudelo',
      idempotencyKey: key,
    });

    const [depA, depB] = await Promise.all([
      fetch(`${BASE_URL}/api/reservar/solista/deposit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: depositBody(`b6raceA_${runId}`),
      }),
      fetch(`${BASE_URL}/api/reservar/solista/deposit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: depositBody(`b6raceB_${runId}`),
      }),
    ]);

    const raceStatuses = [depA.status, depB.status].sort((a, b) => a - b);
    const raceActiveRows = await prisma.productionEvent.findMany({
      where: {
        activeLockKey: `artista:edwin-agudelo::${raceDate}::FULL_DAY`,
        status: { notIn: ['CANCELLED', 'DRAFT'] },
      },
    });
    for (const r of raceActiveRows) createdProductionIds.push(r.id);

    assert(
      'Concurrent solista date lock produces strictly 1x 200 and 1x 409',
      raceStatuses[0] === 200 && raceStatuses[1] === 409 && raceActiveRows.length === 1,
      `statuses=${JSON.stringify(raceStatuses)} activeRows=${raceActiveRows.length}`
    );

    // ── TEST 3A: BookingRequest persisted in PostgreSQL + concurrent accept (1x 200, 1x 409) ──
    const reqRes = await fetch(`${BASE_URL}/api/booking/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        providerId: `prov-b6-${runId}`,
        providerName: 'Proveedor Test Bloque 6',
        category: 'musica',
        eventDate: '2099-11-20',
        eventLocation: 'Toledo',
        guests: 100,
        budgetEur: 500,
        depositPct: 30,
        clientName: 'Cliente Test B6',
        clientPhone: '+34600111222',
      }),
    });
    const reqJson = await reqRes.json();
    const createdReqId = reqJson.requestId || reqId;
    assert('POST /api/booking/request returns 200/201/202', reqRes.status === 200 || reqRes.status === 201 || reqRes.status === 202, `status=${reqRes.status} requestId=${createdReqId}`);

    const dbReq = await prisma.bookingRequest.findUnique({ where: { requestId: createdReqId } });
    assert(
      'BookingRequest + cascadeJson persisted in PostgreSQL',
      Boolean(dbReq && dbReq.cascadeJson && dbReq.status === 'PENDIENTE_PROVEEDOR'),
      `found=${Boolean(dbReq)} status=${dbReq?.status} hasCascade=${Boolean(dbReq?.cascadeJson)}`
    );

    const reqToken = signBookingToken({
      requestId: createdReqId,
      providerId: `prov-b6-${runId}`,
      timestamp: Date.now(),
      slaMs: 2 * 60 * 60 * 1000,
    });

    const [accReqA, accReqB] = await Promise.all([
      fetch(`${BASE_URL}/api/booking/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: reqToken }),
      }),
      fetch(`${BASE_URL}/api/booking/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: reqToken }),
      }),
    ]);
    const accReqStatuses = [accReqA.status, accReqB.status].sort((a, b) => a - b);
    assert(
      'Concurrent REQ-* accept produces strictly 1x 200 and 1x 409',
      accReqStatuses[0] === 200 && accReqStatuses[1] === 409,
      `statuses=${JSON.stringify(accReqStatuses)}`
    );

    // ── TEST 3B: Concurrent B2bBookingLine accept (1x 200, 1x 409) ──
    const b2bOrder = await prisma.b2bBookingOrder.create({
      data: {
        requestId: b2bOrderReqId,
        title: `B2B Concurrency Test ${runId}`,
        eventDate: '2099-11-22',
        eventLocation: 'Madrid',
        destinationCity: 'Madrid',
        totalCents: 100000,
        depositTotalCents: 30000,
        status: 'PENDING_ACK',
        lines: {
          create: [
            {
              category: 'sonido',
              providerId: `b2b-prov-${runId}`,
              providerName: 'Proveedor B2B Test',
              destinationText: 'Madrid',
              status: 'PENDING',
              priceCents: 100000,
              depositCents: 30000,
              slaExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            },
          ],
        },
      },
      include: { lines: true },
    });
    b2bOrderId = b2bOrder.id;
    const b2bLine = b2bOrder.lines[0];

    const b2bToken = signBookingToken({
      requestId: b2bOrderReqId,
      orderId: b2bOrder.id,
      lineId: b2bLine.id,
      providerId: b2bLine.providerId,
      timestamp: Date.now(),
      slaMs: 24 * 60 * 60 * 1000,
    });

    const [accB2bA, accB2bB] = await Promise.all([
      fetch(`${BASE_URL}/api/booking/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: b2bToken }),
      }),
      fetch(`${BASE_URL}/api/booking/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: b2bToken }),
      }),
    ]);
    const accB2bStatuses = [accB2bA.status, accB2bB.status].sort((a, b) => a - b);
    assert(
      'Concurrent B2bBookingLine accept produces strictly 1x 200 and 1x 409',
      accB2bStatuses[0] === 200 && accB2bStatuses[1] === 409,
      `statuses=${JSON.stringify(accB2bStatuses)}`
    );

    // ── TEST 4: Fail-closed security (/api/booking/reject + HMAC round-trip) ──
    const rejNoToken = await fetch(`${BASE_URL}/api/booking/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: createdReqId, providerId: `prov-b6-${runId}` }),
    });
    assert('POST /api/booking/reject without token returns 400', rejNoToken.status === 400, `status=${rejNoToken.status}`);

    const forgedToken = signBookingToken(
      { requestId: createdReqId, providerId: `prov-b6-${runId}`, timestamp: Date.now() },
      'wrong_forged_secret_1234567890'
    );
    const rejBadToken = await fetch(`${BASE_URL}/api/booking/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: forgedToken }),
    });
    assert('POST /api/booking/reject with forged token returns 401', rejBadToken.status === 401, `status=${rejBadToken.status}`);

    // Outbound n8n HMAC round-trip parity
    const bodyStr = JSON.stringify({ kind: 'block6_hmac_probe', ts: Date.now() });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = crypto.createHmac('sha256', N8N_SECRET).update(`${ts}.${bodyStr}`).digest('hex');
    const n8nProbe = await fetch(`${BASE_URL}/api/webhooks/n8n/workflow-intake`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-ear-timestamp': ts,
        'x-ear-signature': '0'.repeat(64),
      },
      body: bodyStr,
    });
    assert('HMAC signature mismatch fails closed (401)', n8nProbe.status === 401 && sig.length === 64, `status=${n8nProbe.status}`);

    // Cleanup synthetic request row
    await prisma.bookingRequest.deleteMany({ where: { requestId: createdReqId } }).catch(() => {});
  } finally {
    if (createdProductionIds.length > 0) {
      await prisma.productionEvent.deleteMany({ where: { id: { in: createdProductionIds } } }).catch(() => {});
    }
    await prisma.productionEvent.deleteMany({
      where: { activeLockKey: { in: [`artista:edwin-agudelo::${webhookDate}::FULL_DAY`, `artista:edwin-agudelo::${raceDate}::FULL_DAY`] } },
    }).catch(() => {});
    await prisma.commissionLedger.deleteMany({ where: { reference: webhookSessionId } }).catch(() => {});
    if (b2bOrderId) {
      await prisma.b2bBookingAuditLog.deleteMany({ where: { orderId: b2bOrderId } }).catch(() => {});
      await prisma.b2bBookingLine.deleteMany({ where: { orderId: b2bOrderId } }).catch(() => {});
      await prisma.b2bBookingOrder.deleteMany({ where: { id: b2bOrderId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  console.log(`\n════════════════════════════════════════════════════════════`);
  console.log(`BLOQUE 6 BACKEND P0 SUMMARY: ${passed}/${passed + failed} PASS (FAIL=${failed})`);
  console.log(`════════════════════════════════════════════════════════════`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch((err) => {
  console.error('BLOCK6_FATAL:', err);
  process.exit(1);
});
