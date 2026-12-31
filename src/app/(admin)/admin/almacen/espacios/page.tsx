import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import { listSpacesOverview } from '@/modules/rental-erp/spaces-stock-service';
import {
  AlmacenEspaciosClient,
  type SpacesOverviewData,
} from '@/components/admin/almacen/AlmacenEspaciosClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Espacios y Almacenes · Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenEspaciosPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/espacios');

  let initialData: SpacesOverviewData = {
    tenantId: ROOT_TENANT_ID,
    spaces: [],
    collections: [],
    summary: { totalSpaces: 0, warehousesCount: 0, rentableSpacesCount: 0, totalLocations: 0 },
  };
  try {
    initialData = await listSpacesOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!isMissingSchemaError(err)) console.error('[ADMIN_ALMACEN_ESPACIOS]', err);
  }
  return <AlmacenEspaciosClient initialData={initialData} />;
}
