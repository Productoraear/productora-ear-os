import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, getPlannerGanttOverview } from '@/modules/rental-erp';
import { AlmacenPlannerClient, type PlannerOverviewData } from '@/components/admin/almacen/AlmacenPlannerClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenPlannerPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/planner');
  let data: PlannerOverviewData = {
    tenantId: ROOT_TENANT_ID,
    staff: [],
    vehicles: [],
    teams: [],
    unsentPlanCount: 0,
    openOffersCount: 0,
    capacity: { availableMinutes: 0, plannedMinutes: 0, utilizationPct: 0, freeMinutes: 0 },
    ganttRows: [],
  };
  try {
    data = await getPlannerGanttOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_PLANNER]', err);
    }
  }
  return <AlmacenPlannerClient initialData={data} />;
}
