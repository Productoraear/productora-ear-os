import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, getCommunicationOverview } from '@/modules/rental-erp';
import { AlmacenBandejaClient, type CommsOverviewData } from '@/components/admin/almacen/AlmacenBandejaClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenBandejaPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/bandeja');
  let data: CommsOverviewData = { tenantId: ROOT_TENANT_ID, channels: [] };
  try {
    data = await getCommunicationOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_BANDEJA]', err);
    }
  }
  return <AlmacenBandejaClient initialData={data} />;
}
