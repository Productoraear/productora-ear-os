import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import { getStockOperationsOverview } from '@/modules/rental-erp/spaces-stock-service';
import {
  AlmacenTransferenciasClient,
  type StockOperationsData,
} from '@/components/admin/almacen/AlmacenTransferenciasClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Stock y Transferencias · Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenTransferenciasPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/transferencias');

  let initialData: StockOperationsData = {
    tenantId: ROOT_TENANT_ID,
    serializedItems: [],
    bulkEntries: [],
    additions: [],
    counts: [],
    transfers: [],
    spaces: [],
    equipment: [],
  };
  try {
    initialData = await getStockOperationsOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!isMissingSchemaError(err)) console.error('[ADMIN_ALMACEN_TRANSFERENCIAS]', err);
  }
  return <AlmacenTransferenciasClient initialData={initialData} />;
}
