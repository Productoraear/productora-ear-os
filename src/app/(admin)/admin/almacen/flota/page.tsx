import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { listFleetWithItvAlerts } from '@/lib/inventory/almacen-ops2-service';
import { AlmacenFlotaClient } from '@/components/admin/almacen/AlmacenFlotaClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Flota ITV & Alertas · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenFlotaPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/flota');
  }

  let initialData: Awaited<ReturnType<typeof listFleetWithItvAlerts>> = {
    tenantId: 'ear-core',
    vehicles: [],
    alertsPreview: [],
    recentOutbox: [],
  };

  try {
    initialData = await listFleetWithItvAlerts();
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_FLOTA] Error loading fleet:', err);
    }
  }

  return <AlmacenFlotaClient initialData={initialData} />;
}
