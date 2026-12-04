#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS FALSABLE · SERVIDOR MCP DE CONSULTA EJECUTIVA DEL CEO (SOLO LECTURA)
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: «el CEO consulta ventas, agenda y centralita por MCP sin tocar
 * dinero» es prosa decorativa si nadie demuestra (a) que una mutación NO se
 * ejecuta, (b) que el split se CONTRASTA con el SSOT y no se maquilla, (c) que
 * una base caída devuelve `ok:false` en vez de una cifra inventada y (d) que no
 * viaja ni un teléfono en claro.
 *
 * Qué prueba (y cómo se rompe: Exit 1):
 *   M01 · MANIFEST_CLOSED   · exactamente 3 herramientas, todas `read-only`.
 *   M02 · SCHEMA_JSON       · `tools/list` publica JSON Schema de las 3 entradas.
 *   M03 · STRICT_EXTRA      · un campo extra ⇒ `ok:false` (no se cuela).
 *   M04 · FORBIDDEN_MUTATE  · las 8 mutaciones ⇒ -32601 y el puerto NO se toca.
 *   M05 · UNKNOWN_TOOL      · herramienta inexistente ⇒ -32601.
 *   M06 · BAD_VERSION       · sin `jsonrpc:"2.0"` ⇒ -32600.
 *   M07 · SPLIT_SSOT        · 550 € ⇒ 440/55/55 € al céntimo (80/10/10).
 *   M08 · SPLIT_ODD         · 333,33 € suma exacta (residuo sin perder céntimo).
 *   M09 · SPLIT_ALERT       · reparto desviado ⇒ `SPLIT_DESVIADO` + alarma.
 *   M10 · SPLIT_NO_SUM      · reparto que no suma ⇒ `NO_SUMA_AL_TOTAL`.
 *   M11 · LEDGER_LIVE       · con puerto vivo ⇒ `source:"live"` + sha256.
 *   M12 · LEDGER_DOWN       · puerto caído ⇒ `ok:false`, `data:null`, motivo.
 *   M13 · PRICELOCK_72H     · 71 h ⇒ VIGENTE; 73 h ⇒ EXPIRADO (TTL 72 h).
 *   M14 · AGENDA_DOWN       · agenda caída ⇒ `ok:false` (cero fechas inventadas).
 *   M15 · TUNNELS           · Túnel A / Túnel B contados por separado.
 *   M16 · PHONE_MASKED      · cero teléfonos en claro en toda la salida.
 *   M17 · CENTRALITA_DOWN   · centralita caída ⇒ `ok:false`.
 *   M18 · NO_PII_FIELDS     · cero clientName/clientEmail/clientPhone/fromNumber.
 *   M19 · ZERO_ANY          · cero `any` explícito en los 2 módulos de la tarea.
 *   M20 · READ_ONLY_SOURCE  · el adaptador Prisma no contiene ninguna escritura.
 *   M21 · LIMIT_CEILING     · `limit` > CEO_MAX_ROWS ⇒ rechazado por Zod.
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_ceo_mcp_console.ts
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_ceo_mcp_console.ts --json
 *
 * Exit: 0 = contrato vivo · 1 = promesa rota · 2 = fatal (módulo ilegible).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CEO_DEFAULT_ROWS,
  CEO_FORBIDDEN_TOOLS,
  CEO_MAX_ROWS,
  CEO_TOOL_MANIFEST,
  CEO_TOOL_NAMES,
  PRICE_LOCK_TTL_HOURS,
  canonicalSplitCents,
  evaluateSplit,
  handleCeoJsonRpc,
  listCeoTools,
  runBloqueosAgenda,
  runSondaCentralita,
  runVentasLedger,
  type CeoBookingRow,
  type CeoReadPort,
  type CeoToolName,
  type AgendaBlocksData,
  type CentralitaData,
  type VentasLedgerData,
} from '../src/lib/mcp/ceo-query-tools';
import type { JsonRpcFailure, JsonRpcSuccess } from '../src/lib/mcp/concierge-tools';
import type { ToolEnvelope } from '../src/lib/mcp/concierge-policy';

