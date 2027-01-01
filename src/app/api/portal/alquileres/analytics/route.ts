import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import {
  CrossTenantError,
  getPortalConfig,
  getRentalAnalyticsOverview,
  resolvePortalTenantForIdentity,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) return NextResponse.json({ ok: false, errorCode: 'TENANT_MEMBERSHIP_REQUIRED' }, { status: 403 });
    const cfg = await getPortalConfig(ctx.tenantId);
    if (!cfg.visibleSections.Facturas) return NextResponse.json({ ok: false, errorCode: 'SECTION_DISABLED' }, { status: 403 });
    return NextResponse.json({ ok: true, ...(await getRentalAnalyticsOverview(ctx.tenantId)) });
  } catch (err) {
    if (err instanceof CrossTenantError) return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_ANALYTICS_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
