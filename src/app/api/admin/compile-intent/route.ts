import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import { compileIntentToDAG } from '@/lib/compiler/omega-intent-compiler';
import type { CompileEngine, CompileMode } from '@/lib/compiler/omega-intent-compiler';
import { refineQueryWithOracle, isOraclePersona, ORACLE_PERSONA_IDS, type OraclePersona } from '@/lib/oracle/quantum-oracle-engine';
import { forgeMasterPrompt, type ForgeMode, type ForgedMasterPrompt } from '@/lib/compiler/prompt-maestro-forge';
import {
  MASTER_OBJECTIVE_IDS,
  MASTER_TACTIC_IDS,
  MASTER_TARGET_IDS,
  MASTER_DOMAIN_IDS,
  MASTER_STAKEHOLDER_IDS,
  buildGuideBrief,
  resolveMasterGuide,
} from '@/lib/compiler/master-guide';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_INTENT_LENGTH = 20_000;
const MAX_PROMPT_LENGTH = 20_000;
const MAX_MODEL_LENGTH = 128;

// Contrato CERRADO de personas: la fuente única es el motor del Oráculo
// (`ORACLE_PERSONA_IDS`). Antes esta ruta declaraba su propia lista de ocho y
// el motor solo implementaba dos → seis modos devolvían doctrina de CEO.
const ORACLE_PERSONAS = ORACLE_PERSONA_IDS;
const COMPILE_MODES = [
  'OMEGA_FULLSTACK',
  'QUIRURGICO',
  'ARCHIVAL_SWEEP',
  'SURGICAL',
  'FULL_STACK'
] as const;
const COMPILE_ENGINES = ['OLLAMA', 'CLOUD', 'LOCAL_OLLAMA', 'CLOUD_EDGE'] as const;

const CompileIntentSchema = z
  .object({
    intent: z.string().trim().min(1).max(MAX_INTENT_LENGTH).optional(),
    prompt: z.string().trim().min(1).max(MAX_PROMPT_LENGTH).optional(),
    mode: z.enum(COMPILE_MODES).optional(),
    engine: z.enum(COMPILE_ENGINES).optional(),
    oraclePersona: z.enum(ORACLE_PERSONAS).optional(),
    model: z.string().trim().min(1).max(MAX_MODEL_LENGTH).optional(),
    // Guía Maestra: identificadores CERRADOS del SSOT `master-guide.ts`.
    // Antes estos ejes viajaban pegados al texto libre y cualquier valor pasaba
    // sin validar; ahora un eje desconocido se rechaza con 400.
    objective: z.enum(MASTER_OBJECTIVE_IDS).optional(),
    tactic: z.enum(MASTER_TACTIC_IDS).optional(),
    targetAgent: z.enum(MASTER_TARGET_IDS).optional(),
    domain: z.enum(MASTER_DOMAIN_IDS).optional(),
    stakeholder: z.enum(MASTER_STAKEHOLDER_IDS).optional(),
    forge: z.boolean().optional()
  })
  .strict()
  .refine((data) => Boolean(data.intent || data.prompt), {
    message: 'Campo "intent" es requerido',
    path: ['intent']
  });

type CompileIntentBody = z.infer<typeof CompileIntentSchema>;

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
};

function jsonResponse(payload: unknown, status = 200): NextResponse {
  return NextResponse.json(payload, { status, headers: SECURITY_HEADERS });
}

function resolveEngine(value: CompileIntentBody['engine']): CompileEngine {
  if (value === 'OLLAMA' || value === 'LOCAL_OLLAMA') return 'OLLAMA';
  return 'CLOUD';
}

function resolveMode(value: CompileIntentBody['mode']): CompileMode | 'SURGICAL' | 'ARCHIVAL_SWEEP' {
  if (value === 'QUIRURGICO' || value === 'SURGICAL') return 'QUIRURGICO';
  if (value === 'FULL_STACK') return 'OMEGA_FULLSTACK';
  if (value === 'ARCHIVAL_SWEEP') return 'ARCHIVAL_SWEEP';
  return 'OMEGA_FULLSTACK';
}

