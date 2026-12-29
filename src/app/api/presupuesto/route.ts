import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { MAX_TOTAL_ESTIMADO_EUR } from '@/lib/constants/ear-os-ssot';
import { evaluateB2gLcsp, validateRealEventDate } from '@/lib/presupuesto/presupuesto-engine';
import { QuoteRoleContextSchema } from '@/lib/schemas/presupuesto-contract';
import { consumeRateLimit } from '@/lib/security/rateLimitGuard';

/**
 * POST /api/presupuesto · Fase 0 (blindaje de producción).
 *
 * Contrato de entrada del planificador: valida los 5 datos maestros (rol,
 * fecha, provincia, invitados, presupuesto) y devuelve un resumen normalizado
 * con la URL canónica de `/presupuesto`. Nunca acepta `{}` vacío: responde
 * 400 + `INVALID_PRESUPUESTO_INPUT` + `traceId`. No mueve dinero ni escribe en BD.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BUDGET_CENTS = Math.round(MAX_TOTAL_ESTIMADO_EUR * 100);

const PresupuestoInputSchema = z
  .object({
    roleContext: QuoteRoleContextSchema,
    ocasion: z.string().trim().min(2).max(80).optional().default('Bodas'),
    eventDate: z.string().trim().max(10).optional().default(''),
    exploring: z.boolean().optional().default(false),
    fechaProvisional: z.boolean().optional().default(false),
    radioKm: z.coerce.number().int().min(3).max(100).optional().default(50),
    tramoPresupuesto: z.enum(['total', 'por_persona']).optional().default('total'),
    province: z.string().trim().min(2).max(80),
    pax: z.number().int().min(1).max(100000),
    budgetCents: z.number().int().min(0),
    detalles: z.string().trim().max(1200).optional(),
    services: z.array(z.string().trim().min(1).max(60)).max(60).optional().default([]),
  })
  .strict();

const PresupuestoOkSchema = z.object({
  ok: z.literal(true),
  traceId: z.string().uuid(),
  normalized: z.object({
    roleContext: QuoteRoleContextSchema,
    eventDate: z.string(),
    isExploration: z.boolean(),
    province: z.string(),
    pax: z.number().int(),
    budgetCents: z.number().int(),
    services: z.array(z.string()),
  }),
  b2gNotice: z.string().nullable(),
  nextUrl: z.string().startsWith('/presupuesto'),
});

type ErrorCode = 'INVALID_PRESUPUESTO_INPUT' | 'INVALID_EVENT_DATE' | 'OUT_OF_BOUNDS_QUOTE' | 'SERVICE_UNAVAILABLE';

function fail(
  status: 400 | 503,
  errorCode: ErrorCode,
  error: string,
  traceId: string,
  issues?: ReadonlyArray<{ path: string; message: string }>,
): NextResponse {
  return NextResponse.json(
    { ok: false, errorCode, error, traceId, ...(issues && issues.length > 0 ? { issues } : {}) },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  const guard = consumeRateLimit(ip);
  if (!guard.allowed) {
    return NextResponse.json(
      { ok: false, errorCode: 'RATE_LIMITED', error: 'Demasiadas peticiones. Inténtalo en unos segundos.', traceId },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil(guard.retryAfterMs / 1000))),
          'Cache-Control': 'no-store',
        },
      },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, 'INVALID_PRESUPUESTO_INPUT', 'Cuerpo JSON inválido.', traceId);
  }

  const parsed = PresupuestoInputSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      400,
      'INVALID_PRESUPUESTO_INPUT',
      'Faltan datos del evento: ocasión, provincia, invitados y presupuesto son obligatorios.',
      traceId,
      parsed.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'body',
        message: issue.message,
      })),
    );
  }

  const input = parsed.data;

  if (input.budgetCents > MAX_BUDGET_CENTS) {
    return fail(400, 'OUT_OF_BOUNDS_QUOTE', 'El presupuesto supera el máximo permitido.', traceId);
  }

  const date = validateRealEventDate(input.eventDate, input.exploring || input.fechaProvisional);
  if (!date.ok) {
    return fail(400, 'INVALID_EVENT_DATE', date.reason, traceId);
  }

  try {
    const b2g = evaluateB2gLcsp(input.roleContext, input.budgetCents);
    const params = new URLSearchParams({
      rol: input.roleContext,
      provincia: input.province,
      pax: String(input.pax),
      presupuestoCents: String(input.budgetCents),
    });
    if (!date.isSentinel) params.set('fecha', date.isoDate);
    if (input.services.length > 0) params.set('servicios', input.services.join(','));

    const payload = PresupuestoOkSchema.parse({
      ok: true,
      traceId,
      normalized: {
        roleContext: input.roleContext,
        eventDate: date.isoDate,
        isExploration: date.isSentinel,
        province: input.province,
        pax: input.pax,
        budgetCents: input.budgetCents,
        services: input.services,
      },
      b2gNotice: b2g.notice,
      nextUrl: `/presupuesto?${params.toString()}`,
    });
    return NextResponse.json(payload, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    console.error(JSON.stringify({ scope: 'api.presupuesto', traceId, event: 'normalize_failed' }));
    return fail(503, 'SERVICE_UNAVAILABLE', 'Servicio temporalmente no disponible.', traceId);
  }
}
