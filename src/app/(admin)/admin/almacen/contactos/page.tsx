import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, listContactsOverview } from '@/modules/rental-erp';
import { AlmacenContactosClient, type ContactsOverviewData } from '@/components/admin/almacen/AlmacenContactosClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenContactosPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/contactos');
  let data: ContactsOverviewData = { tenantId: ROOT_TENANT_ID, contacts: [] };
  try {
    data = await listContactsOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_CONTACTOS]', err);
    }
  }
  return <AlmacenContactosClient initialData={data} />;
}
