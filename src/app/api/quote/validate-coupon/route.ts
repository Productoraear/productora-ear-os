import { NextResponse } from 'next/server';
import { z } from 'zod';
import { listActiveAffiliateCoupons } from '@/lib/affiliate/affiliate-registry';
import {
  validarCuponAfiliado,
  SUELO_SOLISTA_EUR,
  TARIFA_SOLISTA_EUR,
  type CuponRechazoMotivo,
} from '@/lib/pricing/solista-pricing';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ValidateCouponSchema = z.object({
  code: z.string().trim().min(1, 'Falta el código de afiliado.').max(80),
});

export async function POST(req: Request) {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'INVALID_JSON',
          detail: 'El body debe ser JSON válido.',
          probed: true,
          source: 'live' as const,
          mode: 'REAL' as const,
          checkedAt: new Date().toISOString(),
        },
        { status: 400 },
      );
    }

    const parsed = ValidateCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'INVALID_PAYLOAD',
          error: 'CODE_REQUIRED',
          detail: 'Falta el código de afiliado.',
          details: parsed.error.flatten().fieldErrors,
          probed: true,
          source: 'live' as const,
          mode: 'REAL' as const,
          checkedAt: new Date().toISOString(),
        },
        { status: 400 },
      );
    }

    const { code } = parsed.data;

    // Lectura real del padrón en disco (nunca una cifra inventada).
    const afiliados = listActiveAffiliateCoupons();
    const resultado = validarCuponAfiliado(code, afiliados);

    const mensajePorMotivo: Record<CuponRechazoMotivo, string> = {
      VACIO: 'Introduce un código de afiliado.',
      FORMATO_INVALIDO: 'El código no tiene el formato canónico EAR-<ENTIDAD>-<SUFIJO>.',
      NO_EXISTE: 'El código no figura en el padrón de afiliados homologados.',
      INACTIVO: 'El afiliado existe pero no está activo. Contacta con la Centralita.',
    };

    return NextResponse.json(
      {
        ok: true,
        valido: resultado.valido,
        code: resultado.codigoNormalizado,
        motivo: resultado.motivo ?? null,
        mensaje: resultado.valido
          ? `Cupón válido (${resultado.afiliadoNombre ?? 'afiliado homologado'}): Pack Solista Premium ${SUELO_SOLISTA_EUR.toFixed(2).replace('.', ',')} €.`
          : mensajePorMotivo[resultado.motivo ?? 'NO_EXISTE'],
        afiliado: resultado.valido ? (resultado.afiliadoNombre ?? null) : null,
        descuentoEur: resultado.descuentoEur,
        tarifaEstandarEur: TARIFA_SOLISTA_EUR,
        sueloEur: SUELO_SOLISTA_EUR,
        afiliadosRegistrados: afiliados.length,
        probed: true,
        source: 'live' as const,
        mode: 'REAL' as const,
        checkedAt: new Date().toISOString(),
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    console.error('[VALIDATE_COUPON_ERROR]', error instanceof Error ? error.message : 'UNKNOWN');
    return NextResponse.json(
      { ok: false, errorCode: 'COUPON_VALIDATION_INTERNAL_ERROR', error: 'Error validando cupón.' },
      { status: 500 },
    );
  }
}
