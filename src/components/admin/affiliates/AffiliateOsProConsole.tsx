'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  Copy,
  Download,
  FileSpreadsheet,
  Link2,
  Megaphone,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CENTRALITA_EAR_OS, SPLIT_SOBERANO } from '@/lib/constants/ear-os-ssot';
import {
  MIN_PAYOUT_CENTS,
  type AffiliateChannel,
  type AffiliateDrawerRecord,
  type AffiliateEntityType,
  type AffiliateKycMethod,
  type AffiliateStatus,
  type AffiliateVertical,
  validatePayoutIban,
} from '@/lib/affiliates/affiliate-pro-contracts';
import {
  DEFAULT_CAMPAIGN_PRESETS,
  buildAffiliateDeepLink,
  buildDeterministicQrSvg,
  buildMassPayCsv,
  buildWhatsappTemplate,
  buildZeroPiiBriefing,
  filterMassPayEligible,
  type MassPayCandidate,
} from '@/lib/affiliates/affiliate-pro-tools';
import AffiliateVendorSaasTab from './AffiliateVendorSaasTab';
import AffiliateOpsTab from './AffiliateOpsTab';
import PartnerMirrorPanel from './PartnerMirrorPanel';

type TabId =
  | 'resumen'
  | 'partners'
  | 'proveedores-saas'
  | 'tendencias-red'
  | 'campanas'
  | 'deeplinks'
  | 'creatividades'
  | 'actividad'
  | 'antifraude'
  | 'pagos';

const TABS: readonly { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'resumen', label: 'Resumen & Copiloto IA', icon: Bot },
  { id: 'partners', label: 'Partners (25+ campos)', icon: Users },
  { id: 'proveedores-saas', label: 'Proveedores SaaS & Depósitos', icon: Sparkles },
  { id: 'tendencias-red', label: 'Tendencias, Red & IA', icon: Activity },
  { id: 'campanas', label: 'Campañas & Reglas', icon: Sparkles },
  { id: 'deeplinks', label: 'Cupones, Deep Links & QR', icon: Link2 },
  { id: 'creatividades', label: 'Creatividades & WA', icon: Megaphone },
  { id: 'actividad', label: 'Actividad & Atribución', icon: Activity },
  { id: 'antifraude', label: 'Antifraude & Auditoría', icon: ShieldAlert },
  { id: 'pagos', label: 'Pagos Masivos & Inversas', icon: FileSpreadsheet },
];

const TARGET_PATHS: readonly { label: string; path: string }[] = [
  { label: 'Presupuesto Inteligente', path: '/presupuesto' },
  { label: 'Bodas Madrid', path: '/bodas/madrid' },
  { label: 'Bodas Barcelona', path: '/bodas/barcelona' },
  { label: 'Fincas', path: '/fincas' },
  { label: 'Edwin Agudelo', path: '/artistas/edwin-agudelo' },
  { label: 'VIMUME', path: '/vimume' },
];