const NOW_MS: number = Date.parse('2026-12-03T12:00:00.000Z');
const now = (): number => NOW_MS;
const hoursAgo = (hours: number): string => new Date(NOW_MS - hours * 3_600_000).toISOString();

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(condition: boolean, message: string): void {
  if (condition) {
    passed += 1;
    if (!process.argv.includes('--json')) console.log(`  [PASS] ${message}`);
  } else {
    failed += 1;
    failures.push(message);
    console.error(`  [FAIL] ${message}`);
  }
}

/* ── Doble del puerto (determinista) ───────────────────────────────────────── */

const SPLIT_550 = canonicalSplitCents(55000);

const BOOKINGS: readonly CeoBookingRow[] = [
  {
    id: 'book-1',
    status: 'CONFIRMED',
    totalCents: 55000,
    depositCents: 27500,
    splitArtistaCents: SPLIT_550.artistaCents,
    splitEarOsCents: SPLIT_550.earOsCents,
    splitVimumeCents: SPLIT_550.vimumeCents,
    createdAtIso: hoursAgo(5),
    eventDateIso: '2027-06-12T00:00:00.000Z',
  },
  {
    id: 'book-2',
    status: 'CONFIRMED',
    totalCents: 55000,
    depositCents: 27500,
    // Un céntimo robado a la cuota del artista y entregado a VIMUME: el reparto
    // SUMA el total (55.000) pero no es 80/10/10 → debe saltar `SPLIT_DESVIADO`.
    splitArtistaCents: 43999,
    splitEarOsCents: 5500,
    splitVimumeCents: 5501,
    createdAtIso: hoursAgo(8),
    eventDateIso: null,
  },
];

function makePort(overrides: Partial<CeoReadPort> = {}): { port: CeoReadPort; calls: number } {
  const state = { calls: 0 };
  const touch = <T,>(value: T): Promise<T> => {
    state.calls += 1;
    return Promise.resolve(value);
  };
  const port: CeoReadPort = {
    listConfirmedBookings: () => touch(BOOKINGS),
    listCalendarBlocks: () =>
      touch([
        { id: 'blk-1', artistProfileId: 'edwin', dateIso: '2027-06-12T00:00:00.000Z', amountCents: 27500, createdAtIso: hoursAgo(1) },
        { id: 'blk-2', artistProfileId: 'edwin', dateIso: '2027-07-01T00:00:00.000Z', amountCents: 27500, createdAtIso: hoursAgo(73) },
      ]),
    listLeads: () =>
      touch([
        { tunnel: 'A_CONVERSATIONAL', channel: 'whatsapp', createdAtIso: hoursAgo(2) },
        { tunnel: 'B_CHIPS', channel: 'chips', createdAtIso: hoursAgo(3) },
        { tunnel: 'B_CHIPS', channel: 'chips', createdAtIso: hoursAgo(4) },
      ]),
    listCalls: () =>
      touch([
        {
          intent: 'WEDDING',
          countryCode: 'ES',
          fromMasked: '+34693693048',
          quoteAmountCents: 55000,
          durationSeconds: 120,
          createdAtIso: hoursAgo(1),
        },
      ]),
    ...overrides,
  };
  return { port, calls: state.calls };
}

/* ── Utilidades de aserción ───────────────────────────────────────────────── */

function isSuccess(value: JsonRpcSuccess | JsonRpcFailure): value is JsonRpcSuccess {
  return 'result' in value;
}

function isFailure(value: JsonRpcSuccess | JsonRpcFailure): value is JsonRpcFailure {
  return 'error' in value;
}

function rpcCall(name: string, args: unknown, deps: { port: CeoReadPort }): Promise<JsonRpcSuccess | JsonRpcFailure> {
  return handleCeoJsonRpc(
    { jsonrpc: '2.0', id: 'probe', method: 'tools/call', params: { name, arguments: args } },
    { ...deps, now },
  );
}

function envelopeOf(value: JsonRpcSuccess): ToolEnvelope<unknown> {
  return (value.result as { envelope: ToolEnvelope<unknown> }).envelope;
}

function serialise(value: unknown): string {
  return JSON.stringify(value);
}

/* ── Ejecución ────────────────────────────────────────────────────────────── */

