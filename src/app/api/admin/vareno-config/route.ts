import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { randomUUID } from 'node:crypto';
import {
  getVarenoEditorialConfig,
  saveVarenoEditorialConfig,
  VarenoEditorialConfigSchema,
} from '@/lib/config/vareno-editorial-config';
import {
  PresupuestoApiErrorSchema,
  VarenoConfigEnvelopeSchema,
  type PresupuestoErrorCode,
} from '@/lib/schemas/presupuesto-contract';
import { requireAdmin } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function apiError(
  status: 400 | 503,
  errorCode: PresupuestoErrorCode,
  error: string,
  traceId: string,
  issues?: Array<{ path: string; message: string }>
): NextResponse {
  const payload = PresupuestoApiErrorSchema.parse({
    ok: false,
    errorCode,
    error,
    traceId,
    ...(issues && issues.length > 0 ? { issues } : {}),
  });
  return NextResponse.json(payload, { status });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const traceId = randomUUID();

  try {
    const config = getVarenoEditorialConfig();
    const validated = VarenoConfigEnvelopeSchema.safeParse({
      ok: true,
      data: config,
      config,
      traceId,
    });

    if (!validated.success) {
      console.error('[VARENO_CONFIG_GET] Envelope validation failed:', traceId);
      return apiError(503, 'SERVICE_UNAVAILABLE', 'Configuración editorial inválida.', traceId);
    }

    return NextResponse.json(validated.data, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err: unknown) {
    console.error('[VARENO_CONFIG_GET]', traceId, err instanceof Error ? err.message : 'UNKNOWN');
    return apiError(503, 'SERVICE_UNAVAILABLE', 'No se pudo cargar la configuración editorial.', traceId);
  }
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const traceId = randomUUID();

  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const parsed = VarenoEditorialConfigSchema.partial().safeParse(rawBody);
    if (!parsed.success) {
      return apiError(
        400,
        'OUT_OF_BOUNDS_QUOTE',
        parsed.error.issues[0]?.message ?? 'Configuración inválida.',
        traceId,
        parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'body',
          message: issue.message,
        }))
      );
    }

    const updated = saveVarenoEditorialConfig(parsed.data);
    try {
      revalidatePath('/');
      revalidatePath('/presupuesto');
    } catch {
      // Safe no-op outside Next.js request cache context
    }
    const validated = VarenoConfigEnvelopeSchema.safeParse({
      ok: true,
      data: updated,
      config: updated,
      traceId,
    });

    if (!validated.success) {
      console.error('[VARENO_CONFIG_PATCH] Envelope validation failed:', traceId);
      return apiError(503, 'SERVICE_UNAVAILABLE', 'Error validando configuración actualizada.', traceId);
    }

    return NextResponse.json(validated.data, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err: unknown) {
    console.error('[VARENO_CONFIG_PATCH]', traceId, err instanceof Error ? err.message : 'UNKNOWN');
    return apiError(
      503,
      'SERVICE_UNAVAILABLE',
      'Error al guardar la configuración editorial.',
      traceId
    );
  }
}
