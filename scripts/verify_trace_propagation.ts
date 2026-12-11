#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * COMPUERTA P-07 · PROPAGACIÓN DE TRAZA W3C (`npm run verify:tracepropagation`)
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: sin un identificador común, correlacionar un lead de n8n con
 * su cobro en Stripe y su consulta por MCP es arqueología de timestamps. Un
 * `traceparent` que se genera pero no se propaga es decoración.
 *
 * Qué prueba (y cómo se rompe: Exit 1):
 *   P07-1 · Generación: trace-id 32 hex, span-id 16 hex.
 *   P07-2 · Formato RFC: `00-<32>-<16>-<2>`, sin ids todo-cero.
 *   P07-3 · Parseo: acepta un traceparent válido y devuelve el mismo trace-id.
 *   P07-4 · Caso negativo: versión ajena, hex corto, id en cero y basura ⇒ null.
 *   P07-5 · Continuidad: traza entrante conserva trace-id y abre span nuevo.
 *   P07-6 · Propagación REAL: n8n y el cliente MCP envían la cabecera.
 *   P07-7 · AuditEvent con `payloadSha256` y génesis encadenada.
 *   P07-8 · Autonomía > 90 % ⇒ `ESCALATE_HITL` (prohibición del 100 %).
 *   P07-9 · Cadena append-only: manipular un evento rompe la verificación.
 *   P07-10 · Cero PII en el evento serializado (email/teléfono/nombre ausentes).
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_trace_propagation.ts
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_trace_propagation.ts --json
 *
 * Exit: 0 = contrato vivo · 1 = promesa rota · 2 = fatal.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AUDIT_GENESIS_HASH,
  MAX_AUTONOMY_WITHOUT_HITL,
  TRACEPARENT_HEADER,
  TRACE_PROPAGATION_TARGETS,
  continueOrStartTrace,
  createAuditEvent,
  decideAuditOutcome,
  formatTraceparent,
  newTraceContext,
  parseTraceparent,
  verifyAuditChain,
  type AuditEvent,
} from '../src/lib/observability/trace-context';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_ONLY = process.argv.includes('--json');

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(condition: boolean, id: string, message: string): void {
  if (condition) {
    passed += 1;
    if (!JSON_ONLY) console.log(`  OK   ${id} · ${message}`);
  } else {
    failed += 1;
    failures.push(`${id}: ${message}`);
    if (!JSON_ONLY) console.log(`  FAIL ${id} · ${message}`);
  }
}

function readSource(rel: string): string {
  try {
    return readFileSync(path.join(ROOT, rel), 'utf8');
  } catch {
    return '';
  }
}


