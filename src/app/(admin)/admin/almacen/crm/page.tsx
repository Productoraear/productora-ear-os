import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, getCrmOverview } from '@/modules/rental-erp';
import { AlmacenCrmClient, type CrmOverviewData } from '@/components/admin/almacen/AlmacenCrmClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenCrmPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/crm');
  let data: CrmOverviewData = {
    tenantId: ROOT_TENANT_ID,
    pipelines: [],
    contacts: [],
    opportunities: [],
    summary: { openCount: 0, wonCount: 0, totalPipelineCents: 0, totalWeightedCents: 0, wonCents: 0 },
  };
  try {
    data = await getCrmOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_CRM]', err);
    }
  }
  return <AlmacenCrmClient initialData={data} />;
}
