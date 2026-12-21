'use client';

import React, { useMemo, useState } from 'react';
import { Copy, PauseCircle, ShieldCheck, Wallet } from 'lucide-react';
import {
  buildCreativeSnippet,
  evaluateWalletWithdrawal,
  isCampaignAutoPausedByDeposit,
  settleClickBatchCents,
  type CreativeFormat,
  type ShareSalesMode,
} from '@/lib/affiliates/affiliate-saas-engine';

export default function AffiliateVendorSaasTab(): React.JSX.Element {
  const [vendorEnabled, setVendorEnabled] = useState(true);
  const [depositRequired, setDepositRequired] = useState(true);
  const [depositEur, setDepositEur] = useState('100');
  const [minDepositEur, setMinDepositEur] = useState('100');
  const [shareMode, setShareMode] = useState<ShareSalesMode>('ALL_AFFILIATES');
  const [clickCount, setClickCount] = useState('25');
  const [batchSize, setBatchSize] = useState('10');
  const [feeEur, setFeeEur] = useState('2.50');

  const [creativeFormat, setCreativeFormat] = useState<CreativeFormat>('BANNER');
  const [creativeCode, setCreativeCode] = useState('EAR-PARTNER-01');
  const [creativeSlug, setCreativeSlug] = useState('');
  const [creativeTitle, setCreativeTitle] = useState('Productora EAR · Eventos');
  const [copied, setCopied] = useState(false);

  const [destination, setDestination] = useState<'AURA_WALLET' | 'SEPA_IBAN'>('SEPA_IBAN');
  const [kycVerified, setKycVerified] = useState(false);
  const [ibanRaw, setIbanRaw] = useState('');

  const pauseState = useMemo(
    () =>
      isCampaignAutoPausedByDeposit({
        vendorId: 'vendor-demo',
        vendorEnabled,
        depositRequired,
        vendorDepositCents: Math.round((Number(depositEur) || 0) * 100),
        minVendorDepositCents: Math.round((Number(minDepositEur) || 0) * 100),
        shareSalesMode: shareMode,
      }),
    [vendorEnabled, depositRequired, depositEur, minDepositEur, shareMode],
  );

  const batchResult = useMemo(
    () =>
      settleClickBatchCents({
        clickCount: Number(clickCount) || 0,
        batchSize: Number(batchSize) || 10,
        feePerBatchCents: Math.round((Number(feeEur) || 0) * 100),
      }),
    [clickCount, batchSize, feeEur],
  );

  const creative = useMemo(
    () =>
      buildCreativeSnippet({
        format: creativeFormat,
        affiliateCode: creativeCode || 'EAR-PARTNER-01',
        providerSlug: creativeSlug || null,
        title: creativeTitle,
      }),
    [creativeFormat, creativeCode, creativeSlug, creativeTitle],
  );

  const walletBuckets = useMemo(
    () => ({
      salesCents: 0,
      programClicksCents: 0,
      generalClicksCents: 0,
      actionsPplCents: 0,
      networkMlmCents: 0,
    }),
    [],
  );

  const withdrawalCheck = useMemo(
    () =>
      evaluateWalletWithdrawal({
        buckets: walletBuckets,
        kycVerified,
        ibanRaw,
        destination,
      }),
    [walletBuckets, kycVerified, ibanRaw, destination],
  );

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(creative.snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5 text-[#FFFBF2]">
      {/* 1. Proveedores SaaS & Depósitos */}
      <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#FFEEC8]">
              Proveedores SaaS (3.er Rol) &amp; Auto-Pausa por Depósito
            </h2>
            <p className="text-xs text-[#BDBAB3]">
              Aprobación IN_REVIEW / APPROVED / REJECTED · Red privada MY_AFFILIATES · Lote de clics.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[10px] font-mono font-bold uppercase ${
              pauseState.paused
                ? 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#E5412D]'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {pauseState.paused ? (
              <>
                <PauseCircle className="h-3 w-3" /> PAUSADA ({pauseState.reason})
              </>
            ) : (
              <>
                <ShieldCheck className="h-3 w-3" /> ACTIVA
              </>
            )}
          </span>
        </div>

        <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex items-center gap-2 rounded border border-[#2B2A26] bg-[#1A1A17] px-3 py-2">
            <input type="checkbox" checked={vendorEnabled} onChange={(e) => setVendorEnabled(e.target.checked)} />
            <span>vendorEnabled</span>
          </label>
          <label className="flex items-center gap-2 rounded border border-[#2B2A26] bg-[#1A1A17] px-3 py-2">
            <input type="checkbox" checked={depositRequired} onChange={(e) => setDepositRequired(e.target.checked)} />
            <span>depositRequired</span>
          </label>
          <label className="space-y-1">
            <span className="text-[#BDBAB3]">Depósito actual (€)</span>
            <input type="number" min="0" value={depositEur} onChange={(e) => setDepositEur(e.target.value)} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-1.5 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[#BDBAB3]">Mínimo depósito (€)</span>
            <input type="number" min="0" value={minDepositEur} onChange={(e) => setMinDepositEur(e.target.value)} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-1.5 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[#BDBAB3]">shareSalesMode</span>
            <select value={shareMode} onChange={(e) => setShareMode(e.target.value as ShareSalesMode)} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-1.5">
              <option value="ALL_AFFILIATES">ALL_AFFILIATES</option>
              <option value="MY_AFFILIATES">MY_AFFILIATES (Red privada)</option>
              <option value="DISABLE_ALL">DISABLE_ALL</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#BDBAB3]">Clics acumulados</span>
            <input type="number" min="0" value={clickCount} onChange={(e) => setClickCount(e.target.value)} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-1.5 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[#BDBAB3]">Tamaño lote (batchSize)</span>
            <input type="number" min="1" value={batchSize} onChange={(e) => setBatchSize(e.target.value)} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-1.5 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[#BDBAB3]">Tarifa / lote (€)</span>
            <input type="number" min="0" step="0.1" value={feeEur} onChange={(e) => setFeeEur(e.target.value)} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-1.5 font-mono" />
          </label>
        </div>

        <p className="rounded-lg border border-[#2B2A26] bg-[#080807] px-3 py-2 font-mono text-xs text-[#FFEEC8]">
          Lotes liquidables: {batchResult.settledBatches} · Importe: {(batchResult.settledCents / 100).toFixed(2)} € · Clics remanentes: {batchResult.remainderClicks}
        </p>
      </section>

      {/* 2. Creatividades en 4 formatos */}
      <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#FFEEC8]">
          Creatividades en 4 Formatos (Escaparate global o /proveedores/[slug]?ref=)
        </h2>
        <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <select value={creativeFormat} onChange={(e) => setCreativeFormat(e.target.value as CreativeFormat)} className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2">
            <option value="BANNER">Banner</option>
            <option value="TEXT_AD">Anuncio de texto</option>
            <option value="INVISIBLE_LINK">Enlace invisible</option>
            <option value="VIRAL_VIDEO">Vídeo viral</option>
          </select>
          <input value={creativeCode} onChange={(e) => setCreativeCode(e.target.value)} placeholder="Código partner" className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2 font-mono" />
          <input value={creativeSlug} onChange={(e) => setCreativeSlug(e.target.value)} placeholder="Slug proveedor (vacío = global)" className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2 font-mono" />
          <input value={creativeTitle} onChange={(e) => setCreativeTitle(e.target.value)} placeholder="Título" className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2" />
        </div>
        <pre className="whitespace-pre-wrap break-all rounded-lg border border-[#2B2A26] bg-[#080807] p-3 font-mono text-[11px] text-[#FFEEC8]">
          {creative.snippet}
        </pre>
        <button type="button" onClick={() => void copySnippet()} className="inline-flex items-center gap-1.5 rounded bg-[#FFEEC8] px-3 py-2 text-xs font-bold text-[#080807]">
          <Copy className="h-3.5 w-3.5" /> {copied ? 'Copiado' : 'Copiar código HTML'}
        </button>
      </section>

      {/* 3. Mi Cartera (5 partidas + Solicitar Retiro) */}
      <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-[#FFEEC8]" />
          <h2 className="text-sm font-bold text-[#FFEEC8]">
            Mi Cartera (5 Partidas · Retiro mínimo 50,00 €)
          </h2>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { k: 'Ventas (SALE)', v: walletBuckets.salesCents },
            { k: 'Clics Programa', v: walletBuckets.programClicksCents },
            { k: 'Clic General', v: walletBuckets.generalClicksCents },
            { k: 'Acciones / Leads', v: walletBuckets.actionsPplCents },
            { k: 'Red N2 (MLM)', v: walletBuckets.networkMlmCents },
          ].map((b) => (
            <div key={b.k} className="rounded-lg border border-[#2B2A26] bg-[#1A1A17] p-3">
              <p className="text-[10px] uppercase text-[#BDBAB3]">{b.k}</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#FFEEC8]">
                {(b.v / 100).toFixed(2)} €
              </p>
            </div>
          ))}
        </div>
        <div className="grid gap-3 text-xs sm:grid-cols-3">
          <select value={destination} onChange={(e) => setDestination(e.target.value as 'AURA_WALLET' | 'SEPA_IBAN')} className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2">
            <option value="SEPA_IBAN">Retirar a SEPA IBAN</option>
            <option value="AURA_WALLET">Compensar cuota auraWallet</option>
          </select>
          <input value={ibanRaw} onChange={(e) => setIbanRaw(e.target.value)} placeholder="IBAN ISO 13616" className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2 font-mono" />
          <label className="flex items-center gap-2 px-2">
            <input type="checkbox" checked={kycVerified} onChange={(e) => setKycVerified(e.target.checked)} />
            <span>KYC verificado</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#BDBAB3]">
            {withdrawalCheck.eligible
              ? 'Elegible para solicitar retiro.'
              : `Bloqueado: ${withdrawalCheck.missing.join(' · ')}`}
          </p>
          <button
            type="button"
            disabled={!withdrawalCheck.eligible}
            className="rounded-lg bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Solicitar Retiro
          </button>
        </div>
      </section>
    </div>
  );
}
