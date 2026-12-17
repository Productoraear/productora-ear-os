import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  CLIENT_CREDIT_COOKIE_NAME,
  generateOpaqueClientToken,
  getClientCreditSummary,
  isValidOpaqueClientToken,
  redeemClientCreditCents,
} from '@/lib/payments/client-credit-store';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ClientCreditActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('MARK_NO_REPLY_OR_UNAVAILABLE'),
    unlockId: z.string().trim().min(4).max(120),
  }),
  z.object({
    action: z.literal('REDEEM_QUOTE'),
    quoteId: z.string().trim().min(4).max(120),
    requestedCents: z.number().int().positive().max(100_000),
  }),
]);

export async function GET(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const existingToken = request.cookies.get(CLIENT_CREDIT_COOKIE_NAME)?.value;
  const emailParam = request.nextUrl.searchParams.get('email');

  if (!isValidOpaqueClientToken(existingToken) && !emailParam) {
    const newToken = generateOpaqueClientToken();
    const res = NextResponse.json(
      {
        ok: true,
        traceId,
        balanceCents: 0,
        unlockedProviderSlugs: [],
        unlocks: [],
      },
      { status: 200 },
    );
    res.cookies.set({
      name: CLIENT_CREDIT_COOKIE_NAME,
      value: newToken,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });
    return res;
  }

  const summary = await getClientCreditSummary(existingToken, emailParam);
  return NextResponse.json(
    {
      ok: true,
      traceId,
      balanceCents: summary.balanceCents,
      unlockedProviderSlugs: summary.unlockedProviderSlugs,
      unlocks: summary.unlocks,
    },
    { status: 200 },
  );
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const traceId = randomUUID();
  const cookieToken = request.cookies.get(CLIENT_CREDIT_COOKIE_NAME)?.value;
  if (!isValidOpaqueClientToken(cookieToken)) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'CREDIT_SESSION_MISSING',
        error: 'No hay sesión de saldo de cliente activa.',
        traceId,
      },
      { status: 400 },
    );
  }

  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = ClientCreditActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: parsed.error.issues[0]?.message ?? 'Parámetros de saldo inválidos.',
        traceId,
      },
      { status: 400 },
    );
  }

  if (parsed.data.action === 'REDEEM_QUOTE') {
    const result = await redeemClientCreditCents({
      clientToken: cookieToken,
      quoteId: parsed.data.quoteId,
      requestedCents: parsed.data.requestedCents,
    });
    return NextResponse.json(
      {
        ok: true,
        traceId,
        redeemedCents: result.redeemedCents,
        remainingCents: result.remainingCents,
      },
      { status: 200 },
    );
  }

  const unlock = await prisma.clientContactUnlock.findFirst({
    where: {
      id: parsed.data.unlockId,
      clientToken: cookieToken,
    },
    select: {
      id: true,
      status: true,
      guaranteeDeadlineAt: true,
      providerRespondedAt: true,
    },
  });

  if (!unlock) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'UNLOCK_NOT_FOUND',
        error: 'Desbloqueo no encontrado para tu sesión.',
        traceId,
      },
      { status: 404 },
    );
  }

  const deadlinePassed =
    unlock.guaranteeDeadlineAt !== null &&
    unlock.guaranteeDeadlineAt.getTime() <= Date.now();

  if (unlock.status === 'UNLOCKED' && !unlock.providerRespondedAt && deadlinePassed) {
    await prisma.clientContactUnlock.update({
      where: { id: unlock.id },
      data: { status: 'CREDITED_48H' },
    });
  }

  const summary = await getClientCreditSummary(cookieToken);
  return NextResponse.json(
    {
      ok: true,
      traceId,
      balanceCents: summary.balanceCents,
      unlocks: summary.unlocks,
    },
    { status: 200 },
  );
}
