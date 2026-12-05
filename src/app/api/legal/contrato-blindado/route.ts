import { NextRequest, NextResponse } from 'next/server';
import {
  AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE,
  CONTRATO_BLINDADO_MARKDOWN,
  KYC_VERIFICATION_METHODS,
} from '@/lib/legal/sovereign-legal-kyc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/legal/contrato-blindado
 * Sirve el lead magnet 100 % anonimizado «El Contrato Blindado — Productora EAR»
 * como descarga directa Markdown (por defecto) o resumen estructurado (`?format=json`).
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  if (searchParams.get('format') === 'json') {
    return NextResponse.json(
      {
        ok: true,
        title: 'El Contrato Blindado — Productora EAR OS',
        filename: 'el-contrato-blindado-productora-ear.md',
        annualSubscriptionAffiliateRatePct: AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE,
        kycMethods: KYC_VERIFICATION_METHODS,
        markdown: CONTRATO_BLINDADO_MARKDOWN,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=300',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    );
  }

  return new NextResponse(CONTRATO_BLINDADO_MARKDOWN, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': 'attachment; filename="el-contrato-blindado-productora-ear.md"',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
