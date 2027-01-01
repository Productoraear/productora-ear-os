import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/security/adminGuard';
import {
  getPlannerGanttOverview,
  listTasksOverview,
  resolveAdminTenantId,
} from '@/modules/rental-erp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  try {
    const tenantId = await resolveAdminTenantId(request);
    const [planner, tasks] = await Promise.all([
      getPlannerGanttOverview(tenantId),
      listTasksOverview(tenantId),
    ]);
    return NextResponse.json({
      ok: true,
      tenantId,
      assignments: planner.assignments,
      tasks: tasks.tasks,
      overdueCount: tasks.overdueCount,
      capacity: planner.capacity,
      unsentPlanCount: planner.unsentPlanCount,
      openOffersCount: planner.openOffersCount,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, errorCode: 'AGENDA_ERROR', message: err instanceof Error ? err.message : 'ERROR' }, { status: 500 });
  }
}
