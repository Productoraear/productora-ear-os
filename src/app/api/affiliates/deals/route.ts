import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { adminAuth } from '@/lib/firebaseAdmin';
import { UserService } from '@/lib/services/UserService';
import {
  DEFAULT_DEAL_PROTECTION_DAYS,
  DealRegistrationInputSchema,
  computeDealProtectedUntil,
  computeLeadDedupeHash,
  evaluateB2gThresholdAlert,
  isDealConflictBlocked,
  maskContactIdentifier,
} from '@/lib/affiliates/affiliate-enterprise-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseSessionCookie(cookieHeader: string): string {
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0 && part.slice(0, idx).trim() === '__session') {
      return part.slice(idx + 1).trim();
    }
  }
  return '';
}

function bearerToken(authHeader: string | null): string {
  if (!authHeader) return '';
  const m = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return m ? m[1].trim() : '';
}

async function resolveSessionUid(request: Request): Promise<string | null> {
  const bearer = bearerToken(request.headers.get('authorization'));
  const sessionCookie = parseSessionCookie(request.headers.get('cookie') ?? '');
  if (!bearer && !sessionCookie) return null;
  try {
    const decoded = bearer
      ? await adminAuth.verifyIdToken(bearer)
      : await adminAuth.verifySessionCookie(sessionCookie, true);
    return decoded.uid;
  } catch {
    return null;
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const uid = await resolveSessionUid(request);
  if (!uid) {
    return NextResponse.json({ ok: false, errorCode: 'UNAUTHORIZED', traceId }, { status: 401 });
  }

  const isAdmin = await UserService.hasRole(uid, Role.ADMIN);
  const partner = await prisma.affiliateProfile.findUnique({
    where: { userId: uid },
    select: { id: true },
  });

  if (!isAdmin && !partner) {
    return NextResponse.json({ ok: false, errorCode: 'FORBIDDEN', traceId }, { status: 403 });
  }

  const deals = await prisma.affiliateDealRegistration.findMany({
    where: isAdmin ? {} : { affiliateId: partner?.id ?? '__none__' },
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
  });

  return NextResponse.json(
    {
      ok: true,
      deals: deals.map((d) => ({
        ...d,
        protectedUntil: d.protectedUntil ? d.protectedUntil.toISOString() : null,
        createdAt: d.createdAt.toISOString(),
      })),
      traceId,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const uid = await resolveSessionUid(request);
  if (!uid) {
    return NextResponse.json({ ok: false, errorCode: 'UNAUTHORIZED', traceId }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_DEAL_PAYLOAD', error: 'JSON inválido.', traceId },
      { status: 400 },
    );
  }

  const parsed = DealRegistrationInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_DEAL_PAYLOAD', error: 'Payload de oportunidad inválido.', traceId },
      { status: 400 },
    );
  }

  const partner = await prisma.affiliateProfile.findUnique({
    where: { userId: uid },
    select: { id: true, isActive: true },
  });
  const isAdmin = await UserService.hasRole(uid, Role.ADMIN);
  if (!partner && !isAdmin) {
    return NextResponse.json({ ok: false, errorCode: 'UNAUTHORIZED', traceId }, { status: 401 });
  }

  const affiliateId = partner?.id ?? `ADMIN:${uid}`;

  // Verificar aceptación de contrato activo si la campaña exige contrato.
  const activeContract = await prisma.affiliateContractVersion.findFirst({
    where: { isActive: true },
    orderBy: { publishedAt: 'desc' },
    select: { termsVersion: true },
  });
  if (activeContract && !isAdmin) {
    const acceptance = await prisma.affiliateContractAcceptance.findUnique({
      where: {
        uniq_aff_contract_acceptance: {
          affiliateId,
          termsVersion: activeContract.termsVersion,
        },
      },
      select: { id: true },
    });
    if (!acceptance) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'CONTRACT_NOT_ACCEPTED',
          error: `Debes aceptar la versión activa del contrato (${activeContract.termsVersion}) antes de registrar oportunidades.`,
          traceId,
        },
        { status: 400 },
      );
    }
  }

  const input = parsed.data;
  const leadDedupeHash = computeLeadDedupeHash(input.contactEmailOrCif);
  const existingDeals = await prisma.affiliateDealRegistration.findMany({
    where: {
      leadDedupeHash,
      status: { in: ['PENDING_REVIEW', 'APPROVED_PROTECTED'] },
    },
    select: { affiliateId: true, status: true, protectedUntil: true },
  });

  if (
    isDealConflictBlocked({
      existingDeals,
      requestingAffiliateId: affiliateId,
    })
  ) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'DEAL_ALREADY_PROTECTED',
        error: 'Esta oportunidad ya está protegida por otro afiliado dentro de su ventana activa.',
        traceId,
      },
      { status: 409 },
    );
  }

  const b2gThresholdAlert = evaluateB2gThresholdAlert(input.vertical, input.estimatedBudgetCents);
  const projectedProtectedUntil = computeDealProtectedUntil(DEFAULT_DEAL_PROTECTION_DAYS);

  const created = await prisma.affiliateDealRegistration.create({
    data: {
      affiliateId,
      vertical: input.vertical,
      organizationName: input.organizationName,
      leadDedupeHash,
      contactMasked: maskContactIdentifier(input.contactEmailOrCif),
      estimatedBudgetCents: input.estimatedBudgetCents,
      b2gThresholdAlert,
      notes: input.notes ?? null,
      status: 'PENDING_REVIEW',
      protectionDays: DEFAULT_DEAL_PROTECTION_DAYS,
      protectedUntil: null,
      traceId,
    },
    select: { id: true, status: true, b2gThresholdAlert: true },
  });

  await prisma.affiliateActivityLog.create({
    data: {
      affiliateId: partner?.id ?? null,
      action: 'DEAL_REGISTERED',
      actor: isAdmin ? 'ADMIN' : 'PARTNER',
      traceId,
      summary: `Deal ${created.id} (${input.vertical}) budget=${input.estimatedBudgetCents}cts b2gAlert=${String(b2gThresholdAlert)}.`,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      dealId: created.id,
      status: 'PENDING_REVIEW',
      protectedUntil: projectedProtectedUntil.toISOString(),
      b2gThresholdAlert: created.b2gThresholdAlert,
      traceId,
    },
    { status: 201, headers: { 'Cache-Control': 'no-store' } },
  );
}
