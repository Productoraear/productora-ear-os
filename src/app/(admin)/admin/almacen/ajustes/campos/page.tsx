import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, getMetaOverview } from '@/modules/rental-erp';
import { AlmacenAjustesCamposClient, type MetaCustomFieldRow } from '@/components/admin/almacen/AlmacenAjustesCamposClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenAjustesCamposPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/ajustes/campos');
  let fields: MetaCustomFieldRow[] = [];
  try {
    const meta = await getMetaOverview(ROOT_TENANT_ID);
    fields = meta.customFields;
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_CAMPOS]', err);
    }
  }
  return <AlmacenAjustesCamposClient initialFields={fields} />;
}
