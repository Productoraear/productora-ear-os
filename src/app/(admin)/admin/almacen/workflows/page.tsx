import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, listWorkflowsOverview } from '@/modules/rental-erp';
import { AlmacenWorkflowsClient, type WorkflowsOverviewData } from '@/components/admin/almacen/AlmacenWorkflowsClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenWorkflowsPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/workflows');
  let data: WorkflowsOverviewData = { tenantId: ROOT_TENANT_ID, templatesCount: 0, templates: [], workflows: [], runs: [], failingCount: 0 };
  try {
    data = await listWorkflowsOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_WORKFLOWS]', err);
    }
  }
  return <AlmacenWorkflowsClient initialData={data} />;
}
