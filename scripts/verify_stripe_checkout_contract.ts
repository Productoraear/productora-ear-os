/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS DE CONTRATO · CIRCUITO STRIPE LOCAL (P0-1 / P0-2)
 * ════════════════════════════════════════════════════════════════════════════
 * Cierra en LOCAL el diagnóstico AUDIT-STRIPE-READONLY-LIVE-PROBE-2026-12-11
 * antes de autorizar el paso a Stripe `live`. Todo se prueba EJECUTANDO los
 * handlers reales (`POST` de cada route), no leyendo código con regex.
 *
 * CONTRATOS EXIGIDOS:
 *   1. `/api/payments/checkout` y `/api/payments/create-session`:
 *      `amount=0.004`, `amount=1`, `amount=0` y payload inválido =>
 *      **HTTP 400** con `errorCode` público (cero 422, cero 500).
 *   2. `/api/stripe/webhook` con firma inválida (con un `STRIPE_WEBHOOK_SECRET`
 *      de prueba) => ejecuta `constructEvent`, devuelve **HTTP 400** con
 *      `errorCode` público y NO filtra el detalle criptográfico de Stripe.
 *
 * USO:  npm run verify:stripe-contract
 * Exit: 0 = todos los contratos PASS · 1 = algún contrato roto.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { NextRequest } from 'next/server';
import Stripe from 'stripe';

/** Resultado de una aserción del contrato. */
interface CheckResult {
  readonly id: string;
  readonly label: string;
  readonly ok: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function check(id: string, label: string, ok: boolean, detail: unknown = ''): void {
  results.push({ id, label, ok, detail: String(detail) });
}

/** Cuerpo JSON de la respuesta (nunca lanza: `{}` si no es JSON). */
async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Petición POST con cuerpo crudo a una ruta real de Next. */
function buildRequest(url: string, body: string): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
}

/** ¿El `errorCode` tiene forma de código público (MAYÚSCULAS + guiones bajos)? */
function hasPublicErrorCode(payload: Record<string, unknown>): boolean {
  const code = payload.errorCode;
  return typeof code === 'string' && /^[A-Z][A-Z0-9_]{4,}$/.test(code);
}

/**
 * Aserción común de rechazo: HTTP 400 + `errorCode` público + `ok:false` +
 * ningún texto interno de Stripe arrastrado en el cuerpo.
 */
async function assertPublic400(id: string, label: string, response: Response): Promise<void> {
  const payload = await readJson(response);

  check(
    `${id}.status`,
    `${label} => HTTP 400 (recibido ${response.status})`,
    response.status === 400,
    response.status,
  );
  check(
    `${id}.errorCode`,
    `${label} => errorCode público (${String(payload.errorCode)})`,
    hasPublicErrorCode(payload),
    payload.errorCode,
  );
  check(`${id}.ok`, `${label} => ok:false`, payload.ok === false, payload.ok);

  // Un 400 que arrastre el mensaje interno de Stripe es una fuga (SEC-4).
  const serialized = JSON.stringify(payload).toLowerCase();
  const leaked = serialized.includes('invalid api key') || serialized.includes('webhook error:');
  check(`${id}.no_leak`, `${label} => sin detalle interno de Stripe`, !leaked, leaked ? 'FUGA' : 'limpio');
}

async function runCheckoutContracts(): Promise<void> {
  // `createCheckoutSession` falla fail-closed sin clave legítima. Se inyecta una
  // clave SINTÁCTICA de test: si un importe llegara a la pasarela, el intento de
  // cobro real colapsaría contra la red. Aquí NINGÚN importe es válido, así que
  // todos los casos deben cortarse ANTES de tocar Stripe.
  process.env.STRIPE_SECRET_KEY = 'sk_test_contract_probe_000000000000000000';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_contract_probe_000000000000000000';

  const { POST: checkoutPost } = await import('@/app/api/payments/checkout/route');
  const { POST: createSessionPost } = await import('@/app/api/payments/create-session/route');
  const { POST: setupIntentPost } = await import('@/app/api/payments/setup-intent/route');

  const base = 'http://localhost:3007';

  const checkoutCases: ReadonlyArray<readonly [string, string]> = [
    ['CHK.0.004', JSON.stringify({ orderId: 'EAR-C-1', amount: 0.004, concept: 'Probe' })],
    ['CHK.1', JSON.stringify({ orderId: 'EAR-C-2', amount: 1, concept: 'Probe' })],
    ['CHK.0', JSON.stringify({ orderId: 'EAR-C-3', amount: 0, concept: 'Probe' })],
    ['CHK.JSON', '{ orderId: '],
    ['CHK.NEG', JSON.stringify({ orderId: 'EAR-C-4', amount: -100, concept: 'Probe' })],
    ['CHK.NAN', JSON.stringify({ orderId: 'EAR-C-5', amount: 'NaN', concept: 'Probe' })],
    ['CHK.TXT', JSON.stringify({ orderId: 'EAR-C-6', amount: 'cien', concept: 'Probe' })],
    ['CHK.CEIL', JSON.stringify({ orderId: 'EAR-C-7', amount: 99999, concept: 'Probe' })],
    ['CHK.XXX', JSON.stringify({ orderId: 'EAR-C-8', amount: 100, currency: 'XXX', concept: 'Probe' })],
    ['CHK.NOOBJ', JSON.stringify([])],
    ['CHK.NOMETA', JSON.stringify({ orderId: 'EAR-C-9', amount: 100, concept: 'Probe', metadata: { vertical: 'BODAS CON ESPACIOS' } })],
  ];

  for (const [id, body] of checkoutCases) {
    await assertPublic400(
      id,
      `/api/payments/checkout ${id}`,
      await checkoutPost(buildRequest(`${base}/api/payments/checkout`, body)),
    );
  }

  const sessionCases: ReadonlyArray<readonly [string, string]> = [
    ['SES.0.004', JSON.stringify({ amount: 0.004, concept: 'Probe' })],
    ['SES.1', JSON.stringify({ amount: 1, concept: 'Probe' })],
    ['SES.0', JSON.stringify({ amount: 0, concept: 'Probe' })],
    ['SES.JSON', 'no-json'],
    ['SES.NEG', JSON.stringify({ amount: -100, concept: 'Probe' })],
    ['SES.NAN', JSON.stringify({ amount: 'NaN', concept: 'Probe' })],
    ['SES.CEIL', JSON.stringify({ amount: 99999, concept: 'Probe' })],
    ['SES.NOCONCEPT', JSON.stringify({ amount: 100 })],
  ];

  for (const [id, body] of sessionCases) {
    await assertPublic400(
      id,
      `/api/payments/create-session ${id}`,
      await createSessionPost(buildRequest(`${base}/api/payments/create-session`, body)),
    );
  }

  const setupIntentCases: ReadonlyArray<readonly [string, string]> = [
    ['SETI.EMPTY', JSON.stringify({})],
    ['SETI.ID', JSON.stringify({ fincaId: '../../etc/passwd', fincaName: 'Finca Probe' })],
    ['SETI.USAGE', JSON.stringify({ fincaId: 'finca-1', fincaName: 'Finca', usage: 'always' })],
    ['SETI.JSON', '<xml/>'],
  ];

  for (const [id, body] of setupIntentCases) {
    await assertPublic400(
      id,
      `/api/payments/setup-intent ${id}`,
      await setupIntentPost(buildRequest(`${base}/api/payments/setup-intent`, body)),
    );
  }
}