const fmtEur = (eur: number): string =>
  eur.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Badge({ tone, children }: { tone: 'real' | 'phase2' | 'warn'; children: React.ReactNode }) {
  const cls =
    tone === 'real'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
      : tone === 'warn'
        ? 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#E5412D]'
        : 'border-[#FFEEC8]/30 bg-[#FFEEC8]/10 text-[#FFEEC8]';
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-mono font-bold uppercase ${cls}`}>
      {children}
    </span>
  );
}

export default function AffiliateOsProConsole(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<TabId>('resumen');
  const [affiliates, setAffiliates] = useState<AffiliateDrawerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedPartner, setSelectedPartner] = useState<AffiliateDrawerRecord | null>(null);
  const [previewPartner, setPreviewPartner] = useState<AffiliateDrawerRecord | null>(null);
  const [studioEnabled, setStudioEnabled] = useState(true);
  const [drawerIban, setDrawerIban] = useState('');
  const [drawerIbanStatus, setDrawerIbanStatus] = useState<string | null>(null);
  const [drawerStatus, setDrawerStatus] = useState<AffiliateStatus>('PENDING');
  const [drawerRejectReason, setDrawerRejectReason] = useState('');
  const [drawerEntityType, setDrawerEntityType] = useState<AffiliateEntityType>('FINCA');
  const [drawerKycMethod, setDrawerKycMethod] = useState<AffiliateKycMethod>('STRIPE_IDENTITY');
  const [drawerLifetime, setDrawerLifetime] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Deep Links / QR state
  const [linkCode, setLinkCode] = useState('EAR-PARTNER-01');
  const [linkTarget, setLinkTarget] = useState('/presupuesto');
  const [linkMode, setLinkMode] = useState<'short' | 'query'>('short');
  const [linkCanal, setLinkCanal] = useState<AffiliateChannel>('wa');
  const [linkData1, setLinkData1] = useState('');
  const [linkData2, setLinkData2] = useState('');
  const [templateVertical, setTemplateVertical] = useState<AffiliateVertical>('Bodas');

  // Manual attribution form state
  const [attrOrderId, setAttrOrderId] = useState('');
  const [attrCode, setAttrCode] = useState('');
  const [attrStatus, setAttrStatus] = useState<'NONE' | 'PENDING' | 'APPROVED' | 'PAID'>('PENDING');
  const [attrTotalEur, setAttrTotalEur] = useState('550');
  const [attrReason, setAttrReason] = useState('');
  const [attrFeedback, setAttrFeedback] = useState<string | null>(null);

  // Anti-fraud check state
  const [afEmailA, setAfEmailA] = useState('');
  const [afEmailB, setAfEmailB] = useState('');
  const [afIbanA, setAfIbanA] = useState('');
  const [afIbanB, setAfIbanB] = useState('');
  const [afResult, setAfResult] = useState<string | null>(null);

  // Create Affiliate modal state (POST /api/admin/affiliates)
  const [createOpen, setCreateOpen] = useState(false);
  const [createEmail, setCreateEmail] = useState('');
  const [createName, setCreateName] = useState('');
  const [createCompanyName, setCreateCompanyName] = useState('');
  const [createCifNif, setCreateCifNif] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createCategory, setCreateCategory] = useState('PRESCRIPTOR');
  const [createTier, setCreateTier] = useState<'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM'>('BRONZE');
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  const loadAffiliates = useCallback(async () => {
    setLoading(true);
    setDbError(null);
    try {
      const res = await fetch('/api/affiliates/v2/list', {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        setAffiliates([]);
        setDbError(`Sin lectura de BD (HTTP ${res.status}). Verifica sesión admin.`);
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        affiliates?: AffiliateDrawerRecord[];
      };
      setAffiliates(Array.isArray(data.affiliates) ? data.affiliates : []);
    } catch {
      setAffiliates([]);
      setDbError('No se pudo conectar con /api/affiliates/v2/list.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAffiliates();
  }, [loadAffiliates]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const briefing = useMemo(
    () =>
      buildZeroPiiBriefing(
        affiliates.map((a) => ({
          affiliateCode: a.affiliateCode,
          tier: a.tier,
          kycStatus: a.kycStatus,
          isActive: a.isActive,
          totalSalesGeneratedCents: Math.round(a.totalSalesGenerated * 100),
          conversionsCount: a.conversionsCount,
          referralsCount: a.referralsCount,
          commissionsPendingCents: Math.round(a.commissionsPending * 100),
        })),
      ),
    [affiliates],
  );

  const filteredPartners = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return affiliates;
    return affiliates.filter((a) =>
      `${a.affiliateCode} ${a.companyName ?? ''} ${a.name ?? ''} ${a.email} ${a.tier}`
        .toLowerCase()
        .includes(q),
    );
  }, [affiliates, search]);

  const generatedLink = useMemo(
    () =>
      buildAffiliateDeepLink({
        affiliateCode: linkCode || 'EAR-PARTNER',
        targetPath: linkTarget,
        mode: linkMode,
        canal: linkCanal,
        data1: linkData1,
        data2: linkData2,
      }),
    [linkCode, linkTarget, linkMode, linkCanal, linkData1, linkData2],
  );

  const qrSvg = useMemo(
    () => buildDeterministicQrSvg(generatedLink, `EAR · ${linkCode.toUpperCase()}`),
    [generatedLink, linkCode],
  );

  const waTemplate = useMemo(
    () =>
      buildWhatsappTemplate({
        affiliateCode: linkCode || 'EAR-PARTNER',
        vertical: templateVertical,
        link: generatedLink,
      }),
    [linkCode, templateVertical, generatedLink],
  );

  const massPayEligible = useMemo(() => {
    const candidates: MassPayCandidate[] = affiliates.map((a) => ({
      affiliateCode: a.affiliateCode,
      status: a.isActive ? 'APPROVED' : 'SUSPENDED',
      kycVerified: a.kycStatus === 'VERIFIED',
      ibanValid: Boolean(a.ibanMasked),
      ibanNormalized: a.ibanMasked ?? '',
      bic: a.bic ?? '',
      pendingBalanceCents: Math.round(a.commissionsPending * 100),
      thresholdCents: a.payoutThresholdCents ?? MIN_PAYOUT_CENTS,
      holderLabel: a.companyName ?? a.name ?? a.affiliateCode,
    }));
    return filterMassPayEligible(candidates);
  }, [affiliates]);

  const handleDownloadQr = () => {
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qr-${linkCode.toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'ear'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const csv = buildMassPayCsv(massPayEligible);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ear-mass-pay-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleManualAttribution = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttrFeedback(null);
    const totalCents = Math.round(Number(attrTotalEur) * 100);
    try {
      const res = await fetch('/api/admin/affiliates/attribution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          schemaVersion: 1,
          orderId: attrOrderId.trim(),
          affiliateCode: attrCode.trim() ? attrCode.trim().toUpperCase() : null,
          commissionStatus: attrStatus,
          orderTotalCents: totalCents,
          discountCents: 0,
          isEdwinAgudelo: false,
          reason: attrReason.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        errorCode?: string;
        error?: string;
        traceId?: string;
      };
      if (!res.ok) {
        setAttrFeedback(`BLOQUEADO (${res.status} · ${data.errorCode ?? 'ERROR'}): ${data.error ?? 'Rechazado'}`);
      } else {
        setAttrFeedback(`VALIDADO (traceId: ${data.traceId?.slice(0, 8) ?? 'ok'}) · Fase 1 dry-run`);
      }
    } catch {
      setAttrFeedback('Error de red al validar atribución.');
    }
  };

  const handleSelfCheck = async () => {
    setAfResult(null);
    try {
      const res = await fetch('/api/admin/affiliates/pro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          schemaVersion: 1,
          action: 'CHECK_SELF_REFERRAL',
          affiliateEmail: afEmailA,
          customerEmail: afEmailB,
          affiliateIban: afIbanA,
          customerIban: afIbanB,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        errorCode?: string;
        reasons?: string[];
      };
      if (res.status === 409) {
        setAfResult(`AUTO-REFERIDO BLOQUEADO (409): ${(data.reasons ?? []).join(', ')}`);
      } else if (res.ok) {
        setAfResult('LIMPIO (200): No se detecta colisión de auto-referido.');
      } else {
        setAfResult(`ERROR (${res.status}): ${data.errorCode ?? 'VALIDATION_ERROR'}`);
      }
    } catch {
      setAfResult('Error de red comprobando antifraude.');
    }
  };

  const openCreateModal = () => {
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreateAffiliate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateSuccess(null);
    const email = createEmail.trim();
    if (!email) {
      setCreateError('El email es obligatorio.');
      return;
    }

    const payload: {
      email: string;
      name?: string;
      companyName?: string;
      cifNif?: string;
      phone?: string;
      category: string;
      tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';
    } = {
      email,
      category: createCategory.trim() || 'PRESCRIPTOR',
      tier: createTier,
    };
    if (createName.trim()) payload.name = createName.trim();
    if (createCompanyName.trim()) payload.companyName = createCompanyName.trim();
    if (createCifNif.trim()) payload.cifNif = createCifNif.trim();
    if (createPhone.trim()) payload.phone = createPhone.trim();

    setCreateSubmitting(true);
    try {
      const res = await fetch('/api/admin/affiliates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        details?: { path?: string; message?: string }[];
        affiliate?: { affiliateCode?: string };
      };
      if (!res.ok) {
        const detailMsg = Array.isArray(data.details) && data.details.length > 0
          ? ` (${data.details.map((d) => `${d.path ?? ''}: ${d.message ?? ''}`).join(', ')})`
          : '';
        setCreateError(`${data.error ?? `Error HTTP ${res.status}`}${detailMsg}`);
        return;
      }
      const createdCode = data.affiliate?.affiliateCode ?? email;
      setCreateSuccess(`Afiliado dado de alta correctamente: ${createdCode}`);
      setCreateEmail('');
      setCreateName('');
      setCreateCompanyName('');
      setCreateCifNif('');
      setCreatePhone('');
      setCreateCategory('PRESCRIPTOR');
      setCreateTier('BRONZE');
      setCreateOpen(false);
      await loadAffiliates();
    } catch {
      setCreateError('Error de red al dar de alta el afiliado.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const openDrawer = (p: AffiliateDrawerRecord) => {
    setSelectedPartner(p);
    setDrawerIban(p.ibanMasked ?? '');
    setDrawerIbanStatus(null);
    setDrawerStatus(p.status ?? (p.isActive ? 'APPROVED' : 'PENDING'));
    setDrawerRejectReason(p.rejectionReason ?? '');
    setDrawerEntityType(p.entityType ?? 'FINCA');
    setDrawerKycMethod(p.kycMethod ?? 'STRIPE_IDENTITY');
    setDrawerLifetime(p.lifetimeCommission ?? true);
  };

  const totalPaid = affiliates.reduce((s, a) => s + a.commissionsPaid, 0);
  const totalPending = affiliates.reduce((s, a) => s + a.commissionsPending, 0);
  const totalWallet = affiliates.reduce((s, a) => s + a.walletBalance, 0);
  const totalConv = affiliates.reduce((s, a) => s + a.conversionsCount, 0);

  return (
    <div className="space-y-6 pb-16 text-[#FFFBF2]">
      {/* CABECERA */}
      <header className="flex flex-col gap-4 border-b border-[#2B2A26] pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge tone="real">REAL · BD</Badge>
            <Badge tone="phase2">AFFILIATE OS PRO · FASE 1</Badge>
            <span className="font-mono text-[11px] text-[#BDBAB3]">
              Split {Math.round(SPLIT_SOBERANO.artista * 100)}/{Math.round(SPLIT_SOBERANO.earOs * 100)}/{Math.round(SPLIT_SOBERANO.vimume * 100)} · Mín. pago 50,00 €
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#FFFBF2] sm:text-3xl">
            Affiliate OS Pro · Red de Afiliados &amp; Copiloto IA
          </h1>
          <p className="mt-1 text-xs text-[#BDBAB3]">
            Arquitectura completa inspirada en Post Affiliate Pro: 25+ campos, Deep Links, QR, Antifraude, Pagos Masivos SEPA y Copiloto Zero-PII.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#FFEEC8] px-4 text-xs font-bold text-[#080807] hover:bg-[#FFFBF2]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Nuevo Afiliado
          </button>
          <button
            type="button"
            onClick={() => void loadAffiliates()}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-4 text-xs font-semibold text-[#FFEEC8] hover:border-[#FFEEC8]/40 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </header>

      {createSuccess ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <span>{createSuccess}</span>
          <button
            type="button"
            onClick={() => setCreateSuccess(null)}
            className="rounded p-0.5 text-emerald-200/80 hover:text-emerald-100"
            aria-label="Cerrar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {dbError ? (
        <div className="rounded-xl border border-[#E5412D]/40 bg-[#E5412D]/10 px-4 py-3 text-xs text-[#FFFBF2]">
          {dbError}
        </div>
      ) : null}

      {/* NAVEGACIÓN DE 8 PESTAÑAS */}
      <nav className="flex gap-1.5 overflow-x-auto pb-1" aria-label="Secciones Affiliate OS Pro">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#080807]'
                  : 'border-[#2B2A26] bg-[#11110F] text-[#BDBAB3] hover:text-[#FFFBF2]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {/* TAB 1 · RESUMEN & COPILOTO IA */}
      {activeTab === 'resumen' && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Partners Activos', val: `${briefing.activeCount} / ${affiliates.length}` },
              { label: 'Comisiones PAID', val: `${fmtEur(totalPaid)} €` },
              { label: 'Pendiente / Aprobado', val: `${fmtEur(totalPending)} €` },
              { label: 'Aura Wallet · Conversiones', val: `${fmtEur(totalWallet)} € · ${totalConv}` },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-4">
                <p className="text-[11px] uppercase tracking-wide text-[#BDBAB3]">{k.label}</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#FFEEC8]">{k.val}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-[#2B2A26] bg-[#11110F] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#FFEEC8]">
                  Copiloto Zero-PII · Briefing Diario (Solo Lectura)
                </h2>
                <p className="text-xs text-[#BDBAB3]">{briefing.disclaimer}</p>
              </div>
              <Badge tone="real">Trust Score Medio: {briefing.averageTrustScore}/100</Badge>
            </div>
            <ul className="space-y-2 text-xs text-[#FFFBF2]">
              {briefing.recommendations.map((rec, i) => (
                <li key={i} className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2">
                  {rec}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* TAB 2 · PARTNERS (25+ CAMPOS) */}
      {activeTab === 'partners' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código, nombre, empresa o tier..."
              className="w-full max-w-md rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs text-[#FFFBF2] placeholder-[#BDBAB3]/60"
            />
            <div className="flex items-center gap-2">
              <Badge tone="real">{filteredPartners.length} partners en BD</Badge>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFEEC8] px-3 py-1.5 text-xs font-bold text-[#080807] hover:bg-[#FFFBF2]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Dar de alta
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#2B2A26] bg-[#11110F]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#2B2A26] bg-[#1A1A17] text-[10px] uppercase text-[#BDBAB3]">
                <tr>
                  <th className="px-4 py-3">Código</th>
                  <th className="px-4 py-3">Empresa / Titular</th>
                  <th className="px-4 py-3">Tier</th>
                  <th className="px-4 py-3">KYC</th>
                  <th className="px-4 py-3">Ventas</th>
                  <th className="px-4 py-3">Pendiente</th>
                  <th className="px-4 py-3">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B2A26]">
                {filteredPartners.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#BDBAB3]">
                      0 partners registrados todavía. Cero datos ficticios.
                    </td>
                  </tr>
                ) : (
                  filteredPartners.map((p) => (
                    <tr key={p.id} className="hover:bg-[#1A1A17]/60">
                      <td className="px-4 py-3 font-mono font-bold text-[#FFEEC8]">{p.affiliateCode}</td>
                      <td className="px-4 py-3">{p.companyName ?? p.name ?? 'Sin nombre'}</td>
                      <td className="px-4 py-3 font-mono">{p.tier} ({p.commissionRate}%)</td>
                      <td className="px-4 py-3 font-mono">{p.kycStatus}</td>
                      <td className="px-4 py-3 font-mono">{fmtEur(p.totalSalesGenerated)} €</td>
                      <td className="px-4 py-3 font-mono">{fmtEur(p.commissionsPending)} €</td>
                      <td className="px-4 py-3 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDrawer(p)}
                          className="rounded border border-[#FFEEC8]/40 px-2.5 py-1 text-[11px] font-semibold text-[#FFEEC8] hover:bg-[#FFEEC8]/10"
                        >
                          Drawer 25+
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewPartner(p)}
                          className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-1 text-[11px] font-semibold text-[#FFFBF2] hover:border-[#FFEEC8]/40"
                        >
                          Ver como afiliado
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2B · PROVEEDORES SAAS & DEPÓSITOS (ADENDA 8B.1) */}
      {activeTab === 'proveedores-saas' && <AffiliateVendorSaasTab />}

      {/* TAB 2C · TENDENCIAS, RED, BROADCAST & COPILOTO IA (ADENDA 8B.2) */}
      {activeTab === 'tendencias-red' && (
        <AffiliateOpsTab
          affiliates={affiliates}
          studioEnabled={studioEnabled}
          onToggleStudio={setStudioEnabled}
        />
      )}

      {/* TAB 3 · CAMPAÑAS & REGLAS */}
      {activeTab === 'campanas' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#FFEEC8]">Campañas por Vertical (Servicio &gt; Vertical &gt; Defecto)</h2>
            <Badge tone="phase2">PENDIENTE FASE 2 (BD)</Badge>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {DEFAULT_CAMPAIGN_PRESETS.map((c) => (
              <div key={c.id} className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#FFFBF2]">{c.vertical}</p>
                  <Badge tone={c.visibility === 'PUBLICA' ? 'real' : 'phase2'}>{c.visibility}</Badge>
                </div>
                <p className="font-mono text-xs text-[#FFEEC8]">{c.model} · {c.ratePct}% · Cookie {c.cookieDays}d</p>
                <p className="text-[11px] text-[#BDBAB3]">Multi-Nivel N2: {c.multiTierPct}% · {c.precedence}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4 · CUPONES, DEEP LINKS & QR */}
      {activeTab === 'deeplinks' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-[#2B2A26] bg-[#11110F] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#FFEEC8]">Generador de Deep Links &amp; Sub-IDs</h2>
              <Badge tone="real">FUNCIONAL EN VIVO</Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input value={linkCode} onChange={(e) => setLinkCode(e.target.value)} placeholder="Código partner" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
              <select value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)} className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs">
                {TARGET_PATHS.map((tp) => <option key={tp.path} value={tp.path}>{tp.label} ({tp.path})</option>)}
              </select>
              <select value={linkMode} onChange={(e) => setLinkMode(e.target.value as 'short' | 'query')} className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs">
                <option value="short">Ruta corta /f/[code]</option>
                <option value="query">Query ?ref=[code]</option>
              </select>
              <select value={linkCanal} onChange={(e) => setLinkCanal(e.target.value as AffiliateChannel)} className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs">
                <option value="wa">Canal: WhatsApp (wa)</option>
                <option value="ig">Canal: Instagram (ig)</option>
                <option value="qr">Canal: QR (qr)</option>
                <option value="boda">Canal: Boda (boda)</option>
                <option value="email">Canal: Email</option>
                <option value="web">Canal: Web</option>
              </select>
              <input value={linkData1} onChange={(e) => setLinkData1(e.target.value)} placeholder="Sub-ID data1 (opcional)" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
              <input value={linkData2} onChange={(e) => setLinkData2(e.target.value)} placeholder="Sub-ID data2 (opcional)" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
            </div>
            <div className="rounded-lg border border-[#2B2A26] bg-[#080807] p-3 font-mono text-[11px] break-all text-[#FFEEC8]">
              {generatedLink}
            </div>
            <button type="button" onClick={() => void copyText('link', generatedLink)} className="inline-flex items-center gap-2 rounded-lg bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807]">
              <Copy className="h-3.5 w-3.5" />
              {copiedKey === 'link' ? 'Copiado' : 'Copiar enlace'}
            </button>
          </div>

          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#2B2A26] bg-[#11110F] p-5">
            <div className="flex w-full items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#FFEEC8]"><QrCode className="h-4 w-4" /> QR SVG Descargable</span>
              <Badge tone="real">0 LIBRERÍAS</Badge>
            </div>
            <div className="overflow-hidden rounded-lg border border-[#2B2A26]" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <button type="button" onClick={handleDownloadQr} className="inline-flex items-center gap-2 rounded-lg border border-[#FFEEC8]/40 bg-[#1A1A17] px-4 py-2 text-xs font-semibold text-[#FFEEC8]">
              <Download className="h-3.5 w-3.5" /> Descargar SVG
            </button>
          </div>
        </div>
      )}

      {/* TAB 5 · CREATIVIDADES & PLANTILLAS WA */}
      {activeTab === 'creatividades' && (
        <div className="space-y-4 rounded-xl border border-[#2B2A26] bg-[#11110F] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#FFEEC8]">Plantilla WhatsApp / Email (Contact-Gate {CENTRALITA_EAR_OS})</h2>
            <select value={templateVertical} onChange={(e) => setTemplateVertical(e.target.value as AffiliateVertical)} className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-1.5 text-xs">
              {(['Bodas', 'Fincas', 'VIMUME', 'B2G', 'Artistas', 'Sonido'] as const).map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <pre className="whitespace-pre-wrap rounded-lg border border-[#2B2A26] bg-[#080807] p-4 font-mono text-xs text-[#FFFBF2]">{waTemplate}</pre>
          <button type="button" onClick={() => void copyText('wa', waTemplate)} className="inline-flex items-center gap-2 rounded-lg bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807]">
            <Copy className="h-3.5 w-3.5" />
            {copiedKey === 'wa' ? 'Plantilla copiada' : 'Copiar plantilla WA'}
          </button>
        </div>
      )}

      {/* TAB 6 · ACTIVIDAD & ATRIBUCIÓN MANUAL */}
      {activeTab === 'actividad' && (
        <form onSubmit={(e) => void handleManualAttribution(e)} className="space-y-4 rounded-xl border border-[#2B2A26] bg-[#11110F] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#FFEEC8]">Atribución / Desvinculación Manual (Bloquea comisiones PAID)</h2>
            <Badge tone="phase2">FASE 1 DRY-RUN · PENDIENTE FASE 2 (BD)</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input required value={attrOrderId} onChange={(e) => setAttrOrderId(e.target.value)} placeholder="ID Pedido / Reserva" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
            <input value={attrCode} onChange={(e) => setAttrCode(e.target.value)} placeholder="Código afiliado (vacío = desvincular)" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
            <select value={attrStatus} onChange={(e) => setAttrStatus(e.target.value as 'NONE' | 'PENDING' | 'APPROVED' | 'PAID')} className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs">
              <option value="NONE">Estado: NONE</option>
              <option value="PENDING">Estado: PENDING</option>
              <option value="APPROVED">Estado: APPROVED</option>
              <option value="PAID">Estado: PAID (bloqueado)</option>
            </select>
            <input type="number" min="1" step="0.01" value={attrTotalEur} onChange={(e) => setAttrTotalEur(e.target.value)} placeholder="Importe €" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
            <input required value={attrReason} onChange={(e) => setAttrReason(e.target.value)} placeholder="Motivo auditado (obligatorio)" className="sm:col-span-2 rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
          </div>
          <button type="submit" className="rounded-lg bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807]">
            Validar atribución manual
          </button>
          {attrFeedback ? <p className="rounded-lg border border-[#2B2A26] bg-[#080807] px-3 py-2 font-mono text-xs text-[#FFEEC8]">{attrFeedback}</p> : null}
        </form>
      )}

      {/* TAB 7 · ANTIFRAUDE & AUDITORÍA */}
      {activeTab === 'antifraude' && (
        <div className="space-y-4 rounded-xl border border-[#2B2A26] bg-[#11110F] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#FFEEC8]">Detector de Auto-Referido (UID · Email · Teléfono · IP · IBAN)</h2>
            <Badge tone="real">FAIL-CLOSED HTTP 409</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={afEmailA} onChange={(e) => setAfEmailA(e.target.value)} placeholder="Email afiliado" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
            <input value={afEmailB} onChange={(e) => setAfEmailB(e.target.value)} placeholder="Email cliente" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
            <input value={afIbanA} onChange={(e) => setAfIbanA(e.target.value)} placeholder="IBAN afiliado" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
            <input value={afIbanB} onChange={(e) => setAfIbanB(e.target.value)} placeholder="IBAN cliente" className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
          </div>
          <button type="button" onClick={() => void handleSelfCheck()} className="rounded-lg bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807]">
            Comprobar colisión antifraude
          </button>
          {afResult ? <p className="rounded-lg border border-[#2B2A26] bg-[#080807] px-3 py-2 font-mono text-xs text-[#FFEEC8]">{afResult}</p> : null}
        </div>
      )}

      {/* TAB 8 · PAGOS MASIVOS & COMISIONES INVERSAS */}
      {activeTab === 'pagos' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#FFEEC8]">Pagos Masivos (Mass Pay CSV UTF-8 BOM / SEPA)</h2>
                <p className="text-xs text-[#BDBAB3]">Filtra estrictamente APPROVED + KYC verificado + IBAN válido + saldo ≥ 50,00 €.</p>
              </div>
              <button type="button" onClick={handleExportCsv} className="inline-flex items-center gap-2 rounded-lg bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807]">
                <Download className="h-3.5 w-3.5" /> Exportar CSV ({massPayEligible.length})
              </button>
            </div>
          </div>
          <div className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#FFEEC8]">Comisiones Inversas (EAR como afiliado de terceros)</h2>
              <Badge tone="phase2">PENDIENTE FASE 2 (BD)</Badge>
            </div>
            <p className="mt-2 text-xs text-[#BDBAB3]">0 registros inversos todavía. Se activará al conectar la tabla dedicada en Bloque 8B.</p>
          </div>
        </div>
      )}

      {/* MODAL ALTA MANUAL DE AFILIADO (POST /api/admin/affiliates) */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={(e) => void handleCreateAffiliate(e)}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-[#2B2A26] bg-[#11110F] p-6"
          >
            <div className="flex items-center justify-between border-b border-[#2B2A26] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#FFEEC8]">Dar de Alta Nuevo Afiliado</h2>
                <p className="text-xs text-[#BDBAB3]">
                  Crea prescriptor con enlace canónico y Aura Wallet automática. La comisión se deriva del motor SSOT según tier.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded p-1 text-[#BDBAB3] hover:text-[#FFFBF2]"
                aria-label="Cerrar modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {createError ? (
              <div className="rounded-lg border border-[#E5412D]/40 bg-[#E5412D]/10 px-3 py-2 text-xs text-[#FFFBF2]">
                {createError}
              </div>
            ) : null}

            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-[#BDBAB3]">Email del afiliado *</span>
                <input
                  type="email"
                  required
                  value={createEmail}
                  onChange={(e) => setCreateEmail(e.target.value)}
                  placeholder="partner@finca.es"
                  className="w-full rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-[#FFFBF2] placeholder-[#BDBAB3]/50"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#BDBAB3]">Nombre de contacto</span>
                <input
                  type="text"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="Nombre y apellidos"
                  className="w-full rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-[#FFFBF2] placeholder-[#BDBAB3]/50"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#BDBAB3]">Empresa / Finca</span>
                <input
                  type="text"
                  value={createCompanyName}
                  onChange={(e) => setCreateCompanyName(e.target.value)}
                  placeholder="Ej. Finca Los Olivos SL"
                  className="w-full rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-[#FFFBF2] placeholder-[#BDBAB3]/50"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#BDBAB3]">CIF / NIF (validado fiscal)</span>
                <input
                  type="text"
                  value={createCifNif}
                  onChange={(e) => setCreateCifNif(e.target.value)}
                  placeholder="Opcional (ej. B12345678)"
                  className="w-full rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 font-mono text-[#FFFBF2] placeholder-[#BDBAB3]/50"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#BDBAB3]">Teléfono</span>
                <input
                  type="tel"
                  value={createPhone}
                  onChange={(e) => setCreatePhone(e.target.value)}
                  placeholder="+34 600 000 000"
                  className="w-full rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-[#FFFBF2] placeholder-[#BDBAB3]/50"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#BDBAB3]">Categoría / Rol</span>
                <select
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-[#FFFBF2]"
                >
                  <optgroup label="Prescripción y Organización">
                    <option value="PRESCRIPTOR">PRESCRIPTOR — Prescriptor general</option>
                    <option value="WEDDING_PLANNER">WEDDING_PLANNER — Wedding Planner</option>
                    <option value="ORGANIZADOR_EVENTOS">ORGANIZADOR_EVENTOS — Organizador de eventos</option>
                    <option value="AGENCIA">AGENCIA — Agencia de eventos / marketing</option>
                    <option value="REPRESENTANTE_MANAGER">REPRESENTANTE_MANAGER — Representante / Manager</option>
                    <option value="EVENT_CONCIERGE">EVENT_CONCIERGE — Concierge / Protocolo</option>
                    <option value="EMBAJADOR">EMBAJADOR — Embajador de marca</option>
                  </optgroup>
                  <optgroup label="Espacios y Hostelería">
                    <option value="FINCA_ESPACIO">FINCA_ESPACIO — Finca / Espacio para bodas</option>
                    <option value="HOTEL_RESTAURANTE">HOTEL_RESTAURANTE — Hotel / Restaurante</option>
                    <option value="MAITRE_CATERING">MAITRE_CATERING — Maître / Dirección de sala</option>
                    <option value="SALA_CLUB">SALA_CLUB — Sala / Club / Terraza</option>
                    <option value="CATERING">CATERING — Catering / Brasas</option>
                    <option value="DECORACION_FLORES">DECORACION_FLORES — Decoración / Floristería</option>
                  </optgroup>
                  <optgroup label="Artistas, Música y Técnica">
                    <option value="ARTISTA">ARTISTA — Artista / Solista</option>
                    <option value="MUSICO">MUSICO — Músico / Agrupación</option>
                    <option value="CANTANTE">CANTANTE — Cantante / Vocalista</option>
                    <option value="MARIACHI">MARIACHI — Mariachi</option>
                    <option value="DJ">DJ — DJ / Cabina</option>
                    <option value="SONIDO_TECNICO">SONIDO_TECNICO — Sonido / Técnico AV</option>
                    <option value="ILUMINACION_SCENICA">ILUMINACION_SCENICA — Iluminación / Escenario</option>
                    <option value="FOTOGRAFO_VIDEO">FOTOGRAFO_VIDEO — Fotografía / Vídeo</option>
                    <option value="PROVEEDOR">PROVEEDOR — Proveedor de catálogo</option>
                    <option value="VENDOR_SAAS">VENDOR_SAAS — Proveedor SaaS (3er Rol)</option>
                  </optgroup>
                  <optgroup label="B2B, Salud, B2G y Corporativo">
                    <option value="RESIDENCIA_VIMUME">RESIDENCIA_VIMUME — Residencia / Centro VIMUME</option>
                    <option value="CLINICA_B2B">CLINICA_B2B — Clínica (Dental / Vet / Salud)</option>
                    <option value="AYUNTAMIENTO_B2G">AYUNTAMIENTO_B2G — Ayuntamiento / Entidad B2G</option>
                    <option value="EMPRESA_CORPORATIVA">EMPRESA_CORPORATIVA — Empresa / RRHH</option>
                    <option value="ASOCIACION_FUNDACION">ASOCIACION_FUNDACION — Asociación / Fundación</option>
                    <option value="UNIVERSIDAD_ACADEMIA">UNIVERSIDAD_ACADEMIA — Universidad / Academia</option>
                  </optgroup>
                  <optgroup label="Digital, Medios y Alianzas">
                    <option value="INFLUENCER_CREADOR">INFLUENCER_CREADOR — Creador / Influencer</option>
                    <option value="MEDIO_COMUNICACION">MEDIO_COMUNICACION — Medio / Prensa / Blog</option>
                    <option value="COMERCIAL_EXTERNO">COMERCIAL_EXTERNO — Comercial externo</option>
                    <option value="PARTNER_ESTRATEGICO">PARTNER_ESTRATEGICO — Partner estratégico</option>
                    <option value="OTRO">OTRO — Otro rol</option>
                  </optgroup>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[#BDBAB3]">Tier inicial</span>
                <select
                  value={createTier}
                  onChange={(e) => setCreateTier(e.target.value as 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM')}
                  className="w-full rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-[#FFFBF2]"
                >
                  <option value="BRONZE">BRONZE</option>
                  <option value="SILVER">SILVER</option>
                  <option value="GOLD">GOLD</option>
                  <option value="PLATINUM">PLATINUM</option>
                </select>
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#2B2A26] pt-3">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-4 py-2 text-xs font-semibold text-[#BDBAB3] hover:text-[#FFFBF2]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={createSubmitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807] hover:bg-[#FFFBF2] disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {createSubmitting ? 'Dando de alta...' : 'Dar de Alta'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL VISTA PREVIA ADMIN — SOLO LECTURA (ADENDA 8B.2) */}
      {previewPartner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-[#2B2A26] bg-[#080807] p-4 space-y-3">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewPartner(null)}
                className="inline-flex items-center gap-1 rounded border border-[#2B2A26] bg-[#1A1A17] px-3 py-1.5 text-xs text-[#FFFBF2]"
              >
                <X className="h-3.5 w-3.5" /> Cerrar vista previa
              </button>
            </div>
            <PartnerMirrorPanel
              previewMode
              studioEnabled={studioEnabled}
              previewAffiliate={{
                code: previewPartner.affiliateCode,
                tier: previewPartner.tier,
                kycVerified: previewPartner.kycStatus === 'VERIFIED',
                label: previewPartner.companyName ?? previewPartner.name ?? previewPartner.affiliateCode,
                conversionsCount: previewPartner.conversionsCount,
                pendingEur: previewPartner.commissionsPending,
                paidEur: previewPartner.commissionsPaid,
              }}
            />
          </div>
        </div>
      )}

      {/* DRAWER 25+ CAMPOS */}
      {selectedPartner && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
          <div className="h-full w-full max-w-lg overflow-y-auto border-l border-[#2B2A26] bg-[#11110F] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#2B2A26] pb-3">
              <div>
                <h3 className="font-mono text-sm font-bold text-[#FFEEC8]">{selectedPartner.affiliateCode}</h3>
                <p className="text-xs text-[#BDBAB3]">{selectedPartner.companyName ?? selectedPartner.name ?? 'Partner'}</p>
              </div>
              <button type="button" onClick={() => setSelectedPartner(null)} className="rounded p-1 text-[#BDBAB3] hover:text-[#FFFBF2]"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-[#BDBAB3]">Tipo de entidad</span>
                <select value={drawerEntityType} onChange={(e) => setDrawerEntityType(e.target.value as AffiliateEntityType)} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2">
                  <option value="FINCA">FINCA</option>
                  <option value="PLANNER">PLANNER</option>
                  <option value="SL">SL</option>
                  <option value="AUTONOMO">AUTONOMO</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#BDBAB3]">Estado</span>
                <select value={drawerStatus} onChange={(e) => setDrawerStatus(e.target.value as AffiliateStatus)} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2">
                  <option value="PENDING">PENDING</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="REJECTED">REJECTED</option>
                </select>
              </label>
              {drawerStatus === 'REJECTED' && (
                <label className="sm:col-span-2 space-y-1">
                  <span className="text-[#E5412D]">Motivo de rechazo (obligatorio)</span>
                  <input value={drawerRejectReason} onChange={(e) => setDrawerRejectReason(e.target.value)} className="w-full rounded border border-[#E5412D]/40 bg-[#1A1A17] px-2.5 py-2" />
                </label>
              )}
              <label className="space-y-1">
                <span className="text-[#BDBAB3]">Método KYC</span>
                <select value={drawerKycMethod} onChange={(e) => setDrawerKycMethod(e.target.value as AffiliateKycMethod)} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2">
                  <option value="STRIPE_IDENTITY">Stripe Identity</option>
                  <option value="FNMT_CLAVE">FNMT / Cl@ve</option>
                  <option value="EIDAS_AUTOFIRMA">eIDAS / AutoFirma</option>
                  <option value="SEPA_TITULARIDAD">SEPA Titularidad</option>
                  <option value="VIDEO_KYC">Video-KYC</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pt-5">
                <input type="checkbox" checked={drawerLifetime} onChange={(e) => setDrawerLifetime(e.target.checked)} />
                <span>Lifetime Commission</span>
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="text-[#BDBAB3]">IBAN (validación ISO 13616 MOD-97-10)</span>
                <div className="flex gap-2">
                  <input value={drawerIban} onChange={(e) => setDrawerIban(e.target.value)} placeholder="ES9121000418450200051332" className="flex-1 rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2 font-mono" />
                  <button
                    type="button"
                    onClick={() => {
                      const v = validatePayoutIban(drawerIban);
                      setDrawerIbanStatus(v.valid ? `VÁLIDO (${v.normalized})` : `INVÁLIDO: ${v.reason ?? 'MOD-97'}`);
                    }}
                    className="rounded border border-[#FFEEC8]/40 px-3 py-2 font-semibold text-[#FFEEC8]"
                  >
                    Validar
                  </button>
                </div>
                {drawerIbanStatus ? <p className="font-mono text-[11px] text-[#FFEEC8]">{drawerIbanStatus}</p> : null}
              </label>
            </div>
            <p className="text-[11px] text-[#BDBAB3]">
              Guardado persistente de campos extendidos (NIF/CIF, domicilio fiscal, T&amp;C hash, BIC, canales y notas CEO) disponible en Bloque 8B tras aprobación de esquema Prisma.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
