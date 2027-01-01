import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, listServicesOverview } from '@/modules/rental-erp';
import { AlmacenServiciosClient, type ServicesOverviewData } from '@/components/admin/almacen/AlmacenServiciosClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenServiciosPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/servicios');
  let data: ServicesOverviewData = { tenantId: ROOT_TENANT_ID, services: [], internalServices: [] };
  try {
    data = await listServicesOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_SERVICIOS]', err);
    }
  }
  return <AlmacenServiciosClient initialData={data} />;
}
