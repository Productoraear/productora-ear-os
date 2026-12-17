import { z } from 'zod';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  DEPOSITO_STRIPE_EUR,
  MAX_TOTAL_ESTIMADO_EUR,
  SUPLEMENTO_HOTEL_EUR,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { VarenoEditorialConfigSchema } from '@/lib/config/vareno-editorial-constants';

export const SOLISTA_FLOOR_CENTS = Math.round(TARIFA_BASE_SOLISTA_EUR * 100);
export const SOLISTA_STANDARD_CENTS = Math.round(TARIFA_ESTANDAR_SOLISTA_EUR * 100);
export const MAX_QUOTE_TOTAL_CENTS = Math.round(MAX_TOTAL_ESTIMADO_EUR * 100);
export const B2G_MINOR_CONTRACT_CEILING_CENTS = Math.round(AJUSTE_PREVENTIVO_B2G_EUR * 100);
export const DEFAULT_DEPOSIT_CENTS = Math.round(DEPOSITO_STRIPE_EUR * 100);
export const LODGING_SUPPLEMENT_CENTS = Math.round(SUPLEMENTO_HOTEL_EUR * 100);
export const TRANSFER_BIZUM_THRESHOLD_CENTS = 150_000;
export const VERIFACTU_MIN_TOTAL_CENTS = 500;
export const EXPLORATION_SENTINEL_DATE = '2099-12-31';

export const PresupuestoErrorCodeSchema = z.enum([
  'INVALID_EVENT_DATE',
  'INVALID_COUPON',
  'FLOOR_VIOLATION',
  'OUT_OF_BOUNDS_QUOTE',
  'PAYMENT_REQUIRED',
  'SLOT_CONFLICT',
  'SERVICE_UNAVAILABLE',
  'INVALID_PAYLOAD',
  'INVALID_PRESUPUESTO_INPUT',
]);

export type PresupuestoErrorCode = z.infer<typeof PresupuestoErrorCodeSchema>;

export const PresupuestoApiErrorIssueSchema = z.object({
  path: z.string(),
  message: z.string(),
});

export const PresupuestoApiErrorSchema = z.object({
  ok: z.literal(false),
  errorCode: PresupuestoErrorCodeSchema,
  error: z.string().min(1),
  traceId: z.string().uuid(),
  alternatives: z.array(z.string()).optional(),
  issues: z.array(PresupuestoApiErrorIssueSchema).optional(),
});

export type PresupuestoApiError = z.infer<typeof PresupuestoApiErrorSchema>;

export const CentralitaFallbackSchema = z.object({
  active: z.boolean(),
  phone: z.string().min(1),
  notice: z.string().nullable(),
});

export type CentralitaFallback = z.infer<typeof CentralitaFallbackSchema>;

export const MatchedProviderItemSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  province: z.string().min(1),
  municipality: z.string().nullable(),
  rating: z.number().nullable(),
  reviewsCount: z.number().int().nonnegative(),
  estimatedPriceCents: z.number().int().nonnegative(),
  retentionHoldCents: z.number().int().nonnegative(),
  stage2RemainingCents: z.number().int().nonnegative(),
  depositNote: z.string(),
  distanceKm: z.number().nonnegative(),
  isNeighborFallback: z.boolean(),
  neighborNotice: z.string().nullable(),
  img: z.string().nullable(),
  isEdwinAgudelo: z.boolean(),
  canonicalVertical: z.string().optional(),
  subsector: z.string().optional(),
  affinityScorePct: z.number().int().min(0).max(100).optional(),
  affinityExplanation: z.string().optional(),
  completionPct: z.number().int().min(0).max(100).optional(),
  cancellationPolicy: z.enum(['FLEXIBLE', 'MODERATE', 'STRICT']).optional(),
  publicGeo: z
    .object({
      lat: z.number(),
      lng: z.number(),
      precision: z.enum(['MUNICIPAL_RADIUS', 'EXACT']),
      publicRadiusKm: z.number().nonnegative(),
      label: z.string(),
    })
    .optional(),
  isIslandTerritory: z.boolean().optional(),
});

export type MatchedProviderItem = z.infer<typeof MatchedProviderItemSchema>;

const booleanParam = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1');

