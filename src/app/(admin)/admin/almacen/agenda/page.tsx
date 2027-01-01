import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, getPlannerGanttOverview, listTasksOverview } from '@/modules/rental-erp';
import { AlmacenAgendaClient, type AgendaOverviewData } from '@/components/admin/almacen/AlmacenAgendaClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenAgendaPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/agenda');
  let data: AgendaOverviewData = { assignments: [], tasks: [], overdueCount: 0, unsentPlanCount: 0, openOffersCount: 0 };
  try {
    const [planner, tasks] = await Promise.all([getPlannerGanttOverview(ROOT_TENANT_ID), listTasksOverview(ROOT_TENANT_ID)]);
    data = {
      assignments: planner.assignments,
      tasks: tasks.tasks,
      overdueCount: tasks.overdueCount,
      unsentPlanCount: planner.unsentPlanCount,
      openOffersCount: planner.openOffersCount,
    };
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_AGENDA]', err);
    }
  }
  return <AlmacenAgendaClient initialData={data} />;
}
