'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Landmark,
  Loader2,
  Lock,
  MapPin,
  PhoneCall,
  Save,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  Unlock,
  Users,
  Volume2,
} from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  PROVINCES_52_NEIGHBORS,
  normalizeProvinceKey,
} from '@/lib/matching/neighbor-provinces-geo';
import {
  matchSmartBundle,
  type PartidaCandidateMatch,
} from '@/lib/matching/smart-bundle-matcher';
import {
  rebalanceLockedBudget,
  type PartidaItem,
  type RoleContext,
} from '@/lib/pricing/locked-budget-rebalancer';
import {
  computeAcousticGuidance,
  computeOptionComparison,
  evaluateB2gLcsp,
  resolvePaymentRouting,
  validateRealEventDate,
} from '@/lib/presupuesto/presupuesto-engine';
import {
  clearConfiguratorDraft,
  generateDraftIdempotencyKey,
  readConfiguratorDraft,
  readSharedDraft,
  selectProviderInDraft,
  subscribeSharedDraft,
  updateConfiguratorDraft,
} from '@/lib/presupuesto/shared-selection-store';
import {
  CANONICAL_19_OCCASIONS,
  MAX_QUOTE_TOTAL_CENTS,
  SEARCH_RADIUS_KM_OPTIONS,
  SOLISTA_FLOOR_CENTS,
  TRANSFER_BIZUM_THRESHOLD_CENTS,
  type CentralitaFallback,
  type CreateQuoteRequest,
  type CreateQuoteResponse,
  type GetQuoteResponse,
  type MatchProvidersResponse,
  type MatchedProviderItem,
  type PresupuestoApiError,
  type QuoteActionResponse,
  type QuoteLineItemInput,
  type QuoteOccasion,
  type QuoteOptionMode,
  type QuoteStatus,
  type ValidateCouponResponse,
} from '@/lib/schemas/presupuesto-contract';
import type { BookingLineItemInput } from '@/lib/schemas/marketplace-booking-contract';

export type DynamicRoleContext = RoleContext;

interface DynamicRoleBreakdownPanelProps {
  readonly initialRole: DynamicRoleContext;
  readonly initialProvince: string;
  readonly initialDate?: string;
  readonly initialPax?: number;
  readonly initialBudgetEur?: number;
  readonly initialArtistSlug?: string;
  readonly initialProviderSlug?: string;
  readonly initialQuoteToken?: string;
  readonly initialSessionId?: string;
  readonly initialOptionMode?: QuoteOptionMode;
}

interface PartidaTemplate {
  readonly id: string;
  readonly label: string;
  readonly category: string;
  readonly weight: number;
  readonly paxSensitive?: boolean;
}

const ROLE_TEMPLATES: Record<DynamicRoleContext, readonly PartidaTemplate[]> = {
  particular: [
    { id: 'artista', label: 'Artista / Serenata', category: 'musica', weight: 0.6 },
    { id: 'sonido', label: 'Sonido profesional', category: 'sonido', weight: 0.25, paxSensitive: true },
    { id: 'desplazamiento', label: 'Logística de actuación', category: 'transporte', weight: 0.15, paxSensitive: true },
  ],
  boda: [
    { id: 'finca', label: 'Finca / Espacio', category: 'finca', weight: 0.22 },
    { id: 'catering', label: 'Catering / Banquete', category: 'catering', weight: 0.30, paxSensitive: true },
    { id: 'ceremonia', label: 'Ceremonia musical', category: 'musica', weight: 0.04 },
    { id: 'coctel', label: 'Cóctel en directo', category: 'musica', weight: 0.04 },
    { id: 'show', label: 'Show central / Banda', category: 'musica', weight: 0.08 },
    { id: 'dj', label: 'DJ y discomóvil', category: 'musica', weight: 0.04 },
    { id: 'sonido', label: 'Sonido e iluminación', category: 'sonido', weight: 0.06, paxSensitive: true },
    { id: 'foto', label: 'Fotografía', category: 'foto', weight: 0.06 },
    { id: 'video', label: 'Vídeo cinematográfico', category: 'foto', weight: 0.05 },
    { id: 'flores', label: 'Decoración floral', category: 'decoracion', weight: 0.04 },
    { id: 'planner', label: 'Wedding Planner', category: 'wedding', weight: 0.03 },
    { id: 'transporte', label: 'Transporte invitados', category: 'transporte', weight: 0.02, paxSensitive: true },
    { id: 'seating', label: 'Protocolo y Seating', category: 'servicios', weight: 0.01 },
    { id: 'coordinacion', label: 'Coordinación técnica', category: 'servicios', weight: 0.01 },
  ],
  empresa: [
    { id: 'espacio', label: 'Espacio corporativo', category: 'finca', weight: 0.28 },
    { id: 'catering', label: 'Catering ejecutivo', category: 'catering', weight: 0.32, paxSensitive: true },
    { id: 'sonido', label: 'Sonido y microfonía', category: 'sonido', weight: 0.14, paxSensitive: true },
    { id: 'musica', label: 'Música / Show', category: 'musica', weight: 0.12 },
    { id: 'iluminacion', label: 'Iluminación de marca', category: 'sonido', weight: 0.08 },
    { id: 'regiduria', label: 'Regiduría y producción', category: 'servicios', weight: 0.06 },
  ],
  b2g: [
    { id: 'artistica', label: 'Contratación artística / Fiestas patronales', category: 'musica', weight: 0.45 },
    { id: 'sonido', label: 'Sonorización homologada', category: 'sonido', weight: 0.25, paxSensitive: true },
    { id: 'escenario', label: 'Escenario e iluminación', category: 'servicios', weight: 0.20 },
    { id: 'seguridad', label: 'Seguridad y coordinación técnica', category: 'servicios', weight: 0.10 },
  ],
  gran_produccion: [
    { id: 'direccion', label: 'Dirección técnica', category: 'servicios', weight: 0.10 },
    { id: 'escenario', label: 'Escenario principal', category: 'servicios', weight: 0.16 },
    { id: 'pa', label: 'Line Array PA', category: 'sonido', weight: 0.16, paxSensitive: true },
    { id: 'dmx', label: 'Iluminación DMX', category: 'sonido', weight: 0.12 },
    { id: 'led', label: 'Pantallas LED', category: 'servicios', weight: 0.12 },
    { id: 'generadores', label: 'Generadores y acometida', category: 'servicios', weight: 0.08 },
    { id: 'camerinos', label: 'Camerinos y hospitalidad', category: 'catering', weight: 0.06, paxSensitive: true },
    { id: 'seguridad', label: 'Seguridad y vallas', category: 'servicios', weight: 0.07 },
    { id: 'flota', label: 'Transporte flota', category: 'transporte', weight: 0.07, paxSensitive: true },
    { id: 'carga', label: 'Personal de carga y producción modular', category: 'servicios', weight: 0.06 },
  ],
};

const DEFAULT_BUDGET_BY_ROLE_CENTS: Record<DynamicRoleContext, number> = {
  particular: 55000,
  boda: 1200000,
  empresa: 600000,
  b2g: 950000,
  gran_produccion: 2500000,
};

const OCCASION_BY_ROLE: Record<DynamicRoleContext, QuoteOccasion> = {
  particular: 'fiesta_privada',
  boda: 'boda',
  empresa: 'corporativo',
  b2g: 'ayuntamiento_b2g',
  gran_produccion: 'gran_produccion',
};

const GLOBAL_SLIDER_MIN_EUR = 350;
const GLOBAL_SLIDER_MAX_EUR = 150000;

function resolveCanonicalProvince(raw: string): string {
  const key = normalizeProvinceKey(raw || 'Madrid');
  return PROVINCES_52_NEIGHBORS[key]?.name ?? (raw || 'Madrid');
}

function buildInitialPartidas(
  role: DynamicRoleContext,
  totalCents: number
): PartidaItem[] {
  const templates = ROLE_TEMPLATES[role];
  let allocated = 0;
  return templates.map((tpl, idx) => {
    const isLast = idx === templates.length - 1;
    const amountCents = isLast
      ? Math.max(0, totalCents - allocated)
      : Math.round(totalCents * tpl.weight);
    allocated += amountCents;
    return {
      id: tpl.id,
      label: tpl.label,
      category: tpl.category,
      weight: tpl.weight,
      amountCents,
      locked: false,
      paxSensitive: Boolean(tpl.paxSensitive),
    };
  });
}

