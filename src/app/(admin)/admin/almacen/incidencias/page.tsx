import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import {
  AlmacenIncidenciasClient,
  type IncidentRowDto,
} from '@/components/admin/almacen/AlmacenIncidenciasClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Incidencias & Daños · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenIncidenciasPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/incidencias');
  }

  let initialIncidents: IncidentRowDto[] = [];
  let equipmentOptions: Array<{ id: string; modelName: string; sku: string | null }> = [];

  try {
    const [incidents, equipment] = await Promise.all([
      prisma.equipmentIncident.findMany({
        include: { equipment: { select: { modelName: true, sku: true, serialNumber: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.equipmentInventory.findMany({
        select: { id: true, modelName: true, sku: true },
        orderBy: { modelName: 'asc' },
      }),
    ]);

    initialIncidents = incidents.map((i) => ({
      id: i.id,
      code: i.code,
      equipmentId: i.equipmentId,
      eventId: i.eventId,
      severity: i.severity,
      detectedIn: i.detectedIn,
      blocksAvailability: i.blocksAvailability,
      affectedQty: i.affectedQty,
      description: i.description,
      status: i.status,
      estimatedCostCents: i.estimatedCostCents,
      actualCostCents: i.actualCostCents,
      billableCents: i.billableCents,
      chargeToClient: i.chargeToClient,
      imageMarkersJson: Array.isArray(i.imageMarkersJson)
        ? (i.imageMarkersJson as Array<{ url: string; x: number; y: number; note: string }>)
        : [],
      createdAt: i.createdAt.toISOString(),
      equipment: i.equipment,
    }));
    equipmentOptions = equipment;
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_INCIDENCIAS] Error loading incidents:', err);
    }
  }

  return (
    <AlmacenIncidenciasClient
      initialIncidents={initialIncidents}
      equipmentOptions={equipmentOptions}
    />
  );
}
