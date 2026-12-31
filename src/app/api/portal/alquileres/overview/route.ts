import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/security/adminGuard';
import {
  CrossTenantError,
  getConflictsAndShortagesOverview,
  listAlbaranesWithReservations,
  listFleetWithItvAlerts,
  listIncidentsByTenant,
  listInventoryWithMetrics,
  listKitsWithAvailability,
  resolvePortalTenantForIdentity,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const ctx = await resolvePortalTenantForIdentity(auth);
    if (!ctx) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: 'TENANT_MEMBERSHIP_REQUIRED',
          message: 'Tu cuenta aún no tiene una organización activa asignada.',
        },
        { status: 403 },
      );
    }

    const now = new Date();
    const weekEnd = new Date(now.getTime() + 7 * 86_400_000);

    const [inventory, kits, conflicts, albaranes, incidents, fleet] = await Promise.all([
      listInventoryWithMetrics(ctx.tenantId),
      listKitsWithAvailability(now, weekEnd, ctx.tenantId),
      getConflictsAndShortagesOverview(now, weekEnd, ctx.tenantId),
      listAlbaranesWithReservations(ctx.tenantId),
      listIncidentsByTenant(ctx.tenantId),
      listFleetWithItvAlerts(ctx.tenantId, now),
    ]);

    return NextResponse.json({
      ok: true,
      organization: ctx.organization,
      role: ctx.role,
      inventory,
      kits,
      conflicts,
      albaranes,
      incidents,
      fleet,
    });
  } catch (err) {
    if (err instanceof CrossTenantError) {
      return NextResponse.json({ ok: false, errorCode: err.code }, { status: 403 });
    }
    const message = err instanceof Error ? err.message : 'ERROR_PORTAL_OVERVIEW';
    return NextResponse.json({ ok: false, errorCode: 'PORTAL_OVERVIEW_ERROR', message }, { status: 500 });
  }
}
