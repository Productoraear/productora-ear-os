import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, listAiSkillsAndProposals } from '@/modules/rental-erp';
import { AlmacenAjustesIaClient, type AiSkillsOverviewData } from '@/components/admin/almacen/AlmacenAjustesIaClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenAjustesIaPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/ajustes/ia');
  let data: AiSkillsOverviewData = { tenantId: ROOT_TENANT_ID, skills: [], proposals: [] };
  try {
    data = await listAiSkillsAndProposals(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_IA]', err);
    }
  }
  return <AlmacenAjustesIaClient initialData={data} />;
}
