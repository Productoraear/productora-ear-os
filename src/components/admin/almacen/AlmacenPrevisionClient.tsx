'use client';

import React, { useState } from 'react';
import { Plus, TrendingUp, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';
import type { TreasuryAdvancedData } from '@/components/admin/almacen/AlmacenCajaClient';

export interface ConsignmentsOverviewData {
  readonly tenantId: string;
  readonly requests: Array<{ id: string; requestNumber: string; title: string; supplierName: string | null; quantity: number; estNetCents: number; status: string }>;
  readonly settlements: Array<{ id: string; settlementNumber: string; ownerName: string; grossRevenueCents: number; commissionBps: number; ownerShareCents: number; status: string }>;
  readonly customTypes: Array<{ id: string; code: string; name: string }>;
}

function fmtEur(cents: number): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format((cents || 0) / 100);
}

export function AlmacenPrevisionClient({
  initialForecast,
  initialConsignments,
  consignmentsApiBase = '/api/admin/almacen/consignaciones',
  embeddedInPortal = false,
}: {
  readonly initialForecast: TreasuryAdvancedData['forecast'];
  readonly initialConsignments: ConsignmentsOverviewData;
  readonly consignmentsApiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<ConsignmentsOverviewData>(initialConsignments);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [ownerName, setOwnerName] = useState('');
  const [grossEur, setGrossEur] = useState('1000');
  const [commPct, setCommPct] = useState('20');
  const [prTitle, setPrTitle] = useState('');
  const [prEur, setPrEur] = useState('350');

  async function reload(): Promise<void> {
    const res = await fetch(consignmentsApiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) setData({ tenantId: json.tenantId, requests: json.requests ?? [], settlements: json.settlements ?? [], customTypes: json.customTypes ?? [] });
    }
  }

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Liquidez & Compras</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <TrendingUp strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Previsión 30/60/90d & Consignaciones
            </h1>
            <AlmacenSubNav active="prevision" />
          </header>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] px-4 py-2.5 text-[13px]">
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-4">
          <div className="border border-black/15 bg-[#050609] p-4 text-[#FFFFFF]">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#FFFFFF]/70">Liquidez actual</p>
            <p className="mt-2 font-mono text-[24px] font-semibold">{fmtEur(initialForecast.currentCashCents)}</p>
          </div>
          {initialForecast.buckets.map((b) => (
            <div key={b.days} className="border border-black/10 bg-[#F9F9F9] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Horizonte {b.days} días</p>
              <p className={`mt-2 font-mono text-[22px] font-semibold ${b.netCents < 0 ? 'text-[#E5412D]' : 'text-[#050609]'}`}>{fmtEur(b.netCents)}</p>
              <p className="mt-1 font-mono text-[10px] text-[#52565E]">+{fmtEur(b.inflowsCents)} / -{fmtEur(b.outflowsCents)}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3 border border-black/15 p-5">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Liquidaciones de consignación ({data.settlements.length})</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!ownerName.trim()) return;
                const res = await fetch(consignmentsApiBase, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  signal: AbortSignal.timeout(8000),
                  body: JSON.stringify({
                    action: 'settlement',
                    data: {
                      ownerName: ownerName.trim(),
                      grossRevenueCents: Math.max(100, Math.round((Number(grossEur.replace(',', '.')) || 0) * 100)),
                      commissionBps: Math.max(0, Math.min(10000, Math.round((Number(commPct) || 20) * 100))),
                    },
                  }),
                });
                if (res.ok) { setOwnerName(''); await reload(); setFeedback({ kind: 'ok', text: 'Consignación liquidada y factura de proveedor creada.' }); }
              }}
              className="grid gap-2 sm:grid-cols-5"
            >
              <input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Propietario" className="rounded-[2px] border border-black/15 px-2.5 py-1.5 text-[12px] sm:col-span-2" />
              <input value={grossEur} onChange={(e) => setGrossEur(e.target.value)} placeholder="Bruto €" className="rounded-[2px] border border-black/15 px-2 py-1.5 font-mono text-[12px]" />
              <input value={commPct} onChange={(e) => setCommPct(e.target.value)} placeholder="% Com." aria-label="Porcentaje de comisión" className="rounded-[2px] border border-black/15 px-2 py-1.5 font-mono text-[12px]" />
              <button type="submit" className="cursor-pointer rounded-[2px] bg-[#E5412D] px-3 py-1.5 font-mono text-[10px] uppercase text-[#FFFFFF]">Liquidar</button>
            </form>
            <ul className="space-y-1.5 text-[12px]">
              {data.settlements.map((s) => (
                <li key={s.id} className="flex items-center justify-between border-b border-black/5 py-1.5">
                  <span><strong className="font-mono">{s.settlementNumber}</strong> · {s.ownerName}</span>
                  <span className="font-mono">{fmtEur(s.ownerShareCents)} ({s.status})</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 border border-black/15 p-5">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Solicitudes de compra ({data.requests.length})</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!prTitle.trim()) return;
                const res = await fetch(consignmentsApiBase, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  signal: AbortSignal.timeout(8000),
                  body: JSON.stringify({
                    action: 'purchase_request',
                    data: { title: prTitle.trim(), estNetCents: Math.max(0, Math.round((Number(prEur.replace(',', '.')) || 0) * 100)) },
                  }),
                });
                if (res.ok) { setPrTitle(''); await reload(); setFeedback({ kind: 'ok', text: 'Solicitud de compra registrada.' }); }
              }}
              className="grid gap-2 sm:grid-cols-4"
            >
              <input required value={prTitle} onChange={(e) => setPrTitle(e.target.value)} placeholder="Material necesario" className="rounded-[2px] border border-black/15 px-2.5 py-1.5 text-[12px] sm:col-span-2" />
              <input value={prEur} onChange={(e) => setPrEur(e.target.value)} placeholder="Est. €" className="rounded-[2px] border border-black/15 px-2 py-1.5 font-mono text-[12px]" />
              <button type="submit" className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#050609] px-3 py-1.5 font-mono text-[10px] uppercase text-[#FFFFFF]">
                <Plus className="h-3 w-3" /> Solicitar
              </button>
            </form>
            <ul className="space-y-1.5 text-[12px]">
              {data.requests.map((r) => (
                <li key={r.id} className="flex items-center justify-between border-b border-black/5 py-1.5">
                  <span><strong className="font-mono">{r.requestNumber}</strong> · {r.title}</span>
                  <span className="font-mono uppercase text-[10px]">{r.status}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