export const MatchProvidersQuerySchema = z.object({
  categoria: z.string().trim().max(80).optional(),
  provincia: z.string().trim().min(2).max(80).optional().default('Madrid'),
  pax: z.coerce.number().int().min(1).max(20000).optional().default(100),
  presupuestoMaxCents: z.coerce
    .number()
    .int()
    .min(0)
    .max(MAX_QUOTE_TOTAL_CENTS)
    .optional(),
  fecha: z.string().trim().max(32).optional(),
  exploring: booleanParam.optional().default(false),
  excludeIds: z.string().trim().max(4000).optional(),
  limit: z.coerce.number().int().min(1).max(24).optional().default(8),
  estilo: z.string().trim().max(120).optional(),
  aforoMin: z.coerce.number().int().min(1).max(20000).optional(),
  exclusividad: booleanParam.optional(),
  alojamiento: booleanParam.optional(),
  cocinaPropia: booleanParam.optional(),
  sonidoPropio: booleanParam.optional(),
  alergenos: booleanParam.optional(),
  dron: booleanParam.optional(),
  iluminacionDmx: booleanParam.optional(),
  radioKm: z.coerce.number().int().min(3).max(100).optional(),
  ocasion: z.string().trim().max(80).optional(),
  fechaProvisional: booleanParam.optional(),
  tramoPresupuesto: z.enum(['total', 'por_persona']).optional(),
});

export type MatchProvidersQuery = z.infer<typeof MatchProvidersQuerySchema>;

export const MatchProvidersResponseSchema = z.object({
  ok: z.literal(true),
  traceId: z.string().uuid(),
  source: z.string().min(1),
  provincia: z.string().min(1),
  categoria: z.string().min(1),
  total: z.number().int().nonnegative(),
  providers: z.array(MatchedProviderItemSchema),
  top3Recommendations: z.array(MatchedProviderItemSchema).optional(),
  islandProtocol: z
    .object({
      isIslandTerritory: z.boolean(),
      archipelago: z.enum(['Baleares', 'Canarias']).nullable(),
      instantCheckoutBlocked: z.boolean(),
      headline: z.string(),
      message: z.string(),
      centralitaPhone: z.string(),
    })
    .optional(),
  highTicketProtocol: z
    .object({
      isHighTicket: z.boolean(),
      thresholdCents: z.number().int().nonnegative(),
      requiresHumanProducerReview: z.boolean(),
      blindAutoCheckoutBlocked: z.boolean(),
      reason: z.string().nullable(),
    })
    .optional(),
  centralitaFallback: CentralitaFallbackSchema,
});

export type MatchProvidersResponse = z.infer<typeof MatchProvidersResponseSchema>;

export const ValidateCouponRequestSchema = z.object({
  code: z.string().trim().max(80),
  artistSlug: z.string().trim().max(140).optional(),
  baseCents: z.number().int().nonnegative().optional(),
  appliedCodes: z.array(z.string().trim().max(80)).optional(),
});

export type ValidateCouponRequest = z.infer<typeof ValidateCouponRequestSchema>;

export const ValidateCouponResponseSchema = z.object({
  ok: z.literal(true),
  valido: z.literal(true),
  code: z.string().min(1),
  afiliado: z.string().nullable(),
  discountCents: z.number().int().nonnegative(),
  standardBaseCents: z.number().int().positive(),
  floorCents: z.number().int().positive(),
  traceId: z.string().uuid(),
});

export type ValidateCouponResponse = z.infer<typeof ValidateCouponResponseSchema>;

export const LegacyBespokeLockSchema = z.object({
  amount: z.coerce.number().finite().positive('El importe debe ser positivo.'),
  eventDate: z.string().trim().min(1, 'eventDate obligatorio.').max(32),
  riderConfig: z
    .string()
    .trim()
    .max(240)
    .optional()
    .default('Bose F1 Model 812 + FBT Sub'),
  location: z.string().trim().max(160).optional().default('Madrid / Toledo'),
  customerEmail: z
    .string()
    .trim()
    .email()
    .max(160)
    .optional()
    .default('anonimo@productoraear.com'),
  userId: z.string().trim().max(120).nullable().optional(),
});

export type LegacyBespokeLock = z.infer<typeof LegacyBespokeLockSchema>;

export const CANONICAL_19_OCCASIONS = [
  'Aniversarios',
  'Bautizos',
  'Bodas',
  'Celebraciones familiares',
  'Comuniones',
  'Conciertos',
  'Conferencias',
  'Cumpleaños',
  'Despedidas de soltero',
  'Eventos culturales',
  'Eventos de empresas',
  'Eventos deportivos',
  'Eventos infantiles',
  'Ferias y Congresos',
  'Fiestas 15 años',
  'Fiestas privadas',
  'Graduaciones',
  'Reuniones de empresas',
  'Otros Eventos',
] as const;

