import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, getRentalAnalyticsOverview } from '@/modules/rental-erp';
import { AlmacenAnaliticaClient, type AnalyticsOverviewData } from '@/components/admin/almacen/AlmacenAnaliticaClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AlmacenAnaliticaPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/analitica');
  let data: AnalyticsOverviewData = {
    tenantId: ROOT_TENANT_ID,
    kpis: { invoicedGrossCents: 0, collectedCents: 0, pendingCollectionCents: 0, ordersCount: 0, avgMarginPct: 0, crmOpenWeightedCents: 0, crmWonCents: 0, inventoryPotentialDayCents: 0, openTasksCount: 0 },
    equipmentCount: 0,
  };
  try {
    data = await getRentalAnalyticsOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_ANALITICA]', err);
    }
  }
  return <AlmacenAnaliticaClient initialData={data} />;
}
