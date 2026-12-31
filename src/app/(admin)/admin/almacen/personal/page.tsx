import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID, getStaffOverview } from '@/modules/rental-erp';
import {
  AlmacenPersonalClient,
  type StaffOverviewData,
} from '@/components/admin/almacen/AlmacenPersonalClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Personal y Cuadrantes · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenPersonalPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/personal');
  }

  let initialData: StaffOverviewData = {
    tenantId: ROOT_TENANT_ID,
    staff: [],
    assignments: [],
    timeRegistrations: [],
    leaveRequests: [],
    rolePresets: [],
    members: [],
    summary: {
      totalStaff: 0,
      plantillaCount: 0,
      freelanceCount: 0,
      pendingHoursCount: 0,
      totalApprovedLaborCostCents: 0,
      pendingLeavesCount: 0,
      activeConflictsCount: 0,
    },
  };

  try {
    initialData = await getStaffOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_PERSONAL] Error loading staff:', err);
    }
  }

  return <AlmacenPersonalClient initialData={initialData} />;
}
