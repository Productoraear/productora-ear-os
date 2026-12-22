'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Bot, ChevronDown, ChevronRight, Download, Send, ShieldAlert, TrendingUp } from 'lucide-react';
import type { AffiliateDrawerRecord } from '@/lib/affiliates/affiliate-pro-contracts';
import {
  buildCommissionAdviceCards,
  buildDailyTrendsSeries,
  buildSubAffiliateTree,
  type BroadcastSegment,
  type SubAffiliateTreeNode,
} from '@/lib/affiliates/affiliate-ops-engine';

interface AffiliateOpsTabProps {
  readonly affiliates: readonly AffiliateDrawerRecord[];
  readonly studioEnabled: boolean;
  readonly onToggleStudio: (enabled: boolean) => void;
}

function TreeBranch({ node }: { node: SubAffiliateTreeNode }): React.JSX.Element {
  const [open, setOpen] = useState(true);
  return (
    <div className="border-l border-[#2B2A26] pl-3 py-1">
      <div className="flex items-center gap-2 text-xs">
        {node.children.length > 0 ? (
          <button type="button" onClick={() => setOpen((o) => !o)} className="text-[#FFEEC8]">
            {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        ) : (
          <span className="w-3.5" />
        )}
        <span className="font-mono font-bold text-[#FFEEC8]">{node.affiliateCode}</span>
        <span className="rounded border border-[#2B2A26] bg-[#1A1A17] px-1.5 py-0.5 text-[10px]">
          {node.status}
        </span>
        <span className="font-mono text-[10px] text-[#BDBAB3]">HS {node.healthScore}</span>
      </div>
      {open && node.children.length > 0 && (
        <div className="ml-2 mt-1">
          {node.children.map((child) => (
            <TreeBranch key={child.id} node={child} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function AffiliateOpsTab({
  affiliates,
  studioEnabled,
  onToggleStudio,
}: AffiliateOpsTabProps): React.JSX.Element {
  const [days, setDays] = useState<14 | 30>(14);
  const [segment, setSegment] = useState<BroadcastSegment>('ALL_APPROVED');
  const [bSubject, setBSubject] = useState('Novedades del programa EAR');
  const [bBody, setBBody] = useState('Hola {{code}}, tienes nuevas campañas activas ({{tier}}): {{link}}');
  const [bResult, setBResult] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);

  const [creditOrder, setCreditOrder] = useState('');
  const [creditCode, setCreditCode] = useState('');
  const [creditTotal, setCreditTotal] = useState('550');
  const [creditComm, setCreditComm] = useState('55');
  const [creditMsg, setCreditMsg] = useState<string | null>(null);

  const [rejectId, setRejectId] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [rejectMsg, setRejectMsg] = useState<string | null>(null);
  const [clawbackDebtCents, setClawbackDebtCents] = useState<number>(0);
  const [clawbackCount, setClawbackCount] = useState<number>(0);
  const [sepaMsg, setSepaMsg] = useState<string | null>(null);
  const [sepaBusy, setSepaBusy] = useState(false);
  const [dealsCount, setDealsCount] = useState(0);
  const [fraudFlagsCount, setFraudFlagsCount] = useState(0);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/affiliates/deals', {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; deals?: unknown[]; fraudFlags?: unknown[] } | null) => {
        if (!active || !data?.ok) return;
        setDealsCount(Array.isArray(data.deals) ? data.deals.length : 0);
        setFraudFlagsCount(Array.isArray(data.fraudFlags) ? data.fraudFlags.length : 0);
      })
      .catch(() => {
        // fail-closed visual
      });
    return () => {
      active = false;
    };
  }, []);

  const runSepaBatch = async (mode: 'PREVIEW' | 'GENERATE_SEPA_XML') => {
    setSepaBusy(true);
    setSepaMsg(null);
    try {
      const res = await fetch('/api/admin/affiliates/payout-batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ schemaVersion: 1, mode }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        batchId?: string;
        recipientCount?: number;
        totalCents?: number;
        xmlFilename?: string;
        error?: string;
        errorCode?: string;
      };
      if (!res.ok) {
        setSepaMsg(`BLOQUEADO (${res.status} · ${json.errorCode ?? 'ERROR'}): ${json.error ?? 'No elegible'}`);
      } else {
        setSepaMsg(
          mode === 'PREVIEW'
            ? `PREVIEW · Elegibles: ${json.recipientCount ?? 0} · Total: ${((json.totalCents ?? 0) / 100).toFixed(2)} €`
            : `EXPORTED · ${json.xmlFilename ?? json.batchId} (${json.recipientCount ?? 0} pagos · ${((json.totalCents ?? 0) / 100).toFixed(2)} €)`,
        );
      }
    } catch {
      setSepaMsg('Error de red al consultar remesas SEPA.');
    } finally {
      setSepaBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/admin/affiliates/clawbacks', {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; totalNegativeBalanceCents?: number; items?: unknown[] } | null) => {
        if (!active || !data?.ok) return;
        setClawbackDebtCents(data.totalNegativeBalanceCents ?? 0);
        setClawbackCount(Array.isArray(data.items) ? data.items.length : 0);
      })
      .catch(() => {
        // fail-closed visual: keep 0
      });
    return () => {
      active = false;
    };
  }, []);

  const series = useMemo(
    () => buildDailyTrendsSeries({ days, clickDatesIso: [], conversionDatesIso: [] }),
    [days],
  );

  const tree = useMemo(
    () =>
      buildSubAffiliateTree(
        affiliates.map((a) => ({
          id: a.id,
          affiliateCode: a.affiliateCode,
          sponsorAffiliateId: null,
          status: a.isActive ? 'APPROVED' : 'IN_REVIEW',
          healthScore: a.kycStatus === 'VERIFIED' ? 85 : 50,
          mode: 'ALL_AFFILIATES',
        })),
      ),
    [affiliates],
  );

  const top10 = useMemo(
    () => [...affiliates].sort((a, b) => b.totalSalesGenerated - a.totalSalesGenerated).slice(0, 10),
    [affiliates],
  );

  const advice = useMemo(() => buildCommissionAdviceCards(), []);

  const maxClicks = Math.max(1, ...series.map((s) => s.clicks));
  const chartW = 560;
  const chartH = 120;
  const stepX = series.length > 1 ? chartW / (series.length - 1) : chartW;
  const clickPolyline = series
    .map((p, i) => `${i * stepX},${chartH - (p.clicks / maxClicks) * (chartH - 16) - 8}`)
    .join(' ');

  const callBroadcast = async (dryRun: boolean) => {
    setBResult(null);
    try {
      const res = await fetch('/api/admin/affiliates/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ schemaVersion: 1, segment, subject: bSubject, body: bBody, dryRun }),
      });
      const json = (await res.json()) as { ok?: boolean; recipientCount?: number; preview?: string; error?: string };
      setBResult(
        res.ok
          ? `${dryRun ? 'DRY-RUN' : 'ENCOLADO'} · Destinatarios: ${json.recipientCount ?? 0}\n${json.preview ?? ''}`
          : `Error (${res.status}): ${json.error ?? 'Rechazado'}`,
      );
    } catch {
      setBResult('Error de red en broadcast.');
    }
  };

  const askCopilot = async () => {
    if (!question.trim()) return;
    setAiAnswer(null);
    try {
      const res = await fetch('/api/admin/affiliates/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ schemaVersion: 1, action: 'ASK', question }),
      });
      const json = (await res.json()) as { answer?: string; error?: string };
      setAiAnswer(res.ok ? (json.answer ?? '') : `Error (${res.status}): ${json.error ?? 'Rechazado'}`);
    } catch {
      setAiAnswer('Error consultando Copiloto Zero-PII.');
    }
  };

  const submitCredit = async () => {
    setCreditMsg(null);
    try {
      const res = await fetch('/api/admin/affiliates/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          schemaVersion: 1,
          action: 'MANUAL_CREDIT',
          orderId: creditOrder,
          affiliateCode: creditCode,
          orderTotalCents: Math.round(Number(creditTotal) * 100),
          commissionCents: Math.round(Number(creditComm) * 100),
          isEdwinAgudelo: false,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; holdUntilIso?: string };
      setCreditMsg(
        res.ok ? `Abono validado · Escrow hasta ${json.holdUntilIso?.slice(0, 16) ?? ''}` : `Rechazado (${res.status}): ${json.error ?? ''}`,
      );
    } catch {
      setCreditMsg('Error de red en abono manual.');
    }
  };

  const submitReject = async () => {
    setRejectMsg(null);
    try {
      const res = await fetch('/api/admin/affiliates/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          schemaVersion: 1,
          action: 'REJECT',
          targetId: rejectId,
          rejectionReason: rejectReason,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      setRejectMsg(res.ok ? 'Rechazo auditado correctamente.' : `Error (${res.status}): ${json.error ?? ''}`);
    } catch {
      setRejectMsg('Error de red en rechazo.');
    }
  };

  return (
    <div className="space-y-5 text-[#FFFBF2]">
      {/* Exportaciones CSV seguras + Toggle Estudio IA */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B2A26] bg-[#11110F] p-4">
        <div className="flex flex-wrap gap-2">
          {(['payouts', 'clicks', 'conversions'] as const).map((type) => (
            <a
              key={type}
              href={`/api/admin/affiliates/export?type=${type}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFEEC8]/40 bg-[#1A1A17] px-3 py-2 text-xs font-semibold text-[#FFEEC8]"
            >
              <Download className="h-3.5 w-3.5" /> CSV {type}
            </a>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-[#BDBAB3]">
          <input
            type="checkbox"
            checked={studioEnabled}
            onChange={(e) => onToggleStudio(e.target.checked)}
          />
          <span>Estudio de Contenido IA activo en /afiliados</span>
        </label>
      </section>

      {/* Gráfico SVG de Tendencias Diarias */}
      <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#FFEEC8]">
            <TrendingUp className="h-4 w-4" /> Tendencias Diarias (SVG puro · {days} días)
          </span>
          <div className="flex gap-1.5">
            {([14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded px-2.5 py-1 text-xs font-mono ${days === d ? 'bg-[#FFEEC8] text-[#080807] font-bold' : 'bg-[#1A1A17] text-[#BDBAB3]'}`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full rounded-lg border border-[#2B2A26] bg-[#080807] p-2">
          <polyline fill="none" stroke="#FFEEC8" strokeWidth="2" points={clickPolyline} />
        </svg>
      </section>

      {/* Árbol de Sub-afiliados + Top 10 */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#FFEEC8]">Árbol de Sub-Afiliados</h3>
          {tree.length === 0 ? (
            <p className="text-xs text-[#BDBAB3]">Sin nodos en BD todavía.</p>
          ) : (
            tree.map((node) => <TreeBranch key={node.id} node={node} />)
          )}
        </section>
        <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#FFEEC8]">Top 10 Afiliados</h3>
          {top10.length === 0 ? (
            <p className="text-xs text-[#BDBAB3]">0 conversiones registradas todavía.</p>
          ) : (
            <ol className="space-y-1 text-xs font-mono">
              {top10.map((a, idx) => (
                <li key={a.id} className="flex justify-between rounded bg-[#1A1A17] px-3 py-1.5">
                  <span>{idx + 1}. {a.affiliateCode}</span>
                  <span className="text-[#FFEEC8]">{a.totalSalesGenerated.toFixed(2)} €</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Broadcast segmentado */}
      <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-3">
        <h3 className="inline-flex items-center gap-2 text-sm font-bold text-[#FFEEC8]">
          <Send className="h-4 w-4" /> Avisos Internos Segmentados (Dry-Run + Unsubscribe RGPD)
        </h3>
        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <select value={segment} onChange={(e) => setSegment(e.target.value as BroadcastSegment)} className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2">
            <option value="ALL_APPROVED">ALL_APPROVED</option>
            <option value="IN_REVIEW">IN_REVIEW</option>
            <option value="HIGH_HEALTH">HIGH_HEALTH (&gt;=80)</option>
            <option value="NEW_THIS_MONTH">NEW_THIS_MONTH</option>
            <option value="WITH_PENDING_PAYOUT">WITH_PENDING_PAYOUT</option>
          </select>
          <input value={bSubject} onChange={(e) => setBSubject(e.target.value)} className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2" />
        </div>
        <textarea value={bBody} onChange={(e) => setBBody(e.target.value)} rows={2} className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2 text-xs font-mono" />
        <div className="flex gap-2">
          <button type="button" onClick={() => void callBroadcast(true)} className="rounded border border-[#FFEEC8]/40 px-3 py-2 text-xs font-semibold text-[#FFEEC8]">Vista previa (Dry-Run)</button>
          <button type="button" onClick={() => void callBroadcast(false)} className="rounded bg-[#FFEEC8] px-3 py-2 text-xs font-bold text-[#080807]">Encolar aviso</button>
        </div>
        {bResult ? <pre className="whitespace-pre-wrap rounded border border-[#2B2A26] bg-[#080807] p-3 font-mono text-[11px]">{bResult}</pre> : null}
      </section>

      {/* Abono Manual & Rechazo con motivo */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-2 text-xs">
          <h3 className="text-sm font-bold text-[#FFEEC8]">Abono Manual de Pedido (+48h Escrow)</h3>
          <input value={creditOrder} onChange={(e) => setCreditOrder(e.target.value)} placeholder="ID Pedido" className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2" />
          <input value={creditCode} onChange={(e) => setCreditCode(e.target.value)} placeholder="Código afiliado" className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2 font-mono" />
          <div className="grid grid-cols-2 gap-2">
            <input value={creditTotal} onChange={(e) => setCreditTotal(e.target.value)} placeholder="Total €" className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2 font-mono" />
            <input value={creditComm} onChange={(e) => setCreditComm(e.target.value)} placeholder="Comisión €" className="rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2 font-mono" />
          </div>
          <button type="button" onClick={() => void submitCredit()} className="rounded bg-[#FFEEC8] px-3 py-2 font-bold text-[#080807]">Registrar abono</button>
          {creditMsg ? <p className="font-mono text-[11px] text-[#FFEEC8]">{creditMsg}</p> : null}
        </section>

        <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-2 text-xs">
          <h3 className="text-sm font-bold text-[#E5412D]">Rechazar con Motivo Obligatorio</h3>
          <input value={rejectId} onChange={(e) => setRejectId(e.target.value)} placeholder="ID solicitud / comisión" className="w-full rounded border border-[#2B2A26] bg-[#1A1A17] px-2.5 py-2" />
          <input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Motivo escrito obligatorio (mín. 5 chars)" className="w-full rounded border border-[#E5412D]/40 bg-[#1A1A17] px-2.5 py-2" />
          <button type="button" onClick={() => void submitReject()} className="rounded bg-[#E5412D] px-3 py-2 font-bold text-white">Rechazar y auditar</button>
          {rejectMsg ? <p className="font-mono text-[11px] text-[#FFEEC8]">{rejectMsg}</p> : null}
        </section>
      </div>

      {/* Pregúntale a tu programa (Zero-PII) + Consejo de comisiones */}
      <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-3">
        <h3 className="inline-flex items-center gap-2 text-sm font-bold text-[#FFEEC8]">
          <Bot className="h-4 w-4" /> Pregúntale a tu Programa (Solo lectura · Zero-PII)
        </h3>
        <div className="flex gap-2">
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ej: ¿Cuántos clics y alertas antifraude hay?" className="flex-1 rounded border border-[#2B2A26] bg-[#1A1A17] px-3 py-2 text-xs" />
          <button type="button" onClick={() => void askCopilot()} className="rounded bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807]">Consultar</button>
        </div>
        {aiAnswer ? <p className="rounded border border-[#2B2A26] bg-[#080807] p-3 font-mono text-xs text-[#FFEEC8]">{aiAnswer}</p> : null}
        <div className="grid gap-2 pt-2 md:grid-cols-3">
          {advice.map((c) => (
            <div key={c.vertical} className="rounded border border-[#2B2A26] bg-[#080807] p-3 text-xs">
              <div className="flex items-center justify-between font-bold">
                <span>{c.vertical}</span>
                <span className="font-mono text-[#FFEEC8]">{c.currentPct}% → {c.suggestedPct}%</span>
              </div>
              <p className="mt-1 text-[11px] text-[#BDBAB3]">{c.rationale}</p>
            </div>
          ))}
        </div>
        <p className="inline-flex items-center gap-1.5 text-[10px] font-mono text-[#BDBAB3]">
          <ShieldAlert className="h-3 w-3" /> Solo recomendación: ningún valor cambia hasta que el admin guarde manualmente.
        </p>
      </section>

      {/* RFC-005 · Bloque 8C.1 — Indicador de Clawbacks y Saldo Deudor */}
      <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#FFEEC8]">Ledger Inmutable de Clawbacks (Reembolsos &amp; Disputas Stripe)</h3>
          <p className="text-xs text-[#BDBAB3]">
            Los afiliados con saldo deudor quedan bloqueados automáticamente en exportación CSV / payouts hasta compensar la deuda.
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs">
          <span className="rounded border border-[#2B2A26] bg-[#1A1A17] px-3 py-1.5 text-[#FFFBF2]">
            Asientos: {clawbackCount}
          </span>
          <span
            className={`rounded border px-3 py-1.5 font-bold ${
              clawbackDebtCents > 0
                ? 'border-[#E5412D]/50 bg-[#E5412D]/15 text-[#E5412D]'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            Saldo deudor total: {(clawbackDebtCents / 100).toFixed(2)} €
          </span>
        </div>
      </section>

      {/* RFC-005 · Bloque 8C.3 — Remesas SEPA XML pain.001.001.03 (HITL 0%) */}
      <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#FFEEC8]">Remesas SEPA XML (pain.001.001.03) · Gate Fiscal NIF/CIF</h3>
            <p className="text-xs text-[#BDBAB3]">
              Exige KYC + NIF/CIF verificado + IBAN válido + sin freeze 72h + sin Escrow 48h + clawback 0,00 € + neto &ge; 50,00 €. Confirmación humana obligatoria (HITL 0%).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={sepaBusy}
              onClick={() => void runSepaBatch('PREVIEW')}
              className="rounded border border-[#FFEEC8]/40 px-3 py-2 text-xs font-semibold text-[#FFEEC8] disabled:opacity-50"
            >
              Previsualizar elegibles
            </button>
            <button
              type="button"
              disabled={sepaBusy}
              onClick={() => void runSepaBatch('GENERATE_SEPA_XML')}
              className="rounded bg-[#FFEEC8] px-3 py-2 text-xs font-bold text-[#080807] disabled:opacity-50"
            >
              Generar Remesa SEPA XML
            </button>
          </div>
        </div>
        {sepaMsg ? (
          <p className="rounded border border-[#2B2A26] bg-[#080807] px-3 py-2 font-mono text-xs text-[#FFEEC8]">
            {sepaMsg}
          </p>
        ) : null}
      </section>

      {/* RFC-005 · Bloque 8C.4 — Deal Registrations B2B/B2G y Alertas Antifraude en Tiempo Real */}
      <section className="rounded-xl border border-[#2B2A26] bg-[#11110F] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#FFEEC8]">Deal Registrations B2B/B2G &amp; Antifraude en Tiempo Real</h3>
          <p className="text-xs text-[#BDBAB3]">
            Protección 60–90 días con deduplicación SHA-256, alerta Art. 118 LCSP (&gt;14.250 €), detección de clic &lt;5s, ráfaga &gt;20/60s y Brand Bidding.
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs">
          <span className="rounded border border-[#2B2A26] bg-[#1A1A17] px-3 py-1.5 text-[#FFFBF2]">
            Deals: {dealsCount}
          </span>
          <span
            className={`rounded border px-3 py-1.5 font-bold ${
              fraudFlagsCount > 0
                ? 'border-[#E5412D]/50 bg-[#E5412D]/15 text-[#E5412D]'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            Alertas fraude abiertas: {fraudFlagsCount}
          </span>
        </div>
      </section>
    </div>
  );
}
