import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, listDocumentTemplatesAndIntegrations } from '@/modules/rental-erp';
import { AlmacenAjustesPlantillasClient } from '@/components/admin/almacen/AlmacenAjustesPlantillasClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenAjustesPlantillasPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/ajustes/plantillas');
  let templates: Array<{ id: string; docType: string; name: string; accentHex: string }> = [];
  let integrations: Array<{ id: string; provider: string; status: string }> = [];
  try {
    const res = await listDocumentTemplatesAndIntegrations(ROOT_TENANT_ID);
    templates = res.templates;
    integrations = res.integrations;
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_PLANTILLAS]', err);
    }
  }
  return <AlmacenAjustesPlantillasClient initialTemplates={templates} initialIntegrations={integrations} />;
}
