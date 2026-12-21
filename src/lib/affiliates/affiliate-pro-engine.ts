import crypto from 'node:crypto';
import { z } from 'zod';
import {
  AFFILIATE_SCHEMA_VERSION,
  EDWIN_FLOOR_CENTS,
  computeSplitCents,
} from './affiliate-pro-contracts';

export const TIER_ORDER: Readonly<Record<string, number>> = {
  BRONZE: 1,
  SILVER: 2,
  GOLD: 3,
  PLATINUM: 4,
};

export const IBAN_FREEZE_HOURS = 72;
export const DEFAULT_HOLD_HOURS = 48;

export type AttributionSource =
  | 'COUPON'
  | 'REFERRAL_LINK'
  | 'LIFETIME'
  | 'MANUAL'
  | 'NOT_CREDITED';

export interface AttributionCandidate {
  readonly orderId: string;
  readonly couponAffiliateId?: string | null;
  readonly couponCode?: string | null;
  readonly referralAffiliateId?: string | null;
  readonly lifetimeAffiliateId?: string | null;
  readonly isSelfReferral?: boolean;
  readonly missingReasonOverride?: string | null;
}

export interface AttributionResolution {
  readonly orderId: string;
  readonly affiliateId: string | null;
  readonly source: AttributionSource;
  readonly notCreditedReason: string | null;
}

/**
 * Precedencia canónica: Coupon > Referral Link/S2S > Lifetime > Not Credited.
 */
export function resolveAttributionPrecedence(
  input: AttributionCandidate,
): AttributionResolution {
  if (input.isSelfReferral) {
    return {
      orderId: input.orderId,
      affiliateId: null,
      source: 'NOT_CREDITED',
      notCreditedReason: 'SELF_REFERRAL_BLOCKED',
    };
  }
  if (input.couponAffiliateId) {
    return {
      orderId: input.orderId,
      affiliateId: input.couponAffiliateId,
      source: 'COUPON',
      notCreditedReason: null,
    };
  }
  if (input.referralAffiliateId) {
    return {
      orderId: input.orderId,
      affiliateId: input.referralAffiliateId,
      source: 'REFERRAL_LINK',
      notCreditedReason: null,
    };
  }
  if (input.lifetimeAffiliateId) {
    return {
      orderId: input.orderId,
      affiliateId: input.lifetimeAffiliateId,
      source: 'LIFETIME',
      notCreditedReason: null,
    };
  }
  return {
    orderId: input.orderId,
    affiliateId: null,
    source: 'NOT_CREDITED',
    notCreditedReason:
      input.missingReasonOverride ?? 'NO_COUPON_REFERRAL_OR_LIFETIME_MATCH',
  };
}

export interface RuleEntry {
  readonly targetType: 'SERVICE' | 'VERTICAL' | 'DEFAULT';
  readonly targetId: string;
  readonly commissionType: 'PERCENT_BPS' | 'FIXED_CENTS';
  readonly commissionValue: number;
  readonly maxCents?: number | null;
}

/**
 * Precedencia de regla de comisión: SERVICE > VERTICAL > DEFAULT.
 */
export function resolveCommissionRule(
  rules: readonly RuleEntry[],
  serviceId?: string | null,
  verticalId?: string | null,
): RuleEntry {
  if (serviceId) {
    const svc = rules.find(
      (r) => r.targetType === 'SERVICE' && r.targetId.toLowerCase() === serviceId.toLowerCase(),
    );
    if (svc) return svc;
  }
  if (verticalId) {
    const v = rules.find(
      (r) => r.targetType === 'VERTICAL' && r.targetId.toLowerCase() === verticalId.toLowerCase(),
    );
    if (v) return v;
  }
  const def = rules.find((r) => r.targetType === 'DEFAULT');
  return (
    def ?? {
      targetType: 'DEFAULT',
      targetId: '*',
      commissionType: 'PERCENT_BPS',
      commissionValue: 1000, // 10%
      maxCents: null,
    }
  );
}

