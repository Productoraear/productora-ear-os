import { z } from 'zod';
import {
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { isValidIBAN, normalizeIban } from '@/lib/finance/iban-iso13616';

export const AFFILIATE_SCHEMA_VERSION = 1 as const;
export const MIN_PAYOUT_CENTS = 5_000; // 50,00 €
export const EDWIN_FLOOR_CENTS = Math.round(TARIFA_BASE_SOLISTA_EUR * 100); // 35.000 céntimos

export const AffiliateStatusSchema = z.enum([
  'PENDING',
  'APPROVED',
  'SUSPENDED',
  'REJECTED',
]);
export type AffiliateStatus = z.infer<typeof AffiliateStatusSchema>;

export const AffiliateEntityTypeSchema = z.enum([
  'AUTONOMO',
  'SL',
  'PLANNER',
  'FINCA',
]);
export type AffiliateEntityType = z.infer<typeof AffiliateEntityTypeSchema>;

export const AffiliateKycMethodSchema = z.enum([
  'STRIPE_IDENTITY',
  'FNMT_CLAVE',
  'EIDAS_AUTOFIRMA',
  'SEPA_TITULARIDAD',
  'VIDEO_KYC',
]);
export type AffiliateKycMethod = z.infer<typeof AffiliateKycMethodSchema>;

export const AffiliateVerticalSchema = z.enum([
  'Bodas',
  'Fincas',
  'VIMUME',
  'B2G',
  'Artistas',
  'Sonido',
]);
export type AffiliateVertical = z.infer<typeof AffiliateVerticalSchema>;

export const AffiliateChannelSchema = z.enum(['ig', 'wa', 'qr', 'boda', 'email', 'web']);
export type AffiliateChannel = z.infer<typeof AffiliateChannelSchema>;

export const AffiliateErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'INVALID_IBAN',
  'BELOW_EDWIN_FLOOR',
  'COMMISSION_ALREADY_PAID',
  'SELF_REFERRAL_BLOCKED',
  'DUPLICATE_CODE',
  'DB_UNAVAILABLE',
]);
export type AffiliateErrorCode = z.infer<typeof AffiliateErrorCodeSchema>;

export const SplitCalculationInputSchema = z
  .object({
    schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
    totalCents: z.number().int().positive(),
    discountCents: z.number().int().nonnegative().default(0),
    isEdwinAgudelo: z.boolean().default(false),
    commissionPct: z.number().min(0).max(50).optional(),
  })
  .strict();

export interface SplitCalculationResult {
  readonly ok: boolean;
  readonly errorCode?: AffiliateErrorCode;
  readonly netTotalCents: number;
  readonly artistaCents: number;
  readonly earOsCents: number;
  readonly vimumeCents: number;
  readonly affiliateCommissionCents: number;
}

/**
 * Aritmética estricta en céntimos enteros (Math.round).
 * Invariante: artistaCents + earOsCents + vimumeCents === netTotalCents.
 */
export function computeSplitCents(input: {
  totalCents: number;
  discountCents?: number;
  isEdwinAgudelo?: boolean;
  commissionPct?: number;
}): SplitCalculationResult {
  const discount = Math.round(Math.max(0, input.discountCents ?? 0));
  const netTotalCents = Math.round(input.totalCents) - discount;

  if (input.isEdwinAgudelo && netTotalCents < EDWIN_FLOOR_CENTS) {
    return {
      ok: false,
      errorCode: 'BELOW_EDWIN_FLOOR',
      netTotalCents,
      artistaCents: 0,
      earOsCents: 0,
      vimumeCents: 0,
      affiliateCommissionCents: 0,
    };
  }

  if (netTotalCents <= 0) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      netTotalCents,
      artistaCents: 0,
      earOsCents: 0,
      vimumeCents: 0,
      affiliateCommissionCents: 0,
    };
  }

  const artistaCents = Math.round(netTotalCents * SPLIT_SOBERANO.artista);
  const vimumeCents = Math.round(netTotalCents * SPLIT_SOBERANO.vimume);
  const earOsCents = netTotalCents - artistaCents - vimumeCents;
  const pct = input.commissionPct ?? 10;
  const affiliateCommissionCents = Math.round((netTotalCents * pct) / 100);

  return {
    ok: true,
    netTotalCents,
    artistaCents,
    earOsCents,
    vimumeCents,
    affiliateCommissionCents,
  };
}

export const SelfReferralCheckSchema = z
  .object({
    schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
    affiliateUid: z.string().trim().optional(),
    customerUid: z.string().trim().optional(),
    affiliateEmail: z.string().trim().optional(),
    customerEmail: z.string().trim().optional(),
    affiliatePhone: z.string().trim().optional(),
    customerPhone: z.string().trim().optional(),
    affiliateIp: z.string().trim().optional(),
    customerIp: z.string().trim().optional(),
    affiliateIban: z.string().trim().optional(),
    customerIban: z.string().trim().optional(),
  })
  .strict();

