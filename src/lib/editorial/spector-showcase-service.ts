import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  CaseStudyMetricItemSchema,
  EDITORIAL_SCHEMA_VERSION,
  EditorialMetricQueryKeySchema,
  EditorialMetricSourceModeSchema,
  PublicEditorialShowcaseResponseSchema,
  normalizeNewsletterEmail,
  type AdminEditorialCreateRequest,
  type AdminEditorialDeleteRequest,
  type AdminEditorialPatchRequest,
  type CaseStudyMetricItem,
  type EditorialMetricQueryKey,
  type NewsletterSubscribePayload,
  type PublicEditorialMetricSchema,
  type PublicEditorialShowcaseResponse,
} from '@/lib/schemas/editorial-spector-contract';

const CENTRALITA_PUBLIC_PHONE = '+34 693 693 048' as const;
const FOUNDING_YEAR = 2016;

export type ComputedDbMetricsMap = Record<EditorialMetricQueryKey, number>;

type PublicMetricItem = z.infer<typeof PublicEditorialMetricSchema>;

const DEFAULT_METRIC_BINDINGS: ReadonlyArray<{
  key: string;
  label: string;
  suffix: string;
  queryKey: EditorialMetricQueryKey;
  sortOrder: number;
}> = [
  {
    key: 'active_providers',
    label: 'Proveedores catalogados',
    suffix: '+',
    queryKey: 'PROVIDERS_COUNT',
    sortOrder: 1,
  },
  {
    key: 'covered_provinces',
    label: 'Provincias cubiertas',
    suffix: '',
    queryKey: 'PROVINCES_COUNT',
    sortOrder: 2,
  },
  {
    key: 'completed_events',
    label: 'Eventos y reservas registradas',
    suffix: '+',
    queryKey: 'EVENTS_BOOKINGS_COUNT',
    sortOrder: 3,
  },
  {
    key: 'years_operating',
    label: 'Años de operación',
    suffix: '+',
    queryKey: 'YEARS_OPERATING',
    sortOrder: 4,
  },
];

function isMissingTableError(error: unknown): boolean {
  return (
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2021' || error.code === 'P2022')) ||
    error instanceof Prisma.PrismaClientInitializationError
  );
}

export function parseCaseStudyMetrics(raw: Prisma.JsonValue): CaseStudyMetricItem[] {
  const parsed = z.array(CaseStudyMetricItemSchema).max(4).safeParse(raw);
  return parsed.success ? parsed.data : [];
}

export async function computeAuditableDbMetrics(): Promise<ComputedDbMetricsMap> {
  const currentYear = new Date().getUTCFullYear();
  const yearsOperating = Math.max(1, currentYear - FOUNDING_YEAR);

  let providersCount = 0;
  let provincesCount = 0;
  let eventsBookingsCount = 0;

  try {
    const [providers, provinceGroups, productionEvents, b2bOrders] = await Promise.all([
      prisma.providerFicha.count(),
      prisma.providerFicha.groupBy({
        by: ['province'],
        where: {
          province: {
            not: null,
          },
        },
      }),
      prisma.productionEvent.count(),
      prisma.b2bBookingOrder.count(),
    ]);

    providersCount = providers;
    provincesCount = provinceGroups.filter(
      (g) => typeof g.province === 'string' && g.province.trim().length > 0
    ).length;
    eventsBookingsCount = productionEvents + b2bOrders;
  } catch (error: unknown) {
    if (!isMissingTableError(error)) {
      throw error;
    }
  }

  return {
    PROVIDERS_COUNT: providersCount,
    PROVINCES_COUNT: provincesCount,
    EVENTS_BOOKINGS_COUNT: eventsBookingsCount,
    YEARS_OPERATING: yearsOperating,
  };
}

function resolveMetricValue(
  sourceMode: 'COMPUTED_DB' | 'MANUAL_VERIFIED',
  queryKey: EditorialMetricQueryKey,
  manualValue: number | null,
  computed: ComputedDbMetricsMap
): number {
  if (sourceMode === 'MANUAL_VERIFIED' && typeof manualValue === 'number' && manualValue >= 0) {
    return manualValue;
  }
  return computed[queryKey];
}

