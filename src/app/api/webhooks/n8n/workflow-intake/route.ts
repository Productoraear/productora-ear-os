/**
 * ════════════════════════════════════════════════════════════════════════════
 * /api/webhooks/n8n/workflow-intake — RECEPTOR SOBERANO DE LOS 5 WORKFLOWS
 * ════════════════════════════════════════════════════════════════════════════
 * Puerta única n8n → EAR OS para WF-01 … WF-05. Orden innegociable (SEC-1):
 *
 *   1. Se LEEN las cabeceras y el cuerpo crudo.
 *   2. Se VERIFICA la firma HMAC-SHA256 sobre `${timestamp}.${rawBody}`.
 *      Sin firma válida no se interpreta, ni siquiera se mira el JSON.
 *   3. Se VALIDA el payload contra el contrato Zod estricto (SEC-4).
 *   4. Se aplican las GUARDAS DE NEGOCIO del SSOT (split exacto, techo B2G,
 *      fianza Paciente Cero, peaje 100 €, rider acústico).
 *   5. Sólo entonces se responde 200 con sobre de honestidad AF-1.
 *
 * Códigos:
 *   503 — `N8N_DISPATCH_SECRET` no configurado (fail-closed, jamás 200).
 *   401 — firma ausente, caducada o no coincidente.
 *   400 — firma válida pero payload inválido (Zod) o guarda de negocio.
 *   200 — evento aceptado: `probed:true`, `source:"live"`, `mode:"REAL"`.
 *
 * CERO PII en logs (INV-14): sólo `workflowId`, `executionId` y el motivo.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { NextResponse } from 'next/server';

import {
  N8nWorkflowPayloadSchema,
  N8N_CONTRACT_LIMITS,
  N8N_SOVEREIGN_WORKFLOW_LABELS,
  WORKFLOW_SIGNATURE_HEADER,
  WORKFLOW_TIMESTAMP_HEADER,
  WORKFLOW_ID_HEADER,
  validateWorkflowBusinessRules,
  type N8nWorkflowPayload,
} from '@/lib/automation/n8n-workflow-contracts';
import {
  N8N_SIGNATURE_HEADER,
  N8N_TIMESTAMP_HEADER,
  verifyN8nSignature,
} from '@/lib/security/n8nHmacBridge';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Techo de cuerpo: ningún evento de estos 5 workflows supera 64 KB. */
const MAX_BODY_BYTES: number = 64 * 1024;

const NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store, must-revalidate',
  'X-Robots-Tag': 'noindex',
};

/** Sobre de honestidad AF-1 obligatorio en toda respuesta. */
function envelope(
  ok: boolean,
  extra: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  return {
    ok,
    probed: true,
    source: 'live',
    mode: 'REAL',
    checkedAt: new Date().toISOString(),
    contract: N8N_CONTRACT_LIMITS.intakePath,
    ...extra,
  };
}

function json(body: Readonly<Record<string, unknown>>, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/** Motivos de rechazo de firma que implican credencial (401) vs payload (400). */
const UNAUTHORIZED_REASONS: ReadonlySet<string> = new Set([
  'SIGNATURE_MISMATCH',
  'MISSING_SIGNATURE',
  'MISSING_TIMESTAMP',
  'STALE_TIMESTAMP',
]);

export async function POST(request: Request): Promise<NextResponse> {
  const rawBody: string = await request.text().catch((): string => '');

  if (rawBody.length === 0) {
    return json(envelope(false, { error: 'Cuerpo vacío: no hay evento que autenticar.' }), 400);
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return json(envelope(false, { error: 'Cuerpo por encima del techo de 64 KB.' }), 413);
  }

  // ── 1. AUTENTICACIÓN ANTES DE INTERPRETAR (SEC-1) ─────────────────────────
  const signature: string | null =
    request.headers.get(WORKFLOW_SIGNATURE_HEADER) ?? request.headers.get(N8N_SIGNATURE_HEADER);
  const timestamp: string | null =
    request.headers.get(WORKFLOW_TIMESTAMP_HEADER) ?? request.headers.get(N8N_TIMESTAMP_HEADER);

  const verdict = verifyN8nSignature({ rawBody, signature, timestamp });

  if (!verdict.ok) {
    console.warn(`[N8N_WORKFLOW_INTAKE] evento rechazado · reason=${verdict.reason}`);
    const status: number =
      verdict.reason === 'NO_SECRET' ? 503 : UNAUTHORIZED_REASONS.has(verdict.reason) ? 401 : 400;
    return json(
      envelope(false, {
        error: `Evento no aceptado (${verdict.reason}).`,
        gate: 'signature',
      }),
      status,
    );
  }

  // ── 2. VALIDACIÓN DE CONTRATO (SEC-4) ─────────────────────────────────────
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody) as unknown;
  } catch {
    return json(envelope(false, { error: 'Cuerpo firmado pero no es JSON válido.' }), 400);
  }

  const parsed = N8nWorkflowPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    const headerWorkflowId: string | null = request.headers.get(WORKFLOW_ID_HEADER);
    console.warn(
      `[N8N_WORKFLOW_INTAKE] contrato inválido · workflow=${headerWorkflowId ?? 'desconocido'} · issues=${parsed.error.issues.length}`,
    );
    return json(
      envelope(false, {
        error: 'Payload fuera del contrato soberano.',
        gate: 'contract',
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'root',
          code: issue.code,
        })),
      }),
      400,
    );
  }

  const payload: N8nWorkflowPayload = parsed.data;

  // ── 3. GUARDAS DE NEGOCIO DEL SSOT ───────────────────────────────────────
  const violations = validateWorkflowBusinessRules(payload);
  if (violations.length > 0) {
    console.warn(
      `[N8N_WORKFLOW_INTAKE] guarda SSOT violada · workflow=${payload.workflowId} · execution=${payload.executionId} · code=${violations.map((violation) => violation.code).join(',')}`,
    );
    return json(
      envelope(false, {
        error: 'El evento viola una guarda de negocio del SSOT.',
        gate: 'business-rules',
        workflowId: payload.workflowId,
        executionId: payload.executionId,
        violations,
      }),
      400,
    );
  }

  // ── 4. ACEPTACIÓN: el evento es soberano y trazable ───────────────────────
  return json(
    envelope(true, {
      accepted: true,
      workflowId: payload.workflowId,
      workflowLabel: N8N_SOVEREIGN_WORKFLOW_LABELS[payload.workflowId],
      executionId: payload.executionId,
      emittedAt: payload.emittedAt,
      signatureAgeSeconds: verdict.ageSeconds,
      businessRules: 'PASS',
      deadLettered: false,
    }),
    200,
  );
}

/** SEC-1: la ruta sólo atiende POST. Cualquier otra cosa es 405. */
export function GET(): NextResponse {
  return json({ ok: false, error: 'METHOD_NOT_ALLOWED', allowed: ['POST'] }, 405);
}

export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
