import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdminFromHeaders } from '@/lib/security/adminGuard';
import {
  computeAuditableDbMetrics,
  getAdminEditorialOverview,
} from '@/lib/editorial/spector-showcase-service';
import {
  EDITORIAL_SCHEMA_VERSION,
  EditorialMetricQueryKeySchema,
  EditorialMetricSourceModeSchema,
} from '@/lib/schemas/editorial-spector-contract';
import { EditorialCeoConsole } from '@/components/admin/editorial/EditorialCeoConsole';
import type { AdminEditorialOverviewSnapshot } from '@/components/admin/editorial/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Consola Editorial CEO · Spector Pro · EAR OS',
  description:
    'Panel administrativo RBAC para casos de éxito, especialistas, métricas auditables y suscriptores newsletter.',
  robots: { index: false, follow: false },
};

function isMissingTableError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === 'P2021' || error.code === 'P2022')
  );
}

export default async function AdminEditorialPage(): Promise<React.JSX.Element> {
  const auth = await requireAdminFromHeaders();
  if (!auth.ok) {
    redirect('/login?from=/admin/editorial');
  }

  let initialSnapshot: AdminEditorialOverviewSnapshot;

  try {
    const raw = await getAdminEditorialOverview();
    initialSnapshot = {
      schemaVersion: EDITORIAL_SCHEMA_VERSION,
      computedDbMetrics: raw.computedDbMetrics,
      caseStudies: raw.caseStudies.map((cs) => ({
        id: cs.id,
        slug: cs.slug,
        clientName: cs.clientName,
        sector: cs.sector,
        headline: cs.headline,
        problemTitle: cs.problemTitle,
        problemBody: cs.problemBody,
        solutionTitle: cs.solutionTitle,
        solutionBody: cs.solutionBody,
        metrics: cs.metrics,
        ceoQuote: cs.ceoQuote,
        ceoName: cs.ceoName,
        ceoRole: cs.ceoRole,
        published: cs.published,
        updatedAt: cs.updatedAt.toISOString(),
      })),
      teamMembers: raw.teamMembers.map((tm) => ({
        id: tm.id,
        name: tm.name,
        roleLabel: tm.roleLabel,
        bio: tm.bio,
        sortOrder: tm.sortOrder,
        isFeaturedContact: tm.isFeaturedContact,
        published: tm.published,
        updatedAt: tm.updatedAt.toISOString(),
      })),
      metricBindings: raw.metricBindings.flatMap((mb) => {
        const parsedMode = EditorialMetricSourceModeSchema.safeParse(mb.sourceMode);
        const parsedQueryKey = EditorialMetricQueryKeySchema.safeParse(mb.queryKey);
        if (!parsedMode.success || !parsedQueryKey.success) {
          return [];
        }
        return [
          {
            id: mb.id,
            key: mb.key,
            label: mb.label,
            suffix: mb.suffix,
            sourceMode: parsedMode.data,
            queryKey: parsedQueryKey.data,
            manualValue: mb.manualValue,
            sortOrder: mb.sortOrder,
            published: mb.published,
            updatedAt: mb.updatedAt.toISOString(),
          },
        ];
      }),
      subscribers: raw.subscribers.map((sub) => ({
        id: sub.id,
        email: sub.email,
        sourceRoute: sub.sourceRoute,
        rgpdAccepted: sub.rgpdAccepted,
        rgpdAcceptedAt: sub.rgpdAcceptedAt.toISOString(),
        active: sub.active,
        createdAt: sub.createdAt.toISOString(),
      })),
    };
  } catch (error: unknown) {
    if (!isMissingTableError(error)) {
      throw error;
    }
    const computedDbMetrics = await computeAuditableDbMetrics();
    initialSnapshot = {
      schemaVersion: EDITORIAL_SCHEMA_VERSION,
      computedDbMetrics,
      caseStudies: [],
      teamMembers: [],
      metricBindings: [],
      subscribers: [],
    };
  }

  return <EditorialCeoConsole initial={initialSnapshot} />;
}
