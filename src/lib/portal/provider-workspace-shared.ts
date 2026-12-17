import type { VendorBookingStatus } from '@prisma/client';
import type { CanonicalVertical } from '@/lib/providers/trojan-horse-schema';

export type LeadTemperature = 'FRIO' | 'TIBIO' | 'LISTO_PARA_FIANZA';
export type SlaStage = '0H' | '12H' | '20H' | '24H';
export type MembershipTier = 'DIRECTORY_UNCLAIMED' | 'CLAIMED_PRO' | 'SOVEREIGN_FOUNDER';

export interface WorkspaceLeadThreadItem {
  readonly id: string;
  readonly sender: string;
  readonly body: string;
  readonly createdAt: string;
}

export interface WorkspaceLeadItem {
  readonly id: string;
  readonly clientName: string;
  readonly clientPhoneMasked: string;
  readonly eventDate: string | null;
  readonly pax: number;
  readonly budgetCents: number;
  readonly source: string;
  readonly status: VendorBookingStatus | 'EXPIRED';
  readonly temperature: LeadTemperature;
  readonly slaStage: SlaStage;
  readonly slaRemainingMinutes: number;
  readonly unlockCreditCost: number;
  readonly unlockedByVendor: boolean;
  readonly stripeManualCaptureReady: boolean;
  readonly createdAt: string;
  readonly threads: ReadonlyArray<WorkspaceLeadThreadItem>;
}

export interface FunnelStepMetric {
  readonly step: 1 | 2 | 3 | 4 | 5;
  readonly label: string;
  readonly count: number;
  readonly conversionPct: number;
}

export interface VerticalContextSpec {
  readonly vertical: CanonicalVertical;
  readonly badge: string;
  readonly headline: string;
  readonly checklist: readonly string[];
  readonly kpiFocus: string;
}

export interface VideoEmbedItem {
  readonly id: string;
  readonly provider: 'youtube' | 'vimeo';
  readonly videoId: string;
  readonly title: string;
  readonly embedUrl: string;
}

export interface VerifiedReviewItem {
  readonly id: string;
  readonly clientName: string;
  readonly eventDate: string;
  readonly eventType: string;
  readonly rating: number;
  readonly comment: string;
  readonly replyText?: string;
  readonly createdAt: string;
}

export interface EuroSettlementRow {
  readonly invoiceId: string;
  readonly invoiceNumber: string;
  readonly totalCents: number;
  readonly artistaCents: number;
  readonly earOsCents: number;
  readonly vimumeCents: number;
  readonly issuedAt: string;
  readonly status: string;
}

export interface QuickReplyTemplate {
  readonly id: string;
  readonly title: string;
  readonly bodyTemplate: string;
}

export interface ProviderWorkspacePayload {
  readonly providerSlug: string;
  readonly vendorId: string;
  readonly businessName: string;
  readonly vertical: CanonicalVertical;
  readonly verticalContext: VerticalContextSpec;
  readonly membershipTier: MembershipTier;
  readonly pausedVisibility: boolean;
  readonly pauseReason: string | null;
  readonly stripeConnectAccountId: string | null;
  readonly funnel: ReadonlyArray<FunnelStepMetric>;
  readonly leads: ReadonlyArray<WorkspaceLeadItem>;
  readonly templates: ReadonlyArray<QuickReplyTemplate>;
  readonly auraWallet: {
    readonly creditsBalance: number;
    readonly totalPurchased: number;
    readonly totalSpent: number;
    readonly creditCostPerLead: number;
    readonly recentEntries: ReadonlyArray<{
      readonly id: string;
      readonly deltaCredits: number;
      readonly reason: string;
      readonly vertical: string;
      readonly createdAt: string;
    }>;
  };
  readonly affiliate: {
    readonly ratePct: number;
    readonly code: string;
    readonly referralUrl: string;
    readonly referralsCount: number;
    readonly commissionDueCents: number;
  };
  readonly euroAEuro: {
    readonly grossCents: number;
    readonly artistaNetCents: number;
    readonly platformCents: number;
    readonly vimumeCents: number;
    readonly commissionMode: 'SPLIT_80_10_10' | 'DIRECT_0_COMMISSION';
    readonly rows: ReadonlyArray<EuroSettlementRow>;
  };
  readonly media: {
    readonly items: ReadonlyArray<{
      readonly id: string;
      readonly url: string;
      readonly type: string;
      readonly fileName: string;
      readonly sizeBytes: number;
    }>;
    readonly videos: ReadonlyArray<VideoEmbedItem>;
  };
  readonly reputation: {
    readonly valorarPath: string;
    readonly valorarUrl: string;
    readonly qrSvgDataUri: string;
    readonly widgetSnippetHtml: string;
    readonly avgRating: number;
    readonly totalReviews: number;
    readonly reviews: ReadonlyArray<VerifiedReviewItem>;
  };
}

export function interpolateTemplate(
  template: string,
  lead: {
    readonly clientName: string;
    readonly businessName: string;
    readonly eventDate: string | null;
    readonly pax: number;
    readonly budgetCents: number;
  },
): string {
  const eurStr = `${(lead.budgetCents / 100).toLocaleString('es-ES')} €`;
  return template
    .replace(/\{cliente\}/g, lead.clientName)
    .replace(/\{empresa\}/g, lead.businessName)
    .replace(/\{fecha\}/g, lead.eventDate || 'tu fecha elegida')
    .replace(/\{pax\}/g, String(lead.pax || 80))
    .replace(/\{presupuesto\}/g, eurStr);
}