export const SEARCH_RADIUS_KM_OPTIONS = [3, 5, 8, 12, 15, 20, 50, 100] as const;

export const QuoteOccasionSchema = z.enum([
  'boda',
  'corporativo',
  'familia',
  'ayuntamiento_b2g',
  'fiesta_privada',
  'gran_produccion',
]);

export type QuoteOccasion = z.infer<typeof QuoteOccasionSchema>;

export const QuoteRoleContextSchema = z.enum([
  'particular',
  'boda',
  'empresa',
  'b2g',
  'gran_produccion',
]);

export type QuoteRoleContext = z.infer<typeof QuoteRoleContextSchema>;

export const QuoteOptionModeSchema = z.enum([
  'pack_llave_en_mano',
  'seleccion_a_medida',
]);

export type QuoteOptionMode = z.infer<typeof QuoteOptionModeSchema>;

export const QuoteLineItemInputSchema = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(80),
  providerSlug: z.string().trim().max(140).optional(),
  providerName: z.string().trim().max(180).optional(),
  totalCents: z.number().int().nonnegative(),
  depositCents: z.number().int().nonnegative().optional(),
  isEdwinAgudelo: z.boolean().optional().default(false),
});

export type QuoteLineItemInput = z.infer<typeof QuoteLineItemInputSchema>;

export const B2gDetailsSchema = z.object({
  dir3Code: z.string().trim().max(40).optional(),
  organoGestor: z.string().trim().max(160).optional(),
  faceEnabled: z.boolean().optional().default(false),
});

export type B2gDetails = z.infer<typeof B2gDetailsSchema>;

export const CreateQuoteRequestSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(128),
  occasion: QuoteOccasionSchema,
  roleContext: QuoteRoleContextSchema,
  optionMode: QuoteOptionModeSchema.default('pack_llave_en_mano'),
  exploring: z.boolean().default(false),
  eventDate: z.string().trim().max(32).default(''),
  endHour: z.number().int().min(0).max(23).default(22),
  province: z.string().trim().min(2).max(80),
  pax: z.number().int().min(1).max(20000),
  totalBudgetCents: z.number().int().min(SOLISTA_FLOOR_CENTS),
  distanceKm: z.number().min(0).max(5000).default(0),
  clientProvidesLodging: z.boolean().default(false),
  isOutdoor: z.boolean().default(false),
  couponCode: z.string().trim().max(80).nullable().optional(),
  preselectedConfirmed: z.boolean().default(true),
  preselectedSlug: z.string().trim().max(140).nullable().optional(),
  institutionalVerificationRequested: z.boolean().default(false),
  institutionalEntityName: z.string().trim().max(160).optional(),
  institutionalTaxId: z.string().trim().max(40).optional(),
  b2g: B2gDetailsSchema.optional(),
  items: z.array(QuoteLineItemInputSchema).min(1).max(65),
});

export type CreateQuoteRequest = z.infer<typeof CreateQuoteRequestSchema>;

export const QuoteStatusSchema = z.enum([
  'borrador',
  'reservado_2h',
  'pendiente_verificacion_n8n',
  'transferencia_pendiente',
  'pagado_aprobado',
]);

export type QuoteStatus = z.infer<typeof QuoteStatusSchema>;

export const PaymentRoutingChannelSchema = z.enum([
  'stripe_direct',
  'exploration_save',
  'transfer_bizum_eligible',
  'b2g_open_tender',
  'institutional_n8n_2step',
]);

export type PaymentRoutingChannel = z.infer<typeof PaymentRoutingChannelSchema>;

export const QuotePricingSummarySchema = z.object({
  baseCents: z.number().int().nonnegative(),
  travelCents: z.number().int().nonnegative(),
  lodgingCents: z.number().int().nonnegative(),
  discountCents: z.number().int().nonnegative(),
  vatCents: z.number().int().nonnegative(),
  totalCents: z.number().int().nonnegative(),
  depositCents: z.number().int().nonnegative(),
  packSavingsCents: z.number().int().nonnegative(),
});

export type QuotePricingSummary = z.infer<typeof QuotePricingSummarySchema>;

export const B2gEvaluationSchema = z.object({
  isB2g: z.boolean(),
  minorContractEligible: z.boolean(),
  ceilingCents: z.number().int().positive(),
  notice: z.string().nullable(),
});

export type B2gEvaluation = z.infer<typeof B2gEvaluationSchema>;