function formatEur(cents: number): string {
  return `${(cents / 100).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

function clampSliderPct(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  if (percent < 0) return 0;
  if (percent > 100) return 100;
  return percent;
}

function formatPreselectedName(slug: string): string {
  if (slug === 'edwin-agudelo') return 'Edwin Agudelo (Solista / Gala)';
  if (slug === 'restaurante-ezkertza-berria') return 'Restaurante Ezkertza Berria';
  return slug
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

export function DynamicRoleBreakdownPanel({
  initialRole,
  initialProvince,
  initialDate = '2027-06-19',
  initialPax = 100,
  initialBudgetEur,
  initialArtistSlug,
  initialProviderSlug,
  initialQuoteToken,
  initialSessionId,
  initialOptionMode = 'pack_llave_en_mano',
}: DynamicRoleBreakdownPanelProps): React.JSX.Element {
  const startingBudgetCents =
    initialBudgetEur && initialBudgetEur >= 350
      ? Math.round(initialBudgetEur * 100)
      : DEFAULT_BUDGET_BY_ROLE_CENTS[initialRole];

  const resolvedInitialProvince = resolveCanonicalProvince(initialProvince);
  const initialPreselectedSlug = initialArtistSlug ?? initialProviderSlug ?? null;

  const [role, setRole] = useState<DynamicRoleContext>(initialRole);
  const [optionMode, setOptionMode] = useState<QuoteOptionMode>(initialOptionMode);
  const [province, setProvince] = useState<string>(resolvedInitialProvince);
  const [occasionLabel, setOccasionLabel] = useState<string>(
    initialRole === 'boda'
      ? 'Bodas'
      : initialRole === 'empresa'
        ? 'Eventos de empresas'
        : initialRole === 'b2g'
          ? 'Eventos culturales'
          : 'Celebraciones familiares',
  );
  const [eventDate, setEventDate] = useState<string>(initialDate);
  const [exploring, setExploring] = useState<boolean>(false);
  const [fechaProvisional, setFechaProvisional] = useState<boolean>(false);
  const [searchRadiusKm, setSearchRadiusKm] = useState<number>(50);
  const [tramoPresupuesto, setTramoPresupuesto] = useState<'total' | 'por_persona'>('total');
  const [eventDetailsNotes, setEventDetailsNotes] = useState<string>('');
  const [pax, setPax] = useState<number>(initialPax);
  const [endHour, setEndHour] = useState<number>(22);
  const [distanceKm, setDistanceKm] = useState<number>(0);
  const [isOutdoor, setIsOutdoor] = useState<boolean>(false);
  const [clientProvidesLodging, setClientProvidesLodging] = useState<boolean>(false);
  const [showExpandedDetails, setShowExpandedDetails] = useState<boolean>(false);
  const [showAcousticGuide, setShowAcousticGuide] = useState<boolean>(false);
  const [totalBudgetCents, setTotalBudgetCents] =
    useState<number>(startingBudgetCents);

  const [extras, setExtras] = useState({
    allergens: false,
    accommodation: false,
    verifiedOnly2025: true,
    lateNightEnd: false,
  });

  const [partidas, setPartidas] = useState<PartidaItem[]>(() =>
    buildInitialPartidas(initialRole, startingBudgetCents)
  );
  const [collapsedCandidates, setCollapsedCandidates] = useState<
    Record<string, boolean>
  >({});
  const [balanceWarning, setBalanceWarning] = useState<string | null>(null);

  const [selectedProviders, setSelectedProviders] = useState<
    Record<string, BookingLineItemInput>
  >(() => {
    const init: Record<string, BookingLineItemInput> = {};
    if (initialArtistSlug === 'edwin-agudelo' || initialRole === 'particular') {
      init.artista = {
        providerSlug: 'edwin-agudelo',
        providerName: 'Edwin Agudelo (Solista / Gala)',
        category: 'musica',
        province: resolvedInitialProvince,
        totalServiceCents: 55000,
        providerRequiredDepositCents: 27500,
        distanceKm: 0,
        isEdwinAgudelo: true,
      };
    }
    if (initialProviderSlug && initialProviderSlug !== 'edwin-agudelo') {
      init.finca = {
        providerSlug: initialProviderSlug,
        providerName: formatPreselectedName(initialProviderSlug),
        category: 'finca',
        province: resolvedInitialProvince,
        totalServiceCents: 320000,
        providerRequiredDepositCents: 10000,
        fallbackCandidateSlug: 'alternativa-homologada-provincia',
        distanceKm: 18,
        isEdwinAgudelo: false,
      };
    }
    return init;
  });

  // B2G fields
  const [organoGestor, setOrganoGestor] = useState<string>('');
  const [dir3Code, setDir3Code] = useState<string>('');
  const [faceEnabled, setFaceEnabled] = useState<boolean>(false);

  // Coupon state
  const [couponInput, setCouponInput] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    afiliado: string | null;
    discountCents: number;
  } | null>(null);
  const [couponLoading, setCouponLoading] = useState<boolean>(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  // Institutional 2-step verification > 1.000.000 €
  const [institutionalVerificationRequested, setInstitutionalVerificationRequested] =
    useState<boolean>(false);
  const [institutionalEntityName, setInstitutionalEntityName] = useState<string>('');
  const [institutionalTaxId, setInstitutionalTaxId] = useState<string>('');

  // Live provider search (/api/proveedores/match)
  const [liveMatches, setLiveMatches] = useState<MatchedProviderItem[]>([]);
  const [liveMatchLoading, setLiveMatchLoading] = useState<boolean>(false);
  const [liveMatchError, setLiveMatchError] = useState<string | null>(null);
  const [centralitaFallback, setCentralitaFallback] = useState<CentralitaFallback>({
    active: false,
    phone: CENTRALITA_EAR_OS,
    notice: null,
  });

  // Persistence, 2h window, share URL, payment & unlock state
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateDraftIdempotencyKey()
  );
  const [quoteToken, setQuoteToken] = useState<string | null>(
    initialQuoteToken ?? null
  );
  const [quoteStatus, setQuoteStatus] = useState<QuoteStatus>('borrador');
  const [reservationExpiresAt, setReservationExpiresAt] = useState<string | null>(
    null
  );
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copiedShareLink, setCopiedShareLink] = useState<boolean>(false);

  const [paymentApproved, setPaymentApproved] = useState<boolean>(false);
  const [pdfUnlocked, setPdfUnlocked] = useState<boolean>(false);
  const [callUnlocked, setCallUnlocked] = useState<boolean>(false);

  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [conflictAlternatives, setConflictAlternatives] = useState<string[]>([]);

  const [transferMethod, setTransferMethod] = useState<'transferencia' | 'bizum'>(
    'transferencia'
  );
  const [transferTaxId, setTransferTaxId] = useState<string>('');
  const [preferredCallSlot, setPreferredCallSlot] = useState<string>('Mañana (10:00–14:00)');

  const [preselectedSlug, setPreselectedSlug] = useState<string | null>(
    initialPreselectedSlug
  );
  const [preselectedConfirmed, setPreselectedConfirmed] = useState<boolean>(
    !initialPreselectedSlug
  );
  const [draftHydrated, setDraftHydrated] = useState<boolean>(false);
  const [draftResumedNotice, setDraftResumedNotice] = useState<string | null>(null);

  const applyServerQuoteState = useCallback((data: GetQuoteResponse) => {
    setQuoteToken(data.quoteToken);
    setQuoteStatus(data.status);
    setReservationExpiresAt(data.reservationExpiresAt);
    setShareUrl(`/presupuesto?quote=${encodeURIComponent(data.quoteToken)}`);
    setRole(data.input.roleContext);
    setOptionMode(data.input.optionMode);
    setExploring(data.input.exploring);
    setEventDate(data.input.eventDate);
    setEndHour(data.input.endHour);
    setProvince(resolveCanonicalProvince(data.input.province));
    setPax(data.input.pax);
    setDistanceKm(data.input.distanceKm);
    setClientProvidesLodging(data.input.clientProvidesLodging);
    setIsOutdoor(Boolean(data.input.isOutdoor));
    setPreselectedSlug(data.input.preselectedSlug ?? null);
    setPreselectedConfirmed(data.input.preselectedConfirmed ?? true);
    if (data.input.b2g) {
      setDir3Code(data.input.b2g.dir3Code ?? '');
      setOrganoGestor(data.input.b2g.organoGestor ?? '');
      setFaceEnabled(Boolean(data.input.b2g.faceEnabled));
    }
    if (data.input.couponCode && data.pricing.discountCents > 0) {
      setCouponInput(data.input.couponCode);
      setAppliedCoupon({
        code: data.input.couponCode,
        afiliado: null,
        discountCents: data.pricing.discountCents,
      });
    }
    const baseBudget =
      data.pricing.baseCents > 0
        ? data.pricing.baseCents
        : DEFAULT_BUDGET_BY_ROLE_CENTS[data.input.roleContext];
    setTotalBudgetCents(baseBudget);
    setPartidas(buildInitialPartidas(data.input.roleContext, baseBudget));
    setPaymentApproved(data.paymentApproved);
    setPdfUnlocked(data.pdfUnlocked);
    setCallUnlocked(data.callUnlocked);
  }, []);

  // Hydrate from ?quote= / ?session_id= / ?resume=1 / localStorage draft
  useEffect(() => {
    let cancelled = false;

    async function hydrateInitialState() {
      // 1. If returning from Stripe with quote + session_id, confirm payment first
      if (initialQuoteToken && initialSessionId) {
        try {
          const confirmRes = await fetch('/api/quotes/lock', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'CONFIRM_PAYMENT',
              stripeSessionId: initialSessionId,
              quoteToken: initialQuoteToken,
            }),
            signal: AbortSignal.timeout(8000),
          });
          const confirmJson = (await confirmRes.json()) as
            | QuoteActionResponse
            | PresupuestoApiError;
          if (!cancelled && confirmRes.ok && confirmJson.ok) {
            setPaymentApproved(confirmJson.paymentApproved);
            setPdfUnlocked(confirmJson.pdfUnlocked);
            setCallUnlocked(confirmJson.callUnlocked);
            setQuoteStatus(confirmJson.status);
            setActionMessage(confirmJson.message);
          }
        } catch {
          // Non-blocking: GET below still retrieves latest status
        }
      }

      // 2. Load quote by token if provided
      if (initialQuoteToken) {
        try {
          const res = await fetch(
            `/api/quotes/lock?token=${encodeURIComponent(initialQuoteToken)}`,
            { signal: AbortSignal.timeout(8000) }
          );
          const json = (await res.json()) as
            | GetQuoteResponse
            | PresupuestoApiError;
          if (!cancelled && res.ok && json.ok) {
            applyServerQuoteState(json);
            setDraftResumedNotice(
              `Presupuesto recuperado (${json.quoteToken}).`
            );
            return;
          }
        } catch {
          // Fall through to local draft cleanly
        }
      }

      // 3. Try session resume ONLY if explicitly requested (?resume=1) or a prior quote session flag exists
      // (avoids spurious HTTP 401 console errors on anonymous visits to /presupuesto).
      const hasResumeParam =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('resume') === '1';
      const hasSavedQuoteSession =
        typeof window !== 'undefined' &&
        (() => {
          try {
            return window.localStorage.getItem('ear_has_quote_session') === '1';
          } catch {
            return false;
          }
        })();
      if (
        !initialArtistSlug &&
        !initialProviderSlug &&
        !initialBudgetEur &&
        (hasResumeParam || hasSavedQuoteSession)
      ) {
        try {
          const resumeRes = await fetch('/api/quotes/lock?resume=1', {
            signal: AbortSignal.timeout(8000),
          });
          if (!cancelled && resumeRes.ok) {
            const resumeJson = (await resumeRes.json()) as
              | GetQuoteResponse
              | PresupuestoApiError;
            if (resumeJson.ok) {
              applyServerQuoteState(resumeJson);
              setDraftResumedNotice(
                'Configuración anterior reanudada desde tu sesión.'
              );
              return;
            }
          }
        } catch {
          // Anonymous exploration falls back to local draft
        }
      }

      if (!initialArtistSlug && !initialProviderSlug && !initialBudgetEur) {
        const localCfg = readConfiguratorDraft();
        if (!cancelled && localCfg) {
          const validRole: DynamicRoleContext =
            localCfg.roleContext === 'particular' ||
            localCfg.roleContext === 'boda' ||
            localCfg.roleContext === 'empresa' ||
            localCfg.roleContext === 'b2g' ||
            localCfg.roleContext === 'gran_produccion'
              ? localCfg.roleContext
              : initialRole;
          setRole(validRole);

          if (localCfg.idempotencyKey) setIdempotencyKey(localCfg.idempotencyKey);
          if (localCfg.quoteToken) {
            setQuoteToken(localCfg.quoteToken);
            setShareUrl(
              `/presupuesto?quote=${encodeURIComponent(localCfg.quoteToken)}`
            );
          }
          if (localCfg.optionMode) setOptionMode(localCfg.optionMode);
          if (localCfg.province) {
            setProvince(resolveCanonicalProvince(localCfg.province));
          }
          if (typeof localCfg.exploring === 'boolean') {
            setExploring(localCfg.exploring);
          }
          if (localCfg.eventDate) setEventDate(localCfg.eventDate);
          const restoredPax =
            typeof localCfg.pax === 'number' && localCfg.pax >= 1
              ? localCfg.pax
              : initialPax;
          setPax(restoredPax);
          if (typeof localCfg.endHour === 'number') setEndHour(localCfg.endHour);
          if (typeof localCfg.isOutdoor === 'boolean') {
            setIsOutdoor(localCfg.isOutdoor);
          }
          if (typeof localCfg.clientProvidesLodging === 'boolean') {
            setClientProvidesLodging(localCfg.clientProvidesLodging);
          }
          const restoredBudgetCents =
            typeof localCfg.totalBudgetCents === 'number' &&
            localCfg.totalBudgetCents >= SOLISTA_FLOOR_CENTS
              ? localCfg.totalBudgetCents
              : DEFAULT_BUDGET_BY_ROLE_CENTS[validRole];
          setTotalBudgetCents(restoredBudgetCents);
          const freshPartidas = buildInitialPartidas(validRole, restoredBudgetCents);
          const rebalanced = rebalanceLockedBudget({
            totalBudgetCents: restoredBudgetCents,
            pax: restoredPax,
            roleContext: validRole,
            partidas: freshPartidas,
          });
          setPartidas(rebalanced.partidas.length > 0 ? rebalanced.partidas : freshPartidas);
          setDraftResumedNotice('Borrador de exploración restaurado.');
        }
      } else if (!cancelled && initialPreselectedSlug) {
        const localCfg = readConfiguratorDraft();
        if (
          localCfg?.preselectedSlug === initialPreselectedSlug &&
          localCfg.preselectedConfirmed === true
        ) {
          setPreselectedConfirmed(true);
        } else {
          setPreselectedConfirmed(false);
        }
      }
      if (!cancelled) {
        setDraftHydrated(true);
      }
    }

    void hydrateInitialState();
    return () => {
      cancelled = true;
    };
  }, [
    applyServerQuoteState,
    initialArtistSlug,
    initialBudgetEur,
    initialPax,
    initialPreselectedSlug,
    initialProviderSlug,
    initialQuoteToken,
    initialRole,
    initialSessionId,
  ]);

  // Sync shared draft selections & optionMode/preselection from PresupuestoExperienceShell / BlackBoxConciergePanel
  useEffect(() => {
    const syncFromDraft = (
      draft: ReturnType<typeof readSharedDraft>,
      isLiveUpdate: boolean
    ) => {
      if (draft.configurator?.optionMode) {
        setOptionMode(draft.configurator.optionMode);
      }
      if (isLiveUpdate) {
        if (
          draft.configurator?.preselectedSlug === null &&
          draft.configurator?.preselectedConfirmed === false
        ) {
          setPreselectedSlug(null);
          setPreselectedConfirmed(true);
          if (initialPreselectedSlug) {
            setSelectedProviders((prev) => {
              const next = { ...prev };
              for (const [k, v] of Object.entries(next)) {
                if (
                  v.providerSlug === initialPreselectedSlug ||
                  (initialPreselectedSlug === 'edwin-agudelo' && k === 'artista') ||
                  (initialPreselectedSlug !== 'edwin-agudelo' && k === 'finca')
                ) {
                  delete next[k];
                }
              }
              return next;
            });
          }
        } else if (draft.configurator?.preselectedSlug !== undefined) {
          setPreselectedSlug(draft.configurator.preselectedSlug ?? null);
          if (typeof draft.configurator?.preselectedConfirmed === 'boolean') {
            setPreselectedConfirmed(draft.configurator.preselectedConfirmed);
          }
        }
      }

      const entries = Object.values(draft.selectedByCategory);
      if (entries.length === 0) return;

      setSelectedProviders((prev) => {
        const next = { ...prev };
        for (const sel of entries) {
          const selCat = (sel.category || '').toLowerCase();
          const matchingPartida = partidas.find(
            (p) =>
              p.category.toLowerCase() === selCat ||
              selCat.includes(p.category.toLowerCase()) ||
              p.category.toLowerCase().includes(selCat)
          );
          if (matchingPartida) {
            next[matchingPartida.id] = {
              providerSlug: sel.slug,
              providerName: sel.name,
              category: sel.category,
              province: sel.province,
              totalServiceCents: sel.estimatedPriceCents,
              providerRequiredDepositCents: sel.requiredDepositCents,
              distanceKm: sel.distanceKm,
              isEdwinAgudelo: sel.isEdwinAgudelo,
            };
          }
        }
        return next;
      });
    };

    syncFromDraft(readSharedDraft(), false);
    return subscribeSharedDraft((nextDraft) => syncFromDraft(nextDraft, true));
  }, [initialPreselectedSlug, partidas]);

  // Persist lightweight configurator draft on changes (debounced in store for INP < 50ms)
  useEffect(() => {
    if (!draftHydrated) return;
    updateConfiguratorDraft({
      quoteToken,
      idempotencyKey,
      occasion: OCCASION_BY_ROLE[role],
      roleContext: role,
      optionMode,
      province,
      eventDate,
      exploring,
      pax,
      endHour,
      totalBudgetCents,
      clientProvidesLodging,
      isOutdoor,
      couponCode: appliedCoupon?.code ?? null,
      preselectedSlug,
      preselectedConfirmed,
    });
  }, [
    appliedCoupon?.code,
    clientProvidesLodging,
    draftHydrated,
    endHour,
    eventDate,
    exploring,
    idempotencyKey,
    isOutdoor,
    optionMode,
    pax,
    preselectedConfirmed,
    preselectedSlug,
    province,
    quoteToken,
    role,
    totalBudgetCents,
  ]);

  const provinceList = useMemo(
    () =>
      Object.values(PROVINCES_52_NEIGHBORS).sort((a, b) =>
        a.name.localeCompare(b.name, 'es')
      ),
    []
  );

  // Real calendar + future date validation
  const dateCheck = useMemo(
    () => validateRealEventDate(eventDate, exploring),
    [eventDate, exploring]
  );
  const dateValidationError = dateCheck.ok ? null : dateCheck.reason;

  const applyRebalance = (
    nextPartidas: PartidaItem[],
    nextBudgetCents: number,
    nextPax: number,
    nextRole: DynamicRoleContext
  ) => {
    if (nextBudgetCents > MAX_QUOTE_TOTAL_CENTS) {
      setBalanceWarning(
        'El presupuesto supera el límite estándar de 1.000.000,00 €. Solicita verificación institucional en 2 pasos o ajusta el importe.'
      );
      return;
    }
    const result = rebalanceLockedBudget({
      totalBudgetCents: nextBudgetCents,
      pax: nextPax,
      roleContext: nextRole,
      partidas: nextPartidas,
    });
    setPartidas(result.partidas.length > 0 ? result.partidas : nextPartidas);
    setBalanceWarning(result.ok ? null : (result.errorMessage ?? null));
  };

  const handleRoleChange = (nextRole: DynamicRoleContext) => {
    const nextBudget = DEFAULT_BUDGET_BY_ROLE_CENTS[nextRole];
    setRole(nextRole);
    setTotalBudgetCents(nextBudget);
    const fresh = buildInitialPartidas(nextRole, nextBudget);
    applyRebalance(fresh, nextBudget, pax, nextRole);
  };

  const handleGlobalBudgetChange = (eurValue: string) => {
    const parsed = Number(eurValue.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const nextCents = Math.round(parsed * 100);
    setTotalBudgetCents(nextCents);
    applyRebalance(partidas, nextCents, pax, role);
  };

  const handlePaxChange = (rawPax: string) => {
    const numeric = Number(rawPax) || 1;
    const bounded = numeric < 1 ? 1 : numeric > 20000 ? 20000 : Math.round(numeric);
    setPax(bounded);
    applyRebalance(partidas, totalBudgetCents, bounded, role);
  };

  const toggleLock = (id: string) => {
    const updated = partidas.map((p) =>
      p.id === id ? { ...p, locked: !p.locked } : p
    );
    applyRebalance(updated, totalBudgetCents, pax, role);
  };

  const handlePartidaAmountChange = (id: string, eurValue: string) => {
    const parsed = Number(eurValue.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const nextAmount = Math.round(parsed * 100);
    const updated = partidas.map((p) =>
      p.id === id ? { ...p, amountCents: nextAmount, locked: true } : p
    );
    applyRebalance(updated, totalBudgetCents, pax, role);
  };

  const handlePartidaSliderChange = (id: string, eurValue: string) => {
    const parsed = Number(eurValue.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const target = partidas.find((p) => p.id === id);
    if (!target || target.locked) return;

    const unlockedOthers = partidas.filter((p) => !p.locked && p.id !== id);
    if (unlockedOthers.length === 0) return;

    const lockedSum = partidas
      .filter((p) => p.locked)
      .reduce((acc, p) => acc + p.amountCents, 0);
    const maxForThis = Math.max(0, totalBudgetCents - lockedSum);
    const rawCents = Math.round(parsed * 100);
    const nextAmount = rawCents > maxForThis ? maxForThis : rawCents;

    const tempLocked = partidas.map((p) =>
      p.id === id ? { ...p, amountCents: nextAmount, locked: true } : p
    );
    const result = rebalanceLockedBudget({
      totalBudgetCents,
      pax,
      roleContext: role,
      partidas: tempLocked,
    });

    if (result.ok && result.partidas.length > 0) {
      setPartidas(
        result.partidas.map((p) =>
          p.id === id ? { ...p, locked: false } : p
        )
      );
      setBalanceWarning(null);
    } else {
      setBalanceWarning(result.errorMessage ?? null);
    }
  };

  const safeBundleBudgetCents =
    totalBudgetCents > MAX_QUOTE_TOTAL_CENTS
      ? MAX_QUOTE_TOTAL_CENTS
      : totalBudgetCents;

  const smartBundle = useMemo(
    () =>
      matchSmartBundle({
        roleContext: role,
        eventDate: exploring ? null : eventDate,
        exploring,
        province,
        pax,
        totalBudgetCents: safeBundleBudgetCents,
        extras: {
          ...extras,
          lateNightEnd: endHour >= 1 && endHour < 12,
        },
        partidas: partidas.map((p) => ({
          id: p.id,
          label: p.label,
          category: p.category,
          amountCents: p.amountCents,
          locked: p.locked,
        })),
      }),
    [
      role,
      exploring,
      eventDate,
      province,
      pax,
      safeBundleBudgetCents,
      extras,
      endHour,
      partidas,
    ]
  );

  const matchByPartidaId = useMemo(() => {
    const map = new Map<string, PartidaCandidateMatch>();
    for (const m of smartBundle.matches) {
      map.set(m.partidaId, m);
    }
    return map;
  }, [smartBundle.matches]);

  // Quote line items in canonical schema
  const quoteLineItems: QuoteLineItemInput[] = useMemo(() => {
    const selectedList = Object.values(selectedProviders);
    if (selectedList.length > 0) {
      return selectedList.map((item, idx) => ({
        id: `${item.providerSlug}-${idx}`,
        label: item.providerName,
        category: item.category,
        providerSlug: item.providerSlug,
        providerName: item.providerName,
        totalCents: item.totalServiceCents,
        depositCents: item.providerRequiredDepositCents,
        isEdwinAgudelo: item.isEdwinAgudelo,
      }));
    }

    if (totalBudgetCents > MAX_QUOTE_TOTAL_CENTS) {
      return [
        {
          id: 'produccion-institucional',
          label: 'Producción Integral Gran Formato',
          category: role === 'b2g' ? 'servicios' : 'musica',
          providerSlug: 'produccion-integral-ear',
          providerName: 'Equipo Técnico Productora EAR',
          totalCents: totalBudgetCents,
          isEdwinAgudelo: false,
        },
      ];
    }

    return partidas.map((p) => {
      const match = matchByPartidaId.get(p.id);
      const isEdwin = match?.candidate?.slug === 'edwin-agudelo';
      return {
        id: p.id,
        label: p.label,
        category: p.category,
        providerSlug: match?.candidate?.slug,
        providerName: match?.candidate?.name,
        totalCents: p.amountCents,
        depositCents: match?.candidate?.requiredDepositCents,
        isEdwinAgudelo: isEdwin,
      };
    });
  }, [matchByPartidaId, partidas, role, selectedProviders, totalBudgetCents]);

  const effectiveDistanceKm = useMemo(() => {
    if (distanceKm > 0) return distanceKm;
    const selectedVals = Object.values(selectedProviders);
    if (selectedVals.length > 0) {
      return selectedVals.reduce(
        (maxKm, item) => (item.distanceKm > maxKm ? item.distanceKm : maxKm),
        0
      );
    }
    return 0;
  }, [distanceKm, selectedProviders]);

  const optionComparison = useMemo(
    () =>
      computeOptionComparison({
        items: quoteLineItems,
        optionMode,
        distanceKm: effectiveDistanceKm,
        endHour,
        clientProvidesLodging,
        discountCents: appliedCoupon?.discountCents ?? 0,
      }),
    [
      appliedCoupon?.discountCents,
      clientProvidesLodging,
      effectiveDistanceKm,
      endHour,
      optionMode,
      quoteLineItems,
    ]
  );

  const acousticGuidance = useMemo(
    () => computeAcousticGuidance(pax, isOutdoor),
    [pax, isOutdoor]
  );

  const fallbackBaseCents = totalBudgetCents;
  const activePricing = optionComparison.ok
    ? optionComparison.pricing
    : {
        baseCents: fallbackBaseCents,
        travelCents: 0,
        lodgingCents: 0,
        discountCents: 0,
        vatCents: Math.round(fallbackBaseCents * 0.21),
        totalCents: fallbackBaseCents + Math.round(fallbackBaseCents * 0.21),
        depositCents: 10000,
        packSavingsCents: 0,
      };

  const hasEdwinAgudelo = optionComparison.ok
    ? optionComparison.hasEdwinAgudelo
    : quoteLineItems.some(
        (item) =>
          item.isEdwinAgudelo || item.providerSlug === 'edwin-agudelo'
      );

  const b2gEval = useMemo(
    () => evaluateB2gLcsp(role, activePricing.baseCents),
    [role, activePricing.baseCents]
  );

  const paymentRoutingEval = useMemo(
    () =>
      resolvePaymentRouting({
        roleContext: role,
        exploring,
        baseCents: activePricing.baseCents,
        totalCents: activePricing.totalCents,
        hasEdwinAgudelo,
        depositCents: activePricing.depositCents,
        institutionalVerificationRequested,
        institutionalEntityName,
        institutionalTaxId,
      }),
    [
      activePricing.baseCents,
      activePricing.depositCents,
      activePricing.totalCents,
      exploring,
      hasEdwinAgudelo,
      institutionalEntityName,
      institutionalTaxId,
      institutionalVerificationRequested,
      role,
    ]
  );

  // Search providers via GET /api/proveedores/match
  const handleSearchLiveProviders = useCallback(async () => {
    setLiveMatchLoading(true);
    setLiveMatchError(null);
    try {
      const params = new URLSearchParams({
        provincia: province,
        pax: String(pax),
        presupuestoMaxCents: String(
          totalBudgetCents > MAX_QUOTE_TOTAL_CENTS
            ? MAX_QUOTE_TOTAL_CENTS
            : totalBudgetCents
        ),
        exploring: String(exploring || fechaProvisional),
        fechaProvisional: String(fechaProvisional),
        radioKm: String(searchRadiusKm),
        ocasion: occasionLabel,
        tramoPresupuesto,
        limit: '6',
      });
      if (!exploring && eventDate) {
        params.set('fecha', eventDate);
      }
      const res = await fetch(`/api/proveedores/match?${params.toString()}`, {
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as
        | MatchProvidersResponse
        | PresupuestoApiError;
      if (!res.ok || !json.ok) {
        setLiveMatchError(
          'error' in json ? json.error : 'No se pudo consultar el catálogo.'
        );
        setCentralitaFallback({
          active: true,
          phone: CENTRALITA_EAR_OS,
          notice: `Atención directa disponible en Centralita ${CENTRALITA_EAR_OS}.`,
        });
        return;
      }
      setLiveMatches(json.providers);
      setCentralitaFallback(json.centralitaFallback);
    } catch {
      setLiveMatchError('Tiempo de espera agotado consultando proveedores.');
      setCentralitaFallback({
        active: true,
        phone: CENTRALITA_EAR_OS,
        notice: `Para confirmar disponibilidad inmediata contacta con Centralita ${CENTRALITA_EAR_OS}.`,
      });
    } finally {
      setLiveMatchLoading(false);
    }
  }, [
    eventDate,
    exploring,
    fechaProvisional,
    occasionLabel,
    pax,
    province,
    searchRadiusKm,
    totalBudgetCents,
    tramoPresupuesto,
  ]);

  useEffect(() => {
    void handleSearchLiveProviders();
  }, [handleSearchLiveProviders]);

  // Coupon validation via POST /api/quote/validate-coupon
  const handleApplyCoupon = async () => {
    setCouponError(null);
    const trimmed = couponInput.trim();
    if (!trimmed) {
      setCouponError('Introduce un código promocional antes de validar.');
      return;
    }

    setCouponLoading(true);
    try {
      const edwinItem = quoteLineItems.find(
        (i) => i.isEdwinAgudelo || i.providerSlug === 'edwin-agudelo'
      );
      const res = await fetch('/api/quote/validate-coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: trimmed,
          artistSlug: edwinItem ? 'edwin-agudelo' : undefined,
          baseCents: edwinItem
            ? edwinItem.totalCents
            : activePricing.baseCents,
          appliedCodes: appliedCoupon ? [appliedCoupon.code] : [],
        }),
        signal: AbortSignal.timeout(8000),
      });

      const json = (await res.json()) as
        | ValidateCouponResponse
        | PresupuestoApiError;

      if (!res.ok || !json.ok) {
        setCouponError(
          'error' in json
            ? `${json.error} (${json.errorCode})`
            : 'Cupón no válido.'
        );
        return;
      }

      setAppliedCoupon({
        code: json.code,
        afiliado: json.afiliado,
        discountCents: json.discountCents,
      });
      setCouponError(null);
    } catch {
      setCouponError('No se pudo validar el cupón en este momento.');
    } finally {
      setCouponLoading(false);
    }
  };

  // Persist quote via POST /api/quotes/lock
  const persistQuoteOnServer = async (): Promise<CreateQuoteResponse | null> => {
    if (preselectedSlug && !preselectedConfirmed) {
      setActionError(
        'Confirma o cambia la ficha preseleccionada en el Paso 01 antes de guardar o reservar tu presupuesto.'
      );
      return null;
    }
    if (dateValidationError) {
      setActionError(dateValidationError);
      return null;
    }
    if (!paymentRoutingEval.ok) {
      setActionError(paymentRoutingEval.reason);
      return null;
    }
    if (!optionComparison.ok) {
      setActionError(optionComparison.reason);
      return null;
    }

    const effectiveKey =
      idempotencyKey || generateDraftIdempotencyKey();
    if (!idempotencyKey) {
      setIdempotencyKey(effectiveKey);
    }

    const payload: CreateQuoteRequest = {
      idempotencyKey: effectiveKey,
      occasion: OCCASION_BY_ROLE[role],
      roleContext: role,
      optionMode,
      exploring,
      eventDate: exploring && !eventDate ? '' : eventDate,
      endHour,
      province,
      pax,
      totalBudgetCents,
      distanceKm: effectiveDistanceKm,
      clientProvidesLodging,
      isOutdoor,
      couponCode: appliedCoupon?.code ?? null,
      preselectedConfirmed,
      preselectedSlug,
      institutionalVerificationRequested,
      institutionalEntityName: institutionalEntityName.trim() || undefined,
      institutionalTaxId: institutionalTaxId.trim() || undefined,
      b2g:
        role === 'b2g'
          ? {
              dir3Code: dir3Code.trim() || undefined,
              organoGestor: organoGestor.trim() || undefined,
              faceEnabled,
            }
          : undefined,
      items: quoteLineItems,
    };

    const res = await fetch('/api/quotes/lock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    const json = (await res.json()) as
      | CreateQuoteResponse
      | PresupuestoApiError;

    if (!res.ok || !json.ok) {
      const apiErr = json as PresupuestoApiError;
      setConflictAlternatives(
        Array.isArray(apiErr.alternatives) ? apiErr.alternatives : []
      );
      setActionError(`${apiErr.error} (${apiErr.errorCode})`);
      return null;
    }

    setConflictAlternatives([]);
    setQuoteToken(json.quoteToken);
    setQuoteStatus(json.status);
    setReservationExpiresAt(json.reservationWindow.expiresAtIso);
    setShareUrl(json.shareUrl);
    try {
      window.localStorage.setItem('ear_has_quote_session', '1');
    } catch {
      // ignore storage errors
    }
    updateConfiguratorDraft({
      quoteToken: json.quoteToken,
      idempotencyKey: json.idempotencyKey,
    });
    return json;
  };

  const handleSaveQuote = async () => {
    setActionLoading(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const saved = await persistQuoteOnServer();
      if (saved) {
        setActionMessage(
          exploring
            ? `Borrador guardado sin bloqueo de fecha (${saved.quoteToken}).`
            : saved.paymentRouting.channel === 'institutional_n8n_2step'
            ? `Expediente enviado a verificación institucional en 2 pasos (${saved.quoteToken}).`
            : `Presupuesto guardado con ventana operativa de 2 horas (${saved.quoteToken}).`
        );
      }
    } catch {
      setActionError('Error de red al guardar el presupuesto.');
    } finally {
      setActionLoading(false);
    }
  };

  // High-temp Stripe Checkout routing
  const handleStripeCheckout = async () => {
    if (exploring) {
      setActionError(
        'Desactiva "Solo estoy explorando" e indica la fecha real del evento para bloquear en pasarela.'
      );
      return;
    }
    setActionLoading(true);
    setActionError(null);
    setActionMessage(null);

    try {
      const saved = await persistQuoteOnServer();
      if (!saved) return;

      if (hasEdwinAgudelo) {
        const adjustedEdwinBaseCents = Math.max(
          SOLISTA_FLOOR_CENTS,
          saved.pricing.depositCents * 2 -
            saved.pricing.travelCents -
            saved.pricing.lodgingCents
        );
        const res = await fetch('/api/reservar/artist-deposit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            artistId: 'edwin-agudelo',
            artistName: 'Edwin Agudelo',
            fecha: eventDate,
            municipio: province,
            totalEstimado: adjustedEdwinBaseCents / 100,
            tarifaBaseEur: adjustedEdwinBaseCents / 100,
            suplementoKmEur: saved.pricing.travelCents / 100,
            suplementoHotelEur: saved.pricing.lodgingCents / 100,
            distanciaKm: effectiveDistanceKm,
            occasionSlug: OCCASION_BY_ROLE[role],
          }),
          signal: AbortSignal.timeout(8000),
        });
        const depositJson = (await res.json()) as {
          ok?: boolean;
          url?: string;
          orderId?: string;
          priceLockHash?: string;
          error?: string;
        };
        if (!res.ok || !depositJson.url || !depositJson.orderId || !depositJson.priceLockHash) {
          setActionError(
            depositJson.error ?? 'No se pudo iniciar la reserva de señal del 50 %.'
          );
          return;
        }

        const linkRes = await fetch('/api/quotes/lock', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'LINK_CHECKOUT_INTENT',
            quoteToken: saved.quoteToken,
            linkedOrderId: depositJson.orderId,
            linkedPriceLockHash: depositJson.priceLockHash,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!linkRes.ok) {
          const linkErr = (await linkRes.json().catch(() => ({}))) as {
            error?: string;
          };
          setActionError(
            linkErr.error ?? 'No se pudo vincular el intento de pago al presupuesto.'
          );
          return;
        }

        window.location.href = depositJson.url;
        return;
      }

      // Terceros: fianza fija de 100 €
      const primaryName =
        quoteLineItems[0]?.providerName || 'Reserva Productora EAR';
      const verticalMap: Record<DynamicRoleContext, string> = {
        boda: 'bodas',
        empresa: 'empresas',
        b2g: 'gobiernos',
        particular: 'familia',
        gran_produccion: 'arsenal',
      };

      const res = await fetch('/api/payments/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: 100,
          concept: `Señal de reserva de fecha (${saved.quoteToken})`,
          metadata: {
            orderId: saved.quoteToken,
            intentSlug: saved.quoteToken,
            quoteToken: saved.quoteToken,
            vertical: verticalMap[role],
            providerName: primaryName,
            eventDate,
          },
        }),
        signal: AbortSignal.timeout(8000),
      });

      const sessionJson = (await res.json()) as {
        id?: string;
        url?: string;
        details?: string;
        error?: string;
      };
      if (!res.ok || !sessionJson.url) {
        setActionError(
          sessionJson.details ??
            sessionJson.error ??
            'No se pudo abrir la pasarela de pago.'
        );
        return;
      }

      if (sessionJson.id) {
        const linkRes = await fetch('/api/quotes/lock', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'LINK_CHECKOUT_INTENT',
            quoteToken: saved.quoteToken,
            linkedOrderId: sessionJson.id,
            linkedPriceLockHash: saved.quoteToken,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!linkRes.ok) {
          const linkErr = (await linkRes.json().catch(() => ({}))) as {
            error?: string;
          };
          setActionError(
            linkErr.error ?? 'No se pudo vincular el intento de pago al presupuesto.'
          );
          return;
        }
      }

      window.location.href = sessionJson.url;
    } catch {
      setActionError('Error de conexión con la pasarela de pago.');
    } finally {
      setActionLoading(false);
    }
  };

  // Transfer / Bizum request (> 1.500 € B2B / B2G)
  const handleRequestTransferBizum = async () => {
    setActionLoading(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const activeToken =
        quoteToken ?? (await persistQuoteOnServer())?.quoteToken ?? null;
      if (!activeToken) return;

      const res = await fetch('/api/quotes/lock', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REQUEST_TRANSFER_BIZUM',
          quoteToken: activeToken,
          method: transferMethod,
          taxId: transferTaxId.trim() || undefined,
        }),
        signal: AbortSignal.timeout(8000),
      });

      const json = (await res.json()) as
        | QuoteActionResponse
        | PresupuestoApiError;
      if (!res.ok || !json.ok) {
        setActionError(
          'error' in json
            ? `${json.error} (${json.errorCode})`
            : 'No se pudo registrar la solicitud de transferencia/Bizum.'
        );
        return;
      }

      setQuoteStatus(json.status);
      setActionMessage(json.message);
    } catch {
      setActionError('Error de red solicitando pago por transferencia o Bizum.');
    } finally {
      setActionLoading(false);
    }
  };

  // Producer Call Request (strictly gated until paymentApproved)
  const handleRequestProducerCall = async () => {
    if (!paymentApproved || !callUnlocked || !quoteToken) {
      setActionError(
        'La llamada con productor se desbloquea únicamente tras completar y confirmar el pago de la señal.'
      );
      return;
    }
    setActionLoading(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const res = await fetch('/api/quotes/lock', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REQUEST_PRODUCER_CALL',
          quoteToken,
          preferredSlot: preferredCallSlot,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as
        | QuoteActionResponse
        | PresupuestoApiError;
      if (!res.ok || !json.ok) {
        setActionError(
          'error' in json
            ? `${json.error} (${json.errorCode})`
            : 'Pago requerido para solicitar llamada.'
        );
        return;
      }
      setActionMessage(json.message);
    } catch {
      setActionError('Error solicitando llamada de productor.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopyShareUrl = async () => {
    const pathUrl = shareUrl ?? (quoteToken ? `/presupuesto?quote=${encodeURIComponent(quoteToken)}` : null);
    if (!pathUrl) return;
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${pathUrl}` : pathUrl;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      setActionMessage(`Enlace compartible: ${fullUrl}`);
    }
  };

  const handleClearDraft = () => {
    clearConfiguratorDraft({ immediate: true });
    setDraftResumedNotice(null);
    setQuoteToken(null);
    setShareUrl(null);
    setIdempotencyKey(generateDraftIdempotencyKey());
  };

  const b2gExceeded = role === 'b2g' && !b2gEval.minorContractEligible;
  const maxExceeded = activePricing.totalCents > MAX_QUOTE_TOTAL_CENTS;
  const isB2bOrB2g =
    role === 'empresa' || role === 'b2g' || role === 'gran_produccion';
  const transferBizumEligible =
    isB2bOrB2g && activePricing.totalCents > TRANSFER_BIZUM_THRESHOLD_CENTS;

  const partidasSumCents = useMemo(
    () => partidas.reduce((acc, p) => acc + p.amountCents, 0),
    [partidas]
  );

  const globalEur = Math.round(totalBudgetCents / 100);
  const globalSliderValue =
    globalEur > GLOBAL_SLIDER_MAX_EUR
      ? GLOBAL_SLIDER_MAX_EUR
      : globalEur < GLOBAL_SLIDER_MIN_EUR
      ? GLOBAL_SLIDER_MIN_EUR
      : globalEur;
  const globalSliderPct =
    ((globalSliderValue - GLOBAL_SLIDER_MIN_EUR) /
      (GLOBAL_SLIDER_MAX_EUR - GLOBAL_SLIDER_MIN_EUR)) *
    100;

  const isUnlockedForDossierAndCall =
    Boolean(quoteToken) && paymentApproved && pdfUnlocked && callUnlocked;
  const showBalanceNotice = Boolean(balanceWarning) && !b2gExceeded && !maxExceeded;
  const requiresPreselectionConfirmation =
    Boolean(preselectedSlug) && !preselectedConfirmed;

  return (
    <section
      id="configurador-partidas"
      aria-label="Pasos 03 a 05. Configurador detallado, validación logística y reserva"
      className="scroll-mt-28 overflow-hidden rounded-none border border-black/10 bg-[#FFFFFF] p-5 sm:p-8 text-[#050609] shadow-sm space-y-6"
    >
      {/* PASO 03 · 5 DATOS MAESTROS + OPCIONES AMPLIABLES */}
      <div className="border-b border-black/10 pb-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#E5412D]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              03 · Parámetros del Evento · 5 Entradas Mínimas Ampliables
            </p>
            <h2 className="mt-1.5 font-sans font-medium tracking-[-0.02em] text-2xl sm:text-3xl tracking-tight text-[#050609]">
              Configura cada detalle y valida disponibilidad real
            </h2>
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="1. Ocasión o formato de evento"
          >
            {(
              [
                ['particular', 'Artista / Serenata'],
                ['boda', 'Boda Completa'],
                ['empresa', 'Corporativo'],
                ['b2g', 'Ayuntamiento / B2G'],
                ['gran_produccion', 'Gran Producción / Festival'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleRoleChange(key)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  role === key
                    ? 'border-[#E5412D] bg-[#E5412D] text-[#FFFFFF] shadow-sm'
                    : 'border-black/10 bg-[#F9F9F9] text-[#52565E] hover:border-black/10 hover:text-[#050609]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Aviso de borrador o presupuesto reanudado */}
        {draftResumedNotice ? (
          <div className="min-h-[40px] flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#E5412D]/35 bg-[#F9F9F9] px-4 py-2 text-xs text-[#E5412D]">
            <span>{draftResumedNotice}</span>
            <button
              type="button"
              onClick={handleClearDraft}
              className="font-mono text-[11px] underline hover:text-[#050609] cursor-pointer"
            >
              Empezar configuración limpia
            </button>
          </div>
        ) : null}

        {/* PANEL DE 5 ENTRADAS + AMPLIACIÓN */}
        <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-4 sm:p-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label
                htmlFor="presupuesto-event-date"
                className="flex items-center gap-1.5 text-xs font-medium text-[#52565E]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#E5412D]" />
                2. Fecha del evento
              </label>
              <input
                id="presupuesto-event-date"
                type="date"
                disabled={exploring}
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2.5 text-xs text-[#050609] tabular-nums [color-scheme:light] focus:border-[#E5412D] focus:outline-none disabled:opacity-40"
              />
              <label className="inline-flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-[#52565E] hover:text-[#050609]">
                <input
                  type="checkbox"
                  checked={exploring}
                  onChange={(e) => setExploring(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#E5412D]"
                />
                Solo estoy explorando (sin bloquear fecha)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-[#E5412D] hover:text-[#050609]">
                <input
                  type="checkbox"
                  checked={fechaProvisional}
                  onChange={(e) => setFechaProvisional(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#E5412D]"
                />
                Fecha provisional (capturar sin bloqueo)
              </label>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="presupuesto-province"
                className="flex items-center gap-1.5 text-xs font-medium text-[#52565E]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#E5412D]" />
                3. Provincia (52 reales)
              </label>
              <select
                id="presupuesto-province"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2.5 text-xs text-[#050609] [color-scheme:light] focus:border-[#E5412D] focus:outline-none"
              >
                {provinceList.map((prov) => (
                  <option
                    key={prov.slug}
                    value={prov.name}
                    className="bg-[#FFFFFF] text-[#050609]"
                  >
                    {prov.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="presupuesto-pax"
                className="flex items-center gap-1.5 text-xs font-medium text-[#52565E]"
              >
                <Users className="h-3.5 w-3.5 text-[#E5412D]" />
                4. Invitados (Aforo)
              </label>
              <input
                id="presupuesto-pax"
                type="number"
                min={1}
                max={20000}
                value={pax}
                onChange={(e) => handlePaxChange(e.target.value)}
                className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2.5 text-xs font-semibold text-[#050609] tabular-nums [color-scheme:light] focus:border-[#E5412D] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="presupuesto-global-budget"
                className="flex items-center justify-between text-xs font-medium text-[#52565E]"
              >
                <span>5. Presupuesto Global (€)</span>
                <span className="font-mono text-[10px] text-[#E5412D] tabular-nums">
                  {formatEur(totalBudgetCents)}
                </span>
              </label>
              <div className="relative">
                <input
                  id="presupuesto-global-budget"
                  type="number"
                  min={350}
                  step={50}
                  value={globalEur}
                  onChange={(e) => handleGlobalBudgetChange(e.target.value)}
                  className="w-full rounded-[2px] border border-[#E5412D]/35 bg-[#FFFFFF] px-3 py-2.5 pr-8 text-xs font-semibold text-[#050609] tabular-nums [color-scheme:light] focus:border-[#E5412D] focus:outline-none"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#52565E]">
                  €
                </span>
              </div>
              <div className="flex items-center justify-between pt-0.5 text-[10px] font-mono text-[#52565E]">
                <span>{Math.round(globalEur / Math.max(1, pax))} € / persona</span>
                <button
                  type="button"
                  onClick={() =>
                    setTramoPresupuesto((prev) => (prev === 'total' ? 'por_persona' : 'total'))
                  }
                  className="text-[#E5412D] underline"
                >
                  Modo: {tramoPresupuesto === 'total' ? 'Total' : 'Por persona'}
                </button>
              </div>
            </div>
          </div>

          {/* Anexo 1: 19 ocasiones canónicas + radio Haversine real + detalles (>= 20 chars) */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 border-t border-black/10 pt-4">
            <div className="space-y-1.5">
              <label
                htmlFor="presupuesto-occasion-19"
                className="text-xs font-medium text-[#52565E] block"
              >
                Tipo de ocasión (19 categorías)
              </label>
              <select
                id="presupuesto-occasion-19"
                value={occasionLabel}
                onChange={(e) => setOccasionLabel(e.target.value)}
                className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs text-[#050609] [color-scheme:light] focus:border-[#E5412D] focus:outline-none"
              >
                {CANONICAL_19_OCCASIONS.map((occ) => (
                  <option key={occ} value={occ} className="bg-[#FFFFFF] text-[#050609]">
                    {occ}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="presupuesto-radius-km"
                className="text-xs font-medium text-[#52565E] block"
              >
                Radio máximo de búsqueda ({searchRadiusKm} km reales)
              </label>
              <select
                id="presupuesto-radius-km"
                value={searchRadiusKm}
                onChange={(e) => setSearchRadiusKm(Number(e.target.value))}
                className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs text-[#050609] [color-scheme:light] focus:border-[#E5412D] focus:outline-none"
              >
                {SEARCH_RADIUS_KM_OPTIONS.map((km) => (
                  <option key={km} value={km} className="bg-[#FFFFFF] text-[#050609]">
                    Hasta {km} km desde {province}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="presupuesto-details-notes"
                className="text-xs font-medium text-[#52565E] flex justify-between"
              >
                <span>Detalles del evento</span>
                <span className="font-mono text-[10px] text-[#E5412D]">
                  {eventDetailsNotes.trim().length}/20 mín. llave en mano
                </span>
              </label>
              <input
                id="presupuesto-details-notes"
                type="text"
                value={eventDetailsNotes}
                onChange={(e) => setEventDetailsNotes(e.target.value)}
                placeholder="Horario aproximado, estilo musical o requisitos de espacio..."
                className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs text-[#050609] placeholder:text-[#52565E] focus:border-[#E5412D] focus:outline-none"
              />
            </div>
          </div>

          {/* Entradas ampliables: hora fin, distancia estimada, exterior, alojamiento */}
          <div className="rounded-[2px] border border-black/10 bg-[#FFFFFF] px-4 py-3 space-y-3">
            <button
              type="button"
              onClick={() => setShowExpandedDetails((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-medium text-[#050609]"
            >
              <span>
                Ampliar detalles logísticos y acústicos (horario de cierre, distancia, alojamiento)
              </span>
              {showExpandedDetails ? (
                <ChevronUp className="h-4 w-4 text-[#E5412D]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#E5412D]" />
              )}
            </button>

            {showExpandedDetails ? (
              <div className="grid gap-4 sm:grid-cols-3 pt-3 border-t border-black/10 text-xs">
                <div className="space-y-1">
                  <label
                    htmlFor="presupuesto-end-hour"
                    className="block text-[#52565E]"
                  >
                    Hora estimada de finalización
                  </label>
                  <select
                    id="presupuesto-end-hour"
                    value={endHour}
                    onChange={(e) => setEndHour(Number(e.target.value))}
                    className="w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 py-2 text-xs text-[#050609]"
                  >
                    <option value={19}>19:00</option>
                    <option value={21}>21:00</option>
                    <option value={22}>22:00</option>
                    <option value={0}>00:00 (Medianoche)</option>
                    <option value={1}>01:00 AM (Madrugada)</option>
                    <option value={3}>03:00 AM (Fin tardío)</option>
                    <option value={5}>05:00 AM (Cierre madrugada)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="presupuesto-distance-km"
                    className="block text-[#52565E]"
                  >
                    Distancia estimada desde base (km)
                  </label>
                  <input
                    id="presupuesto-distance-km"
                    type="number"
                    min={0}
                    max={2500}
                    value={distanceKm}
                    onChange={(e) =>
                      setDistanceKm(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 py-2 text-xs text-[#050609] tabular-nums"
                  />
                </div>

                <div className="flex flex-col justify-center gap-2 pt-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#050609]">
                    <input
                      type="checkbox"
                      checked={isOutdoor}
                      onChange={(e) => setIsOutdoor(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[#E5412D]"
                    />
                    Espacio al aire libre / jardín
                  </label>
                </div>
              </div>
            ) : null}

            {/* Desplazamiento y Dietas / alojamiento equipo */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/10 text-xs">
              <span className="text-[#52565E]">
                {optionComparison.ok
                  ? optionComparison.travelAndLodging.travelLabel
                  : 'Desplazamiento según distancia real desde la base del proveedor'}
                {activePricing.travelCents > 0
                  ? ` (+${formatEur(activePricing.travelCents)})`
                  : ' (incluido en tramo base)'}
              </span>

              {optionComparison.ok &&
              optionComparison.travelAndLodging.lodgingRequired ? (
                <div className="min-h-[40px] flex flex-wrap items-center gap-3 rounded-[2px] border border-[#E5412D]/35 bg-[#F9F9F9] px-3 py-1.5">
                  <span className="font-semibold text-[#E5412D]">
                    {optionComparison.travelAndLodging.lodgingLabel}:{' '}
                    {clientProvidesLodging
                      ? 'Exento (alojamiento aportado)'
                      : `+${formatEur(activePricing.lodgingCents)}`}
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#050609]">
                    <input
                      type="checkbox"
                      checked={clientProvidesLodging}
                      onChange={(e) =>
                        setClientProvidesLodging(e.target.checked)
                      }
                      className="h-3.5 w-3.5 rounded accent-[#E5412D]"
                    />
                    {optionComparison.travelAndLodging.lodgingClientOptionLabel}
                  </label>
                </div>
              ) : null}
            </div>
          </div>

          {/* Orientación acústica opcional (sin jerga interna) */}
          <div className="rounded-[2px] border border-black/10 bg-[#FFFFFF] px-4 py-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#050609]">
                <Volume2 className="h-4 w-4 text-[#E5412D]" />
                <span>{acousticGuidance.headline}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAcousticGuide((prev) => !prev)}
                className="text-[11px] font-mono text-[#E5412D] hover:underline cursor-pointer"
              >
                {showAcousticGuide
                  ? 'Ocultar orientación sonora'
                  : 'Ver orientación sonora recomendada'}
              </button>
            </div>
            {showAcousticGuide ? (
              <p className="text-xs leading-relaxed text-[#52565E]">
                {acousticGuidance.description}
              </p>
            ) : null}
          </div>

          {/* SLIDER MAESTRO DE PRESUPUESTO GLOBAL */}
          <div className="rounded-[2px] border border-black/10 bg-[#FFFFFF] px-4 py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#050609]">
                Ajuste continuo del presupuesto global
              </span>
              <span className="font-mono text-[11px] text-[#52565E] tabular-nums">
                Suma exacta de partidas:{' '}
                <strong className="text-[#E5412D]">
                  {formatEur(partidasSumCents)}
                </strong>
              </span>
            </div>
            <div className="relative flex h-6 items-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-[#F9F9F9]"
              >
                <div
                  className="h-full rounded-full bg-[#E5412D]"
                  style={{ width: `${clampSliderPct(globalSliderPct)}%` }}
                />
              </div>
              <input
                type="range"
                aria-label="Deslizador maestro de presupuesto global en euros"
                min={GLOBAL_SLIDER_MIN_EUR}
                max={GLOBAL_SLIDER_MAX_EUR}
                step={50}
                value={globalSliderValue}
                onChange={(e) => handleGlobalBudgetChange(e.target.value)}
                className="ear-oled-slider relative z-10 w-full bg-transparent text-[#050609]"
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] text-[#52565E] tabular-nums">
              <span>350 €</span>
              <span>37.500 €</span>
              <span>75.000 €</span>
              <span>150.000 € (entrada manual hasta 1.000.000 €)</span>
            </div>
          </div>
        </div>

        {/* CHIPS OPCIONALES DE EXTRAS */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              ['allergens', 'Celíacos / Alérgenos'],
              ['accommodation', 'Gestión de invitados con hotel'],
              ['verifiedOnly2025', 'Solo tarifas actualizadas'],
            ] as const
          ).map(([key, label]) => {
            const active = extras[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  setExtras((prev) => ({ ...prev, [key]: !prev[key] }))
                }
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-[#E5412D]/35 bg-[#F9F9F9] text-[#E5412D]'
                    : 'border-black/10 bg-[#F9F9F9] text-[#52565E] hover:border-black/10 hover:text-[#050609]'
                }`}
              >
                {label}
              </button>
            );
          })}

          {smartBundle.requiredDependencies.length > 0 ? (
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[#E5412D]/35 bg-[#F9F9F9] px-3 py-1 font-mono text-[11px] text-[#E5412D]">
              <Sparkles className="h-3 w-3" />
              Dependencias activadas: {smartBundle.requiredDependencies.join(', ')}
            </span>
          ) : null}
        </div>
      </div>

      {/* ALERTAS DE VALIDACIÓN CON RESERVA GEOMÉTRICA FIJA */}
      <div className="space-y-2">
        {dateValidationError ? (
          <div className="min-h-[48px] flex items-center gap-2.5 rounded-none border border-red-700/30 bg-red-50 px-4 py-3 text-xs text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-800" />
            <span>{dateValidationError} (INVALID_EVENT_DATE)</span>
          </div>
        ) : null}

        {b2gExceeded ? (
          <div className="min-h-[52px] flex items-center gap-2.5 rounded-none border border-[#E5412D]/35 bg-amber-950/30 px-4 py-3 text-xs text-[#E5412D]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#E5412D]" />
            <span>{b2gEval.notice}</span>
          </div>
        ) : null}

        {maxExceeded ? (
          <div className="min-h-[56px] rounded-none border border-red-700/30 bg-red-50 p-4 text-xs text-red-800 space-y-3">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-800" />
              <span>
                El presupuesto supera el límite operativo estándar de 1.000.000,00 € (OUT_OF_BOUNDS_QUOTE).
              </span>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#050609]">
              <input
                type="checkbox"
                checked={institutionalVerificationRequested}
                onChange={(e) =>
                  setInstitutionalVerificationRequested(e.target.checked)
                }
                className="h-3.5 w-3.5 rounded accent-[#E5412D]"
              />
              Solicitar verificación institucional / festival en 2 pasos (solvencia)
            </label>
            {institutionalVerificationRequested ? (
              <div className="grid gap-3 sm:grid-cols-2 pt-1">
                <input
                  type="text"
                  value={institutionalEntityName}
                  onChange={(e) => setInstitutionalEntityName(e.target.value)}
                  placeholder="Entidad o Festival solicitante"
                  className="rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs text-[#050609]"
                />
                <input
                  type="text"
                  value={institutionalTaxId}
                  onChange={(e) => setInstitutionalTaxId(e.target.value)}
                  placeholder="CIF / NIF de la entidad"
                  className="rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs text-[#050609]"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {showBalanceNotice ? (
          <div className="min-h-[72px] flex items-center gap-2.5 rounded-none border border-[#E5412D]/35 bg-amber-950/30 px-4 py-3 text-xs text-[#E5412D]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#E5412D]" />
            <span>{balanceWarning}</span>
          </div>
        ) : null}
      </div>

      {/* CAMPOS B2G AYUNTAMIENTOS (ÓRGANO GESTOR / DIR3 / FACe) */}
      {role === 'b2g' ? (
        <div className="grid gap-4 rounded-none border border-[#E5412D]/35 bg-[#F9F9F9] p-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label
              htmlFor="b2g-organo-gestor"
              className="block font-mono text-[11px] uppercase tracking-wider text-[#E5412D]"
            >
              Órgano Gestor
            </label>
            <input
              id="b2g-organo-gestor"
              type="text"
              value={organoGestor}
              onChange={(e) => setOrganoGestor(e.target.value)}
              placeholder="Ej. Concejalía de Cultura"
              className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs text-[#050609] focus:border-[#E5412D] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="b2g-dir3-code"
              className="block font-mono text-[11px] uppercase tracking-wider text-[#E5412D]"
            >
              Código DIR3
            </label>
            <input
              id="b2g-dir3-code"
              type="text"
              value={dir3Code}
              onChange={(e) => setDir3Code(e.target.value)}
              placeholder="Ej. L01280796"
              className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs text-[#050609] focus:border-[#E5412D] focus:outline-none"
            />
          </div>
          <div className="flex flex-col justify-center gap-2 text-xs text-[#52565E]">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#050609]">
              <input
                type="checkbox"
                checked={faceEnabled}
                onChange={(e) => setFaceEnabled(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#E5412D]"
              />
              Tramitación electrónica FACe
            </label>
            <span className="inline-flex items-center gap-1.5 text-[11px]">
              <Building2 className="h-4 w-4 shrink-0 text-[#E5412D]" />
              {b2gEval.minorContractEligible
                ? 'Contrato menor normativa de contratación pública (<= 14.250,00 € + IVA)'
                : 'Licitación abierta / Procedimiento ordinario'}
            </span>
          </div>
        </div>
      ) : null}

      {/* PARTIDAS CON SLIDER BIDIRECCIONAL, CANDADO Y CANDIDATOS */}
      <div className="grid gap-4 md:grid-cols-2">
        {partidas.map((p) => {
          const match = matchByPartidaId.get(p.id);
          const cuotaEur = Math.round(p.amountCents / 100);
          const maxPartidaEur = globalEur > 100 ? globalEur : 100;
          const sharePct =
            totalBudgetCents > 0
              ? clampSliderPct((p.amountCents / totalBudgetCents) * 100)
              : 0;
          const isExpanded = !collapsedCandidates[p.id];
          const isSelected =
            Boolean(match?.candidate) &&
            selectedProviders[p.id]?.providerSlug === match?.candidate?.slug;

          const filterHref = `/proveedores?categoria=${encodeURIComponent(
            p.category
          )}&provincia=${encodeURIComponent(
            province
          )}&presupuestoMax=${cuotaEur}&fecha=${encodeURIComponent(
            exploring ? '' : eventDate
          )}&pax=${pax}`;

          return (
            <article
              key={p.id}
              className={`rounded-none border p-4 sm:p-5 space-y-4 transition-colors ${
                p.locked
                  ? 'border-[#E5412D]/35 bg-[#0C0B08]'
                  : 'border-black/10 bg-[#F9F9F9] hover:border-black/10'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm sm:text-base font-semibold text-[#050609]">
                      {p.label}
                    </h3>
                    <span className="rounded-full border border-black/10 bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] text-[#52565E] tabular-nums">
                      {Math.round(sharePct)}%
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#52565E]">
                    {p.category}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleLock(p.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors cursor-pointer ${
                    p.locked
                      ? 'border-[#E5412D] bg-[#F9F9F9] text-[#E5412D]'
                      : 'border-black/10 bg-[#FFFFFF] text-[#52565E] hover:border-black/10 hover:text-[#050609]'
                  }`}
                >
                  {p.locked ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Unlock className="h-3 w-3" />
                  )}
                  {p.locked ? 'Bloqueada' : 'Flexible'}
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="relative flex h-6 flex-1 items-center">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-[#F9F9F9]"
                    >
                      <div
                        className={`h-full rounded-full ${
                          p.locked ? 'bg-[#F9F9F9]' : 'bg-[#E5412D]'
                        }`}
                        style={{ width: `${clampSliderPct(sharePct)}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      aria-label={`Deslizador de presupuesto para ${p.label}`}
                      min={0}
                      max={maxPartidaEur}
                      step={10}
                      disabled={p.locked}
                      value={cuotaEur > maxPartidaEur ? maxPartidaEur : cuotaEur}
                      onChange={(e) =>
                        handlePartidaSliderChange(p.id, e.target.value)
                      }
                      className="ear-oled-slider relative z-10 w-full bg-transparent text-[#050609]"
                    />
                  </div>
                  <div className="relative w-28 shrink-0">
                    <input
                      type="number"
                      aria-label={`Importe en euros para ${p.label}`}
                      min={0}
                      step={10}
                      value={cuotaEur}
                      onChange={(e) =>
                        handlePartidaAmountChange(p.id, e.target.value)
                      }
                      className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] px-2.5 py-1.5 pr-6 text-right text-xs font-semibold text-[#050609] tabular-nums [color-scheme:light] focus:border-[#E5412D] focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[#52565E]">
                      €
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#52565E] tabular-nums">
                  <span>
                    {p.locked
                      ? 'Cuota fijada manualmente'
                      : 'Desliza para ajustar partida'}
                  </span>
                  <span className="font-medium text-[#050609]">
                    {formatEur(p.amountCents)}
                  </span>
                </div>
              </div>

              {match && match.candidate ? (
                <div className="rounded-[2px] border border-black/10 bg-[#FFFFFF] overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedCandidates((prev) => ({
                        ...prev,
                        [p.id]: !prev[p.id],
                      }))
                    }
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs hover:bg-[#F9F9F9]] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 font-medium text-[#050609]">
                      <Star className="h-3.5 w-3.5 text-[#E5412D]" />
                      Candidato sugerido: {match.candidate.name}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#52565E]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#52565E]" />
                    )}
                  </button>

                  {isExpanded ? (
                    <div className="border-t border-black/10 px-3.5 py-3 text-xs space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[#52565E] tabular-nums">
                        <span>
                          {match.candidate.province} · a {match.distanceKm} km · Nota{' '}
                          <strong className="text-[#E5412D]">
                            {match.bayesianScore.toFixed(2)}
                          </strong>
                        </span>
                        <span className="font-semibold text-[#050609]">
                          {formatEur(p.amountCents)}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#52565E] tabular-nums">
                        {match.candidate.slug === 'edwin-agudelo'
                          ? 'Reserva directa Edwin Agudelo: 50 % señal de contratación.'
                          : 'Señal de bloqueo 100,00 € deducible + resto según ficha.'}
                      </p>

                      {match.neighborNotice ? (
                        <p className="text-[11px] text-[#E5412D]">
                          {match.neighborNotice}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const cand = match.candidate;
                            if (!cand) return;
                            selectProviderInDraft({
                              id: cand.slug,
                              slug: cand.slug,
                              name: cand.name,
                              category: cand.category,
                              province: cand.province,
                              estimatedPriceCents: p.amountCents,
                              requiredDepositCents: cand.requiredDepositCents,
                              distanceKm: match.distanceKm,
                              isEdwinAgudelo: cand.slug === 'edwin-agudelo',
                            });
                            setSelectedProviders((prev) => ({
                              ...prev,
                              [p.id]: {
                                providerSlug: cand.slug,
                                providerName: cand.name,
                                category: cand.category,
                                province: cand.province,
                                totalServiceCents: p.amountCents,
                                providerRequiredDepositCents:
                                  cand.requiredDepositCents,
                                distanceKm: match.distanceKm,
                                isEdwinAgudelo: cand.slug === 'edwin-agudelo',
                              },
                            }));
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-emerald-700/30 bg-emerald-50 text-emerald-800'
                              : 'border-[#E5412D]/35 bg-[#F9F9F9] text-[#E5412D] hover:bg-[#E5412D] hover:text-[#FFFFFF]'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Seleccionado
                            </>
                          ) : (
                            'Seleccionar para esta partida'
                          )}
                        </button>

                        <Link
                          href={filterHref}
                          className="inline-flex items-center gap-1 text-[11px] text-[#52565E] hover:text-[#E5412D] transition-colors"
                        >
                          Ver todos en /proveedores
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="pt-1">
                  <Link
                    href={filterHref}
                    className="inline-flex items-center gap-1 text-[11px] text-[#E5412D] hover:underline"
                  >
                    Ver todos en /proveedores
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* BÚSQUEDA EN VIVO DE PROVEEDORES (/api/proveedores/match) */}
      <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E5412D]">
              Disponibilidad en {province} y radio próximo
            </p>
            <h3 className="font-sans font-medium tracking-[-0.02em] text-lg text-[#050609]">
              Proveedores verificados compatibles con tu evento
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void handleSearchLiveProviders()}
            disabled={liveMatchLoading}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 py-1.5 text-xs text-[#050609] hover:bg-[#F9F9F9] cursor-pointer"
          >
            {liveMatchLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-[#E5412D]" />
            )}
            Actualizar disponibilidad
          </button>
        </div>

        {centralitaFallback.active && centralitaFallback.notice ? (
          <div className="min-h-[48px] flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#E5412D]/35 bg-[#F9F9F9] p-3.5 text-xs text-[#E5412D]">
            <span>{centralitaFallback.notice}</span>
            <a
              href="tel:+34693693048"
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-3 py-1.5 font-semibold text-[#FFFFFF]"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Centralita {CENTRALITA_EAR_OS}
            </a>
          </div>
        ) : null}

        {liveMatchError ? (
          <div className="min-h-[40px] rounded-[2px] border border-[#E5412D]/35 bg-amber-950/20 px-3 py-2 text-xs text-[#E5412D]">
            {liveMatchError}
          </div>
        ) : null}

        {liveMatches.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {liveMatches.map((prov) => (
              <div
                key={prov.id}
                className="rounded-[2px] border border-black/10 bg-[#FFFFFF] p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] uppercase text-[#E5412D]">
                      {prov.category} · {prov.province}
                    </span>
                    <p className="font-semibold text-[#050609] truncate">
                      {prov.name}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-[#050609] shrink-0 tabular-nums">
                    {formatEur(prov.estimatedPriceCents)}
                  </span>
                </div>
                <p className="text-[11px] text-[#52565E]">
                  {prov.isNeighborFallback && prov.neighborNotice
                    ? prov.neighborNotice
                    : `Cobertura local en ${prov.province} (${prov.distanceKm} km)`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    selectProviderInDraft({
                      id: prov.id,
                      slug: prov.slug,
                      name: prov.name,
                      category: prov.category,
                      province: prov.province,
                      estimatedPriceCents: prov.estimatedPriceCents,
                      requiredDepositCents: prov.retentionHoldCents,
                      distanceKm: prov.distanceKm,
                      isEdwinAgudelo: prov.isEdwinAgudelo,
                    });
                    setActionMessage(
                      `${prov.name} añadido a tu selección (${prov.province}).`
                    );
                  }}
                  className="w-full rounded-[2px] border border-[#E5412D]/35 bg-[#F9F9F9] py-1.5 text-[11px] font-semibold text-[#E5412D] hover:bg-[#E5412D] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                >
                  Incluir en presupuesto
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* PASO 04 · CUPÓN, COMPARATIVA OPCIÓN A / B Y GUARDADO CON VENTANA 2H */}
      <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-5 space-y-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-black/10 pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E5412D]">
              04 · Resumen económico, cupón y ventana de reserva
            </p>
            <h3 className="mt-1 font-sans font-medium tracking-[-0.02em] text-xl text-[#050609]">
              {optionMode === 'pack_llave_en_mano'
                ? 'Opción A · Pack recomendado llave en mano'
                : 'Opción B · Selección a medida partida por partida'}
            </h3>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setOptionMode('pack_llave_en_mano')}
              className={`rounded-[2px] border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                optionMode === 'pack_llave_en_mano'
                  ? 'border-[#E5412D] bg-[#E5412D] text-[#FFFFFF]'
                  : 'border-black/10 bg-[#FFFFFF] text-[#52565E]'
              }`}
            >
              Opción A · Pack llave en mano
            </button>
            <button
              type="button"
              onClick={() => setOptionMode('seleccion_a_medida')}
              className={`rounded-[2px] border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                optionMode === 'seleccion_a_medida'
                  ? 'border-[#E5412D] bg-[#E5412D] text-[#FFFFFF]'
                  : 'border-black/10 bg-[#FFFFFF] text-[#52565E]'
              }`}
            >
              Opción B · A medida
            </button>
          </div>
        </div>

        {/* Cupón promocional / afiliado */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
            <div className="relative flex-1">
              <Tag className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#E5412D]" />
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Código promocional o de colaborador (opcional)"
                aria-label="Código promocional o cupón"
                className="w-full rounded-[2px] border border-black/10 bg-[#FFFFFF] pl-9 pr-3 py-2.5 text-xs text-[#050609] focus:border-[#E5412D] focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={couponLoading}
              onClick={() => void handleApplyCoupon()}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[2px] border border-[#E5412D]/35 bg-[#F9F9F9] px-4 py-2 text-xs font-semibold text-[#E5412D] hover:bg-[#E5412D] hover:text-[#FFFFFF] transition-colors cursor-pointer"
            >
              {couponLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                'Validar cupón'
              )}
            </button>
            {appliedCoupon ? (
              <button
                type="button"
                onClick={() => {
                  setAppliedCoupon(null);
                  setCouponInput('');
                  setCouponError(null);
                }}
                className="text-xs text-[#52565E] underline hover:text-[#050609] cursor-pointer"
              >
                Quitar cupón
              </button>
            ) : null}
          </div>

          <div className="min-h-[36px]">
            {couponError ? (
              <p className="min-h-[36px] flex items-center text-xs text-red-800">
                {couponError}
              </p>
            ) : appliedCoupon ? (
              <p className="min-h-[36px] flex items-center text-xs text-emerald-800">
                Cupón {appliedCoupon.code} aplicado: -{formatEur(appliedCoupon.discountCents)}
                {appliedCoupon.afiliado ? ` (${appliedCoupon.afiliado})` : ''}
              </p>
            ) : null}
          </div>
        </div>

        {/* Desglose financiero exacto en céntimos */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 rounded-[2px] border border-black/10 bg-[#FFFFFF] p-4 text-xs tabular-nums">
          <div>
            <span className="block text-[#52565E]">Base imponible</span>
            <strong className="text-base text-[#050609]">
              {formatEur(activePricing.baseCents)}
            </strong>
          </div>
          <div>
            <span className="block text-[#52565E]">IVA (21 %)</span>
            <strong className="text-base text-[#050609]">
              {formatEur(activePricing.vatCents)}
            </strong>
          </div>
          <div>
            <span className="block text-[#52565E]">Total presupuesto</span>
            <strong className="text-base text-[#E5412D]">
              {formatEur(activePricing.totalCents)}
            </strong>
          </div>
          <div>
            <span className="block text-[#52565E]">
              {hasEdwinAgudelo
                ? 'Señal de reserva (50 % Edwin)'
                : 'Fianza deducible de reserva'}
            </span>
            <strong className="text-base text-emerald-800">
              {formatEur(activePricing.depositCents)}
            </strong>
          </div>
        </div>

        {activePricing.packSavingsCents > 0 ? (
          <p className="text-xs text-emerald-800">
            Ahorro estimado con Opción A (Pack llave en mano):{' '}
            <strong>{formatEur(activePricing.packSavingsCents)}</strong>
          </p>
        ) : null}
      </div>

      {/* PASO 05 · PERSISTENCIA, ENLACE COMPARTIBLE, PASARELA Y DESBLOQUEO DE PDF/LLAMADA */}
      <div className="rounded-none border border-[#E5412D]/35 bg-[#F9F9F9] p-5 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-xs text-[#52565E]">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E5412D]">
              05 · Confirmación, enlace compartible y documentación
            </p>
            <p className="inline-flex items-center gap-1.5 font-semibold text-[#050609]">
              <Clock className="h-4 w-4 text-[#E5412D]" />
              Ventana operativa de reserva de 2 horas
              {reservationExpiresAt
                ? ` · Vigente hasta ${new Date(
                    reservationExpiresAt
                  ).toLocaleTimeString('es-ES', {
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'Europe/Madrid',
                  })}`
                : ''}
            </p>
            <p className="text-[11px]">
              Estado actual: <strong className="text-[#050609]">{quoteStatus}</strong>
              {quoteToken ? ` · Referencia ${quoteToken}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {requiresPreselectionConfirmation ? (
              <span className="min-h-[36px] inline-flex items-center rounded-[2px] border border-[#E5412D]/35 bg-[#F9F9F9] px-3 py-1.5 text-[11px] font-medium text-[#E5412D]">
                Confirma o cambia tu preselección en el Paso 01 para guardar o reservar
              </span>
            ) : null}
            <button
              type="button"
              disabled={actionLoading || Boolean(dateValidationError) || requiresPreselectionConfirmation}
              onClick={() => void handleSaveQuote()}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-4 py-2 text-xs font-bold text-[#050609] hover:bg-[#F9F9F9] disabled:opacity-50 cursor-pointer"
            >
              {actionLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4 text-[#E5412D]" />
              )}
              {exploring
                ? 'Guardar borrador de exploración'
                : 'Guardar presupuesto (ventana 2h)'}
            </button>

            {quoteToken ? (
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[2px] border border-[#E5412D]/35 bg-[#F9F9F9] px-4 py-2 text-xs font-semibold text-[#E5412D] hover:bg-[#F9F9F9] cursor-pointer"
              >
                {copiedShareLink ? (
                  <Check className="h-4 w-4 text-emerald-800" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
                {copiedShareLink
                  ? 'Enlace copiado'
                  : 'Copiar enlace para novios/socios'}
              </button>
            ) : null}
          </div>
        </div>

        {/* Desglose Técnico B2B en 4 Partidas (> 1.500 € · DCPRO + EVEN + MICE) */}
        {isB2bOrB2g && activePricing.totalCents > 150000 ? (() => {
          const totalCents = activePricing.totalCents;
          const p1BaseCents = Math.round(totalCents * 0.45);
          const p2ExtrasCents = Math.round(totalCents * 0.25);
          const p3TechCents = Math.round(totalCents * 0.22);
          const p4TransportCents = totalCents - p1BaseCents - p2ExtrasCents - p3TechCents;
          return (
            <div className="rounded-[2px] border border-[#E5412D]/35 bg-[#0d0d0b] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#E5412D]">
                  Proforma Técnica B2B en 4 Partidas (&gt; 1.500 €)
                </span>
                <span className="font-mono text-[11px] text-[#52565E] tabular-nums">
                  Total desglosado: {formatEur(totalCents)}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                <div className="rounded-lg border border-black/10 bg-[#FFFFFF] p-2.5">
                  <p className="font-semibold text-[#050609]">1. Equipamiento base por tramo/aforo</p>
                  <p className="font-mono text-[#E5412D] tabular-nums mt-0.5">{formatEur(p1BaseCents)}</p>
                </div>
                <div className="rounded-lg border border-black/10 bg-[#FFFFFF] p-2.5">
                  <p className="font-semibold text-[#050609]">2. Extras modulares (microfonía/mesa, LED, Sparkular/CO2)</p>
                  <p className="font-mono text-[#E5412D] tabular-nums mt-0.5">{formatEur(p2ExtrasCents)}</p>
                </div>
                <div className="rounded-lg border border-black/10 bg-[#FFFFFF] p-2.5">
                  <p className="font-semibold text-[#050609]">3. Técnicos + montaje/desmontaje</p>
                  <p className="text-[11px] text-[#52565E]">
                    Incluye 2 h conferencia / 3 h evento (+ suplemento hora extra)
                  </p>
                  <p className="font-mono text-[#E5412D] tabular-nums mt-0.5">{formatEur(p3TechCents)}</p>
                </div>
                <div className="rounded-lg border border-black/10 bg-[#FFFFFF] p-2.5">
                  <p className="font-semibold text-[#050609]">4. Transporte por distancia real (Haversine)</p>
                  <p className="font-mono text-[#E5412D] tabular-nums mt-0.5">{formatEur(p4TransportCents)}</p>
                </div>
              </div>
            </div>
          );
        })() : null}

        {/* Botones de pago según temperatura y rol */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-black/10">
          {!exploring &&
          !b2gExceeded &&
          paymentRoutingEval.ok &&
          paymentRoutingEval.routing.stripeEndpoint ? (
            <button
              type="button"
              disabled={actionLoading || Boolean(dateValidationError) || requiresPreselectionConfirmation}
              onClick={() => void handleStripeCheckout()}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#c93523] disabled:opacity-50 cursor-pointer"
            >
              <CreditCard className="h-4 w-4" />
              {hasEdwinAgudelo
                ? `Reservar ahora con señal 50 % (${formatEur(
                    activePricing.depositCents
                  )})`
                : `Bloquear fecha en Stripe (${formatEur(
                    activePricing.depositCents
                  )} deducibles)`}
            </button>
          ) : null}

          {transferBizumEligible && !maxExceeded ? (
            <div className="flex flex-wrap items-center gap-2 rounded-[2px] border border-black/10 bg-[#FFFFFF] p-2">
              <select
                aria-label="Método B2B o B2G"
                value={transferMethod}
                onChange={(e) =>
                  setTransferMethod(
                    e.target.value as 'transferencia' | 'bizum'
                  )
                }
                className="rounded-lg border border-black/10 bg-[#F9F9F9] px-2.5 py-1.5 text-xs text-[#050609]"
              >
                <option value="transferencia">Transferencia bancaria</option>
                <option value="bizum">Bizum empresa</option>
              </select>
              <input
                type="text"
                value={transferTaxId}
                onChange={(e) => setTransferTaxId(e.target.value)}
                placeholder="CIF / NIF (opcional)"
                className="w-36 rounded-lg border border-black/10 bg-[#F9F9F9] px-2.5 py-1.5 text-xs text-[#050609]"
              />
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => void handleRequestTransferBizum()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-500/25 cursor-pointer"
              >
                <Landmark className="h-3.5 w-3.5" />
                Solicitar Transferencia / Bizum
              </button>
            </div>
          ) : null}
        </div>

        {/* Compuerta visual y funcional de PDF y Llamada de Productor */}
        <div className="rounded-[2px] border border-black/10 bg-[#FFFFFF] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#050609] flex items-center gap-2">
              {isUnlockedForDossierAndCall ? (
                <ShieldCheck className="h-4 w-4 text-emerald-800" />
              ) : (
                <Lock className="h-4 w-4 text-[#E5412D]" />
              )}
              {isUnlockedForDossierAndCall
                ? 'Pago confirmado: Dossier PDF y llamada de productor desbloqueados'
                : 'Dossier PDF oficial y llamada de productor bloqueados hasta confirmar pago'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isUnlockedForDossierAndCall && quoteToken ? (
              <a
                href={`/api/dossier/pdf?token=${encodeURIComponent(quoteToken)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] border border-emerald-700/30 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-500/25"
              >
                <FileText className="h-4 w-4" />
                Descargar Dossier PDF Productora EAR
              </a>
            ) : (
              <button
                type="button"
                aria-disabled="true"
                onClick={() =>
                  setActionError(
                    'Descarga de PDF bloqueada: confirma primero el pago de la señal.'
                  )
                }
                className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-4 py-2 text-xs font-semibold text-[#52565E] cursor-not-allowed"
              >
                <Lock className="h-3.5 w-3.5 text-[#E5412D]" />
                Descargar PDF (requiere pago)
              </button>
            )}

            {isUnlockedForDossierAndCall ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={preferredCallSlot}
                  onChange={(e) => setPreferredCallSlot(e.target.value)}
                  aria-label="Franja horaria preferida para la llamada"
                  className="rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 py-2 text-xs text-[#050609]"
                />
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handleRequestProducerCall()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#c93523] cursor-pointer"
                >
                  <PhoneCall className="h-4 w-4" />
                  Solicitar llamada de productor
                </button>
              </div>
            ) : (
              <button
                type="button"
                aria-disabled="true"
                onClick={() =>
                  setActionError(
                    'Solicitud de llamada bloqueada: confirma primero el pago de la señal.'
                  )
                }
                className="inline-flex min-h-[42px] items-center gap-2 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-4 py-2 text-xs font-semibold text-[#52565E] cursor-not-allowed"
              >
                <Lock className="h-3.5 w-3.5 text-[#E5412D]" />
                Solicitar llamada de productor (requiere pago)
              </button>
            )}
          </div>
        </div>

        {/* Mensajes de estado y alternativas ante conflicto 409 */}
        <div className="min-h-[44px] space-y-2">
          {actionMessage ? (
            <p className="min-h-[40px] flex items-center gap-2 rounded-[2px] border border-emerald-700/30 bg-emerald-950/30 px-4 py-2 text-xs text-emerald-800">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>{actionMessage}</span>
            </p>
          ) : null}

          {actionError ? (
            <div className="min-h-[44px] rounded-[2px] border border-red-700/30 bg-red-50 px-4 py-2.5 text-xs text-red-800 space-y-2">
              <p className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-800" />
                <span>{actionError}</span>
              </p>
              {conflictAlternatives.length > 0 ? (
                <p className="text-[11px] text-[#E5412D]">
                  Alternativas disponibles: {conflictAlternatives.join(' · ')}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Enlace directo de copia rápida si hay shareUrl */}
      {shareUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-4 py-2.5 text-xs text-[#52565E]">
          <span className="truncate font-mono">
            Enlace compartible: <strong className="text-[#050609]">{shareUrl}</strong>
          </span>
          <button
            type="button"
            onClick={() => void handleCopyShareUrl()}
            className="inline-flex items-center gap-1 text-[#E5412D] hover:underline cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Copiar
          </button>
        </div>
      ) : null}
    </section>
  );
}
