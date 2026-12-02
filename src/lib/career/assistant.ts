/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · ASISTENTE DEL MANAGER (W53_T29) · núcleo con datos reales
 * ════════════════════════════════════════════════════════════════════════════
 * Chat que responde SOLO con datos de BD del artista, cita la fuente de cada
 * cifra y rechaza inventar (JUR-1, AF-2). Reglas:
 *
 *   1. CONTEXTO REAL: agrega filas reales de MetricSnapshot, Release, Gig,
 *      Contract, TeamMember y RoyaltyStatement con `select` quirúrgico
 *      (INV-20). Cero payload bloat.
 *   2. PROMPT DE JAULA: el sistema instruye al LLM a responder únicamente con
 *      los datos facilitados y a citar la fuente de cada cifra; si un dato no
 *      está en el contexto, debe decirlo en lugar de inventarlo.
 *   3. TIMEOUT 8 s (INV-17): la llamada externa se aborta a los 8 segundos.
 *      Sin motor configurado (ABACUS_API_KEY ausente) se devuelve
 *      `mode:"SIMULADO"` con los datos reales y la advertencia, jamás una
 *      respuesta ficticia de IA (AF-2).
 *   4. CERO `any`, tipado derivado de Zod (SEC-4). Server-only.
 * ════════════════════════════════════════════════════════════════════════════
 */
import 'server-only';

import { z } from 'zod';

import { prisma } from '@/lib/prisma';
import { callAbacusLLM } from '@/lib/ai/abacusRouteLLM';

// ── Boundary Zod de la pregunta (SEC-4, fail-closed) ─────────────────────────

export const assistantQuerySchema = z
  .object({
    question: z.string().trim().min(2).max(500),
  })
  .strict();

export type AssistantQueryInput = z.infer<typeof assistantQuerySchema>;

// ── Contexto real del artista (select quirúrgico, INV-20) ────────────────────

export interface AssistantContext {
  readonly probed: boolean;
  readonly metrics30d: readonly { readonly metric: string; readonly total: number; readonly snapshots: number }[];
  readonly releases: number;
  readonly gigsConfirmed: number;
  readonly contractsSigned: number;
  readonly teamActive: number;
  readonly royaltiesTotalCents: number;
  readonly checkedAt: string;
}

/**
 * Agrega el contexto REAL del artista. Cada número va acompañado de su fuente
 * (`MetricSnapshot`, `Release`, `Gig`, `Contract`, `TeamMember`,
 * `RoyaltyStatement`). Un fallo de BD no fabrica ceros: `probed:false`.
 */
export async function buildAssistantContext(artistId: string): Promise<AssistantContext> {
  const now = new Date();
  const start30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  let probed = true;
  let metrics30d: AssistantContext['metrics30d'] = [];
  let releases = 0;
  let gigsConfirmed = 0;
  let contractsSigned = 0;
  let teamActive = 0;
  let royaltiesTotalCents = 0;

  try {
    const [metricGroups, releaseCount, gigCount, contractCount, teamCount, royaltyAgg] =
      await prisma.$transaction([
        prisma.metricSnapshot.groupBy({
          by: ['metric'],
          where: { artistId, capturedAt: { gte: start30d } },
          _sum: { value: true },
          _count: { _all: true },
        }),
        prisma.release.count({ where: { artistId } }),
        prisma.gig.count({ where: { artistId, status: 'CONFIRMED' } }),
        prisma.contract.count({ where: { artistId, status: { in: ['SIGNED', 'ACTIVE', 'CLOSED'] } } }),
        prisma.teamMember.count({ where: { artistId, isActive: true } }),
        prisma.royaltyStatement.aggregate({
          where: { artistId },
          _sum: { netCents: true },
        }),
      ]);
    metrics30d = metricGroups.map((group) => ({
      metric: group.metric,
      total: group._sum.value ?? 0,
      snapshots: group._count._all,
    }));
    releases = releaseCount;
    gigsConfirmed = gigCount;
    contractsSigned = contractCount;
    teamActive = teamCount;
    royaltiesTotalCents = royaltyAgg._sum?.netCents ?? 0;
  } catch {
    probed = false;
  }

  return {
    probed,
    metrics30d,
    releases,
    gigsConfirmed,
    contractsSigned,
    teamActive,
    royaltiesTotalCents,
    checkedAt: now.toISOString(),
  };
}

