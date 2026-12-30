import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { listInventoryWithMetrics, type InventoryItemWithMetrics } from '@/lib/inventory/almacen-service';
import { AlmacenInventoryClient } from '@/components/admin/almacen/AlmacenInventoryClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Almacén QR & Stock · Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen');
  }

  let initialItems: InventoryItemWithMetrics[] = [];
  try {
    initialItems = await listInventoryWithMetrics();
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN] Error loading inventory:', err);
    }
  }

  return <AlmacenInventoryClient initialItems={initialItems} />;
}
