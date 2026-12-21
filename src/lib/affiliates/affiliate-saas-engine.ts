import { z } from 'zod';
import {
  AFFILIATE_SCHEMA_VERSION,
  MIN_PAYOUT_CENTS,
  validatePayoutIban,
} from './affiliate-pro-contracts';

export const ShareSalesModeSchema = z.enum([
  'DISABLE_ALL',
  'ALL_AFFILIATES',
  'MY_AFFILIATES',
]);
export type ShareSalesMode = z.infer<typeof ShareSalesModeSchema>;

export const ProgramApprovalStatusSchema = z.enum([
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
]);
export type ProgramApprovalStatus = z.infer<typeof ProgramApprovalStatusSchema>;

export const TrackingKindSchema = z.enum([
  'SALE',
  'PROGRAM_CLICK',
  'GENERAL_CLICK',
  'ACTION_PPL',
  'NETWORK_MLM',
]);
export type TrackingKind = z.infer<typeof TrackingKindSchema>;

export const CreativeFormatSchema = z.enum([
  'BANNER',
  'TEXT_AD',
  'INVISIBLE_LINK',
  'VIRAL_VIDEO',
]);
export type CreativeFormat = z.infer<typeof CreativeFormatSchema>;

export const ClickAllowModeSchema = z.enum(['UNIQUE', 'MULTIPLE']);
export type ClickAllowMode = z.infer<typeof ClickAllowModeSchema>;

export interface VendorDepositState {
  readonly vendorId: string;
  readonly vendorEnabled: boolean;
  readonly depositRequired: boolean;
  readonly vendorDepositCents: number;
  readonly minVendorDepositCents: number;
  readonly shareSalesMode: ShareSalesMode;
}

export interface VendorCampaignRecord {
  readonly id: string;
  readonly vendorId: string;
  readonly title: string;
  readonly vertical: string;
  readonly approvalStatus: ProgramApprovalStatus;
  readonly trackingKind: TrackingKind;
  readonly adminSaleFeeType: 'PERCENT_BPS' | 'FIXED_CENTS';
  readonly adminSaleFeeValue: number;
  readonly adminClickAllow: ClickAllowMode;
  readonly adminClickBatchSize: number;
  readonly adminClickFeeCents: number;
  readonly isActive: boolean;
}

/**
 * Auto-pausa por depósito: si depositRequired === true y vendorDepositCents < minVendorDepositCents,
 * o vendorEnabled === false, o shareSalesMode === DISABLE_ALL, la campaña queda pausada.
 */
export function isCampaignAutoPausedByDeposit(vendor: VendorDepositState): {
  paused: boolean;
  reason: string | null;
} {
  if (!vendor.vendorEnabled) {
    return { paused: true, reason: 'VENDOR_DISABLED' };
  }
  if (vendor.shareSalesMode === 'DISABLE_ALL') {
    return { paused: true, reason: 'SHARE_SALES_DISABLED' };
  }
  if (vendor.depositRequired && vendor.vendorDepositCents < vendor.minVendorDepositCents) {
    return { paused: true, reason: 'INSUFFICIENT_VENDOR_DEPOSIT' };
  }
  return { paused: false, reason: null };
}

/**
 * Aislamiento de red privada MY_AFFILIATES + filtro de aprobación y depósito.
 */
export function filterVisibleCampaignsForAffiliate(input: {
  campaigns: readonly VendorCampaignRecord[];
  vendorsById: Readonly<Record<string, VendorDepositState>>;
  affiliateSponsorId: string | null;
}): readonly VendorCampaignRecord[] {
  return input.campaigns.filter((c) => {
    if (!c.isActive || c.approvalStatus !== 'APPROVED') return false;
    const vendor = input.vendorsById[c.vendorId];
    if (!vendor) return false;
    if (isCampaignAutoPausedByDeposit(vendor).paused) return false;
    if (vendor.shareSalesMode === 'MY_AFFILIATES') {
      return Boolean(input.affiliateSponsorId && input.affiliateSponsorId === vendor.vendorId);
    }
    return vendor.shareSalesMode === 'ALL_AFFILIATES';
  });
}

/**
 * Liquidación de lote de clics: solo liquida tarifa/comisión cuando se alcanza clickBatchSize.
 */
export function settleClickBatchCents(input: {
  clickCount: number;
  batchSize: number;
  feePerBatchCents: number;
}): {
  settledBatches: number;
  settledCents: number;
  remainderClicks: number;
} {
  const safeBatch = Math.max(1, Math.round(input.batchSize));
  const safeClicks = Math.max(0, Math.round(input.clickCount));
  const safeFee = Math.max(0, Math.round(input.feePerBatchCents));
  const settledBatches = Math.floor(safeClicks / safeBatch);
  const remainderClicks = safeClicks % safeBatch;
  return {
    settledBatches,
    settledCents: settledBatches * safeFee,
    remainderClicks,
  };
}

/**
 * Cálculo determinista de Tarifa SaaS Admin en céntimos enteros.
 */
