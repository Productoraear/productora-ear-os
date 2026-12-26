import { z } from 'zod';

export const EDITORIAL_SCHEMA_VERSION = 1 as const;

export const EditorialErrorCodeSchema = z.enum([
  'UNAUTHORIZED',
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'CONFLICT',
  'INTERNAL_ERROR',
]);

export type EditorialErrorCode = z.infer<typeof EditorialErrorCodeSchema>;

export const EditorialMetricSourceModeSchema = z.enum([
  'COMPUTED_DB',
  'MANUAL_VERIFIED',
]);

export type EditorialMetricSourceMode = z.infer<typeof EditorialMetricSourceModeSchema>;

export const EditorialMetricQueryKeySchema = z.enum([
  'PROVIDERS_COUNT',
  'PROVINCES_COUNT',
  'EVENTS_BOOKINGS_COUNT',
  'YEARS_OPERATING',
]);

export type EditorialMetricQueryKey = z.infer<typeof EditorialMetricQueryKeySchema>;

export const CaseStudyMetricItemSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    value: z.number().finite(),
    suffix: z.string().trim().max(24),
    progressPct: z.number().min(0).max(100),
  })
  .strict();

export type CaseStudyMetricItem = z.infer<typeof CaseStudyMetricItemSchema>;

export const CaseStudyPayloadSchema = z
  .object({
    schemaVersion: z.literal(1),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug debe ser kebab-case ASCII'),
    clientName: z.string().trim().min(2).max(140),
    sector: z.string().trim().min(2).max(100),
    headline: z.string().trim().min(4).max(220),
    problemTitle: z.string().trim().min(2).max(160),
    problemBody: z.string().trim().min(10).max(4000),
    solutionTitle: z.string().trim().min(2).max(160),
    solutionBody: z.string().trim().min(10).max(4000),
    metrics: z.array(CaseStudyMetricItemSchema).max(4),
    ceoQuote: z.string().trim().min(5).max(1500),
    ceoName: z.string().trim().min(2).max(120),
    ceoRole: z.string().trim().min(2).max(120),
    published: z.boolean(),
  })
  .strict();

export type CaseStudyPayload = z.infer<typeof CaseStudyPayloadSchema>;

export const TeamMemberPayloadSchema = z
  .object({
    schemaVersion: z.literal(1),
    name: z.string().trim().min(2).max(120),
    roleLabel: z.string().trim().min(2).max(120),
    bio: z.string().trim().min(10).max(2000),
    sortOrder: z.number().int().min(0).max(9999),
    isFeaturedContact: z.boolean(),
    published: z.boolean(),
  })
  .strict();

export type TeamMemberPayload = z.infer<typeof TeamMemberPayloadSchema>;

export const MetricBindingPayloadSchema = z
  .object({
    schemaVersion: z.literal(1),
    key: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9_]+$/, 'key debe ser snake_case ASCII'),
    label: z.string().trim().min(2).max(120),
    suffix: z.string().trim().max(24),
    sourceMode: EditorialMetricSourceModeSchema,
    queryKey: EditorialMetricQueryKeySchema,
    manualValue: z.number().int().min(0).max(100_000_000).nullable().optional(),
    sortOrder: z.number().int().min(0).max(9999),
    published: z.boolean(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.sourceMode === 'COMPUTED_DB' && data.manualValue !== null && data.manualValue !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['manualValue'],
        message: 'manualValue no permitido en modo COMPUTED_DB',
      });
    }
    if (data.sourceMode === 'MANUAL_VERIFIED' && (data.manualValue === null || data.manualValue === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['manualValue'],
        message: 'manualValue obligatorio en modo MANUAL_VERIFIED',
      });
    }
  });

export type MetricBindingPayload = z.infer<typeof MetricBindingPayloadSchema>;

export const NewsletterSubscribeSchema = z
  .object({
    schemaVersion: z.literal(1),
    email: z.string().trim().email().max(254),
    sourceRoute: z.string().trim().min(1).max(120),
    rgpdAccepted: z.literal(true),
  })
  .strict();

export type NewsletterSubscribePayload = z.infer<typeof NewsletterSubscribeSchema>;

export const AdminEditorialCreateSchema = z.discriminatedUnion('entity', [
  z
    .object({
      schemaVersion: z.literal(1),
      entity: z.literal('caseStudy'),
      data: CaseStudyPayloadSchema,
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(1),
      entity: z.literal('teamMember'),
      data: TeamMemberPayloadSchema,
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(1),
      entity: z.literal('metricBinding'),
      data: MetricBindingPayloadSchema,
    })
    .strict(),
]);

export type AdminEditorialCreateRequest = z.infer<typeof AdminEditorialCreateSchema>;

export const AdminEditorialPatchSchema = z.discriminatedUnion('entity', [
  z
    .object({
      schemaVersion: z.literal(1),
      entity: z.literal('caseStudy'),
      id: z.string().trim().min(1).max(120),
      data: CaseStudyPayloadSchema,
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(1),
      entity: z.literal('teamMember'),
      id: z.string().trim().min(1).max(120),
      data: TeamMemberPayloadSchema,
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(1),
      entity: z.literal('metricBinding'),
      id: z.string().trim().min(1).max(120),
      data: MetricBindingPayloadSchema,
    })
    .strict(),
]);

export type AdminEditorialPatchRequest = z.infer<typeof AdminEditorialPatchSchema>;

export const AdminEditorialDeleteSchema = z
  .object({
    schemaVersion: z.literal(1),
    entity: z.enum(['caseStudy', 'teamMember', 'metricBinding']),
    id: z.string().trim().min(1).max(120),
  })
  .strict();

export type AdminEditorialDeleteRequest = z.infer<typeof AdminEditorialDeleteSchema>;

export const PublicEditorialCaseStudySchema = z
  .object({
    id: z.string(),
    slug: z.string(),
    clientName: z.string(),
    sector: z.string(),
    headline: z.string(),
    problemTitle: z.string(),
    problemBody: z.string(),
    solutionTitle: z.string(),
    solutionBody: z.string(),
    metrics: z.array(CaseStudyMetricItemSchema).max(4),
    ceoQuote: z.string(),
    ceoName: z.string(),
    ceoRole: z.string(),
    updatedAt: z.string(),
  })
  .strict();

export const PublicEditorialTeamMemberSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    roleLabel: z.string(),
    bio: z.string(),
    sortOrder: z.number().int(),
    isFeaturedContact: z.boolean(),
  })
  .strict();

export const PublicEditorialMetricSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    value: z.number().int().min(0),
    suffix: z.string(),
    sourceMode: EditorialMetricSourceModeSchema,
    queryKey: EditorialMetricQueryKeySchema,
    sortOrder: z.number().int(),
  })
  .strict();

export const PublicEditorialShowcaseResponseSchema = z
  .object({
    schemaVersion: z.literal(1),
    generatedAt: z.string(),
    centralitaPhone: z.literal('+34 693 693 048'),
    metrics: z.array(PublicEditorialMetricSchema),
    caseStudies: z.array(PublicEditorialCaseStudySchema),
    teamMembers: z.array(PublicEditorialTeamMemberSchema),
  })
  .strict();

export type PublicEditorialShowcaseResponse = z.infer<typeof PublicEditorialShowcaseResponseSchema>;

export function normalizeNewsletterEmail(email: string): string {
  return email.trim().toLowerCase();
}
