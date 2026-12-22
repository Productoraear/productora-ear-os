import { createHash } from 'node:crypto';
import { z } from 'zod';

/**
 * RFC-005 · Bloque 8C.4 — Motor Enterprise de Deal Registration (B2B/Fincas/B2G),
 * Contratos Versionados y Antifraude Activo en Tiempo Real.
 *
 * Invariantes:
 *  - Cero `any`, céntimos enteros (`Math.round`), sin `Math.min` sobre importes B2G.
 *  - Techo informativo Art. 118 LCSP (`14.250,00 €` = `1_425_000` cts).
 *  - `contactEmailOrCif` se almacena hasheado (`leadDedupeHash`) y enmascarado.
 *  - Toda conversión sospechosa queda en `IN_REVIEW` (jamás se abona automáticamente).
 */

export const B2G_MINOR_CONTRACT_LIMIT_CENTS = 1_425_000;
export const DEFAULT_DEAL_PROTECTION_DAYS = 90;
export const MIN_DEAL_PROTECTION_DAYS = 60;
export const MAX_DEAL_PROTECTION_DAYS = 90;
export const IMPOSSIBLE_CLICK_TO_CONV_MS = 5_000;
export const CLICK_FLOOD_WINDOW_SECONDS = 60;
export const CLICK_FLOOD_MAX_CLICKS = 20;

export const DealVerticalEnum = z.enum([
  'BODA_FINCA',
  'CORPORATE_B2B',
  'VIMUME',
  'B2G_AYUNTAMIENTO',
]);
export type DealVertical = z.infer<typeof DealVerticalEnum>;

export const DealRegistrationInputSchema = z
  .object({
    schemaVersion: z.literal(1),
    vertical: DealVerticalEnum,
    organizationName: z.string().trim().min(2).max(160),
    contactEmailOrCif: z.string().trim().min(5).max(120),
    estimatedBudgetCents: z.number().int().positive(),
    notes: z.string().trim().max(600).optional(),
  })
  .strict();
export type DealRegistrationInput = z.infer<typeof DealRegistrationInputSchema>;

export const AdminDealDecisionSchema = z
  .object({
    schemaVersion: z.literal(1),
    dealId: z.string().trim().min(3).max(64),
    action: z.enum(['APPROVE', 'REJECT', 'MARK_WON']),
    protectionDays: z.number().int().min(MIN_DEAL_PROTECTION_DAYS).max(MAX_DEAL_PROTECTION_DAYS).optional(),
    linkedOrderId: z.string().trim().min(2).max(120).optional(),
    reason: z.string().trim().max(400).optional(),
  })
  .strict();
export type AdminDealDecisionInput = z.infer<typeof AdminDealDecisionSchema>;

export const AcceptContractSchema = z
  .object({
    schemaVersion: z.literal(1),
    termsVersion: z.string().trim().min(2).max(64),
    contractSha256: z.string().trim().regex(/^[0-9a-f]{64}$/i).optional(),
  })
  .strict();
export type AcceptContractInput = z.infer<typeof AcceptContractSchema>;

export function computeLeadDedupeHash(contactEmailOrCif: string): string {
  const normalized = contactEmailOrCif
    .trim()
    .toLowerCase()
    .replace(/[\s.\-/]/g, '');
  return createHash('sha256').update(`ear-deal:${normalized}`).digest('hex');
}

export function maskContactIdentifier(raw: string): string {
  const clean = raw.trim();
  const at = clean.indexOf('@');
  if (at > 1) {
    const domain = clean.slice(at + 1);
    return `${clean.slice(0, 2)}***@${domain}`;
  }
  if (clean.length <= 4) return '****';
  return `${clean.slice(0, 2)}***${clean.slice(-2)}`;
}

/**
 * Alerta informativa Art. 118 LCSP (JAMÁS recorta el presupuesto con `Math.min`).
 */
export function evaluateB2gThresholdAlert(
  vertical: DealVertical,
  estimatedBudgetCents: number,
): boolean {
  return vertical === 'B2G_AYUNTAMIENTO' && estimatedBudgetCents > B2G_MINOR_CONTRACT_LIMIT_CENTS;
}

export function computeDealProtectedUntil(days: number, from: Date = new Date()): Date {
  const bounded = Math.min(Math.max(Math.round(days), MIN_DEAL_PROTECTION_DAYS), MAX_DEAL_PROTECTION_DAYS);
  return new Date(from.getTime() + bounded * 86_400_000);
}

export interface ActiveDealSnapshot {
  readonly affiliateId: string;
  readonly status: string;
  readonly protectedUntil: Date | null;
}

