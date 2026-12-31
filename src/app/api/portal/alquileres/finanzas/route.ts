import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import { CrossTenantError, resolvePortalTenantForIdentity } from '@/modules/rental-erp/tenant-context';
import { getFinanceOverview } from '@/modules/rental-erp/finance-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const overview = await getFinanceOverview(ctx.tenantId);
    return NextResponse.json({ ok: true, ...overview });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'PORTAL_FINANCE_ERROR';
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_FINANCE_ERROR', message }, { status: 500 });
  }
}
