import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import { listRepairTicketsOverview } from '@/modules/rental-erp/repairs-treasury-service';
import { AlmacenReparacionesClient, type RepairTicketsOverviewData } from '@/components/admin/almacen/AlmacenReparacionesClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Reparaciones · Admin EAR OS',
  robots: { index: false, follow: false },
};

export default async function AdminAlmacenReparacionesPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/reparaciones');
  let initialData: RepairTicketsOverviewData = { tenantId: ROOT_TENANT_ID, tickets: [], incidents: [] };
  try {
    initialData = await listRepairTicketsOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_REPARACIONES]', err);
    }
  }
  return <AlmacenReparacionesClient initialData={initialData} />;
}