export function isDealConflictBlocked(params: {
  readonly existingDeals: readonly ActiveDealSnapshot[];
  readonly requestingAffiliateId: string;
  readonly now?: Date;
}): boolean {
  const nowMs = (params.now ?? new Date()).getTime();
  return params.existingDeals.some((deal) => {
    if (deal.affiliateId === params.requestingAffiliateId) return false;
    if (deal.status === 'PENDING_REVIEW') return true;
    if (deal.status === 'APPROVED_PROTECTED') {
      return !deal.protectedUntil || deal.protectedUntil.getTime() > nowMs;
    }
    return false;
  });
}

export type RealtimeFraudFlagType =
  | 'IMPOSSIBLE_CLICK_SPEED'
  | 'CLICK_FLOOD'
  | 'BRAND_BIDDING_VIOLATION';

export interface RealtimeFraudEvaluationInput {
  readonly clickedAt?: Date | null;
  readonly conversionAt?: Date;
  readonly recentClicksIn60s?: number;
  readonly referrerUrl?: string | null;
  readonly utmSource?: string | null;
  readonly utmMedium?: string | null;
  readonly utmTerm?: string | null;
  readonly utmCampaign?: string | null;
}

export interface RealtimeFraudEvaluationResult {
  readonly riskLevel: 'LOW' | 'HIGH_RISK';
  readonly recommendedStatus: 'ALLOW_AUTO' | 'ESCROW_HOLD' | 'IN_REVIEW';
  readonly flags: readonly RealtimeFraudFlagType[];
  readonly trustScoreDelta: number;
  readonly reasons: readonly string[];
}

const BRAND_TERMS_RE = /\b(edwin\s*agudelo|productora\s*ear|ear\s*os)\b/i;
const PAID_MEDIUM_RE = /(cpc|ppc|paid|ads|sem|adwords|bing_ads|meta_ads|gads)/i;

/**
 * Evaluación antifraude en tiempo real (Patrón Everflow / Awin / Impact.com):
 *  1. Clic-a-conversión imposible (`< 5s` -> `HIGH_RISK` + `ESCROW_HOLD`).
 *  2. Ráfaga de clics (`> 20` en 60s -> `CLICK_FLOOD`).
 *  3. Brand bidding sobre "edwin agudelo" / "productora ear" en canales de pago -> `IN_REVIEW`.
 */
export function evaluateRealtimeFraud(
  input: RealtimeFraudEvaluationInput,
): RealtimeFraudEvaluationResult {
  const flags: RealtimeFraudFlagType[] = [];
  const reasons: string[] = [];
  let trustScoreDelta = 0;
  let recommendedStatus: 'ALLOW_AUTO' | 'ESCROW_HOLD' | 'IN_REVIEW' = 'ALLOW_AUTO';

  if (input.clickedAt && input.conversionAt) {
    const deltaMs = input.conversionAt.getTime() - input.clickedAt.getTime();
    if (deltaMs >= 0 && deltaMs < IMPOSSIBLE_CLICK_TO_CONV_MS) {
      flags.push('IMPOSSIBLE_CLICK_SPEED');
      reasons.push(`Clic→conversión imposible (${deltaMs} ms < ${IMPOSSIBLE_CLICK_TO_CONV_MS} ms).`);
      trustScoreDelta -= 45;
      recommendedStatus = 'ESCROW_HOLD';
    }
  }

  if ((input.recentClicksIn60s ?? 0) > CLICK_FLOOD_MAX_CLICKS) {
    flags.push('CLICK_FLOOD');
    reasons.push(`Ráfaga anómala (${input.recentClicksIn60s} clics en ${CLICK_FLOOD_WINDOW_SECONDS}s).`);
    trustScoreDelta -= 35;
    if (recommendedStatus === 'ALLOW_AUTO') recommendedStatus = 'ESCROW_HOLD';
  }

  const paidContext = [input.utmSource, input.utmMedium, input.utmCampaign, input.referrerUrl]
    .filter(Boolean)
    .join(' ');
  const termContext = [input.utmTerm, input.utmCampaign, input.referrerUrl]
    .filter(Boolean)
    .join(' ');

  if (PAID_MEDIUM_RE.test(paidContext) && BRAND_TERMS_RE.test(termContext)) {
    flags.push('BRAND_BIDDING_VIOLATION');
    reasons.push('Posible puja de marca prohibida (Brand Bidding sobre Edwin Agudelo / Productora EAR).');
    trustScoreDelta -= 60;
    recommendedStatus = 'IN_REVIEW';
  }

  return {
    riskLevel: flags.length > 0 ? 'HIGH_RISK' : 'LOW',
    recommendedStatus,
    flags,
    trustScoreDelta,
    reasons,
  };
}

export function computeContractBodySha256(bodyText: string): string {
  return createHash('sha256').update(bodyText).digest('hex');
}
