import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AFFILIATE_SCHEMA_VERSION,
  ManualAttributionRequestSchema,
  checkSelfReferral,
  computeSplitCents,
} from '@/lib/affiliates/affiliate-pro-contracts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = ManualAttributionRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return json(
      {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        error: 'Solicitud de atribución manual inválida.',
        traceId,
      },
      400,
    );
  }

  const data = parsed.data;

  // Bloqueo inmutable: una comisión ya PAGADA no puede re-atribuirse ni desvincularse.
  if (data.commissionStatus === 'PAID') {
    return json(
      {
        ok: false,
        errorCode: 'COMMISSION_ALREADY_PAID',
        error: 'La comisión ya está liquidada (PAID) y no admite edición manual.',
        traceId,
      },
      400,
    );
  }

  // Bloqueo antifraude: auto-referido.
  if (data.affiliateCode && data.selfCheck) {
    const check = checkSelfReferral({
      schemaVersion: AFFILIATE_SCHEMA_VERSION,
      ...data.selfCheck,
    });
    if (check.blocked) {
      return json(
        {
          ok: false,
          errorCode: 'SELF_REFERRAL_BLOCKED',
          error: 'Auto-referido detectado: atribución rechazada.',
          reasons: check.reasons,
          traceId,
        },
        409,
      );
    }
  }

  // Protección del suelo canónico de Edwin Agudelo y aritmética en céntimos enteros.
  const split = computeSplitCents({
    totalCents: data.orderTotalCents,
    discountCents: data.discountCents,
    isEdwinAgudelo: data.isEdwinAgudelo,
  });
  if (!split.ok) {
    return json(
      {
        ok: false,
        errorCode: split.errorCode ?? 'VALIDATION_ERROR',
        error:
          split.errorCode === 'BELOW_EDWIN_FLOOR'
            ? 'El descuento deja el importe por debajo del suelo de 350,00 €.'
            : 'Importe no válido.',
        traceId,
      },
      400,
    );
  }

  return json({
    ok: true,
    schemaVersion: AFFILIATE_SCHEMA_VERSION,
    traceId,
    mode: 'PHASE_1_DRY_RUN_VALIDATED',
    orderId: data.orderId,
    affiliateCode: data.affiliateCode ? data.affiliateCode.toUpperCase() : null,
    action: data.affiliateCode ? 'ATTRIBUTE_ORDER' : 'UNLINK_ORDER',
    reason: data.reason,
    split,
  });
}
