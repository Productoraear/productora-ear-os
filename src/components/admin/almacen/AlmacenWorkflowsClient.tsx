'use client';

import React, { useState } from 'react';
import { Play, Workflow, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface WorkflowsOverviewData {
  readonly tenantId: string;
  readonly templatesCount: number;
  readonly templates: ReadonlyArray<{ id: string; index: number; category: string; name: string; triggerType: string; description: string }>;
  readonly workflows: Array<{ id: string; name: string; triggerType: string; isActive: boolean; lastRunAt: string | null }>;
  readonly runs: Array<{ id: string; status: string; durationMs: number; startedAt: string; errorMessage: string | null; workflow: { name: string } }>;
  readonly failingCount: number;
}

export function AlmacenWorkflowsClient({
  initialData,
  embeddedInPortal = false,
}: {
  readonly initialData: WorkflowsOverviewData;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<WorkflowsOverviewData>(initialData);
  const [tab, setTab] = useState<'active' | 'templates' | 'runs'>('templates');
  const [feedback, setFeedback] = useState<string | null>(null);

  async function reload(): Promise<void> {
    const res = await fetch('/api/admin/almacen/workflows', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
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
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Automatización · 7 Triggers · 68 Plantillas</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <Workflow strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Motor de Workflows
            </h1>
            <AlmacenSubNav active="workflows" />
          </header>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] px-4 py-2.5 text-[13px]">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setTab('templates')} className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase ${tab === 'templates' ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]' : 'border-black/15 bg-[#FFFFFF]'}`}>
            Plantillas ({data.templatesCount})
          </button>
          <button type="button" onClick={() => setTab('active')} className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase ${tab === 'active' ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]' : 'border-black/15 bg-[#FFFFFF]'}`}>
            Activos ({data.workflows.length})
          </button>
          <button type="button" onClick={() => setTab('runs')} className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase ${tab === 'runs' ? 'border-[#E5412D] bg-[#E5412D] text-[#FFFFFF]' : 'border-black/15 bg-[#FFFFFF]'}`}>
            Ejecuciones ({data.runs.length} · {data.failingCount} fallidas)
          </button>
        </div>

        {tab === 'templates' ? (
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.templates.map((tpl) => (
              <div key={tpl.id} className="flex flex-col justify-between border border-black/15 bg-[#F9F9F9] p-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#E5412D]">{tpl.category} · {tpl.triggerType}</p>
                  <p className="mt-1 font-semibold text-[14px]">{tpl.name}</p>
                  <p className="mt-1 text-[12px] text-[#52565E]">{tpl.description}</p>
                </div>
                {!embeddedInPortal ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/admin/almacen/workflows', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        signal: AbortSignal.timeout(8000),
                        body: JSON.stringify({ action: 'instantiate', templateId: tpl.id }),
                      });
                      if (res.ok) { await reload(); setTab('active'); setFeedback(`Plantilla "${tpl.name}" activada.`); }
                    }}
                    className="mt-3 cursor-pointer self-start rounded-[2px] border border-[#050609] bg-[#FFFFFF] px-3 py-1 font-mono text-[10px] uppercase hover:bg-[#050609] hover:text-[#FFFFFF]"
                  >
                    Activar
                  </button>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}

        {tab === 'active' ? (
          <div className="divide-y divide-black/10 border border-black/15">
            {data.workflows.map((wf) => (
              <div key={wf.id} className="flex items-center justify-between px-4 py-3 text-[13px]">
                <div>
                  <p className="font-medium">{wf.name}</p>
                  <p className="font-mono text-[10px] uppercase text-[#52565E]">{wf.triggerType}</p>
                </div>
                {!embeddedInPortal ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/admin/almacen/workflows', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        signal: AbortSignal.timeout(8000),
                        body: JSON.stringify({ action: 'run', workflowId: wf.id }),
                      });
                      if (res.ok) { await reload(); setFeedback(`Ejecutado "${wf.name}".`); }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]"
                  >
                    <Play className="h-3 w-3" /> Ejecutar
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'runs' ? (
          <div className="divide-y divide-black/10 border border-black/15">
            {data.runs.map((r) => (
              <div key={r.id} className="flex items-center justify-between px-4 py-2.5 text-[12px]">
                <span>{r.workflow.name} · <span className="font-mono text-[10px] text-[#52565E]">{r.durationMs} ms</span></span>
                <span className={`font-mono text-[10px] uppercase ${r.status === 'failed' ? 'text-[#E5412D]' : 'text-[#15803D]'}`}>{r.status}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