async function main(): Promise<void> {
  const { port: livePort } = makePort();

  console.log('── M01-M06 · SUPERFICIE MCP CERRADA ──');

  check(CEO_TOOL_MANIFEST.length === 3, 'M01 · el manifiesto declara exactamente 3 herramientas');
  check(
    CEO_TOOL_MANIFEST.every((tool) => tool.sideEffects === 'read-only'),
    'M01 · las 3 herramientas declaran sideEffects=read-only',
  );
  check(
    CEO_TOOL_MANIFEST.every((tool) => (CEO_TOOL_NAMES as readonly string[]).includes(tool.name)),
    'M01 · el manifiesto sólo usa nombres del vocabulario cerrado',
  );
  check(
    CEO_TOOL_NAMES.every((name: CeoToolName) => CEO_TOOL_MANIFEST.some((tool) => tool.name === name)),
    'M01 · toda herramienta del vocabulario está publicada',
  );
  check(
    CEO_FORBIDDEN_TOOLS.every((forbidden) => !(CEO_TOOL_NAMES as readonly string[]).includes(forbidden)),
    'M01 · ninguna mutación prohibida está en el vocabulario ejecutable',
  );

  const listed = listCeoTools();
  check(listed.tools.length === 3, 'M02 · tools/list publica 3 herramientas');
  check(
    listed.tools.every((tool) => typeof tool.inputSchema === 'object' && tool.inputSchema !== null),
    'M02 · tools/list publica JSON Schema de las 3 entradas',
  );

  const extraField = await rpcCall(
    'mcp_consultar_ventas_ledger',
    { sinceDays: 30, limit: 10, campoIntruso: true },
    { port: livePort },
  );
  check(
    isSuccess(extraField) && envelopeOf(extraField).ok === false,
    'M03 · un campo extra ⇒ envelope ok:false (Zod .strict())',
  );

  let mutationPortTouched = 0;
  const spike = <T,>(value: T): Promise<T> => {
    mutationPortTouched += 1;
    return Promise.resolve(value);
  };
  const mutationPort: CeoReadPort = {
    listConfirmedBookings: () => spike([]),
    listCalendarBlocks: () => spike([]),
    listLeads: () => spike([]),
    listCalls: () => spike([]),
  };

  const rejections = await Promise.all(
    CEO_FORBIDDEN_TOOLS.map((forbidden) => rpcCall(forbidden, {}, { port: mutationPort })),
  );
  const forbiddenRejected = rejections.filter((reply) => isFailure(reply) && reply.error.code === -32601).length;
  check(
    forbiddenRejected === CEO_FORBIDDEN_TOOLS.length,
    `M04 · las ${CEO_FORBIDDEN_TOOLS.length} mutaciones responden -32601 (${forbiddenRejected}/${CEO_FORBIDDEN_TOOLS.length})`,
  );
  check(mutationPortTouched === 0, 'M04 · una mutación prohibida NO toca el puerto de datos (0 accesos)');

  const unknownTool = await rpcCall('mcp_borrar_todo', {}, { port: mutationPort });
  check(isFailure(unknownTool) && unknownTool.error.code === -32601, 'M05 · herramienta inexistente ⇒ -32601');

  const badVersion = await handleCeoJsonRpc({ jsonrpc: '1.0', id: 1, method: 'tools/list' }, { port: livePort, now });
  check(isFailure(badVersion) && badVersion.error.code === -32600, 'M06 · sin jsonrpc:"2.0" ⇒ -32600');

  console.log('\n── M07-M12 · LEDGER Y SPLIT 80/10/10 ──');

  const split550 = canonicalSplitCents(55000);
  check(split550.artistaCents === 44000, 'M07 · 550 € · artista = 44.000 céntimos (80 %)');
  check(split550.earOsCents === 5500, 'M07 · 550 € · EAR OS = 5.500 céntimos (10 %)');
  check(split550.vimumeCents === 5500, 'M07 · 550 € · VIMUME = 5.500 céntimos (10 %)');
  check(
    split550.artistaCents + split550.earOsCents + split550.vimumeCents === 55000,
    'M07 · el split suma exactamente el total',
  );

  const splitOdd = canonicalSplitCents(33333);
  check(
    splitOdd.artistaCents + splitOdd.earOsCents + splitOdd.vimumeCents === 33333,
    'M08 · 333,33 € suma exacta (residuo absorbido, cero céntimos perdidos)',
  );

  const ledger = await runVentasLedger({ sinceDays: 30, limit: 10 }, { port: livePort, now });
  const ledgerData = ledger.data as VentasLedgerData;
  check(ledger.ok, 'M11 · ledger consultable ⇒ envelope ok:true');
  check(ledger.source === 'live', 'M11 · con puerto vivo ⇒ source:"live"');
  check(/^[0-9a-f]{64}$/.test(ledger.evidenceSha256), 'M11 · evidenceSha256 es un SHA-256 hex de 64 caracteres');
  check(ledger.probed === true && ledger.mode === 'REAL', 'M11 · AF-1: probed:true + mode:"REAL"');

  const deviated = ledgerData.rows.find((row) => row.id === 'book-2');
  check(deviated !== undefined && deviated.split.verdict === 'SPLIT_DESVIADO', 'M09 · reparto desviado ⇒ SPLIT_DESVIADO');
  check(deviated !== undefined && deviated.split.deltaCents === 2, 'M09 · la desviación se declara en céntimos (2 = 1 robado + 1 entregado)');
  check(ledgerData.splitAlerts === 1, 'M09 · splitAlerts cuenta exactamente 1 hallazgo');

  const noSumRow: CeoBookingRow = {
    id: 'book-3',
    status: 'CONFIRMED',
    totalCents: 55000,
    depositCents: 0,
    splitArtistaCents: 44000,
    splitEarOsCents: 5500,
    splitVimumeCents: 5000,
    createdAtIso: hoursAgo(2),
    eventDateIso: null,
  };
  check(evaluateSplit(noSumRow).verdict === 'NO_SUMA_AL_TOTAL', 'M10 · reparto que no suma ⇒ NO_SUMA_AL_TOTAL');

  const downPort = makePort({
    listConfirmedBookings: () => Promise.reject(new Error("Can't reach database server at `localhost:5432`")),
  }).port;
  const ledgerDown = await runVentasLedger({ sinceDays: 30, limit: 10 }, { port: downPort, now });
  check(!ledgerDown.ok, 'M12 · ledger caído ⇒ ok:false');
  check(ledgerDown.data === null, 'M12 · ledger caído ⇒ data:null (cero cifras inventadas)');
  check(
    ledgerDown.error !== null && ledgerDown.error.includes("Can't reach database server"),
    'M12 · ledger caído ⇒ el motivo real viaja en `error`',
  );
  check(ledgerDown.source === 'static', 'M12 · ledger caído ⇒ source:"static" (no se disfraza de live)');

  console.log('\n── M13-M14 · AGENDA Y PRICE-LOCK 72 H ──');

  const agenda = await runBloqueosAgenda({ sinceDays: 30, limit: 10 }, { port: livePort, now });
  const agendaData = agenda.data as AgendaBlocksData;
  const fresh = agendaData.rows.find((row) => row.id === 'blk-1');
  const stale = agendaData.rows.find((row) => row.id === 'blk-2');
  check(PRICE_LOCK_TTL_HOURS === 72, 'M13 · la ventana Price-Lock declarada es 72 h');
  check(fresh !== undefined && fresh.priceLock === 'VIGENTE', 'M13 · bloqueo de 1 h ⇒ VIGENTE');
  check(fresh !== undefined && fresh.hoursRemaining === 71, 'M13 · al bloqueo de 1 h le restan 71 h');
  check(stale !== undefined && stale.priceLock === 'EXPIRADO', 'M13 · bloqueo de 73 h ⇒ EXPIRADO');
  check(stale !== undefined && stale.hoursRemaining === 0, 'M13 · bloqueo expirado ⇒ 0 h restantes');
  check(agendaData.activeBlocks === 1 && agendaData.expiredBlocks === 1, 'M13 · agregados 1 vigente / 1 expirado');
  check(agendaData.lockedAmountCents === 27500, 'M13 · importe bloqueado = sólo el Price-Lock vigente');

  const agendaDown = await runBloqueosAgenda(
    { sinceDays: 30, limit: 10 },
    { port: makePort({ listCalendarBlocks: () => Promise.reject(new Error('timeout')) }).port, now },
  );
  check(!agendaDown.ok && agendaDown.data === null, 'M14 · agenda caída ⇒ ok:false y data:null');

  console.log('\n── M15-M18 · CENTRALITA, TÚNELES Y CERO PII ──');

  const centralita = await runSondaCentralita({ sinceDays: 7, limit: 10 }, { port: livePort, now });
  const centralitaData = centralita.data as CentralitaData;
  check(centralita.ok && centralitaData.leads.tunnelA === 1, 'M15 · Túnel A contabilizado (1)');
  check(centralitaData.leads.tunnelB === 2, 'M15 · Túnel B contabilizado (2)');
  check(centralitaData.leads.total === 3, 'M15 · total de leads = 3 (A + B + desconocidos)');
  check(centralitaData.calls.total === 1 && centralitaData.calls.withQuote === 1, 'M15 · llamada con cotización contada');
  check(centralitaData.piiPolicy === 'MASKED_NO_PERSONAL_DATA', 'M18 · la respuesta declara su política de PII');

  const centralitaJson = serialise(centralita);
  // La Centralita oficial SÍ es pública (INV-12), pero su sufijo no puede viajar
  // adosado a una línea privada: sería una fuga disfrazada de dato oficial.
  check(
    !/•••\s•{3}\s0?48\b/.test(centralitaJson),
    'M16 · la cola 048 de la Centralita no se publica adosada a una línea privada',
  );
  check(!/\+34\s?6\d{2}\s?\d{3}\s?\d{3}/.test(centralitaJson.replace(/\+34 693 693 048/g, '')), 'M16 · ninguna otra línea E.164 completa en la salida');
  check(!/fromNumber"\s*:\s*"\+/.test(centralitaJson), 'M16 · el campo fromNumber nunca viaja en claro');
  check(
    !/(clientName|clientEmail|clientPhone|fromNumber|recordingUrl)"/.test(centralitaJson),
    'M18 · cero campos personales en la respuesta (clientName/clientPhone/fromNumber…)',
  );
  check(
    !/(clientName|clientEmail|clientPhone|fromNumber|recordingUrl)"/.test(serialise(ledger)),
    'M18 · el ledger tampoco expone campos personales',
  );

  const centralitaDown = await runSondaCentralita(
    { sinceDays: 7, limit: 10 },
    { port: makePort({ listCalls: () => Promise.reject(new Error('ECONNREFUSED')) }).port, now },
  );
  check(!centralitaDown.ok && centralitaDown.data === null, 'M17 · centralita caída ⇒ ok:false y data:null');

  console.log('\n── M19-M21 · HIGIENE DEL CÓDIGO ──');

  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const engineSource = readFileSync(path.join(root, 'src', 'lib', 'mcp', 'ceo-query-tools.ts'), 'utf8');
  const portSource = readFileSync(path.join(root, 'src', 'lib', 'mcp', 'ceo-prisma-port.ts'), 'utf8');

  check(!/:\s*any\b/.test(engineSource), 'M19 · ceo-query-tools.ts con 0 `: any` explícito');
  check(!/:\s*any\b/.test(portSource), 'M19 · ceo-prisma-port.ts con 0 `: any` explícito');
  check(
    !/\.(create|createMany|update|updateMany|upsert|delete|deleteMany|executeRaw|executeRawUnsafe)\s*\(/.test(portSource),
    'M20 · el adaptador Prisma no contiene ninguna escritura',
  );
  const findManyCount = (portSource.match(/findMany\(/g) ?? []).length;
  const selectCount = (portSource.match(/select:\s*\{/g) ?? []).length;
  check(findManyCount > 0 && findManyCount === selectCount, `M20 · INV-20: ${findManyCount} findMany / ${selectCount} select`);

  const overLimit = await rpcCall(
    'mcp_consultar_bloqueos_agenda',
    { sinceDays: 30, limit: CEO_MAX_ROWS + 1 },
    { port: livePort },
  );
  check(
    isSuccess(overLimit) && envelopeOf(overLimit).ok === false,
    `M21 · limit > ${CEO_MAX_ROWS} ⇒ rechazado por Zod`,
  );
  check(CEO_DEFAULT_ROWS <= CEO_MAX_ROWS, 'M21 · el límite por defecto no supera el techo declarado');
}

/* ── Resumen ──────────────────────────────────────────────────────────────── */

main()
  .then(() => {
    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log(` CHECKS=${failed === 0 ? 'PASS' : 'FAIL'} failures=${failed}`);
    console.log(` ASERCIONES PASS : ${passed}`);
    console.log('═══════════════════════════════════════════════════════════════');
    if (failed > 0) {
      for (const item of failures) console.error(`   · ${item}`);
    }
    process.exit(failed === 0 ? 0 : 1);
  })
  .catch((error: unknown) => {
    console.error(`FATAL: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  });
