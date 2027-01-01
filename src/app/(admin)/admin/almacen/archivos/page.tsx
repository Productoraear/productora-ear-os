import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, listFilesOverview } from '@/modules/rental-erp';
import { AlmacenArchivosClient, type FilesOverviewData } from '@/components/admin/almacen/AlmacenArchivosClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenArchivosPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/archivos');
  let data: FilesOverviewData = { tenantId: ROOT_TENANT_ID, folders: [], assets: [], starredCount: 0 };
  try {
    data = await listFilesOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_ARCHIVOS]', err);
    }
  }
  return <AlmacenArchivosClient initialData={data} />;
}
