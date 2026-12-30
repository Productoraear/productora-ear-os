import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import {
  listInventoryWithMetrics,
  listKitsWithAvailability,
  type InventoryItemWithMetrics,
  type KitWithAvailability,
} from '@/lib/inventory/almacen-service';
import { AlmacenKitsClient } from '@/components/admin/almacen/AlmacenKitsClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Kits & Packs · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenKitsPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/kits');
  }

  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + 7 * 86_400_000);
  let kits: KitWithAvailability[] = [];
  let items: InventoryItemWithMetrics[] = [];

  try {
    [kits, items] = await Promise.all([
      listKitsWithAvailability(startsAt, endsAt),
      listInventoryWithMetrics(),
    ]);
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_KITS] Error loading kits:', err);
    }
  }

  return (
    <AlmacenKitsClient
      initialKits={kits}
      inventoryItems={items}
      defaultStart={startsAt.toISOString()}
      defaultEnd={endsAt.toISOString()}
    />
  );
}
