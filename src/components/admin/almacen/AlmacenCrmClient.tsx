'use client';

import React, { useState } from 'react';
import { Kanban, Plus, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface CrmOverviewData {
  readonly tenantId: string;
  readonly pipelines: Array<{
    id: string;
    name: string;
    stages: Array<{ id: string; name: string; color: string; position: number; probabilityPct: number; isWonStage: boolean; isLostStage: boolean }>;
  }>;
  readonly contacts: Array<{ id: string; name: string }>;
  readonly opportunities: Array<{
    id: string;
    identifier: string;
    title: string;
    status: string;
    stageId: string;
    pipelineId: string;
    contactName: string | null;
    amountCents: number;
    effectiveProbabilityPct: number;
    weightedAmountCents: number;
    source: string;
  }>;
  readonly summary: { openCount: number; wonCount: number; totalPipelineCents: number; totalWeightedCents: number; wonCents: number };
}

function fmtEur(cents: number): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format((cents || 0) / 100);
}

export function AlmacenCrmClient({
  initialData,
  apiBase = '/api/admin/almacen/crm',
  embeddedInPortal = false,
}: {
  readonly initialData: CrmOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<CrmOverviewData>(initialData);
  const [title, setTitle] = useState('');
  const [contactName, setContactName] = useState('');
  const [amountEur, setAmountEur] = useState('2500');
  const [feedback, setFeedback] = useState<string | null>(null);

  const pipeline = data.pipelines[0];

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) setData(json);
    }
  }

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Comercial · Embudo</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <Kanban strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Oportunidades & Pipeline
            </h1>
            <AlmacenSubNav active="crm" />
          </header>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] px-4 py-2.5 text-[13px]">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-4">
          <div className="border border-black/15 bg-[#050609] p-4 text-[#FFFFFF]">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#FFFFFF]/70">Pipeline abierto</p>
            <p className="mt-2 font-mono text-[22px] font-semibold">{fmtEur(data.summary.totalPipelineCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Previsión ponderada</p>
            <p className="mt-2 font-mono text-[22px] font-semibold text-[#E5412D]">{fmtEur(data.summary.totalWeightedCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Ganado</p>
            <p className="mt-2 font-mono text-[22px] font-semibold">{fmtEur(data.summary.wonCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Abiertas / Ganadas</p>
            <p className="mt-2 font-mono text-[22px] font-semibold">{data.summary.openCount} / {data.summary.wonCount}</p>
          </div>
        </section>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim()) return;
            const res = await fetch(apiBase, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(8000),
              body: JSON.stringify({
                title: title.trim(),
                contactName: contactName.trim() || undefined,
                amountCents: Math.max(0, Math.round((Number(amountEur.replace(',', '.')) || 0) * 100)),
              }),
            });
            if (res.ok) { setTitle(''); setContactName(''); await reload(); setFeedback('Oportunidad creada en el embudo.'); }
          }}
          className="grid gap-2 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-5"
        >
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título de oportunidad" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px] sm:col-span-2" />
          <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Cliente / Empresa" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <input value={amountEur} onChange={(e) => setAmountEur(e.target.value)} placeholder="Importe €" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
          <button type="submit" className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus className="h-3.5 w-3.5" /> Nueva
          </button>
        </form>

        {pipeline ? (
          <section className="grid gap-3 overflow-x-auto lg:grid-cols-6">
            {pipeline.stages.map((st) => {
              const items = data.opportunities.filter((o) => o.stageId === st.id);
              return (
                <div key={st.id} className="min-w-[190px] space-y-2 border border-black/15 bg-[#F9F9F9] p-3">
                  <div className="flex items-center justify-between border-b border-black/10 pb-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em]">{st.name}</span>
                    <span className="font-mono text-[10px] text-[#52565E]">{items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map((opp) => (
                      <div key={opp.id} className="space-y-1.5 border border-black/10 bg-[#FFFFFF] p-2.5 text-[12px]">
                        <p className="font-mono text-[10px] text-[#52565E]">{opp.identifier} · {opp.effectiveProbabilityPct}%</p>
                        <p className="font-medium leading-snug">{opp.title}</p>
                        <p className="font-mono text-[11px] font-semibold">{fmtEur(opp.amountCents)}</p>
                        <select
                          aria-label="Mover etapa"
                          value={opp.stageId}
                          onChange={async (e) => {
                            const res = await fetch(apiBase, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              signal: AbortSignal.timeout(8000),
                              body: JSON.stringify({ id: opp.id, stageId: e.target.value }),
                            });
                            if (res.ok) { await reload(); setFeedback('Etapa actualizada y valor ponderado recalculado.'); }
                          }}
                          className="w-full rounded-[2px] border border-black/15 bg-[#F9F9F9] px-1.5 py-1 font-mono text-[10px]"
                        >
                          {pipeline.stages.map((opt) => <option key={opt.id} value={opt.id}>{opt.name}</option>)}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        ) : null}
      </div>
    </div>
  );
}
