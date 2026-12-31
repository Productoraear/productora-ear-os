import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, getPurchasingOverview } from '@/modules/rental-erp';
import {
  AlmacenComprasClient,
  type PurchasingOverviewData,
} from '@/components/admin/almacen/AlmacenComprasClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Compras y Facturas · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenComprasPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/compras');
  }

  let initialData: PurchasingOverviewData = {
    tenantId: ROOT_TENANT_ID,
    orders: [],
    invoices: [],
    disposals: [],
    equipment: [],
    openIncidents: [],
    statusCounts: {},
    totals: {
      totalApprovedNetCents: 0,
      totalApprovedGrossCents: 0,
      pendingInvoicesGrossCents: 0,
      totalConsignedUnits: 0,
      netDisposalResultCents: 0,
    },
  };

  try {
    initialData = await getPurchasingOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_COMPRAS] Error loading purchasing:', err);
    }
  }

  return <AlmacenComprasClient initialData={initialData} />;
}
