/**
 * ════════════════════════════════════════════════════════════════════════════
 * SONDA DEL CONTRATO HMAC n8n → EAR OS (PROBE EN VIVO)
 * ════════════════════════════════════════════════════════════════════════════
 * La directiva §2 exige: «petición legítima con firma válida ⇒ 200; sin firma o
 * timestamp caducado (>300 s) ⇒ 401/503». Prosa sin prueba es decoración, así
 * que esta sonda ejerce el contrato REAL contra el receptor REAL:
 *
 *   P1 · sin firma                     ⇒ 401 (o 503 si no hay secreto configurado)
 *   P2 · firma sobre cuerpo manipulado ⇒ 401 (la firma cubre el cuerpo)
 *   P3 · timestamp caducado (>300 s)   ⇒ 400 STALE_TIMESTAMP (anti-replay)
 *   P4 · firma válida + cuerpo ilegible ⇒ 400 (la firma se verifica ANTES de Zod)
 *   P5 · firma válida + payload inválido ⇒ 400 (SEC-4 · Zod estricto)
 *   P6 · firma válida + payload válido   ⇒ 200 (o 502 = DLQ si n8n no responde)
 *
 * CERO COBROS: la única orden emitida es `HITL_PAUSE` (pausa de flujo), no una
 * acción de fijación de precio ni de captura de pago.
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/probe_n8n_hmac_contract.ts --base=http://localhost:3007 --secret=<secreto>
 *
 * Exit: 0 = contrato respetado · 1 = promesa rota · 2 = fatal.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHmac } from 'node:crypto';

import {
  N8N_DEFAULT_TOLERANCE_SECONDS,
  N8N_SIGNATURE_HEADER,
  N8N_TIMESTAMP_HEADER,
} from '@/lib/security/n8nHmacBridge';

const BASE: string = (
  process.argv.find((arg) => arg.startsWith('--base='))?.slice('--base='.length) ?? 'http://localhost:3007'
).replace(/\/$/, '');
const SECRET: string = process.argv.find((arg) => arg.startsWith('--secret='))?.slice('--secret='.length) ?? '';
const ENDPOINT: string = `${BASE}/api/webhooks/n8n-dispatch`;

let passed = 0;
let failed = 0;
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

function sign(secret: string, timestamp: string, body: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`, 'utf8').digest('hex');
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

interface ProbeResult {
  readonly status: number;
  readonly body: string;
}

async function post(body: string, headers: Record<string, string>): Promise<ProbeResult> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, body: await response.text() };
}

const VALID_ORDER: string = JSON.stringify({
  action: 'HITL_PAUSE',
  workflowRunId: 'probe-n8n-hmac-contract',
  payload: { reason: 'Sonda de contrato HMAC (cero cobros).' },
});

async function main(): Promise<void> {
  console.log(`── P1-P6 · CONTRATO HMAC · ${ENDPOINT} ──`);
  if (SECRET.length === 0) {
    console.error('FATAL: --secret no informado (no se puede firmar).');
    process.exit(2);
  }

  // P1 · sin firma
  const unsigned = await post(VALID_ORDER, {});
  check(
    unsigned.status === 401 || unsigned.status === 503,
    `P1 · sin firma ⇒ HTTP ${unsigned.status} (esperado 401/503)`,
  );

  // P2 · firma válida pero cuerpo manipulado después de firmar
  const ts2: string = String(nowSeconds());
  const tampered = await post(VALID_ORDER.replace('HITL_PAUSE', 'HITL_RESUME'), {
    [N8N_SIGNATURE_HEADER]: sign(SECRET, ts2, VALID_ORDER),
    [N8N_TIMESTAMP_HEADER]: ts2,
  });
  check(tampered.status === 401, `P2 · cuerpo manipulado ⇒ HTTP ${tampered.status} (esperado 401)`);

  // P3 · timestamp caducado más allá de la ventana anti-replay
  const staleTs: string = String(nowSeconds() - (N8N_DEFAULT_TOLERANCE_SECONDS + 60));
  const stale = await post(VALID_ORDER, {
    [N8N_SIGNATURE_HEADER]: sign(SECRET, staleTs, VALID_ORDER),
    [N8N_TIMESTAMP_HEADER]: staleTs,
  });
  check(stale.status === 400, `P3 · timestamp caducado ⇒ HTTP ${stale.status} (esperado 400 STALE_TIMESTAMP)`);

  // P4 · firma válida sobre cuerpo que no es JSON
  const ts4: string = String(nowSeconds());
  const brokenBody: string = '{no-es-json';
  const broken = await post(brokenBody, {
    [N8N_SIGNATURE_HEADER]: sign(SECRET, ts4, brokenBody),
    [N8N_TIMESTAMP_HEADER]: ts4,
  });
  check(broken.status === 400, `P4 · firma válida + cuerpo no-JSON ⇒ HTTP ${broken.status} (esperado 400)`);

  // P5 · firma válida + payload fuera de contrato
  const ts5: string = String(nowSeconds());
  const invalidBody: string = JSON.stringify({ action: 'TRANSFERIR_DINERO' });
  const invalid = await post(invalidBody, {
    [N8N_SIGNATURE_HEADER]: sign(SECRET, ts5, invalidBody),
    [N8N_TIMESTAMP_HEADER]: ts5,
  });
  check(invalid.status === 400, `P5 · payload fuera de contrato ⇒ HTTP ${invalid.status} (esperado 400)`);

  // P6 · orden legítima
  const ts6: string = String(nowSeconds());
  const accepted = await post(VALID_ORDER, {
    [N8N_SIGNATURE_HEADER]: sign(SECRET, ts6, VALID_ORDER),
    [N8N_TIMESTAMP_HEADER]: ts6,
  });
  check(
    accepted.status === 200 || accepted.status === 502,
    `P6 · firma válida ⇒ HTTP ${accepted.status} (esperado 200; 502 = DLQ si n8n no responde)`,
  );

  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log(` CHECKS=${failed === 0 ? 'PASS' : 'FAIL'} failures=${failed} · aserciones=${passed}`);
  console.log('═══════════════════════════════════════════════════════════════');
  if (failed > 0) {
    for (const item of failures) console.error(`   · ${item}`);
  }
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error(`FATAL: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
});
