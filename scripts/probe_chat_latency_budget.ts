/**
 * ⏱️ SONDA DE LATENCIA · /api/agents/chat (S3 · INV-17)
 * ════════════════════════════════════════════════════════════════════════════
 * Invoca el handler REAL con los proveedores LLM configurados en entorno y mide
 * el tiempo de pared del turno. El techo declarado es `CHAT_TURN_BUDGET_MS`
 * (11 s) y la respuesta publica `latencyBudget.elapsedMs`.
 *
 * Uso: node ./node_modules/tsx/dist/cli.mjs scripts/probe_chat_latency_budget.ts
 * Coste: 1-2 llamadas LLM reales (centavos). No escribe en disco ni en base.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { POST } from '../src/app/api/agents/chat/route';

interface LatencyBudget {
  readonly source?: string;
  readonly elapsedMs?: number;
  readonly ceilingMs?: number;
  readonly deadlineExceeded?: boolean;
  readonly providerFailures?: readonly string[];
}

interface ChatProbeBody {
  readonly success?: boolean;
  readonly source?: string;
  readonly latencyBudget?: LatencyBudget;
  readonly reply?: string;
  readonly error?: string;
}

async function main(): Promise<void> {
  // Modo adversario opcional: un punto de conexión que NO responde (black hole
  // TCP) simula el proveedor colgado, que es el caso que el techo debe cortar.
  if (process.env.HANG_PROBE === '1') {
    const blackHole = 'http://10.255.255.1:81/chat/completions';
    const realFetch: typeof fetch = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const target: string = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (target.includes('api.deepseek.com') || target.includes('generativelanguage')) {
        return realFetch(blackHole, init);
      }
      return realFetch(input, init);
    };
  }

  const startedAt: number = Date.now();
  const request = new Request('http://localhost:3007/api/agents/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      message: 'Hola, quiero presupuesto para una boda en una finca en Méntrida el 31 de diciembre de 2026 para 100 personas',
      pathname: '/fincas',
      history: [],
    }),
  });

  const response = await POST(request);
  const wallMs: number = Date.now() - startedAt;
  const body = (await response.json()) as ChatProbeBody;
  const budget: LatencyBudget = body.latencyBudget ?? {};

  console.log(
    JSON.stringify(
      {
        status: response.status,
        wallMs,
        serverElapsedMs: budget.elapsedMs ?? null,
        ceilingMs: budget.ceilingMs ?? null,
        deadlineExceeded: budget.deadlineExceeded ?? null,
        replySource: budget.source ?? body.source ?? null,
        providerFailures: budget.providerFailures ?? [],
        withinCeiling: wallMs <= (budget.ceilingMs ?? 11000) + 1500,
        replyHead: typeof body.reply === 'string' ? body.reply.slice(0, 90) : body.error ?? null,
      },
      null,
      2,
    ),
  );
}

void main();
