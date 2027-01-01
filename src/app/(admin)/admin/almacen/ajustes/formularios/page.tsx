import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, getMetaOverview } from '@/modules/rental-erp';
import { AlmacenAjustesFormulariosClient } from '@/components/admin/almacen/AlmacenAjustesFormulariosClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenAjustesFormulariosPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/ajustes/formularios');
  let forms: Array<{ id: string; entityType: string; visibleFieldsJson: unknown; requiredFieldsJson: unknown }> = [];
  try {
    const meta = await getMetaOverview(ROOT_TENANT_ID);
    forms = meta.creationForms;
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_FORMULARIOS]', err);
    }
  }
  return <AlmacenAjustesFormulariosClient initialForms={forms} />;
}