export function computeAdminSaleFeeCents(input: {
  orderTotalCents: number;
  feeType: 'PERCENT_BPS' | 'FIXED_CENTS';
  feeValue: number;
}): number {
  const total = Math.max(0, Math.round(input.orderTotalCents));
  if (input.feeType === 'FIXED_CENTS') return Math.max(0, Math.round(input.feeValue));
  return Math.round((total * Math.max(0, input.feeValue)) / 10_000);
}

/**
 * Generador de creatividades en 4 formatos con enlace al escaparate global o ficha /proveedores/[slug]?ref=.
 */
export function buildCreativeSnippet(input: {
  format: CreativeFormat;
  affiliateCode: string;
  providerSlug?: string | null;
  title: string;
}): { url: string; snippet: string } {
  const safeCode = input.affiliateCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const basePath = input.providerSlug?.trim()
    ? `/proveedores/${input.providerSlug.trim()}`
    : '/presupuesto';
  const url = `https://www.productoraear.com${basePath}?ref=${safeCode}`;
  const safeTitle = input.title.replace(/[<>"']/g, '').trim() || 'Productora EAR';

  switch (input.format) {
    case 'BANNER':
      return {
        url,
        snippet: `<a href="${url}" rel="sponsored noopener" target="_blank"><img src="https://www.productoraear.com/og-image.jpg" alt="${safeTitle}" width="728" height="90" /></a>`,
      };
    case 'TEXT_AD':
      return {
        url,
        snippet: `<a href="${url}" rel="sponsored noopener">${safeTitle} · Reserva con garantía Price-Lock 100 €</a>`,
      };
    case 'INVISIBLE_LINK':
      return {
        url,
        snippet: `<link rel="prefetch" href="${url}" data-ear-ref="${safeCode}" />`,
      };
    case 'VIRAL_VIDEO':
      return {
        url,
        snippet: `<div data-ear-viral-video="${safeCode}"><a href="${url}" rel="sponsored noopener">Ver vídeo oficial: ${safeTitle}</a></div>`,
      };
  }
}

export interface WalletFiveBuckets {
  readonly salesCents: number;
  readonly programClicksCents: number;
  readonly generalClicksCents: number;
  readonly actionsPplCents: number;
  readonly networkMlmCents: number;
}

export function evaluateWalletWithdrawal(input: {
  buckets: WalletFiveBuckets;
  kycVerified: boolean;
  ibanRaw: string;
  destination: 'AURA_WALLET' | 'SEPA_IBAN';
}): {
  totalCents: number;
  eligible: boolean;
  missing: readonly string[];
} {
  const totalCents =
    Math.round(input.buckets.salesCents) +
    Math.round(input.buckets.programClicksCents) +
    Math.round(input.buckets.generalClicksCents) +
    Math.round(input.buckets.actionsPplCents) +
    Math.round(input.buckets.networkMlmCents);

  const missing: string[] = [];
  if (totalCents < MIN_PAYOUT_CENTS) {
    missing.push(`Saldo mínimo: ${(MIN_PAYOUT_CENTS / 100).toFixed(2)} €`);
  }
  if (!input.kycVerified) {
    missing.push('Verificación KYC aprobada');
  }
  if (input.destination === 'SEPA_IBAN' && !validatePayoutIban(input.ibanRaw).valid) {
    missing.push('IBAN válido (ISO 13616 MOD-97-10)');
  }

  return { totalCents, eligible: missing.length === 0, missing };
}

export const AdminVendorActionSchema = z.discriminatedUnion('action', [
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('CHECK_AUTO_PAUSE'),
      vendorId: z.string().trim().min(1),
      vendorEnabled: z.boolean(),
      depositRequired: z.boolean(),
      vendorDepositCents: z.number().int().nonnegative(),
      minVendorDepositCents: z.number().int().nonnegative(),
      shareSalesMode: ShareSalesModeSchema,
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('SETTLE_CLICK_BATCH'),
      clickCount: z.number().int().nonnegative(),
      batchSize: z.number().int().positive().max(10_000),
      feePerBatchCents: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('SET_PROGRAM_APPROVAL'),
      campaignId: z.string().trim().min(1),
      approvalStatus: ProgramApprovalStatusSchema,
      rejectionReason: z.string().trim().max(240).optional(),
    })
    .strict(),
  z
    .object({
      schemaVersion: z.literal(AFFILIATE_SCHEMA_VERSION),
      action: z.literal('REQUEST_WITHDRAWAL'),
      destination: z.enum(['AURA_WALLET', 'SEPA_IBAN']),
      kycVerified: z.boolean(),
      ibanRaw: z.string().trim().max(42).default(''),
      buckets: z
        .object({
          salesCents: z.number().int().nonnegative(),
          programClicksCents: z.number().int().nonnegative(),
          generalClicksCents: z.number().int().nonnegative(),
          actionsPplCents: z.number().int().nonnegative(),
          networkMlmCents: z.number().int().nonnegative(),
        })
        .strict(),
    })
    .strict(),
]);
