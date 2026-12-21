import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import { AFFILIATE_SCHEMA_VERSION } from '@/lib/affiliates/affiliate-pro-contracts';
import {
  AdminVendorActionSchema,
  evaluateWalletWithdrawal,
  isCampaignAutoPausedByDeposit,
  settleClickBatchCents,
} from '@/lib/affiliates/affiliate-saas-engine';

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

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  return json({
    ok: true,
    schemaVersion: AFFILIATE_SCHEMA_VERSION,
    traceId: randomUUID(),
    roles: ['ADMIN', 'AFFILIATE', 'VENDOR'],
    trackingTypes: ['SALE', 'PROGRAM_CLICK', 'GENERAL_CLICK', 'ACTION_PPL', 'NETWORK_MLM'],
    shareSalesModes: ['DISABLE_ALL', 'ALL_AFFILIATES', 'MY_AFFILIATES'],
    approvalStatuses: ['IN_REVIEW', 'APPROVED', 'REJECTED'],
    creativeFormats: ['BANNER', 'TEXT_AD', 'INVISIBLE_LINK', 'VIRAL_VIDEO'],
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const traceId = randomUUID();
  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = AdminVendorActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return json(
      { ok: false, errorCode: 'VALIDATION_ERROR', error: 'Payload SaaS inválido.', traceId },
      400,
    );
  }

  const data = parsed.data;

  if (data.action === 'CHECK_AUTO_PAUSE') {
    const res = isCampaignAutoPausedByDeposit({
      vendorId: data.vendorId,
      vendorEnabled: data.vendorEnabled,
      depositRequired: data.depositRequired,
      vendorDepositCents: data.vendorDepositCents,
      minVendorDepositCents: data.minVendorDepositCents,
      shareSalesMode: data.shareSalesMode,
    });
    return json({ ok: true, vendorId: data.vendorId, ...res, traceId });
  }

  if (data.action === 'SETTLE_CLICK_BATCH') {
    const res = settleClickBatchCents({
      clickCount: data.clickCount,
      batchSize: data.batchSize,
      feePerBatchCents: data.feePerBatchCents,
    });
    return json({ ok: true, ...res, traceId });
  }

  if (data.action === 'SET_PROGRAM_APPROVAL') {
    if (data.approvalStatus === 'REJECTED' && !data.rejectionReason?.trim()) {
      return json(
        {
          ok: false,
          errorCode: 'VALIDATION_ERROR',
          error: 'El motivo de rechazo es obligatorio al rechazar un programa.',
          traceId,
        },
        400,
      );
    }
    return json({
      ok: true,
      campaignId: data.campaignId,
      approvalStatus: data.approvalStatus,
      rejectionReason: data.rejectionReason ?? null,
      traceId,
    });
  }

  const wallet = evaluateWalletWithdrawal({
    buckets: data.buckets,
    kycVerified: data.kycVerified,
    ibanRaw: data.ibanRaw,
    destination: data.destination,
  });

  if (!wallet.eligible) {
    return json(
      {
        ok: false,
        errorCode: 'WITHDRAWAL_NOT_ELIGIBLE',
        error: 'No cumple requisitos para solicitar retiro.',
        missing: wallet.missing,
        totalCents: wallet.totalCents,
        traceId,
      },
      400,
    );
  }

  return json({
    ok: true,
    action: 'REQUEST_WITHDRAWAL',
    destination: data.destination,
    totalCents: wallet.totalCents,
    status: 'PENDING_ADMIN_PAYOUT',
    traceId,
  });
}
