import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import { getProjectsOverview } from '@/modules/rental-erp/orders-docs-service';
import {
  AlmacenProyectosClient,
  type ProjectsOverviewData,
} from '@/components/admin/almacen/AlmacenProyectosClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Proyectos · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenProyectosPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/proyectos');
  }

  let initialData: ProjectsOverviewData = {
    tenantId: ROOT_TENANT_ID,
    projectTypes: [],
    projects: [],
    summary: {
      totalProjects: 0,
      activeProjects: 0,
      confirmedProjects: 0,
      archivedProjects: 0,
      totalVirtualRevenueCents: 0,
      totalRealMarginCents: 0,
    },
  };

  try {
    initialData = await getProjectsOverview(ROOT_TENANT_ID);
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_PROYECTOS] Error loading projects:', err);
    }
  }

  return <AlmacenProyectosClient initialData={initialData} />;
}
