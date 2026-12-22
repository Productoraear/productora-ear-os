import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  buildSafeCsv,
  filterExportablePayouts,
  type PayoutExportCandidate,
} from '@/lib/affiliates/affiliate-ops-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ExportQuerySchema = z
  .object({
    type: z.enum(['payouts', 'clicks', 'conversions']).default('payouts'),
    from: z.string().trim().max(32).optional(),
    to: z.string().trim().max(32).optional(),
    status: z.string().trim().max(32).optional(),
  })
  .strict();

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const parsed = ExportQuerySchema.safeParse({
    type: url.searchParams.get('type') ?? 'payouts',
    from: url.searchParams.get('from') ?? undefined,
    to: url.searchParams.get('to') ?? undefined,
    status: url.searchParams.get('status') ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: 'VALIDATION_ERROR', error: 'Parámetros de exportación inválidos.' },
      { status: 400 },
    );
  }

  const { type } = parsed.data;
  let csv = '';

  try {
    if (type === 'payouts') {
      const attrs = await prisma.affiliateOrderAttribution.findMany({
        where: { status: 'APPROVED' },
        take: 1000,
      });
      const affiliateIds = [...new Set(attrs.map((a) => a.affiliateId).filter((id): id is string => Boolean(id)))];
      const profiles =
        affiliateIds.length > 0
          ? await prisma.affiliateProfile.findMany({
              where: { id: { in: affiliateIds } },
              select: { id: true, clawbackBalanceCents: true },
            })
          : [];
      const debtByAffiliate = new Map(profiles.map((p) => [p.id, p.clawbackBalanceCents]));
      const candidates: PayoutExportCandidate[] = attrs.map((a) => ({
        affiliateCode: a.affiliateId ?? 'SIN_CODIGO',
        holderLabel: a.affiliateId ?? 'Partner',
        status: 'APPROVED',
        holdUntil: a.holdUntil,
        ibanChangedAt: null,
        kycVerified: false, // Fail-closed hasta verificar perfil bancario completo en BD
        ibanRaw: '',
        bic: '',
        amountCents: a.commissionCents,
        clawbackBalanceCents: a.affiliateId ? (debtByAffiliate.get(a.affiliateId) ?? 0) : 0,
      }));
      const eligible = filterExportablePayouts(candidates);
      csv = buildSafeCsv(
        ['affiliate_code', 'holder', 'iban', 'bic', 'amount_eur', 'amount_cents', 'currency'],
        eligible.map((e) => [
          e.affiliateCode,
          e.holderLabel,
          e.ibanRaw,
          e.bic,
          (e.amountCents / 100).toFixed(2),
          e.amountCents,
          'EUR',
        ]),
      );
    } else if (type === 'clicks') {
      const clicks = await prisma.affiliateClick.findMany({
        orderBy: { createdAt: 'desc' },
        take: 2000,
      });
      csv = buildSafeCsv(
        ['id', 'affiliate_id', 'channel', 'sub_id_1', 'sub_id_2', 'landing_path', 'created_at'],
        clicks.map((c) => [
          c.id,
          c.affiliateId,
          c.channel,
          c.subId1 ?? '',
          c.subId2 ?? '',
          c.landingPath,
          c.createdAt.toISOString(),
        ]),
      );
    } else {
      const convs = await prisma.affiliateOrderAttribution.findMany({
        orderBy: { createdAt: 'desc' },
        take: 2000,
      });
      csv = buildSafeCsv(
        ['order_id', 'affiliate_id', 'source', 'status', 'commission_cents', 'tier_snapshot', 'created_at'],
        convs.map((c) => [
          c.orderId,
          c.affiliateId ?? '',
          c.source,
          c.status,
          c.commissionCents,
          c.tierSnapshot,
          c.createdAt.toISOString(),
        ]),
      );
    }
  } catch {
    const headers =
      type === 'payouts'
        ? ['affiliate_code', 'holder', 'iban', 'bic', 'amount_eur', 'amount_cents', 'currency']
        : type === 'clicks'
          ? ['id', 'affiliate_id', 'channel', 'sub_id_1', 'sub_id_2', 'landing_path', 'created_at']
          : ['order_id', 'affiliate_id', 'source', 'status', 'commission_cents', 'tier_snapshot', 'created_at'];
    csv = buildSafeCsv(headers, []);
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ear-affiliates-${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