export function computeRuleCommissionCents(
  rule: RuleEntry,
  orderTotalCents: number,
  discountCents: number,
  isEdwinAgudelo: boolean,
): { ok: true; commissionCents: number; netTotalCents: number } | { ok: false; errorCode: string } {
  const net = Math.round(orderTotalCents) - Math.round(Math.max(0, discountCents));
  if (isEdwinAgudelo && net < EDWIN_FLOOR_CENTS) {
    return { ok: false, errorCode: 'BELOW_EDWIN_FLOOR' };
  }
  if (net <= 0) {
    return { ok: false, errorCode: 'VALIDATION_ERROR' };
  }
  const raw =
    rule.commissionType === 'FIXED_CENTS'
      ? Math.round(rule.commissionValue)
      : Math.round((net * rule.commissionValue) / 10_000);
  const capped =
    typeof rule.maxCents === 'number' && rule.maxCents > 0 ? Math.min(raw, rule.maxCents) : raw;
  return { ok: true, commissionCents: Math.max(0, capped), netTotalCents: net };
}

/**
 * Escrow +48 h post-evento: solo pasa a APPROVED si no está PAID_LOCKED ni REVERSED.
 */
export function evaluateEscrowRelease(input: {
  status: 'PENDING' | 'APPROVED' | 'PAID_LOCKED' | 'REVERSED';
  holdUntil: Date | null;
  now?: Date;
  eventCancelled?: boolean;
}): { nextStatus: 'PENDING' | 'APPROVED' | 'PAID_LOCKED' | 'REVERSED'; changed: boolean; reason: string } {
  if (input.status === 'PAID_LOCKED') {
    return { nextStatus: 'PAID_LOCKED', changed: false, reason: 'LOCKED_IMMUTABLE' };
  }
  if (input.status === 'REVERSED') {
    return { nextStatus: 'REVERSED', changed: false, reason: 'ALREADY_REVERSED' };
  }
  if (input.eventCancelled) {
    return { nextStatus: 'REVERSED', changed: true, reason: 'EVENT_CANCELLED_BEFORE_LOCK' };
  }
  if (input.status === 'PENDING' && input.holdUntil) {
    const nowMs = (input.now ?? new Date()).getTime();
    if (nowMs >= input.holdUntil.getTime()) {
      return { nextStatus: 'APPROVED', changed: true, reason: 'HOLD_PERIOD_ELAPSED' };
    }
  }
  return { nextStatus: input.status, changed: false, reason: 'HOLD_STILL_ACTIVE' };
}

/**
 * Congelación automática IBAN Freeze 72 h tras cambio de cuenta bancaria.
 */
export function evaluateIbanFreeze72h(
  ibanChangedAt: Date | null | undefined,
  now: Date = new Date(),
): { frozen: boolean; flag: 'IBAN_FREEZE' | null; remainingHours: number } {
  if (!ibanChangedAt) return { frozen: false, flag: null, remainingHours: 0 };
  const elapsedMs = now.getTime() - ibanChangedAt.getTime();
  const freezeMs = IBAN_FREEZE_HOURS * 3_600_000;
  if (elapsedMs >= 0 && elapsedMs < freezeMs) {
    return {
      frozen: true,
      flag: 'IBAN_FREEZE',
      remainingHours: Math.ceil((freezeMs - elapsedMs) / 3_600_000),
    };
  }
  return { frozen: false, flag: null, remainingHours: 0 };
}