export async function getPublicEditorialShowcase(): Promise<PublicEditorialShowcaseResponse> {
  const computed = await computeAuditableDbMetrics();

  let caseStudiesRows: Array<{
    id: string;
    slug: string;
    clientName: string;
    sector: string;
    headline: string;
    problemTitle: string;
    problemBody: string;
    solutionTitle: string;
    solutionBody: string;
    metricsJson: Prisma.JsonValue;
    ceoQuote: string;
    ceoName: string;
    ceoRole: string;
    updatedAt: Date;
  }> = [];

  let teamRows: Array<{
    id: string;
    name: string;
    roleLabel: string;
    bio: string;
    sortOrder: number;
    isFeaturedContact: boolean;
  }> = [];

  let metricRows: Array<{
    key: string;
    label: string;
    suffix: string;
    sourceMode: string;
    queryKey: string;
    manualValue: number | null;
    sortOrder: number;
  }> = [];

  try {
    [caseStudiesRows, teamRows, metricRows] = await Promise.all([
      prisma.editorialCaseStudy.findMany({
        where: { published: true },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          slug: true,
          clientName: true,
          sector: true,
          headline: true,
          problemTitle: true,
          problemBody: true,
          solutionTitle: true,
          solutionBody: true,
          metricsJson: true,
          ceoQuote: true,
          ceoName: true,
          ceoRole: true,
          updatedAt: true,
        },
      }),
      prisma.editorialTeamMember.findMany({
        where: { published: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          name: true,
          roleLabel: true,
          bio: true,
          sortOrder: true,
          isFeaturedContact: true,
        },
      }),
      prisma.editorialMetricBinding.findMany({
        where: { published: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          key: true,
          label: true,
          suffix: true,
          sourceMode: true,
          queryKey: true,
          manualValue: true,
          sortOrder: true,
        },
      }),
    ]);
  } catch (error: unknown) {
    if (!isMissingTableError(error)) {
      throw error;
    }
  }

  const metrics: PublicMetricItem[] =
    metricRows.length > 0
      ? metricRows.flatMap((row): PublicMetricItem[] => {
          const parsedMode = EditorialMetricSourceModeSchema.safeParse(row.sourceMode);
          const parsedQueryKey = EditorialMetricQueryKeySchema.safeParse(row.queryKey);
          if (!parsedMode.success || !parsedQueryKey.success) {
            return [];
          }
          return [
            {
              key: row.key,
              label: row.label,
              value: resolveMetricValue(
                parsedMode.data,
                parsedQueryKey.data,
                row.manualValue,
                computed
              ),
              suffix: row.suffix,
              sourceMode: parsedMode.data,
              queryKey: parsedQueryKey.data,
              sortOrder: row.sortOrder,
            },
          ];
        })
      : DEFAULT_METRIC_BINDINGS.map((item) => ({
          key: item.key,
          label: item.label,
          value: computed[item.queryKey],
          suffix: item.suffix,
          sourceMode: 'COMPUTED_DB' as const,
          queryKey: item.queryKey,
          sortOrder: item.sortOrder,
        }));

  const payload: PublicEditorialShowcaseResponse = {
    schemaVersion: EDITORIAL_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    centralitaPhone: CENTRALITA_PUBLIC_PHONE,
    metrics,
    caseStudies: caseStudiesRows.map((row) => ({
      id: row.id,
      slug: row.slug,
      clientName: row.clientName,
      sector: row.sector,
      headline: row.headline,
      problemTitle: row.problemTitle,
      problemBody: row.problemBody,
      solutionTitle: row.solutionTitle,
      solutionBody: row.solutionBody,
      metrics: parseCaseStudyMetrics(row.metricsJson),
      ceoQuote: row.ceoQuote,
      ceoName: row.ceoName,
      ceoRole: row.ceoRole,
      updatedAt: row.updatedAt.toISOString(),
    })),
    teamMembers: teamRows.map((row) => ({
      id: row.id,
      name: row.name,
      roleLabel: row.roleLabel,
      bio: row.bio,
      sortOrder: row.sortOrder,
      isFeaturedContact: row.isFeaturedContact,
    })),
  };

  return PublicEditorialShowcaseResponseSchema.parse(payload);
}

export async function subscribeNewsletterIdempotent(
  input: NewsletterSubscribePayload
): Promise<{
  ok: true;
  schemaVersion: 1;
  subscribed: true;
}> {
  const email = normalizeNewsletterEmail(input.email);
  const now = new Date();

  await prisma.newsletterSubscriber.upsert({
    where: { email },
    update: {
      sourceRoute: input.sourceRoute,
      rgpdAccepted: true,
      rgpdAcceptedAt: now,
      active: true,
    },
    create: {
      email,
      sourceRoute: input.sourceRoute,
      rgpdAccepted: true,
      rgpdAcceptedAt: now,
      active: true,
    },
  });

  return {
    ok: true,
    schemaVersion: EDITORIAL_SCHEMA_VERSION,
    subscribed: true,
  };
}

