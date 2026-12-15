import { z } from 'zod';

export const MarketplaceBookingErrorCodeSchema = z.enum([
  'INVALID_PAYLOAD',
  'PROVINCE_NO_COVERAGE',
  'EXCEEDS_MAX_BUDGET',
  'PROVIDER_EXPIRED',
  'PRICE_DELTA_APPROVAL_REQUIRED',
  'SAGA_ROLLBACK_REQUIRED',
  'INTERNAL_PERSIST_ERROR',
]);

export type MarketplaceBookingErrorCode = z.infer<
  typeof MarketplaceBookingErrorCodeSchema
>;

export const BookingLineItemInputSchema = z.object({
  providerSlug: z.string().min(1).max(140),
  providerName: z.string().min(1).max(180),
  category: z.string().min(1).max(80),
  province: z.string().min(1).max(80),
  totalServiceCents: z.number().int().min(0).max(100_000_000),
  providerRequiredDepositCents: z.number().int().min(0).max(100_000_000).default(10000),
  fallbackCandidateSlug: z.string().min(1).max(140).optional(),
  distanceKm: z.number().min(0).max(5000).default(0),
  isEdwinAgudelo: z.boolean().default(false),
});

export const BookingQuoteBreakdownSchema = z.object({
  providerSlug: z.string(),
  providerName: z.string(),
  category: z.string(),
  totalServiceCents: z.number().int().min(0),
  retentionHoldCents: z.number().int().min(0),
  stage2ConditionalCents: z.number().int().min(0),
  distanceKm: z.number().min(0),
  captureMode: z.enum(['manual_hold', 'edwin_direct']),
});

export const SlaWindowStateSchema = z.object({
  createdAtIso: z.string(),
  deadlineIso: z.string(),
  timezone: z.string().default('Europe/Madrid'),
  operationalMinutes: z.literal(120),
  operatingHoursLabel: z.literal('09:00–21:00'),
  status: z.enum([
    'PENDING_ACCEPTANCE',
    'ACCEPTED_STAGE2_READY',
    'ESCALATED_TO_CANDIDATE_2',
    'EXPIRED_RELEASED',
  ]),
  escalationCandidateSlug: z.string().nullable().default(null),
});

export const MultiLockRequestSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  eventProvince: z.string().min(2).max(80),
  pax: z.number().int().min(1).max(20000),
  roleContext: z.enum(['particular', 'boda', 'empresa', 'b2g', 'gran_produccion']).default('boda'),
  items: z.array(BookingLineItemInputSchema).min(1).max(65),
  action: z.enum(['CREATE_HOLD', 'ESCALATE_NEXT', 'RELEASE_SAGA']).default('CREATE_HOLD'),
  approvedDeltaPct: z.number().min(0).max(100).default(0),
});

export type BookingLineItemInput = z.infer<typeof BookingLineItemInputSchema>;
export type BookingQuoteBreakdown = z.infer<typeof BookingQuoteBreakdownSchema>;
export type SlaWindowState = z.infer<typeof SlaWindowStateSchema>;
export type MultiLockRequest = z.infer<typeof MultiLockRequestSchema>;