export function computePartnerHealthScore(input: {
  kycVerified: boolean;
  isActive: boolean;
  conversionsCount: number;
  fraudFlagsOpen: number;
  ibanValid: boolean;
}): number {
  let score = 35;
  if (input.isActive) score += 15;
  if (input.kycVerified) score += 25;
  if (input.ibanValid) score += 10;
  score += Math.min(15, input.conversionsCount * 3);
  score -= input.fraudFlagsOpen * 25;
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function evaluateCampaignGate(input: {
  partnerTier: string;
  partnerHealthScore: number;
  partnerKycVerified: boolean;
  minTier: string;
  minHealthScore: number;
  requireKyc: boolean;
}): { unlocked: boolean; missing: readonly string[] } {
  const missing: string[] = [];
  const pRank = TIER_ORDER[input.partnerTier.toUpperCase()] ?? 0;
  const reqRank = TIER_ORDER[input.minTier.toUpperCase()] ?? 1;
  if (pRank < reqRank) missing.push(`Tier mínimo: ${input.minTier}`);
  if (input.partnerHealthScore < input.minHealthScore) {
    missing.push(`Health Score mínimo: ${input.minHealthScore}`);
  }
  if (input.requireKyc && !input.partnerKycVerified) {
    missing.push('Verificación KYC aprobada');
  }
  return { unlocked: missing.length === 0, missing };
}

export function renderAffiliateShortcodes(
  template: string,
  vars: {
    code: string;
    link: string;
    coupon?: string;
    tier: string;
    unsubscribeUrl?: string;
  },
): string {
  const rendered = template
    .replaceAll('{{code}}', vars.code)
    .replaceAll('{{link}}', vars.link)
    .replaceAll('{{coupon}}', vars.coupon ?? vars.code)
    .replaceAll('{{tier}}', vars.tier);
  const unsub = vars.unsubscribeUrl ?? 'https://www.productoraear.com/afiliados?unsubscribe=1';
  if (/unsubscribe|darse de baja/i.test(rendered)) return rendered;
  return `${rendered}\n\nDarse de baja / Unsubscribe: ${unsub}`;
}

export function signS2sPostback(timestamp: string, rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

export function verifyS2sPostbackSignature(
  timestamp: string | null,
  signature: string | null,
  rawBody: string,
  secret: string | undefined,
): boolean {
  if (!secret || !timestamp || !signature) return false;
  const expected = signS2sPostback(timestamp, rawBody, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashPiiIdentifier(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
}

export function buildJsPixelSnippet(origin = 'https://www.productoraear.com'): string {
  return `<script>(function(){var q=new URLSearchParams(location.search),r=q.get('ref');if(r){localStorage.setItem('ear_ref',r);document.cookie='ear_ref='+encodeURIComponent(r)+';path=/;max-age=7776000;SameSite=Lax';navigator.sendBeacon&&navigator.sendBeacon('${origin}/api/affiliates/postback',JSON.stringify({event:'CLICK',ref:r,path:location.pathname}));}})();</script>`;
}

export const CsvImportRowSchema = z
  .object({
    schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION).default(AFFILIATE_SCHEMA_VERSION),
    kind: z.enum(['AFFILIATE', 'COMMISSION', 'LIFETIME']),
    code: z.string().trim().min(2).max(40),
    orderId: z.string().trim().optional(),
    amountCents: z.number().int().nonnegative().optional(),
    customerHash: z.string().trim().optional(),
  })
  .strict();

export function runAffiliateSandboxScenario(input: {
  orderTotalCents: number;
  discountCents: number;
  isEdwinAgudelo: boolean;
  hasCoupon: boolean;
  hasRefLink: boolean;
  hasLifetime: boolean;
  isSelfReferral: boolean;
  ibanChangedHoursAgo: number | null;
}) {
  const attribution = resolveAttributionPrecedence({
    orderId: 'SANDBOX-ORDER-01',
    couponAffiliateId: input.hasCoupon ? 'sandbox-aff-coupon' : null,
    referralAffiliateId: input.hasRefLink ? 'sandbox-aff-ref' : null,
    lifetimeAffiliateId: input.hasLifetime ? 'sandbox-aff-life' : null,
    isSelfReferral: input.isSelfReferral,
  });
  const split = computeSplitCents({
    totalCents: input.orderTotalCents,
    discountCents: input.discountCents,
    isEdwinAgudelo: input.isEdwinAgudelo,
  });
  const ibanChangedAt =
    input.ibanChangedHoursAgo !== null
      ? new Date(Date.now() - input.ibanChangedHoursAgo * 3_600_000)
      : null;
  const freeze = evaluateIbanFreeze72h(ibanChangedAt);
  return { attribution, split, freeze };
}