export interface SelfReferralResult {
  readonly blocked: boolean;
  readonly reasons: readonly string[];
}

function normToken(v: string | undefined): string {
  return (v ?? '').trim().toLowerCase();
}

function normPhoneDigits(v: string | undefined): string {
  return (v ?? '').replace(/\D/g, '').slice(-9);
}

export function checkSelfReferral(
  input: z.infer<typeof SelfReferralCheckSchema>,
): SelfReferralResult {
  const reasons: string[] = [];
  if (normToken(input.affiliateUid) && normToken(input.affiliateUid) === normToken(input.customerUid)) {
    reasons.push('SAME_UID');
  }
  if (
    normToken(input.affiliateEmail) &&
    normToken(input.affiliateEmail) === normToken(input.customerEmail)
  ) {
    reasons.push('SAME_EMAIL');
  }
  if (
    normPhoneDigits(input.affiliatePhone).length >= 9 &&
    normPhoneDigits(input.affiliatePhone) === normPhoneDigits(input.customerPhone)
  ) {
    reasons.push('SAME_PHONE');
  }
  if (normToken(input.affiliateIp) && normToken(input.affiliateIp) === normToken(input.customerIp)) {
    reasons.push('SAME_IP');
  }
  if (
    normalizeIban(input.affiliateIban ?? '') &&
    normalizeIban(input.affiliateIban ?? '') === normalizeIban(input.customerIban ?? '')
  ) {
    reasons.push('SAME_IBAN');
  }
  return { blocked: reasons.length > 0, reasons };
}

export const ManualAttributionRequestSchema = z
  .object({
    schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
    orderId: z.string().trim().min(1).max(120),
    affiliateCode: z.string().trim().min(2).max(40).nullable(),
    commissionStatus: z.enum(['NONE', 'PENDING', 'APPROVED', 'PAID']),
    orderTotalCents: z.number().int().positive(),
    discountCents: z.number().int().nonnegative().default(0),
    isEdwinAgudelo: z.boolean().default(false),
    reason: z.string().trim().min(3).max(240),
    selfCheck: SelfReferralCheckSchema.omit({ schemaVersion: true }).optional(),
  })
  .strict();

export const PayoutIbanValidationSchema = z
  .object({
    schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
    iban: z.string().trim().min(10).max(42),
    payoutThresholdCents: z.number().int().min(MIN_PAYOUT_CENTS).default(MIN_PAYOUT_CENTS),
  })
  .strict();

export function validatePayoutIban(raw: string): { valid: boolean; normalized: string; reason?: string } {
  const normalized = normalizeIban(raw);
  const valid = isValidIBAN(raw);
  return {
    valid,
    normalized,
    reason: valid ? undefined : 'IBAN inválido según ISO 13616 (MOD-97-10)',
  };
}

export const AffiliateProActionSchema = z.discriminatedUnion('action', [
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('VALIDATE_PAYOUT_IBAN'),
      iban: z.string().trim().min(10).max(42),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('SIMULATE_SPLIT'),
      totalCents: z.number().int().positive(),
      discountCents: z.number().int().nonnegative().default(0),
      isEdwinAgudelo: z.boolean().default(false),
      commissionPct: z.number().min(0).max(50).optional(),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('CHECK_SELF_REFERRAL'),
      affiliateUid: z.string().trim().optional(),
      customerUid: z.string().trim().optional(),
      affiliateEmail: z.string().trim().optional(),
      customerEmail: z.string().trim().optional(),
      affiliatePhone: z.string().trim().optional(),
      customerPhone: z.string().trim().optional(),
      affiliateIp: z.string().trim().optional(),
      customerIp: z.string().trim().optional(),
      affiliateIban: z.string().trim().optional(),
      customerIban: z.string().trim().optional(),
    })
    .strict(),
]);

export interface AffiliateDrawerRecord {
  readonly id: string;
  readonly affiliateCode: string;
  readonly companyName: string | null;
  readonly name: string | null;
  readonly email: string;
  readonly phone: string | null;
  readonly category: string;
  readonly tier: string;
  readonly commissionRate: number;
  readonly totalSalesGenerated: number;
  readonly kycStatus: string;
  readonly isActive: boolean;
  readonly walletBalance: number;
  readonly commissionsPaid: number;
  readonly commissionsPending: number;
  readonly referralsCount: number;
  readonly conversionsCount: number;
  readonly payoutMethod: string;
  readonly createdAt: string;
  readonly taxId?: string;
  readonly fiscalAddress?: string;
  readonly entityType?: AffiliateEntityType;
  readonly kycMethod?: AffiliateKycMethod;
  readonly ibanMasked?: string;
  readonly bic?: string;
  readonly payoutThresholdCents?: number;
  readonly promoChannels?: readonly string[];
  readonly ceoNotes?: string;
  readonly status?: AffiliateStatus;
  readonly rejectionReason?: string;
  readonly termsAcceptedAt?: string;
  readonly termsHash?: string;
  readonly lifetimeCommission?: boolean;
}