export const PaymentRoutingSchema = z.object({
  channel: PaymentRoutingChannelSchema,
  depositCents: z.number().int().nonnegative(),
  stripeEndpoint: z.string().nullable(),
  transferBizumEligible: z.boolean().optional(),
  reason: z.string().optional(),
});

export type PaymentRouting = z.infer<typeof PaymentRoutingSchema>;

export const CreateQuoteResponseSchema = z.object({
  ok: z.literal(true),
  idempotentReplay: z.boolean(),
  traceId: z.string().uuid(),
  idempotencyKey: z.string().min(8).max(128),
  quoteId: z.string().min(1),
  quoteToken: z.string().min(6),
  shareUrl: z.string().min(1),
  status: QuoteStatusSchema,
  reservationWindow: z.object({
    durationMinutes: z.literal(120),
    expiresAtIso: z.string(),
  }),
  pricing: QuotePricingSummarySchema,
  b2g: B2gEvaluationSchema,
  paymentRouting: PaymentRoutingSchema,
  n8nVerifactuDispatched: z.boolean(),
});

export type CreateQuoteResponse = z.infer<typeof CreateQuoteResponseSchema>;

export const GetQuoteResponseSchema = z.object({
  ok: z.literal(true),
  quoteToken: z.string().min(6),
  status: QuoteStatusSchema,
  reservationExpiresAt: z.string().nullable(),
  input: z.object({
    occasion: QuoteOccasionSchema,
    roleContext: QuoteRoleContextSchema,
    optionMode: QuoteOptionModeSchema,
    exploring: z.boolean(),
    eventDate: z.string(),
    endHour: z.number().int().min(0).max(23),
    province: z.string(),
    pax: z.number().int().min(1),
    distanceKm: z.number().min(0),
    clientProvidesLodging: z.boolean(),
    isOutdoor: z.boolean().optional(),
    couponCode: z.string().nullable().optional(),
    preselectedConfirmed: z.boolean().optional(),
    preselectedSlug: z.string().nullable().optional(),
    b2g: B2gDetailsSchema.optional(),
  }),
  pricing: QuotePricingSummarySchema,
  items: z.array(QuoteLineItemInputSchema),
  b2g: B2gEvaluationSchema,
  paymentRouting: PaymentRoutingSchema.optional(),
  paymentApproved: z.boolean(),
  pdfUnlocked: z.boolean(),
  callUnlocked: z.boolean(),
  traceId: z.string().uuid(),
});

export type GetQuoteResponse = z.infer<typeof GetQuoteResponseSchema>;

export const QuoteActionRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('LINK_CHECKOUT_INTENT'),
    quoteToken: z.string().trim().min(6).max(128),
    linkedOrderId: z.string().trim().min(1).max(160),
    linkedPriceLockHash: z.string().trim().min(1).max(160),
  }),
  z.object({
    action: z.literal('CONFIRM_PAYMENT'),
    stripeSessionId: z.string().trim().min(8).max(200),
    quoteToken: z.string().trim().min(6).max(128).optional(),
  }),
  z.object({
    action: z.literal('APPROVE_OFFLINE_PAYMENT'),
    quoteToken: z.string().trim().min(6).max(128),
    reference: z.string().trim().min(2).max(160),
  }),
  z.object({
    action: z.literal('REQUEST_PRODUCER_CALL'),
    quoteToken: z.string().trim().min(6).max(128).optional(),
    preferredSlot: z.string().trim().max(120).optional(),
  }),
  z.object({
    action: z.literal('REQUEST_TRANSFER_BIZUM'),
    quoteToken: z.string().trim().min(6).max(128),
    method: z.enum(['transferencia', 'bizum']),
    taxId: z.string().trim().max(40).optional(),
  }),
]);

export type QuoteActionRequest = z.infer<typeof QuoteActionRequestSchema>;

export const QuoteActionResponseSchema = z.object({
  ok: z.literal(true),
  action: z.enum([
    'LINK_CHECKOUT_INTENT',
    'CONFIRM_PAYMENT',
    'APPROVE_OFFLINE_PAYMENT',
    'REQUEST_PRODUCER_CALL',
    'REQUEST_TRANSFER_BIZUM',
  ]),
  quoteToken: z.string().min(6),
  status: QuoteStatusSchema,
  paymentApproved: z.boolean(),
  pdfUnlocked: z.boolean(),
  callUnlocked: z.boolean(),
  message: z.string().min(1),
  traceId: z.string().uuid(),
  pricing: QuotePricingSummarySchema.optional(),
});

export type QuoteActionResponse = z.infer<typeof QuoteActionResponseSchema>;

