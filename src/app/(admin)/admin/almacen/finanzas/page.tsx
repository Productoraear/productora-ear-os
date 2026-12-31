import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import { ROOT_TENANT_ID } from '@/modules/rental-erp/tenant-context';
import { getFinanceOverview } from '@/modules/rental-erp/finance-service';
import {
  DEFAULT_VISIBLE_SECTIONS,
  getPortalConfig,
} from '@/modules/rental-erp/portal-config-service';
import {
  AlmacenFinanzasClient,
  type FinanceOverviewData,
  type PortalConfigClientDto,
} from '@/components/admin/almacen/AlmacenFinanzasClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Finanzas e Impuestos · Almacén Admin EAR OS',
  robots: { index: false, follow: false },
};

function isMissingSchemaError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && (err.code === 'P2021' || err.code === 'P2022');
}

export default async function AdminAlmacenFinanzasPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/almacen/finanzas');
  }

  let initialData: FinanceOverviewData = {
    tenantId: ROOT_TENANT_ID,
    taxProfiles: [],
    fiscalSettings: null,
    accounts: [],
    documents: [],
    payments: [],
    periodLock: null,
    verifactuQueueCount: 0,
    totals: {
      totalTreasuryCents: 0,
      validatedGrossCents: 0,
    },
  };

  let initialPortalConfig: PortalConfigClientDto = {
    tenantId: ROOT_TENANT_ID,
    visibleSections: { ...DEFAULT_VISIBLE_SECTIONS },
    onlinePaymentsEnabled: true,
    digitalSignatureEnabled: true,
    digitalWaybillEnabled: true,
    brandAccentHex: '#E5412D',
    welcomeHeadline: 'Espacio operativo y documental',
  };

  try {
    const [fin, cfg] = await Promise.all([
      getFinanceOverview(ROOT_TENANT_ID),
      getPortalConfig(ROOT_TENANT_ID),
    ]);
    initialData = fin;
    initialPortalConfig = cfg;
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ADMIN_ALMACEN_FINANZAS] Error loading finance:', err);
    }
  }

  return (
    <AlmacenFinanzasClient
      initialData={initialData}
      initialPortalConfig={initialPortalConfig}
    />
  );
}
