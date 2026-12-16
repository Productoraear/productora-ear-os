import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  getConsolidatedAutomationConfig,
  patchConsolidatedAutomationConfig,
  AutomationConfigPatchSchema,
} from '@/lib/admin/automation-config-ssot';
import { requireAdmin } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AutomationTaskItemSchema = z.object({
  id: z.string().min(1),
  department: z.string().min(1),
  departmentName: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  enabled: z.boolean(),
  hitlAutonomyLevel: z.number().int(),
});

const AutomationGlobalConfigSchema = z.object({
  masterHitlAutonomyLevel: z.number().int(),
  hotLeadThresholdEur: z.number().int(),
  notificationTarget: z.string().min(1),
  b2gEscalationThresholdEur: z.number().int(),
  logisticsKmPriceEur: z.number(),
  hotelPerDiemEur: z.number(),
  tasks: z.record(z.string(), z.boolean()),
  updatedAt: z.string().min(1),
});

const AutomationConfigPayloadSchema = z.object({
  config: AutomationGlobalConfigSchema,
  catalog: z.array(AutomationTaskItemSchema),
});

const AutomationConfigEnvelopeSchema = z.object({
  ok: z.literal(true),
  success: z.literal(true),
  data: AutomationConfigPayloadSchema,
  config: AutomationGlobalConfigSchema,
  catalog: z.array(AutomationTaskItemSchema),
  traceId: z.string().uuid(),
  timestamp: z.string().min(1),
});

/**
 * 🔐 SEC-1 / SEC-2 · La ruta nace cerrada.
 * `requireAdmin` se ejecuta antes de tocar cualquier configuración: sin sesión
 * admin válida la respuesta es 401 (o 403 sin rol ADMIN). Default-deny.
 */

export async function GET(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const traceId = randomUUID();

  try {
    const result = await getConsolidatedAutomationConfig();
    const candidate = {
      ok: true as const,
      success: true as const,
      data: result,
      ...result,
      traceId,
      timestamp: new Date().toISOString(),
    };

    const validated = AutomationConfigEnvelopeSchema.safeParse(candidate);
    if (!validated.success) {
      console.error('[/api/admin/automation-config] Contract mismatch GET:', traceId);
      return NextResponse.json(
        {
          ok: false,
          success: false,
          errorCode: 'SERVICE_UNAVAILABLE',
          error: 'CONTRACT_VALIDATION_FAILED',
          traceId,
        },
        { status: 503 }
      );
    }

    return NextResponse.json(validated.data, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error: unknown) {
    console.error(
      '[/api/admin/automation-config] Error GET:',
      traceId,
      error instanceof Error ? error.message : 'UNKNOWN'
    );
    return NextResponse.json(
      {
        ok: false,
        success: false,
        errorCode: 'INTERNAL_SERVER_ERROR',
        error: 'INTERNAL_SERVER_ERROR',
        traceId,
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const traceId = randomUUID();

  try {
    const body: unknown = await req.json().catch(() => null);
    const parsed = AutomationConfigPatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          success: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'INVALID_PAYLOAD',
          issues: parsed.error.issues,
          traceId,
        },
        { status: 400 }
      );
    }

    const result = await patchConsolidatedAutomationConfig(parsed.data);
    const dataPayload = {
      config: result.config,
      catalog: result.catalog,
    };

    const candidate = {
      ok: true as const,
      success: true as const,
      data: dataPayload,
      config: result.config,
      catalog: result.catalog,
      traceId,
      timestamp: new Date().toISOString(),
    };

    const validated = AutomationConfigEnvelopeSchema.safeParse(candidate);
    if (!validated.success) {
      console.error('[/api/admin/automation-config] Contract mismatch PATCH:', traceId);
      return NextResponse.json(
        {
          ok: false,
          success: false,
          errorCode: 'SERVICE_UNAVAILABLE',
          error: 'CONTRACT_VALIDATION_FAILED',
          traceId,
        },
        { status: 503 }
      );
    }

    return NextResponse.json(validated.data, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error: unknown) {
    console.error(
      '[/api/admin/automation-config] Error PATCH:',
      traceId,
      error instanceof Error ? error.message : 'UNKNOWN'
    );
    return NextResponse.json(
      {
        ok: false,
        success: false,
        errorCode: 'INTERNAL_SERVER_ERROR',
        error: 'INTERNAL_SERVER_ERROR',
        traceId,
      },
      { status: 500 }
    );
  }
}
