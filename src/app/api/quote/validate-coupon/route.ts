import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { TARIFA_BASE_SOLISTA_EUR } from '@/lib/constants/ear-os-ssot';
import { eurToCents } from '@/lib/ssot-v15/02-contracts/money.contract';
import { listActiveAffiliateCoupons } from '@/lib/affiliate/affiliate-registry';
import {
  validarCuponAfiliado,
  type CuponRechazoMotivo,
} from '@/lib/pricing/solista-pricing';
import {
  PresupuestoApiErrorSchema,
  SOLISTA_FLOOR_CENTS,
  SOLISTA_STANDARD_CENTS,
  ValidateCouponRequestSchema,
  ValidateCouponResponseSchema,
  type PresupuestoErrorCode,
} from '@/lib/schemas/presupuesto-contract';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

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

export async function POST(req: Request): Promise<NextResponse> {
  const traceId = randomUUID();

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return apiError(400, 'INVALID_COUPON', 'El cuerpo debe ser JSON válido.', traceId);
    }

    const parsed = ValidateCouponRequestSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        400,
        'INVALID_COUPON',
        parsed.error.issues[0]?.message ?? 'Código o parámetros de cupón inválidos.',
        traceId,
        parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'body',
          message: issue.message,
        }))
      );
    }

    const { code, artistSlug, baseCents, appliedCodes } = parsed.data;

    if (Array.isArray(appliedCodes) && appliedCodes.length > 0) {
      return apiError(
        400,
        'INVALID_COUPON',
        'No se permite apilar varios cupones promocionales sobre una misma reserva.',
        traceId,
        [{ path: 'appliedCodes', message: 'Apilamiento de cupones no permitido.' }]
      );
    }

    const afiliados = listActiveAffiliateCoupons();
    const resultado = validarCuponAfiliado(code, afiliados);

    const mensajePorMotivo: Record<CuponRechazoMotivo, string> = {
      VACIO: 'Introduce un código de afiliado.',
      FORMATO_INVALIDO: 'El código no tiene el formato canónico EAR-<ENTIDAD>-<SUFIJO>.',
      NO_EXISTE: 'El código no figura en el padrón de afiliados homologados.',
      INACTIVO: 'El afiliado existe pero no está activo. Contacta con la Centralita.',
    };

    if (!resultado.valido) {
      return apiError(
        400,
        'INVALID_COUPON',
        mensajePorMotivo[resultado.motivo ?? 'NO_EXISTE'],
        traceId,
        [{ path: 'code', message: mensajePorMotivo[resultado.motivo ?? 'NO_EXISTE'] }]
      );
    }

    const discountCents = eurToCents(resultado.descuentoEur);

    if (artistSlug === 'edwin-agudelo' && typeof baseCents === 'number') {
      const safeBaseCents = Math.round(baseCents);
      if (safeBaseCents - discountCents < SOLISTA_FLOOR_CENTS) {
        const floorEurLabel = TARIFA_BASE_SOLISTA_EUR.toFixed(2).replace('.', ',');
        return apiError(
          400,
          'FLOOR_VIOLATION',
          `El descuento solicitado perfora el suelo mínimo inviolable de ${floorEurLabel} € para Edwin Agudelo.`,
          traceId,
          [{ path: 'baseCents', message: `Por debajo del suelo de ${floorEurLabel} €.` }]
        );
      }
    }

    const candidateResponse = {
      ok: true as const,
      valido: true as const,
      code: resultado.codigoNormalizado,
      afiliado: resultado.afiliadoNombre ?? null,
      discountCents,
      standardBaseCents: SOLISTA_STANDARD_CENTS,
      floorCents: SOLISTA_FLOOR_CENTS,
      traceId,
    };

    const validated = ValidateCouponResponseSchema.safeParse(candidateResponse);
    if (!validated.success) {
      console.error('[VALIDATE_COUPON] Response contract mismatch:', traceId);
      return apiError(503, 'SERVICE_UNAVAILABLE', 'Error validando respuesta de cupón.', traceId);
    }

    return NextResponse.json(validated.data, { status: 200 });
  } catch (error: unknown) {
    console.error(
      '[VALIDATE_COUPON_ERROR]',
      traceId,
      error instanceof Error ? error.message : 'UNKNOWN'
    );
    return apiError(503, 'SERVICE_UNAVAILABLE', 'Servicio de cupones temporalmente no disponible.', traceId);
  }
}