function resolveForgeMode(mode: CompileMode | 'SURGICAL' | 'ARCHIVAL_SWEEP'): ForgeMode {
  return mode === 'QUIRURGICO' ? 'QUIRURGICO' : 'ARQUITECTO';
}

function resolveOraclePersona(value: CompileIntentBody['oraclePersona']): OraclePersona {
  // Zod ya restringe el enum; el type-guard es la segunda barrera (SEC-4) y
  // garantiza que nunca se degrade una persona desconocida a doctrina de CEO.
  if (!value) return 'CEO';
  return isOraclePersona(value) ? value : 'CEO';
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const contentType = req.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return jsonResponse({ error: 'Content-Type debe ser application/json' }, 415);
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return jsonResponse({ error: 'JSON inválido' }, 400);
    }

    const parsed = CompileIntentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(
        {
          error: 'Payload inválido',
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message
          }))
        },
        400
      );
    }

    const body = parsed.data;
    const rawIntent = (body.intent ?? body.prompt ?? '').trim();
    if (!rawIntent) {
      return jsonResponse({ error: 'Campo "intent" es requerido' }, 400);
    }

    const persona: OraclePersona = resolveOraclePersona(body.oraclePersona);
    const oracleResult = refineQueryWithOracle(rawIntent, persona);

    // La Guía Maestra se resuelve SIEMPRE en el servidor: ejes declarados por el
    // cliente (validados por Zod), deducidos del texto de la orden, o defecto.
    // Consecuencia medida: el grafo depende de la táctica incluso cuando el
    // cliente solo envía `intent` con las etiquetas `[TÁCTICA VELOCITY]`.
    const guide = resolveMasterGuide(
      {
        objective: body.objective ?? null,
        tactic: body.tactic ?? null,
        targetAgent: body.targetAgent ?? null,
        domain: body.domain ?? null,
        stakeholder: body.stakeholder ?? null,
      },
      rawIntent,
    );

    const mode = resolveMode(body.mode);
    const engine = resolveEngine(body.engine);
    const options = {
      mode,
      engine,
      model: body.model && body.model.trim() ? body.model : undefined,
      // Ejes de la Guía Maestra + orden humana original. `sourceIntent` evita que
      // el prompt forjado (miles de caracteres) desborde el campo `action` de la
      // cola del orquestador.
      objective: guide.objective.id,
      tactic: guide.tactic.id,
      targetAgent: guide.targetAgent.id,
      domain: guide.domain.id,
      stakeholder: guide.stakeholder.id,
      sourceIntent: rawIntent
    };

    const startedAt = performance.now();

    let masterPrompt: ForgedMasterPrompt | null = null;
    const forgeEnabled = body.forge !== false;
    if (forgeEnabled) {
      try {
        masterPrompt = await forgeMasterPrompt({
          // El modelo recibe la guía DELANTE de la orden: así no puede ignorarla.
          intent: `${buildGuideBrief(guide)}\n\n[ORDEN DEL CEO]\n${rawIntent}`,
          mode: resolveForgeMode(mode),
          model: options.model
        });
      } catch {
        masterPrompt = null;
      }
    }

    const dagSource = masterPrompt?.masterPrompt || oracleResult.refinedPrompt;
    const compiled = await compileIntentToDAG(dagSource, {
      ...options,
      skipOllamaArchitect: masterPrompt !== null,
      masterPromptOverride: masterPrompt?.masterPrompt ?? undefined
    });
    const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;

    return jsonResponse({
      success: true,
      latencyMs,
      modo: options.mode,
      motor: options.engine,
      protocolo: compiled.protocol,
      guia: {
        objetivo: guide.objective.id,
        tactica: guide.tactic.id,
        destinatario: guide.targetAgent.id,
        directivas: guide.directives.length,
        procedencia: guide.sources
      },
      oracle: oracleResult,
      forge: masterPrompt,
      masterPrompt: masterPrompt?.masterPrompt ?? null,
      forgeEngine: masterPrompt?.forgeEngine ?? 'DISABLED',
      reasoningEngineUsed: compiled.extractedEntities.reasoningEngineUsed ?? null,
      compiled
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error interno';
    return jsonResponse({ error: message }, 500);
  }
}

export async function GET(): Promise<NextResponse> {
  return jsonResponse({ error: 'Method Not Allowed' }, 405);
}