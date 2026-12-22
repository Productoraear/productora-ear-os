import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AdminDealDecisionSchema,
  DEFAULT_DEAL_PROTECTION_DAYS,
  computeDealProtectedUntil,
} from '@/lib/affiliates/affiliate-enterprise-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * RFC-005 · Bloque 8C.4 — Gestión admin de Deal Registrations (aprobar/rechazar/vincular pedido).
 */
export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  try {
    const [deals, fraudFlags] = await Promise.all([
      prisma.affiliateDealRegistration.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          affiliateId: true,
          vertical: true,
          organizationName: true,
          contactMasked: true,
          estimatedBudgetCents: true,
          b2gThresholdAlert: true,
          status: true,
          protectionDays: true,
          protectedUntil: true,
          linkedOrderId: true,
          createdAt: true,
        },
      }),
      prisma.affiliateFraudFlag.findMany({
        where: { resolved: false },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          affiliateId: true,
          orderId: true,
          flagType: true,
          trustScore: true,
          reason: true,
          traceId: true,
          createdAt: true,
        },
      }),
    ]);

    return NextResponse.json(
      {
        ok: true,
        deals: deals.map((d) => ({
          ...d,
          protectedUntil: d.protectedUntil ? d.protectedUntil.toISOString() : null,
          createdAt: d.createdAt.toISOString(),
        })),
        fraudFlags: fraudFlags.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() })),
        traceId,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json({ ok: true, deals: [], fraudFlags: [], traceId }, { status: 200 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_DEAL_PAYLOAD', traceId }, { status: 400 });
  }

  const parsed = AdminDealDecisionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_DEAL_PAYLOAD', traceId }, { status: 400 });
  }

  const { dealId, action, protectionDays, linkedOrderId, reason } = parsed.data;
  const existing = await prisma.affiliateDealRegistration.findUnique({
    where: { id: dealId },
    select: { id: true, affiliateId: true, status: true },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, errorCode: 'NOT_FOUND', traceId }, { status: 404 });
  }

  const days = protectionDays ?? DEFAULT_DEAL_PROTECTION_DAYS;
  const nextStatus =
    action === 'APPROVE'
      ? 'APPROVED_PROTECTED'
      : action === 'REJECT'
        ? 'REJECTED'
        : 'WON_CREDITED';

  const updated = await prisma.affiliateDealRegistration.update({
    where: { id: dealId },
    data: {
      status: nextStatus,
      protectionDays: days,
      protectedUntil: action === 'APPROVE' ? computeDealProtectedUntil(days) : undefined,
      linkedOrderId: linkedOrderId ?? undefined,
      decisionReason: reason ?? null,
      decidedBy: 'ADMIN',
      decidedAt: new Date(),
    },
    select: { id: true, status: true, protectedUntil: true },
  });

  await prisma.affiliateActivityLog.create({
    data: {
      affiliateId: existing.affiliateId.startsWith('ADMIN:') ? null : existing.affiliateId,
      orderId: linkedOrderId ?? null,
      action: `DEAL_${nextStatus}`,
      actor: 'ADMIN',
      traceId,
      summary: `Deal ${dealId} -> ${nextStatus} (${days}d).`,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      dealId: updated.id,
      status: updated.status,
      protectedUntil: updated.protectedUntil ? updated.protectedUntil.toISOString() : null,
      traceId,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
