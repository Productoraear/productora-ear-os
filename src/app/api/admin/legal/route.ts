import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
} from '@/lib/constants/ear-os-ssot';
import {
  AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE,
  CONTRATO_BLINDADO_MARKDOWN,
  KYC_VERIFICATION_METHODS,
  resolveKycMethod,
} from '@/lib/legal/sovereign-legal-kyc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

const LegalActionSchema = z
  .object({
    action: z.enum(['ISSUE_EIDAS_FRAMEWORK', 'SET_KYC_POLICY', 'DISPATCH_LEGAL_DOSSIER']),
    kycMethodId: z
      .enum(['STRIPE_IDENTITY', 'FNMT_CLAVE', 'EIDAS_AUTOFIRMA', 'SEPA_BANK_VERIFY', 'ASSISTED_VIDEO_KYC'])
      .optional(),
    cookieMode: z.enum(['STRICT', 'STANDARD']).optional(),
  })
  .strict();

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    {
      ok: true,
      operatorEmail: auth.email,
      governance: {
        b2gCeilingEur: AJUSTE_PREVENTIVO_B2G_EUR,
        priceLockDepositEur: DEPOSITO_STRIPE_EUR,
        splLimitDb: LIMITE_SPL_DB,
        splitSoberano: SPLIT_SOBERANO,
        annualAffiliateCommissionRatePct: AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE,
        centralita: CENTRALITA_EAR_OS,
      },
      kycMethods: KYC_VERIFICATION_METHODS,
      contratoBlindado: {
        downloadUrl: '/api/legal/contrato-blindado',
        previewBytes: Buffer.byteLength(CONTRATO_BLINDADO_MARKDOWN, 'utf8'),
      },
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'INVALID_JSON' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const parsed = LegalActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'INVALID_LEGAL_ACTION', details: parsed.error.issues },
      { status: 422, headers: NO_STORE_HEADERS },
    );
  }

  const selectedKyc = resolveKycMethod(parsed.data.kycMethodId ?? 'STRIPE_IDENTITY');
  const issuedAt = new Date().toISOString();
  const payloadSummary = JSON.stringify({
    action: parsed.data.action,
    operator: auth.email,
    kycMethod: selectedKyc?.id ?? 'STRIPE_IDENTITY',
    cookieMode: parsed.data.cookieMode ?? 'STRICT',
    b2gCeilingEur: AJUSTE_PREVENTIVO_B2G_EUR,
    annualAffiliateRatePct: AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE,
    issuedAt,
  });

  const sha256 = createHash('sha256').update(payloadSummary).digest('hex');

  return NextResponse.json(
    {
      ok: true,
      artifact: {
        action: parsed.data.action,
        issuedAt,
        sha256,
        selectedKycMethod: selectedKyc,
        cookieMode: parsed.data.cookieMode ?? 'STRICT',
        contratoBlindadoUrl: '/api/legal/contrato-blindado',
      },
    },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}
