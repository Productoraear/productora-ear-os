import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  normalizeOverrideKey,
  readCapabilityOverrideFile,
  writeCapabilityOverride,
} from '@/lib/assistant/capability-override-store';
import {
  resolveAssistantPolicy,
  type AssistantCapabilityContract,
  type AssistantModeDecisionSource,
  type ManualCapabilityOverride,
} from '@/lib/assistant/capability-policy';
import { resolveServerMembershipTier } from '@/lib/assistant/capability-policy-server';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * INTERRUPTOR MANUAL DEL DIRECTOR (CEO) — MUESTRAS PUNTUALES DEL ASISTENTE
 * ════════════════════════════════════════════════════════════════════════════
 * Mismo patrón exacto que `/api/admin/providers/toggle-visibility`: guardián
 * `requireAdmin` en PRIMERA línea, cuerpo validado con Zod estricto, cabeceras
 * sin caché y respuesta tipada. No toca `prisma/schema.prisma`.
 *
 *   GET  · devuelve las anulaciones vigentes + el modo efectivo de cada rol.
 *   POST · activa (`true`), desactiva (`false`) o retira (`null`) la anulación
 *          de UNA ficha/rol. El modo real lo sigue decidiendo el servidor.
 *
 * Lo que este punto de enlace NO puede hacer:
 *   · Conceder el modo agente a un cliente que lo pida por el chat: sólo el
 *     Director, autenticado como ADMIN, escribe aquí.
 *   · Abrir un agente que no exista en la política: `agentEnabled` es un
 *     booleano, no un nivel de membresía inventado.
 * ════════════════════════════════════════════════════════════════════════════
 */

export const runtime = 'nodejs';

export const dynamic = 'force-dynamic';

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

const OverrideSchema = z
  .object({
    /** Slug del rol: proveedor, artista, terapeuta, afiliado u otros. */
    slug: z.string().trim().min(2).max(160),
    /**
     * `true` = agente operativo · `false` = asistente informativo ·
     * `null`/ausente = retirar la anulación y volver a la política automática.
     */
    agentEnabled: z.boolean().nullable().optional(),
  })
  .strict();

type OverrideInput = z.infer<typeof OverrideSchema>;

interface RoleModeView {
  readonly slug: string;
  readonly agentEnabled: boolean;
  readonly actor: string;
  readonly updatedAt: string;
  /** Modo efectivo ya resuelto por el servidor para esa ficha. */
  readonly effectiveMode: AssistantCapabilityContract['mode'];
  readonly decisionSource: AssistantModeDecisionSource;
  readonly membershipTier: AssistantCapabilityContract['tier'];
}

interface ListResponse {
  readonly success: true;
  readonly data: readonly RoleModeView[];
}

interface ToggleResponse {
  readonly success: boolean;
  readonly slug: string;
  /** `null` = anulación retirada (vuelve la política automática). */
  readonly active: ManualCapabilityOverride;
  readonly effectiveMode?: AssistantCapabilityContract['mode'];
  readonly decisionSource?: AssistantModeDecisionSource;
  readonly error?: string;
}

interface ErrorResponse {
  readonly success: false;
  readonly error: string;
  readonly details?: unknown;
}

function jsonResponse<T>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json<T>(body, { status, headers: SECURITY_HEADERS });
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err.length > 0) return err;
  return fallback;
}

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const file = readCapabilityOverrideFile();
    const rows: RoleModeView[] = [];
    for (const [slug, record] of Object.entries(file.overrides)) {
      const resolution = await resolveServerMembershipTier(slug);
      const policy = resolveAssistantPolicy({
        serverResolvedTier: resolution.tier,
        manualOverride: record.agentEnabled,
        sovereignIdentity: resolution.tier === 'SOVEREIGN_FOUNDER',
      });
      rows.push({
        slug,
        agentEnabled: record.agentEnabled,
        actor: record.actor,
        updatedAt: record.updatedAt,
        effectiveMode: policy.contract.mode,
        decisionSource: policy.decisionSource,
        membershipTier: policy.contract.tier,
      });
    }
    const payload: ListResponse = { success: true, data: rows };
    return jsonResponse(payload, 200);
  } catch (err: unknown) {
    const payload: ErrorResponse = {
      success: false,
      error: extractErrorMessage(err, 'Error al obtener el interruptor del asistente'),
    };
    return jsonResponse(payload, 500);
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      const payload: ErrorResponse = {
        success: false,
        error: 'JSON inválido en el cuerpo de la solicitud',
      };
      return jsonResponse(payload, 400);
    }

    const parsed = OverrideSchema.safeParse(rawBody);
    if (!parsed.success) {
      const payload: ErrorResponse = {
        success: false,
        error: 'Payload inválido',
        details: parsed.error.flatten(),
      };
      return jsonResponse(payload, 400);
    }

    const body: OverrideInput = parsed.data;
    const slug: string | null = normalizeOverrideKey(body.slug);
    if (slug === null) {
      const payload: ErrorResponse = {
        success: false,
        error: 'Slug de rol no válido para el interruptor del asistente.',
      };
      return jsonResponse(payload, 400);
    }

    const requested: ManualCapabilityOverride = body.agentEnabled === undefined ? null : body.agentEnabled;
    const write = writeCapabilityOverride({
      key: slug,
      agentEnabled: requested,
      actor: auth.email.length > 0 ? auth.email : auth.uid,
    });
    if (!write.ok) {
      const payload: ToggleResponse = { success: false, slug, active: null, error: write.reason };
      return jsonResponse(payload, 400);
    }

    const resolution = await resolveServerMembershipTier(slug);
    const policy = resolveAssistantPolicy({
      serverResolvedTier: resolution.tier,
      manualOverride: write.active,
      sovereignIdentity: resolution.tier === 'SOVEREIGN_FOUNDER',
    });

    const payload: ToggleResponse = {
      success: true,
      slug,
      active: write.active,
      effectiveMode: policy.contract.mode,
      decisionSource: policy.decisionSource,
    };
    return jsonResponse(payload, 200);
  } catch (err: unknown) {
    const payload: ErrorResponse = {
      success: false,
      error: extractErrorMessage(err, 'Error al actualizar el interruptor del asistente'),
    };
    return jsonResponse(payload, 500);
  }
}
