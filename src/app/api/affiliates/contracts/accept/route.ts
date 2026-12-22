import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { adminAuth } from '@/lib/firebaseAdmin';
import { UserService } from '@/lib/services/UserService';
import { hashPiiIdentifier } from '@/lib/affiliates/affiliate-pro-engine';
import {
  AcceptContractSchema,
  computeContractBodySha256,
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

/**
 * RFC-005 · Bloque 8C.4 — Firma digital versionada de términos de campaña.
 * Registra `termsVersion`, `contractSha256`, `ipHash` (sin PII cruda) y `acceptedAt`.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const traceId = randomUUID();
  const bearer = bearerToken(request.headers.get('authorization'));
  const sessionCookie = parseSessionCookie(request.headers.get('cookie') ?? '');
  if (!bearer && !sessionCookie) {
    return NextResponse.json({ ok: false, errorCode: 'UNAUTHORIZED', traceId }, { status: 401 });
  }

  let uid = '';
  try {
    const decoded = bearer
      ? await adminAuth.verifyIdToken(bearer)
      : await adminAuth.verifySessionCookie(sessionCookie, true);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'UNAUTHORIZED', traceId }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_PAYLOAD', traceId }, { status: 400 });
  }

  const parsed = AcceptContractSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_PAYLOAD', traceId }, { status: 400 });
  }

  const partner = await prisma.affiliateProfile.findUnique({
    where: { userId: uid },
    select: { id: true },
  });
  const isAdmin = await UserService.hasRole(uid, Role.ADMIN);
  if (!partner && !isAdmin) {
    return NextResponse.json({ ok: false, errorCode: 'UNAUTHORIZED', traceId }, { status: 401 });
  }

  const affiliateId = partner?.id ?? `ADMIN:${uid}`;
  const { termsVersion, contractSha256 } = parsed.data;

  const contract = await prisma.affiliateContractVersion.findUnique({
    where: { termsVersion },
    select: { termsVersion: true, bodySha256: true },
  });
  const effectiveHash =
    contract?.bodySha256 ?? contractSha256 ?? computeContractBodySha256(`EAR-TERMS:${termsVersion}`);

  const forwardedIp = (request.headers.get('x-forwarded-for') ?? '0.0.0.0').split(',')[0].trim();
  const ipHash = hashPiiIdentifier(forwardedIp);
  const userAgent = (request.headers.get('user-agent') ?? '').slice(0, 200) || null;

  const acceptance = await prisma.affiliateContractAcceptance.upsert({
    where: {
      uniq_aff_contract_acceptance: {
        affiliateId,
        termsVersion,
      },
    },
    create: {
      affiliateId,
      termsVersion,
      contractSha256: effectiveHash,
      ipHash,
      userAgent,
    },
    update: {},
    select: { id: true, termsVersion: true, contractSha256: true, acceptedAt: true },
  });

  return NextResponse.json(
    {
      ok: true,
      acceptanceId: acceptance.id,
      termsVersion: acceptance.termsVersion,
      contractSha256: acceptance.contractSha256,
      acceptedAt: acceptance.acceptedAt.toISOString(),
      traceId,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