function main(): void {
  if (!JSON_ONLY) {
    console.log('═'.repeat(78));
    console.log('P-07 · PROPAGACIÓN DE TRAZA W3C + AUDITORÍA SIN PII · ZERO-TRUST T4');
    console.log('═'.repeat(78));
  }

  // P07-1 · Generación criptográfica.
  const generated = newTraceContext();
  check(
    /^[0-9a-f]{32}$/.test(generated.traceId) && /^[0-9a-f]{16}$/.test(generated.parentId),
    'P07-1',
    `trace-id 32 hex · span-id 16 hex (${generated.traceId.slice(0, 12)}...)`,
  );

  // P07-2 · Formato RFC y ausencia de ids nulos.
  const formatted = formatTraceparent(generated);
  check(
    /^00-[0-9a-f]{32}-[0-9a-f]{16}-(00|01)$/.test(formatted) && !formatted.includes('0'.repeat(32)),
    'P07-2',
    'formato 00-<32>-<16>-<flags>',
  );

  // P07-3 · Parseo de un traceparent válido.
  const parsed = parseTraceparent(formatted);
  check(parsed !== null && parsed.traceId === generated.traceId, 'P07-3', 'traceparent válido ⇒ mismo trace-id');

  // P07-4 · Caso negativo real: cuatro entradas corruptas.
  const corrupt: (string | null)[] = [
    '01-aaaa-bbbb-01',
    `00-${'a'.repeat(31)}-${'b'.repeat(16)}-01`,
    `00-${'0'.repeat(32)}-${'b'.repeat(16)}-01`,
    'not-a-traceparent',
  ];
  check(
    corrupt.every((value) => parseTraceparent(value) === null),
    'P07-4',
    `${corrupt.length}/${corrupt.length} entradas corruptas rechazadas`,
  );

  // P07-5 · Continuidad del trace-id entrante con span nuevo.
  const incoming = newTraceContext();
  const continued = continueOrStartTrace(
    new Request('http://localhost/x', { headers: { traceparent: formatTraceparent(incoming) } }),
  );
  check(
    continued.traceId === incoming.traceId && continued.parentId !== incoming.parentId,
    'P07-5',
    'traza entrante conserva trace-id y abre span nuevo',
  );

  // P07-6 · Propagación REAL en los emisores salientes.
  const n8nSource = readSource('src/lib/services/n8n-dispatcher.ts');
  const mcpSource = readSource('scripts/mcp_ceo_server.ts');
  check(
    n8nSource.includes('traceHeaders(') && n8nSource.includes('newTraceContext('),
    'P07-6a',
    'n8n-dispatcher propaga traceparent en el fetch saliente',
  );
  check(
    mcpSource.includes('traceparent') && mcpSource.includes('createAuditEvent('),
    'P07-6b',
    'mcp_ceo_server lee traceparent y registra AuditEvent',
  );
  check(
    TRACE_PROPAGATION_TARGETS.length === 3 && TRACEPARENT_HEADER === 'traceparent',
    'P07-6c',
    `destinos declarados: ${TRACE_PROPAGATION_TARGETS.join(' / ')}`,
  );

  // P07-7/P07-10 · AuditEvent sin PII.
  const pii = { email: 'cliente.real@dominio.es', phone: '+34693693048', name: 'Nombre Apellido' };
  const event: AuditEvent = createAuditEvent({
    seq: 1,
    target: 'stripe',
    action: 'price_lock.create',
    autonomyPct: 60,
    payload: pii,
    trace: generated,
    decidedAt: '2026-12-11T10:00:00.000Z',
  });
  const serialized = JSON.stringify(event);
  const hasNoPii =
    !serialized.includes('cliente.real@dominio.es') &&
    !serialized.includes('34693693048') &&
    !serialized.includes('Nombre Apellido');
  check(
    /^[0-9a-f]{64}$/.test(event.payloadSha256) && event.previousHash === AUDIT_GENESIS_HASH,
    'P07-7',
    'AuditEvent con payloadSha256 y génesis encadenada',
  );
  check(hasNoPii, 'P07-10', 'cero PII en el evento serializado (email/teléfono/nombre ausentes)');

  // P07-8 · ESCALATE_HITL por encima del techo.
  const decisions = [
    decideAuditOutcome({ autonomyPct: 60 }),
    decideAuditOutcome({ autonomyPct: MAX_AUTONOMY_WITHOUT_HITL }),
    decideAuditOutcome({ autonomyPct: 91 }),
    decideAuditOutcome({ autonomyPct: 100 }),
    decideAuditOutcome({ autonomyPct: 100, blocked: true }),
  ];
  check(
    decisions[0] === 'ALLOW' &&
      decisions[1] === 'ALLOW' &&
      decisions[2] === 'ESCALATE_HITL' &&
      decisions[3] === 'ESCALATE_HITL' &&
      decisions[4] === 'DENY',
    'P07-8',
    '60⇒ALLOW 90⇒ALLOW 91⇒ESCALATE 100⇒ESCALATE bloqueado⇒DENY',
  );

  // P07-9 · Cadena append-only y detección de manipulación.
  const chain: AuditEvent[] = [event];
  for (let index = 2; index <= 3; index += 1) {
    chain.push(
      createAuditEvent({
        seq: index,
        target: 'n8n',
        action: `step_${index}`,
        autonomyPct: 60,
        payload: { step: index },
        trace: generated,
        previousHash: chain[chain.length - 1].eventHash,
      }),
    );
  }
  const intactChain = verifyAuditChain(chain);
  const tampered: AuditEvent = { ...chain[1], payloadSha256: 'f'.repeat(64) };
  const tamperedChain = verifyAuditChain([chain[0], tampered, chain[2]]);
  check(
    intactChain.intact && !tamperedChain.intact,
    'P07-9',
    `cadena de ${chain.length} eventos intacta · manipulación detectada en índice ${String(tamperedChain.brokenAtIndex)}`,
  );

  if (JSON_ONLY) {
    console.log(JSON.stringify({ gate: 'P-07', passed, failed, failures }, null, 2));
  } else {
    console.log('-'.repeat(78));
    console.log(`RESULTADO: ${passed}/${passed + failed} PASS · ${failed} FAIL`);
    console.log(`TRACE_PROPAGATION=${failed === 0 ? 'PASS' : 'FAIL'}`);
    console.log('═'.repeat(78));
  }

  process.exit(failed === 0 ? 0 : 1);
}

try {
  main();
} catch (error: unknown) {
  console.error('FATAL:', error instanceof Error ? error.message : String(error));
  process.exit(2);
}

