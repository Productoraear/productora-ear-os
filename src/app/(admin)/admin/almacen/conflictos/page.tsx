import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { getConflictsAndShortagesOverview } from '@/lib/inventory/almacen-service';
import {
  AlmacenConflictsClient,
  type GanttReservationRow,
} from '@/components/admin/almacen/AlmacenConflictsClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Conflictos & Subalquileres · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenConflictosPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/conflictos');
  }

  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + 14 * 86_400_000);
  let initialData = {
    windowStart: startsAt.toISOString(),
    windowEnd: endsAt.toISOString(),
    summary: { totalItems: 0, shortageCount: 0, missingUnits: 0, activeIncidentsCount: 0, activeSubrentalsCount: 0 },
    rows: [] as Awaited<ReturnType<typeof getConflictsAndShortagesOverview>>['rows'],
    subrentals: [] as Awaited<ReturnType<typeof getConflictsAndShortagesOverview>>['subrentals'],
  };
  let initialReservations: GanttReservationRow[] = [];

  try {
    const [overview, reservations] = await Promise.all([
      getConflictsAndShortagesOverview(startsAt, endsAt),
      prisma.inventoryReservation.findMany({
        where: {
          status: { not: 'CANCELLED' },
          effectiveStart: { lt: endsAt },
          effectiveEnd: { gt: startsAt },
        },
        include: { equipment: { select: { modelName: true, sku: true } } },
        orderBy: { startsAt: 'asc' },
        take: 200,
      }),
    ]);
    initialData = overview;
    initialReservations = reservations.map((r) => ({
      id: r.id,
      eventId: r.eventId,
      equipmentId: r.equipmentId,
      modelName: r.equipment.modelName,
      sku: r.equipment.sku,
      quantity: r.quantity,
      status: r.status,
      startsAt: r.startsAt.toISOString(),
      endsAt: r.endsAt.toISOString(),
      effectiveStart: r.effectiveStart.toISOString(),
      effectiveEnd: r.effectiveEnd.toISOString(),
    }));
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_CONFLICTOS] Error loading overview:', err);
    }
  }

  return (
    <AlmacenConflictsClient
      initialData={initialData}
      initialReservations={initialReservations}
    />
  );
}
