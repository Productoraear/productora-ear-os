import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import { getTreasuryAdvancedOverview } from '@/modules/rental-erp/repairs-treasury-service';
import { AlmacenCajaClient, type TreasuryAdvancedData } from '@/components/admin/almacen/AlmacenCajaClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Caja y Arqueos · Admin EAR OS',
  robots: { index: false, follow: false },
};

export default async function AdminAlmacenCajaPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/caja');
  let initialData: TreasuryAdvancedData = {
    tenantId: ROOT_TENANT_ID,
    accounts: [],
    paymentMethods: [],
    ledgerAccounts: [],
    cashSessions: [],
    forecast: { currentCashCents: 0, buckets: [] },
  };
  try {
    initialData = await getTreasuryAdvancedOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022'))) {
      console.error('[ADMIN_ALMACEN_CAJA]', err);
    }
  }
  return <AlmacenCajaClient initialData={initialData} />;
}