export const MultiLockLineItemSchema = z.object({
  providerSlug: z.string().trim().min(1).max(140),
  providerName: z.string().trim().min(1).max(180),
  category: z.string().trim().min(1).max(80),
  province: z.string().trim().min(1).max(80),
  totalServiceCents: z.number().int().nonnegative(),
  providerRequiredDepositCents: z
    .number()
    .int()
    .nonnegative()
    .default(DEFAULT_DEPOSIT_CENTS),
  fallbackCandidateSlug: z.string().trim().min(1).max(140).optional(),
  distanceKm: z.number().min(0).max(5000).default(0),
  isEdwinAgudelo: z.boolean().default(false),
});

export type MultiLockLineItem = z.infer<typeof MultiLockLineItemSchema>;

export const MultiLockRequestSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(128),
  eventDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  eventProvince: z.string().trim().min(2).max(80),
  pax: z.number().int().min(1).max(20000),
  roleContext: QuoteRoleContextSchema.default('boda'),
  exploring: z.boolean().optional().default(false),
  b2g: B2gDetailsSchema.optional(),
  items: z.array(MultiLockLineItemSchema).min(1).max(65),
  action: z
    .enum(['CREATE_HOLD', 'ESCALATE_NEXT', 'RELEASE_SAGA'])
    .default('CREATE_HOLD'),
  approvedDeltaPct: z.number().min(0).max(100).default(0),
});

export type MultiLockRequest = z.infer<typeof MultiLockRequestSchema>;

export const MultiLockBreakdownSchema = z.object({
  providerSlug: z.string(),
  providerName: z.string(),
  category: z.string(),
  totalServiceCents: z.number().int().nonnegative(),
  retentionHoldCents: z.number().int().nonnegative(),
  stage2ConditionalCents: z.number().int().nonnegative(),
  distanceKm: z.number().min(0),
  captureMode: z.enum(['manual_hold', 'edwin_direct']),
});

export const MultiLockSlaWindowSchema = z.object({
  createdAtIso: z.string(),
  deadlineIso: z.string(),
  timezone: z.string(),
  operationalMinutes: z.literal(120),
  operatingHoursLabel: z.string(),
  status: z.enum([
    'PENDING_ACCEPTANCE',
    'ACCEPTED_STAGE2_READY',
    'ESCALATED_TO_CANDIDATE_2',
    'EXPIRED_RELEASED',
  ]),
  escalationCandidateSlug: z.string().nullable(),
});

export const MultiLockResponseSchema = z.object({
  ok: z.literal(true),
  idempotentReplay: z.boolean(),
  traceId: z.string().uuid(),
  sagaId: z.string().min(1),
  state: z.string().min(1),
  twoStage: z.object({
    totalServiceCents: z.number().int().nonnegative(),
    totalRetentionHoldCents: z.number().int().nonnegative(),
    totalStage2ConditionalCents: z.number().int().nonnegative(),
    breakdowns: z.array(MultiLockBreakdownSchema),
  }),
  slaWindow: MultiLockSlaWindowSchema,
  b2g: B2gEvaluationSchema.optional(),
  n8nVerifactuDispatched: z.boolean().optional(),
});

export type MultiLockResponse = z.infer<typeof MultiLockResponseSchema>;

export const VerifactuN8nPayloadSchema = z
  .object({
    event: z.literal('quote.verifactu_registered'),
    idempotencyKey: z.string().trim().min(8).max(128),
    traceId: z.string().uuid(),
    quoteToken: z.string().trim().min(6).max(128),
    roleContext: QuoteRoleContextSchema,
    occasion: QuoteOccasionSchema,
    province: z.string().trim().min(2).max(80),
    eventDate: z.string().trim().min(10).max(32),
    baseCents: z.number().int().nonnegative(),
    vatCents: z.number().int().nonnegative(),
    totalCents: z.number().int().gt(VERIFACTU_MIN_TOTAL_CENTS),
    depositCents: z.number().int().nonnegative(),
    verifactuEligible: z.literal(true),
    centralitaControl: z.string().trim().min(1),
  })
  .strict();

export type VerifactuN8nPayload = z.infer<typeof VerifactuN8nPayloadSchema>;

export const VarenoConfigEnvelopeSchema = z.object({
  ok: z.literal(true),
  data: VarenoEditorialConfigSchema,
  config: VarenoEditorialConfigSchema,
  traceId: z.string().uuid(),
});

export type VarenoConfigEnvelope = z.infer<typeof VarenoConfigEnvelopeSchema>;
