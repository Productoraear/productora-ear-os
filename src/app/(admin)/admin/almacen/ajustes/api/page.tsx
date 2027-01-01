import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, listApiKeys } from '@/modules/rental-erp';
import { AlmacenAjustesApiClient, type ApiKeysOverviewData } from '@/components/admin/almacen/AlmacenAjustesApiClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenAjustesApiPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/ajustes/api');
  let data: ApiKeysOverviewData = { scopesCount: 63, operationsCount: 177, mcpToolsCount: 177, keys: [] };
  try {
    data = await listApiKeys(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_API_KEYS]', err);
    }
  }
  return <AlmacenAjustesApiClient initialData={data} />;
}
