import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import {
  getConsignmentsAndRequestsOverview,
  getTreasuryAdvancedOverview,
} from '@/modules/rental-erp/repairs-treasury-service';
import { AlmacenPrevisionClient, type ConsignmentsOverviewData } from '@/components/admin/almacen/AlmacenPrevisionClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Previsión y Consignaciones · Admin EAR OS',
  robots: { index: false, follow: false },
};

export default async function AdminAlmacenPrevisionPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/prevision');
  let forecast = { currentCashCents: 0, buckets: [] as Array<{ days: number; inflowsCents: number; outflowsCents: number; netCents: number }> };
  let consignments: ConsignmentsOverviewData = { tenantId: ROOT_TENANT_ID, requests: [], settlements: [], customTypes: [] };
  try {
    const [t, c] = await Promise.all([
      getTreasuryAdvancedOverview(ROOT_TENANT_ID),
      getConsignmentsAndRequestsOverview(ROOT_TENANT_ID),
    ]);
    forecast = t.forecast;
    consignments = c;
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_PREVISION]', err);
    }
  }
  return <AlmacenPrevisionClient initialForecast={forecast} initialConsignments={consignments} />;
}
