import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  ClawbackEventInputSchema,
  applyOrderClawback,
} from '@/lib/affiliates/affiliate-clawback-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * RFC-005 · Bloque 8C.1 — Administración del ledger de clawbacks y saldos deudores.
 * RBAC estricto: `requireAdmin` en GET y POST. Cero PII en `traceId` ni respuestas.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  try {
    const [items, debtAgg] = await Promise.all([
      prisma.affiliateClawbackLedger.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          stripeEventId: true,
          orderId: true,
          affiliateId: true,
          entryType: true,
          status: true,
          deltaCents: true,
          refundedCents: true,
          totalOrderCents: true,
          commissionCents: true,
          appliedToDebt: true,
          reason: true,
          actor: true,
          traceId: true,
          createdAt: true,
        },
      }),
      prisma.affiliateProfile.aggregate({
        _sum: { clawbackBalanceCents: true },
        where: { clawbackBalanceCents: { gt: 0 } },
      }),
    ]);

    return NextResponse.json(
      {
        ok: true,
        items: items.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() })),
        totalNegativeBalanceCents: debtAgg._sum.clawbackBalanceCents ?? 0,
        traceId,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      {
        ok: true,
        items: [],
        totalNegativeBalanceCents: 0,
        traceId,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const fallbackTraceId = randomUUID();
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'JSON inválido.', traceId: fallbackTraceId },
      { status: 400 },
    );
  }

  const parsed = ClawbackEventInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: 'Payload de clawback inválido.',
        traceId: fallbackTraceId,
      },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const entryType =
    input.reason === 'REFUND'
      ? 'REFUND'
      : input.reason === 'DISPUTE'
        ? 'DISPUTE_HOLD'
        : 'MANUAL_REVERSAL';

  const outcome = await applyOrderClawback({
    prisma,
    stripeEventId: input.stripeEventId,
    orderRef: input.orderRef,
    refundedCents: input.refundedCents,
    totalOrderCents: input.totalOrderCents,
    entryType,
    reason: `Reversión manual/admin (${input.reason})`,
    actor: 'ADMIN',
    traceId: input.traceId,
  });

  if (!outcome.ok) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: outcome.errorCode ?? 'EXCEEDS_COMMISSION_CENTS',
        error: 'El importe solicitado excede el límite reembolsable de la comisión.',
        traceId: input.traceId,
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      clawbackId: outcome.clawbackId,
      appliedCents: outcome.appliedCents,
      idempotent: outcome.idempotent,
      appliedToDebt: outcome.appliedToDebt,
      traceId: input.traceId,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