export async function getAdminEditorialOverview() {
  const [computedDbMetrics, caseStudies, teamMembers, metricBindings, subscribers] =
    await Promise.all([
      computeAuditableDbMetrics(),
      prisma.editorialCaseStudy.findMany({ orderBy: { updatedAt: 'desc' } }),
      prisma.editorialTeamMember.findMany({
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.editorialMetricBinding.findMany({
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.newsletterSubscriber.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          email: true,
          sourceRoute: true,
          rgpdAccepted: true,
          rgpdAcceptedAt: true,
          active: true,
          createdAt: true,
        },
      }),
    ]);

  return {
    schemaVersion: EDITORIAL_SCHEMA_VERSION,
    computedDbMetrics,
    caseStudies: caseStudies.map((cs) => ({
      ...cs,
      metrics: parseCaseStudyMetrics(cs.metricsJson),
    })),
    teamMembers,
    metricBindings,
    subscribers,
  };
}

export async function createAdminEditorialEntity(input: AdminEditorialCreateRequest) {
  if (input.entity === 'caseStudy') {
    const d = input.data;
    return prisma.editorialCaseStudy.create({
      data: {
        slug: d.slug,
        clientName: d.clientName,
        sector: d.sector,
        headline: d.headline,
        problemTitle: d.problemTitle,
        problemBody: d.problemBody,
        solutionTitle: d.solutionTitle,
        solutionBody: d.solutionBody,
        metricsJson: d.metrics as unknown as Prisma.InputJsonValue,
        ceoQuote: d.ceoQuote,
        ceoName: d.ceoName,
        ceoRole: d.ceoRole,
        published: d.published,
      },
    });
  }

  if (input.entity === 'teamMember') {
    const d = input.data;
    return prisma.editorialTeamMember.create({
      data: {
        name: d.name,
        roleLabel: d.roleLabel,
        bio: d.bio,
        sortOrder: d.sortOrder,
        isFeaturedContact: d.isFeaturedContact,
        published: d.published,
      },
    });
  }

  const d = input.data;
  return prisma.editorialMetricBinding.create({
    data: {
      key: d.key,
      label: d.label,
      suffix: d.suffix,
      sourceMode: d.sourceMode,
      queryKey: d.queryKey,
      manualValue: d.sourceMode === 'COMPUTED_DB' ? null : (d.manualValue ?? null),
      sortOrder: d.sortOrder,
      published: d.published,
    },
  });
}

export async function updateAdminEditorialEntity(input: AdminEditorialPatchRequest) {
  if (input.entity === 'caseStudy') {
    const d = input.data;
    return prisma.editorialCaseStudy.update({
      where: { id: input.id },
      data: {
        slug: d.slug,
        clientName: d.clientName,
        sector: d.sector,
        headline: d.headline,
        problemTitle: d.problemTitle,
        problemBody: d.problemBody,
        solutionTitle: d.solutionTitle,
        solutionBody: d.solutionBody,
        metricsJson: d.metrics as unknown as Prisma.InputJsonValue,
        ceoQuote: d.ceoQuote,
        ceoName: d.ceoName,
        ceoRole: d.ceoRole,
        published: d.published,
      },
    });
  }

  if (input.entity === 'teamMember') {
    const d = input.data;
    return prisma.editorialTeamMember.update({
      where: { id: input.id },
      data: {
        name: d.name,
        roleLabel: d.roleLabel,
        bio: d.bio,
        sortOrder: d.sortOrder,
        isFeaturedContact: d.isFeaturedContact,
        published: d.published,
      },
    });
  }

  const d = input.data;
  return prisma.editorialMetricBinding.update({
    where: { id: input.id },
    data: {
      key: d.key,
      label: d.label,
      suffix: d.suffix,
      sourceMode: d.sourceMode,
      queryKey: d.queryKey,
      manualValue: d.sourceMode === 'COMPUTED_DB' ? null : (d.manualValue ?? null),
      sortOrder: d.sortOrder,
      published: d.published,
    },
  });
}

export async function softDeleteAdminEditorialEntity(input: AdminEditorialDeleteRequest) {
  if (input.entity === 'caseStudy') {
    return prisma.editorialCaseStudy.update({
      where: { id: input.id },
      data: { published: false },
    });
  }

  if (input.entity === 'teamMember') {
    return prisma.editorialTeamMember.update({
      where: { id: input.id },
      data: { published: false },
    });
  }

  return prisma.editorialMetricBinding.update({
    where: { id: input.id },
    data: { published: false },
  });
}
