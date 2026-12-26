import type {
  CaseStudyMetricItem,
  EditorialMetricQueryKey,
  EditorialMetricSourceMode,
} from '@/lib/schemas/editorial-spector-contract';

export type ComputedDbMetricsSnapshot = Record<EditorialMetricQueryKey, number>;

export interface AdminCaseStudyItem {
  id: string;
  slug: string;
  clientName: string;
  sector: string;
  headline: string;
  problemTitle: string;
  problemBody: string;
  solutionTitle: string;
  solutionBody: string;
  metrics: CaseStudyMetricItem[];
  ceoQuote: string;
  ceoName: string;
  ceoRole: string;
  published: boolean;
  updatedAt: string;
}

export interface AdminTeamMemberItem {
  id: string;
  name: string;
  roleLabel: string;
  bio: string;
  sortOrder: number;
  isFeaturedContact: boolean;
  published: boolean;
  updatedAt: string;
}

export interface AdminMetricBindingItem {
  id: string;
  key: string;
  label: string;
  suffix: string;
  sourceMode: EditorialMetricSourceMode;
  queryKey: EditorialMetricQueryKey;
  manualValue: number | null;
  sortOrder: number;
  published: boolean;
  updatedAt: string;
}

export interface AdminNewsletterSubscriberItem {
  id: string;
  email: string;
  sourceRoute: string;
  rgpdAccepted: boolean;
  rgpdAcceptedAt: string;
  active: boolean;
  createdAt: string;
}

export interface AdminEditorialOverviewSnapshot {
  schemaVersion: 1;
  computedDbMetrics: ComputedDbMetricsSnapshot;
  caseStudies: AdminCaseStudyItem[];
  teamMembers: AdminTeamMemberItem[];
  metricBindings: AdminMetricBindingItem[];
  subscribers: AdminNewsletterSubscriberItem[];
}

export interface EditorialNotice {
  kind: 'success' | 'error';
  text: string;
}
