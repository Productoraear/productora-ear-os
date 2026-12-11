#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * BIN MCP DEL CEO · TRANSPORTE STDIO (JSON-RPC 2.0) — SOLO LECTURA
 * ════════════════════════════════════════════════════════════════════════════
 * Expone el servidor de consulta ejecutiva a cualquier cliente MCP que lance
 * procesos (Cline, Claude Desktop, Claude Code) mediante el transporte stdio
 * estándar: una petición JSON-RPC por línea en stdin, una respuesta por línea
 * en stdout.
 *
 *   { "jsonrpc":"2.0", "id":1, "method":"tools/list" }
 *   { "jsonrpc":"2.0", "id":2, "method":"tools/call",
 *     "params":{ "name":"mcp_consultar_ventas_ledger", "arguments":{"sinceDays":30} } }
 *
 * GARANTÍAS:
 *  · INV-07: los secretos NO viajan al cliente. La base se lee en este proceso
 *    (servidor) con `@prisma/client`; por stdout sólo salen cifras agregadas.
 *  · Si la base no responde, el motor devuelve `ok:false` con motivo — nunca una
 *    cifra inventada (AF-1 / AF-5).
 *  · Cero escrituras: el manifiesto no publica mutaciones y el adaptador no las
 *    contiene (§3 · aislamiento fail-closed).
 *  · El log de diagnóstico va a STDERR: stdout queda limpio para el protocolo.
 *
 * Uso (config del cliente MCP):
 *   command: node
 *   args: ["<repo>/node_modules/tsx/dist/cli.mjs", "<repo>/scripts/mcp_ceo_server.ts"]
 *   env:  { POSTGRES_PRISMA_URL: "…" }
 *
 * Protocolo reservado de arranque: si stdin no envía nada y se invoca con
 * `--selftest`, ejecuta `tools/list` y sale con Exit 0 (prueba de vida).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createInterface } from 'node:readline';

import { handleCeoJsonRpc, listCeoTools } from '@/lib/mcp/ceo-query-tools';
import { createPrismaCeoReadPort } from '@/lib/mcp/ceo-prisma-port';
import {
  createAuditEvent,
  continueOrStartTrace,
  newTraceContext,
  type AuditEvent,
  type TraceContext,
} from '@/lib/observability/trace-context';

/** Escribe una línea JSON-RPC en stdout (único canal del protocolo). */
function writeReply(payload: unknown): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

async function main(): Promise<void> {
  if (process.argv.includes('--selftest')) {
    const listed = listCeoTools();
    writeReply({ selftest: true, tools: listed.tools.map((tool) => tool.name), readOnly: true });
    return;
  }

  // Import dinámico: el proceso sólo abre Prisma cuando va a servir consultas,
  // de modo que un `--selftest` no toca la base.
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  const deps = { port: createPrismaCeoReadPort(prisma) };

  // P-07 · El transporte stdio no tiene cabeceras, así que la traza entra por
  // `params._meta.traceparent` (la convención MCP) y, si no llega, se abre una
  // nueva. El ledger de auditoría es append-only en memoria del proceso y solo
  // guarda `payloadSha256`: cero PII (INV-14).
  const auditTrail: AuditEvent[] = [];
  const lastHash = (): string | undefined =>
    auditTrail.length === 0 ? undefined : auditTrail[auditTrail.length - 1].eventHash;

  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let seq = 0;

  for await (const line of rl) {
    const trimmed: string = line.trim();
    if (trimmed.length === 0) continue;

    let request: unknown;
    try {
      request = JSON.parse(trimmed);
    } catch {
      writeReply({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido.' } });
      continue;
    }

    const reply = await handleCeoJsonRpc(request, deps);

    // Registro de auditoría: acción, decisión y hash del payload. El servidor MCP
    // del CEO es de SOLO LECTURA, así que la autonomía declarada es 0 % y la
    // decisión nunca escala; queda la huella para forense.
    const method = (request as { method?: unknown }).method;
    const params = (request as { params?: { name?: unknown; _meta?: { traceparent?: unknown } } }).params;
    const traceparentRaw = params?._meta?.traceparent;
    const trace: TraceContext =
      typeof traceparentRaw === 'string' && traceparentRaw.length > 0
        ? continueOrStartTrace(
            new Request('http://localhost/mcp', { headers: { traceparent: traceparentRaw } }),
          )
        : newTraceContext();

    seq += 1;
    auditTrail.push(
      createAuditEvent({
        seq,
        target: 'mcp',
        action: typeof method === 'string' ? method : 'unknown',
        autonomyPct: 0,
        payload: { method, name: params?.name ?? null, reply },
        trace,
        previousHash: lastHash(),
        blocked: 'error' in (reply as Record<string, unknown>),
      }),
    );

    writeReply(reply);
  }

  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  process.stderr.write(`[MCP_CEO] fatal: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