/** Convierte el contexto en texto plano citando la fuente de cada cifra. */
export function contextToPrompt(context: AssistantContext): string {
  const lines: string[] = [];
  if (context.metrics30d.length > 0) {
    lines.push('MÉTRICAS (30 días, fuente: MetricSnapshot):');
    for (const metric of context.metrics30d) {
      lines.push(`- ${metric.metric}: ${metric.total} (${metric.snapshots} capturas)`);
    }
  } else {
    lines.push('MÉTRICAS (30 días): sin capturas registradas (fuente: MetricSnapshot).');
  }
  lines.push(`RELEASES publicados: ${context.releases} (fuente: Release).`);
  lines.push(`GIGS confirmados: ${context.gigsConfirmed} (fuente: Gig, status CONFIRMED).`);
  lines.push(`CONTRATOS firmados/activos/cerrados: ${context.contractsSigned} (fuente: Contract).`);
  lines.push(`MIEMBROS DE EQUIPO activos: ${context.teamActive} (fuente: TeamMember).`);
  lines.push(
    `ROYALTIES totales declaradas: ${context.royaltiesTotalCents} céntimos (fuente: RoyaltyStatement).`,
  );
  return lines.join('\n');
}

// ── Respuesta tipada (AF-1) ───────────────────────────────────────────────────

export interface AssistantReply {
  readonly probed: boolean;
  readonly source: 'live' | 'demo' | 'unavailable';
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly answer: string;
  readonly model: string | null;
  /** Contexto real enviado (cifras con su fuente). */
  readonly context: AssistantContext;
}

/** Timeout duro de 8 s para la llamada externa (INV-17). */
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('LLM_TIMEOUT')), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Responde a la pregunta del manager con el contexto REAL del artista. El LLM
 * recibe la jaula de instrucciones (solo datos facilitados + cita la fuente).
 * Sin ABACUS_API_KEY o ante timeout/error, se declara mode:"SIMULADO" y se
 * entregan los datos reales con su fuente (AF-2, AF-5).
 */
export async function buildAssistantReply(
  artistId: string,
  question: string,
): Promise<AssistantReply> {
  const context = await buildAssistantContext(artistId);
  const now = new Date();

  if (!context.probed) {
    return {
      probed: false,
      source: 'unavailable',
      mode: 'SIMULADO',
      checkedAt: now.toISOString(),
      answer:
        'La sonda de base de datos falló: no puedo declarar cifras del artista. ' +
        'No se fabrican datos (source=unavailable).',
      model: null,
      context,
    };
  }

  const contextText = contextToPrompt(context);
  const system = [
    'Eres el asistente del manager de un artista. Regla ABSOLUTA: responde SOLO con los datos que se te facilitan a continuación.',
    'Cita la fuente de cada cifra (MetricSnapshot, Release, Gig, Contract, TeamMember, RoyaltyStatement).',
    'Si el dato que te piden no está en la lista, dilo explícitamente: "No tengo ese dato en el sistema".',
    'Prohibido inventar cifras, fechas o fuentes. Prohibido mencionar marcas de terceros.',
    '',
    'DATOS REALES DEL ARTISTA:',
    contextText,
  ].join('\n');

  const apiKey = process.env.ABACUS_API_KEY;
  if (!apiKey) {
    return {
      probed: true,
      source: 'demo',
      mode: 'SIMULADO',
      checkedAt: now.toISOString(),
      answer:
        'Motor de IA no configurado (ABACUS_API_KEY ausente). Te muestro los datos reales ' +
        'del artista con su fuente, sin respuesta generada: ' +
        contextText.replace(/\n/g, ' '),
      model: null,
      context,
    };
  }

  try {
    const result = await withTimeout(
      callAbacusLLM([
        { role: 'system', content: system },
        { role: 'user', content: question },
      ]),
      8000,
    );
    return {
      probed: true,
      source: 'live',
      mode: 'REAL',
      checkedAt: now.toISOString(),
      answer: result.content,
      model: result.model,
      context,
    };
  } catch {
    return {
      probed: true,
      source: 'demo',
      mode: 'SIMULADO',
      checkedAt: now.toISOString(),
      answer:
        'No se pudo obtener respuesta del motor (timeout 8 s o error de red). ' +
        'No se declara una respuesta ficticia. Datos reales del artista con su fuente: ' +
        contextText.replace(/\n/g, ' '),
      model: null,
      context,
    };
  }
}

