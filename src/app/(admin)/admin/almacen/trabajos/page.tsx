import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import {
  getOrdersOverview,
  getProjectsOverview,
  getSalesDocumentsOverview,
} from '@/modules/rental-erp/orders-docs-service';
import {
  AlmacenTrabajosClient,
  type OrdersOverviewData,
  type SalesDocsOverviewData,
} from '@/components/admin/almacen/AlmacenTrabajosClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Trabajos y Documentos · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenTrabajosPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/trabajos');
  }

  let initialOrders: OrdersOverviewData = {
    tenantId: ROOT_TENANT_ID,
    orders: [],
    bucketCounts: {},
    summary: {
      totalOrders: 0,
      virtualRevenueCents: 0,
      previstaMarginCents: 0,
      realMarginCents: 0,
    },
  };
  let initialDocs: SalesDocsOverviewData = {
    tenantId: ROOT_TENANT_ID,
    quotes: [],
    proformas: [],
    contracts: [],
    creditNotes: [],
    invoices: [],
  };
  let projects: Array<{ id: string; projectNumber: string; name: string }> = [];

  try {
    const [o, d, p] = await Promise.all([
      getOrdersOverview(ROOT_TENANT_ID),
      getSalesDocumentsOverview(ROOT_TENANT_ID),
      getProjectsOverview(ROOT_TENANT_ID),
    ]);
    initialOrders = o;
    initialDocs = d;
    projects = p.projects.map((pr) => ({ id: pr.id, projectNumber: pr.projectNumber, name: pr.name }));
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_TRABAJOS] Error loading orders/docs:', err);
    }
  }

  return (
    <AlmacenTrabajosClient
      initialOrders={initialOrders}
      initialDocs={initialDocs}
      projects={projects}
    />
  );
}
