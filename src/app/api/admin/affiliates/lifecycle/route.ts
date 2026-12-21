import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AFFILIATE_SCHEMA_VERSION,
  EDWIN_FLOOR_CENTS,
} from '@/lib/affiliates/affiliate-pro-contracts';
import {
  evaluateEscrowRelease,
  evaluateIbanFreeze72h,
  runAffiliateSandboxScenario,
} from '@/lib/affiliates/affiliate-pro-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LifecycleRequestSchema = z.discriminatedUnion('action', [
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('MARK_PAID_LOCKED'),
      orderId: z.string().trim().min(1).max(120),
      currentStatus: z.enum(['PENDING', 'APPROVED', 'PAID_LOCKED', 'REVERSED']),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('REMOVE_AFFILIATE'),
      orderId: z.string().trim().min(1).max(120),
      currentStatus: z.enum(['PENDING', 'APPROVED', 'PAID_LOCKED', 'REVERSED']),
      reason: z.string().trim().min(3).max(240),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('CHECK_COUPON_FLOOR'),
      orderTotalCents: z.number().int().positive(),
      discountCents: z.number().int().nonnegative(),
      isEdwinAgudelo: z.boolean(),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('CHECK_IBAN_FREEZE'),
      ibanChangedAtIso: z.string().datetime(),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('EVALUATE_ESCROW'),
      currentStatus: z.enum(['PENDING', 'APPROVED', 'PAID_LOCKED', 'REVERSED']),
      holdUntilIso: z.string().datetime().nullable(),
      eventCancelled: z.boolean().default(false),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('SANDBOX_SIMULATE'),
      orderTotalCents: z.number().int().positive(),
      discountCents: z.number().int().nonnegative().default(0),
      isEdwinAgudelo: z.boolean().default(false),
      hasCoupon: z.boolean().default(false),
      hasRefLink: z.boolean().default(false),
      hasLifetime: z.boolean().default(false),
      isSelfReferral: z.boolean().default(false),
      ibanChangedHoursAgo: z.number().nonnegative().nullable().default(null),
    })
    .strict(),
]);

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = LifecycleRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', error: 'Payload inválido.', traceId },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (data.action === 'REMOVE_AFFILIATE' && data.currentStatus === 'PAID_LOCKED') {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'COMMISSION_ALREADY_PAID',
        error: 'No se puede modificar un pedido con estado PAID_LOCKED (inmutable).',
        traceId,
      },
      { status: 409 },
    );
  }

  if (data.action === 'MARK_PAID_LOCKED') {
    if (data.currentStatus === 'PAID_LOCKED') {
      return NextResponse.json({ ok: true, status: 'PAID_LOCKED', idempotent: true, traceId });
    }
    if (data.currentStatus === 'REVERSED') {
      return NextResponse.json(
        { ok: false, errorCode: 'CANNOT_LOCK_REVERSED', error: 'No se puede bloquear una comisión revertida.', traceId },
        { status: 409 },
      );
    }
    return NextResponse.json({
      ok: true,
      action: 'MARK_PAID_LOCKED',
      orderId: data.orderId,
      status: 'PAID_LOCKED',
      traceId,
    });
  }

  if (data.action === 'CHECK_COUPON_FLOOR') {
    const net = data.orderTotalCents - data.discountCents;
    if (data.isEdwinAgudelo && net < EDWIN_FLOOR_CENTS) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'BELOW_EDWIN_FLOOR',
          error: `Cupón rechazado: el neto (${net} cént.) queda por debajo del suelo Edwin (${EDWIN_FLOOR_CENTS} cént.).`,
          traceId,
        },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true, netTotalCents: net, traceId });
  }

  if (data.action === 'CHECK_IBAN_FREEZE') {
    const freeze = evaluateIbanFreeze72h(new Date(data.ibanChangedAtIso));
    return NextResponse.json({ ok: true, ...freeze, traceId });
  }

  if (data.action === 'EVALUATE_ESCROW') {
    const release = evaluateEscrowRelease({
      status: data.currentStatus,
      holdUntil: data.holdUntilIso ? new Date(data.holdUntilIso) : null,
      eventCancelled: data.eventCancelled,
    });
    return NextResponse.json({ ok: true, ...release, traceId });
  }

  if (data.action === 'SANDBOX_SIMULATE') {
    const sim = runAffiliateSandboxScenario(data);
    return NextResponse.json({ ok: true, simulation: sim, traceId });
  }

  return NextResponse.json({
    ok: true,
    action: data.action,
    orderId: data.orderId,
    status: 'REVERSED',
    traceId,
  });
}
