import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { adminAuth } from '@/lib/firebaseAdmin';
import { UserService } from '@/lib/services/UserService';
import { renderSelfBillingInvoiceHtml } from '@/lib/affiliates/affiliate-sepa-engine';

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

function maskTaxId(raw: string | null | undefined): string {
  if (!raw || raw.length < 4) return 'NO_VERIFICADO';
  return `${raw.slice(0, 2)}***${raw.slice(-2)}`;
}

/**
 * RFC-005 · Bloque 8C.3 — Descarga HTML imprimible de liquidación / autofactura.
 * Autorización estricta: solo ADMIN o el partner propietario de las líneas del lote (`403` si no).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ batchId: string }> },
): Promise<NextResponse> {
  const bearer = bearerToken(request.headers.get('authorization'));
  const sessionCookie = parseSessionCookie(request.headers.get('cookie') ?? '');
  if (!bearer && !sessionCookie) {
    return NextResponse.json({ ok: false, errorCode: 'UNAUTHORIZED' }, { status: 401 });
  }

  let uid = '';
  try {
    const decoded = bearer
      ? await adminAuth.verifyIdToken(bearer)
      : await adminAuth.verifySessionCookie(sessionCookie, true);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ ok: false, errorCode: 'UNAUTHORIZED' }, { status: 401 });
  }

  const { batchId } = await context.params;
  if (!batchId || batchId.length < 3) {
    return NextResponse.json({ ok: false, errorCode: 'INVALID_BATCH' }, { status: 400 });
  }

  const isAdmin = await UserService.hasRole(uid, Role.ADMIN);

  const batch = await prisma.affiliatePayoutBatch.findUnique({
    where: { id: batchId },
    select: {
      id: true,
      batchNumber: true,
      executionDate: true,
      status: true,
      selfInvoicePrefix: true,
    },
  });
  if (!batch) {
    return NextResponse.json({ ok: false, errorCode: 'NOT_FOUND' }, { status: 404 });
  }

  const lines = await prisma.affiliateOrderAttribution.findMany({
    where: { payoutBatchId: batch.id },
    select: { orderId: true, affiliateId: true, commissionCents: true, selfInvoiceNumber: true },
  });

  if (!isAdmin) {
    const partner = await prisma.affiliateProfile.findUnique({
      where: { userId: uid },
      select: { id: true, legalName: true, companyName: true, taxId: true, cifNif: true },
    });
    const ownedLines = partner ? lines.filter((l) => l.affiliateId === partner.id) : [];
    if (!partner || ownedLines.length === 0) {
      return NextResponse.json({ ok: false, errorCode: 'FORBIDDEN' }, { status: 403 });
    }
    const html = renderSelfBillingInvoiceHtml({
      batchNumber: batch.batchNumber,
      selfInvoiceNumber: ownedLines[0]?.selfInvoiceNumber ?? `${batch.selfInvoicePrefix}-000001`,
      executionDate: batch.executionDate,
      status: batch.status,
      issuerName: process.env.EAR_SEPA_DEBTOR_NAME || 'PRODUCTORA EAR SL',
      recipientLegalName: partner.legalName ?? partner.companyName ?? partner.id,
      recipientTaxIdMasked: maskTaxId(partner.taxId ?? partner.cifNif),
      lines: ownedLines.map((l) => ({ orderId: l.orderId, amountCents: l.commissionCents })),
    });
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const html = renderSelfBillingInvoiceHtml({
    batchNumber: batch.batchNumber,
    selfInvoiceNumber: lines[0]?.selfInvoiceNumber ?? `${batch.selfInvoicePrefix}-ADMIN`,
    executionDate: batch.executionDate,
    status: batch.status,
    issuerName: process.env.EAR_SEPA_DEBTOR_NAME || 'PRODUCTORA EAR SL',
    recipientLegalName: 'Consolidado Admin (todos los beneficiarios)',
    recipientTaxIdMasked: 'VERIFICADO',
    lines: lines.map((l) => ({ orderId: l.orderId, amountCents: l.commissionCents })),
  });
  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
