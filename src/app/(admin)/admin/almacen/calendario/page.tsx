import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import { getResourceCalendarOverview } from '@/modules/rental-erp/spaces-stock-service';
import {
  AlmacenCalendarioClient,
  type CalendarOverviewData,
} from '@/components/admin/almacen/AlmacenCalendarioClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Calendario y Bloqueos · Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenCalendarioPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) redirect('/login?from=/admin/almacen/calendario');

  let initialData: CalendarOverviewData = {
    tenantId: ROOT_TENANT_ID,
    itemRows: [],
    vehicleRows: [],
    unavailabilities: [],
  };
  try {
    initialData = await getResourceCalendarOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!isMissingSchemaError(err)) console.error('[ADMIN_ALMACEN_CALENDARIO]', err);
  }
  return <AlmacenCalendarioClient initialData={initialData} />;
}
