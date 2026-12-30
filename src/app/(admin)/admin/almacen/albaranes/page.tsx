import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import {
  listAlbaranesWithReservations,
  type AlbaranRowDto,
} from '@/lib/inventory/almacen-ops2-service';
import { AlmacenAlbaranesClient } from '@/components/admin/almacen/AlmacenAlbaranesClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Albaranes & Firmas QR · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenAlbaranesPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/albaranes');
  }

  let initialAlbaranes: AlbaranRowDto[] = [];
  try {
    initialAlbaranes = await listAlbaranesWithReservations();
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_ALBARANES] Error loading albaranes:', err);
    }
  }

  return <AlmacenAlbaranesClient initialAlbaranes={initialAlbaranes} />;
}