async function runWebhookContracts(): Promise<void> {
  const secret = 'whsec_test_contract_probe_000000000000000000';
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  process.env.STRIPE_SECRET_KEY = 'sk_test_contract_probe_000000000000000000';

  const { POST: webhookPost } = await import('@/app/api/stripe/webhook/route');
  const url = 'http://localhost:3007/api/stripe/webhook';

  const payload = JSON.stringify({
    id: 'evt_contract_probe',
    object: 'event',
    type: 'checkout.session.completed',
    api_version: '2026-07-29.dahlia',
    data: {
      object: {
        id: 'cs_contract_probe',
        object: 'checkout.session',
        amount_total: 10000,
        currency: 'eur',
        livemode: false,
        metadata: {},
      },
    },
  });

  // Firma generada con OTRO secreto: `constructEvent` debe lanzar y la ruta
  // debe traducirlo a 400 con código público (nunca 500, nunca 200).
  const forgedSignature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: 'whsec_attacker_different_secret_0000000000',
  });

  await assertPublic400(
    'WH.FORGED',
    '/api/stripe/webhook firma forjada',
    await webhookPost(
      new NextRequest(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'stripe-signature': forgedSignature },
        body: payload,
      }),
    ),
  );

  // Sin cabecera de firma: 400 con código público.
  await assertPublic400(
    'WH.NOSIG',
    '/api/stripe/webhook sin stripe-signature',
    await webhookPost(
      new NextRequest(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: payload,
      }),
    ),
  );

  // Firma con formato inválido (basura): mismo contrato.
  await assertPublic400(
    'WH.GARBAGE',
    '/api/stripe/webhook firma con formato inválido',
    await webhookPost(
      new NextRequest(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=deadbeef' },
        body: payload,
      }),
    ),
  );

  // CONTROL POSITIVO: la firma correcta SÍ atraviesa `constructEvent`. Si el
  // `errorCode` devuelto fuese de firma, el test de los tres casos anteriores
  // estaría pasando por la razón equivocada (rechazo universal).
  const validSignature = Stripe.webhooks.generateTestHeaderString({ payload, secret });
  const validResponse = await webhookPost(
    new NextRequest(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': validSignature },
      body: payload,
    }),
  );
  const validBody = await readJson(validResponse);
  const validCode = String(validBody.errorCode ?? '');
  check(
    'WH.VALID_SIG',
    `firma correcta atraviesa constructEvent (errorCode=${validCode || 'ninguno'})`,
    !validCode.startsWith('WEBHOOK_SIGNATURE'),
    validResponse.status,
  );
}

/** Informe final: tabla Markdown + veredicto binario (ZTM · salida mínima). */
function report(): void {
  const failures = results.filter((row) => !row.ok);
  const lines = ['| ID | Contrato | Estado | Detalle |', '| --- | --- | --- | --- |'];
  for (const row of results) {
    lines.push(`| ${row.id} | ${row.label} | ${row.ok ? 'PASS' : 'FAIL'} | ${row.detail} |`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
  process.stdout.write(
    `\nSTRIPE_CONTRACT=${failures.length === 0 ? 'PASS' : 'FAIL'} checks=${results.length} failures=${failures.length}\n`,
  );
}

async function main(): Promise<void> {
  process.env.NEXT_PUBLIC_BASE_URL = 'http://localhost:3007';
  await runCheckoutContracts();
  await runWebhookContracts();
  report();
  process.exit(results.some((row) => !row.ok) ? 1 : 0);
}

void main();
