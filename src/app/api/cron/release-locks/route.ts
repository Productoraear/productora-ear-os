import { NextResponse } from 'next/server';
import { releaseOrphanCalendarLocks } from '@/lib/finance/lock-release-saga';
import { describeCronAuthFailure, verifyCronSecret } from '@/lib/security/cronSecretGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  // 🔐 P-02 · SEC-1: este worker libera bloqueos de calendario (dinero real).
  // Sin `Authorization: Bearer <CRON_SECRET>` no ejecuta; en producción sin
  // secreto configurado responde 503 (fail-closed), nunca 200.
  const verdict = verifyCronSecret(req);
  if (!verdict.ok) {
    return NextResponse.json(describeCronAuthFailure(verdict), { status: verdict.status });
  }

  try {
    const result = await releaseOrphanCalendarLocks();
    return NextResponse.json({
      success: true,
      data: result
    }, { status: 200 });
  } catch (error) {
    console.error('[/api/cron/release-locks] Error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'INTERNAL_SERVER_ERROR'
    }, { status: 500 });
  }
}
