import { z } from 'zod';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · RFC-004 BLOQUE 1 — PROVIDER RECORD SCHEMA (SCHEMA-ON-READ)
 * ════════════════════════════════════════════════════════════════════════════
 * Contrato Zod `.strict()` versionado (`schemaVersion: 1`) para lectura segura
 * de atributos enriquecidos sobre registros de proveedor / campos JSONB sin
 * migraciones de Prisma ni casts `as any`.
 * ════════════════════════════════════════════════════════════════════════════
 */

export const PROVIDER_RECORD_SCHEMA_VERSION = 1 as const;

export const ProviderFaqItemSchema = z
  .object({
    question: z.string().trim().min(1),
    answer: z.string().trim().min(1),
  })
  .strict();

export const ProviderPriceRangeSchema = z
  .object({
    minCents: z.number().int().nonnegative(),
    maxCents: z.number().int().nonnegative().optional(),
    currency: z.literal('EUR').default('EUR'),
    label: z.string().trim().min(1).optional(),
  })
  .strict()
  .refine((val) => val.maxCents === undefined || val.maxCents >= val.minCents, {
    message: 'maxCents must be >= minCents',
  });

export const ProviderEnrichedJsonbSchema = z
  .object({
    schemaVersion: z.literal(PROVIDER_RECORD_SCHEMA_VERSION),
    structuredRates: z.boolean().optional(),
    priceRange: ProviderPriceRangeSchema.optional(),
    faqs: z.array(ProviderFaqItemSchema).optional(),
    keyAttributes: z.array(z.string().trim().min(1)).optional(),
    calendarActive: z.boolean().optional(),
    identityVerified: z.boolean().optional(),
    locationVerified: z.boolean().optional(),
  })
  .strict();

export const ProviderRecordInputSchema = z
  .object({
    id: z.union([z.string().trim().min(1), z.number().int().nonnegative()]).optional(),
    slug: z.string().trim().min(1).optional(),
    name: z.string().trim().nullable().optional(),
    category: z.string().trim().nullable().optional(),
    province: z.string().trim().nullable().optional(),
    municipality: z.string().trim().nullable().optional(),
    images: z.array(z.string().trim()).nullable().optional(),
    primaryImage: z.string().trim().nullable().optional(),
    price: z.union([z.string().trim(), z.number()]).nullable().optional(),
    priceRange: ProviderPriceRangeSchema.nullable().optional(),
    structuredRates: z.boolean().optional(),
    faqsCount: z.number().int().nonnegative().optional(),
    attributesCount: z.number().int().nonnegative().optional(),
    calendarActive: z.boolean().optional(),
    identityVerified: z.boolean().optional(),
    locationVerified: z.boolean().optional(),
    enriched: ProviderEnrichedJsonbSchema.nullable().optional(),
  })
  .strict();

export type ProviderFaqItem = z.infer<typeof ProviderFaqItemSchema>;
export type ProviderPriceRange = z.infer<typeof ProviderPriceRangeSchema>;
export type ProviderEnrichedJsonb = z.infer<typeof ProviderEnrichedJsonbSchema>;
export type ProviderRecordInput = z.infer<typeof ProviderRecordInputSchema>;

export type SafeParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; errorCode: 'INVALID_PROVIDER_SCHEMA'; issues: string[] };

export function parseProviderEnrichedJsonb(raw: unknown): SafeParseResult<ProviderEnrichedJsonb> {
  const result = ProviderEnrichedJsonbSchema.safeParse(raw);
  if (!result.success) {
    return {
      ok: false,
      errorCode: 'INVALID_PROVIDER_SCHEMA',
      issues: result.error.issues.map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`),
    };
  }
  return { ok: true, data: result.data };
}

export function parseProviderRecordInput(raw: unknown): SafeParseResult<ProviderRecordInput> {
  const result = ProviderRecordInputSchema.safeParse(raw);
  if (!result.success) {
    return {
      ok: false,
      errorCode: 'INVALID_PROVIDER_SCHEMA',
      issues: result.error.issues.map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`),
    };
  }
  return { ok: true, data: result.data };
}
