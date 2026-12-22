'use client';

import React, { useMemo, useState } from 'react';
import { Copy, Download, Eye, Lock, ShieldCheck, Sparkles, Unlock } from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  buildAffiliateDeepLink,
  buildDeterministicQrSvg,
  DEFAULT_CAMPAIGN_PRESETS,
} from '@/lib/affiliates/affiliate-pro-tools';
import {
  computePartnerHealthScore,
  evaluateCampaignGate,
  renderAffiliateShortcodes,
} from '@/lib/affiliates/affiliate-pro-engine';
import {
  checkStudioDailyQuota,
  generateAffiliateStudioContent,
  type StudioContentFormat,
} from '@/lib/affiliates/affiliate-ops-engine';

export interface PartnerMirrorPreviewData {
  readonly code: string;
  readonly tier: string;
  readonly kycVerified: boolean;
  readonly label?: string | null;
  readonly conversionsCount?: number;
  readonly pendingEur?: number;
  readonly paidEur?: number;
}

export interface PartnerMirrorPanelProps {
  readonly previewMode?: boolean;
  readonly previewAffiliate?: PartnerMirrorPreviewData;
  readonly studioEnabled?: boolean;
}

export default function PartnerMirrorPanel({
  previewMode = false,
  previewAffiliate,
  studioEnabled = true,
}: PartnerMirrorPanelProps): React.JSX.Element {
  const [partnerCode, setPartnerCode] = useState(previewAffiliate?.code ?? 'EAR-PARTNER-01');
  const [partnerTier, setPartnerTier] = useState(previewAffiliate?.tier ?? 'BRONZE');
  const [kycVerified, setKycVerified] = useState(previewAffiliate?.kycVerified ?? false);
  const [copied, setCopied] = useState<string | null>(null);

  // Estudio de Contenido IA (máx. 5 generaciones/día)
  const [studioFormat, setStudioFormat] = useState<StudioContentFormat>('POST');
  const [studioCampaign, setStudioCampaign] = useState('Bodas 2027');
  const [studioUsedToday, setStudioUsedToday] = useState(0);
  const [studioOutput, setStudioOutput] = useState<string>('');
  const [sub1, setSub1] = useState('');
  const [sub2, setSub2] = useState('');
  const [sub3, setSub3] = useState('');
  const [sub4, setSub4] = useState('');
  const [sub5, setSub5] = useState('');
  const maxDaily = 5;

  const effectiveCode = (previewMode ? previewAffiliate?.code : partnerCode) || 'EAR-PARTNER-01';
  const effectiveTier = (previewMode ? previewAffiliate?.tier : partnerTier) || 'BRONZE';
  const effectiveKyc = previewMode ? Boolean(previewAffiliate?.kycVerified) : kycVerified;

  const link = useMemo(() => {
    const base = buildAffiliateDeepLink({
      affiliateCode: effectiveCode,
      targetPath: '/presupuesto',
      mode: 'short',
      canal: 'wa',
    });
    const urlObj = new URL(base);
    const entries: readonly [string, string][] = [
      ['sub1', sub1],
      ['sub2', sub2],
      ['sub3', sub3],
      ['sub4', sub4],
      ['sub5', sub5],
    ];
    for (const [k, raw] of entries) {
      const clean = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (clean) urlObj.searchParams.set(k, clean);
    }
    return urlObj.toString();
  }, [effectiveCode, sub1, sub2, sub3, sub4, sub5]);

  const qrSvg = useMemo(
    () => buildDeterministicQrSvg(link, `EAR · ${effectiveCode.toUpperCase()}`),
    [link, effectiveCode],
  );

  const healthScore = useMemo(
    () =>
      computePartnerHealthScore({
        kycVerified: effectiveKyc,
        isActive: true,
        conversionsCount: previewAffiliate?.conversionsCount ?? 0,
        fraudFlagsOpen: 0,
        ibanValid: false,
      }),
    [effectiveKyc, previewAffiliate?.conversionsCount],
  );

  const bannerHtml = useMemo(
    () =>
      renderAffiliateShortcodes(
        `<a href="{{link}}" rel="sponsored noopener">Reserva con ventaja en Productora EAR (Código {{code}} · Nivel {{tier}})</a>`,
        {
          code: effectiveCode.toUpperCase(),
          link,
          coupon: effectiveCode.toUpperCase(),
          tier: effectiveTier,
        },
      ),
    [effectiveCode, effectiveTier, link],
  );

  const quota = checkStudioDailyQuota(studioUsedToday, maxDaily);

  const handleGenerateStudio = () => {
    if (!quota.allowed) return;
    const text = generateAffiliateStudioContent({
      format: studioFormat,
      campaignName: studioCampaign.trim() || 'Eventos Productora EAR',
      affiliateCode: effectiveCode,
      link,
      coupon: effectiveCode,
    });
    setStudioOutput(text);
    setStudioUsedToday((n) => n + 1);
  };

  const copy = async (k: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(k);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      // ignore
    }
  };

  const downloadQr = () => {
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qr-${effectiveCode.toLowerCase()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label="Vista espejo del Portal Partner"
      className="rounded-3xl border border-[#2B2A26] bg-[#11110F] p-6 sm:p-8 space-y-6 text-[#FFFBF2]"
    >
      {previewMode && (
        <div className="flex items-center gap-2 rounded-xl border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-4 py-2.5 text-xs font-mono font-bold uppercase text-[#FFEEC8]">
          <Eye className="h-4 w-4 shrink-0" />
          <span>
            MODO VISTA PREVIA ADMIN — SOLO LECTURA ({previewAffiliate?.label ?? effectiveCode})
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B2A26] pb-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#FFEEC8]">
            Vista Espejo del Partner · Affiliate OS Pro
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#FFFBF2]">
            Tu Panel de Prescriptor en Directo
          </h2>
          <p className="mt-1 text-xs text-[#BDBAB3]">
            Atribución, Health Score, campañas desbloqueadas, Estudio IA y cobro (auraWallet o IBAN ≥ 50,00 €).
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-[#FFEEC8]/30 bg-[#1A1A17] px-3 py-2 text-xs font-mono text-[#FFEEC8]">
          <ShieldCheck className="h-4 w-4" />
          Health Score: {healthScore}/100
        </div>
      </div>

      {/* 4 KPIs REALES */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Pedidos', val: String(previewAffiliate?.conversionsCount ?? 0) },
          { label: 'Pendiente (Escrow +48h)', val: `${(previewAffiliate?.pendingEur ?? 0).toFixed(2)} €` },
          { label: 'Pagado (PAID_LOCKED)', val: `${(previewAffiliate?.paidEur ?? 0).toFixed(2)} €` },
          { label: 'Clientes Lifetime', val: '0' },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-[#2B2A26] bg-[#1A1A17] p-4">
            <p className="text-[11px] uppercase text-[#BDBAB3]">{k.label}</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#FFEEC8]">{k.val}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[#2B2A26] bg-[#080807] p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="text-[#BDBAB3]">Tu código de afiliado</span>
              <input
                value={effectiveCode}
                disabled={previewMode}
                onChange={(e) => setPartnerCode(e.target.value)}
                className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 font-mono disabled:opacity-60"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#BDBAB3]">Nivel actual</span>
              <select
                value={effectiveTier}
                disabled={previewMode}
                onChange={(e) => setPartnerTier(e.target.value)}
                className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 disabled:opacity-60"
              >
                <option value="BRONZE">BRONZE</option>
                <option value="SILVER">SILVER</option>
                <option value="GOLD">GOLD</option>
                <option value="PLATINUM">PLATINUM</option>
              </select>
            </label>
          </div>
          {!previewMode && (
            <label className="flex items-center gap-2 text-xs text-[#BDBAB3]">
              <input
                type="checkbox"
                checked={kycVerified}
                onChange={(e) => setKycVerified(e.target.checked)}
              />
              Simular KYC verificado (para ver campañas desbloqueadas)
            </label>
          )}
          <div className="rounded border border-[#2B2A26] bg-[#11110F] p-3 font-mono text-[11px] break-all text-[#FFEEC8]">
            {link}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {([
              ['sub1', sub1, setSub1, 'meta_ads'],
              ['sub2', sub2, setSub2, 'reels'],
              ['sub3', sub3, setSub3, 'madrid'],
              ['sub4', sub4, setSub4, 'finca_a'],
              ['sub5', sub5, setSub5, 'v2'],
            ] as const).map(([label, val, setter, ph]) => (
              <label key={label} className="space-y-0.5 text-[10px] text-[#BDBAB3]">
                <span className="font-mono uppercase">{label}</span>
                <input
                  value={val}
                  onChange={(e) => setter(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64))}
                  placeholder={ph}
                  className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2 py-1 font-mono text-[11px] text-[#FFFBF2]"
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copy('link', link)}
              className="inline-flex items-center gap-1.5 rounded bg-[#FFEEC8] px-3 py-2 text-xs font-bold text-[#080807]"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied === 'link' ? 'Copiado' : 'Copiar enlace'}
            </button>
            <button
              type="button"
              onClick={() => void copy('html', bannerHtml)}
              className="inline-flex items-center gap-1.5 rounded border border-[#FFEEC8]/40 bg-[#1A1A17] px-3 py-2 text-xs font-semibold text-[#FFEEC8]"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied === 'html' ? 'HTML copiado' : 'Copiar Banner HTML'}
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#2B2A26] bg-[#080807] p-5">
          <div
            className="overflow-hidden rounded-lg border border-[#2B2A26]"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <button
            type="button"
            onClick={downloadQr}
            className="inline-flex items-center gap-1.5 rounded border border-[#FFEEC8]/40 bg-[#1A1A17] px-3 py-2 text-xs font-semibold text-[#FFEEC8]"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar QR SVG
          </button>
        </div>
      </div>

      {/* Estudio de Contenido IA */}
      {studioEnabled && (
        <div className="rounded-2xl border border-[#2B2A26] bg-[#080807] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#FFEEC8]">
              <Sparkles className="h-4 w-4" /> Estudio de Contenido IA (Fallback determinista)
            </span>
            <span className="font-mono text-[11px] text-[#BDBAB3]">
              Cuota diaria: {quota.remaining}/{maxDaily} restantes
            </span>
          </div>
          <div className="grid gap-3 text-xs sm:grid-cols-3">
            <select
              value={studioFormat}
              onChange={(e) => setStudioFormat(e.target.value as StudioContentFormat)}
              className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2"
            >
              <option value="POST">Post redes</option>
              <option value="EMAIL">Email</option>
              <option value="AD">Anuncio</option>
              <option value="SHORT_VIDEO">Vídeo corto</option>
            </select>
            <input
              value={studioCampaign}
              onChange={(e) => setStudioCampaign(e.target.value)}
              placeholder="Campaña o servicio"
              className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2"
            />
            <button
              type="button"
              disabled={!quota.allowed}
              onClick={handleGenerateStudio}
              className="rounded bg-[#FFEEC8] px-3 py-2 font-bold text-[#080807] disabled:opacity-40"
            >
              Generar guion
            </button>
          </div>
          {studioOutput ? (
            <div className="space-y-2">
              <pre className="whitespace-pre-wrap rounded border border-[#2B2A26] bg-[#11110F] p-3 font-mono text-[11px] text-[#FFFBF2]">
                {studioOutput}
              </pre>
              <button
                type="button"
                onClick={() => void copy('studio', studioOutput)}
                className="inline-flex items-center gap-1.5 rounded border border-[#FFEEC8]/40 px-3 py-1.5 text-xs font-semibold text-[#FFEEC8]"
              >
                <Copy className="h-3.5 w-3.5" /> {copied === 'studio' ? 'Copiado' : 'Copiar guion'}
              </button>
            </div>
          ) : null}
        </div>
      )}

      {/* Promotion Gates */}
      <div className="grid gap-3 md:grid-cols-3">
        {DEFAULT_CAMPAIGN_PRESETS.slice(0, 3).map((c) => {
          const gate = evaluateCampaignGate({
            partnerTier: effectiveTier,
            partnerHealthScore: healthScore,
            partnerKycVerified: effectiveKyc,
            minTier: c.visibility === 'PRIVADA' ? 'SILVER' : 'BRONZE',
            minHealthScore: c.visibility === 'PRIVADA' ? 60 : 0,
            requireKyc: c.visibility === 'PRIVADA',
          });
          return (
            <div key={c.id} className="rounded-xl border border-[#2B2A26] bg-[#080807] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">{c.vertical}</span>
                {gate.unlocked ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300">
                    <Unlock className="h-3 w-3" /> Desbloqueada
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#E5412D]">
                    <Lock className="h-3 w-3" /> Bloqueada
                  </span>
                )}
              </div>
              <p className="font-mono text-xs text-[#FFEEC8]">{c.model} · {c.ratePct}%</p>
              {!gate.unlocked && (
                <p className="text-[11px] text-[#BDBAB3]">Falta: {gate.missing.join(' · ')}</p>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[#BDBAB3] font-mono">
        Cobro disponible: Compensar cuota auraWallet o Retirar a IBAN ≥ 50,00 € · Soporte Centralita {CENTRALITA_EAR_OS}
      </p>
    </section>
  );
}
