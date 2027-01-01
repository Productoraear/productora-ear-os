'use client';

import React, { useState } from 'react';
import { Check, Play, Plus, Sparkles } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface AiSkillsOverviewData {
  readonly tenantId: string;
  readonly skills: Array<{ id: string; slashCommand: string; description: string | null; prompt: string; isSystem: boolean }>;
  readonly proposals: Array<{ id: string; slashCommand: string; summary: string; status: string; createdAt: string }>;
}

export function AlmacenAjustesIaClient({
  initialData,
  apiBase = '/api/admin/almacen/skills',
  embeddedInPortal = false,
}: {
  readonly initialData: AiSkillsOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState(initialData);
  const [slashCommand, setSlashCommand] = useState('/resumen');
  const [description, setDescription] = useState('');
  const [prompt, setPrompt] = useState('');

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) setData(json);
    }
  }

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-6xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Asistente Operativo · Revisión Humana</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[30px] font-semibold leading-none tracking-[-0.03em]">
              <Sparkles strokeWidth={1.5} className="h-6 w-6 text-[#E5412D]" />
              Skills /comando
            </h1>
            <AlmacenSubNav active="analitica" />
          </header>
        ) : null}

        {!embeddedInPortal ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch(apiBase, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(8000),
                body: JSON.stringify({ action: 'skill', data: { slashCommand: slashCommand.trim(), description: description.trim() || undefined, prompt: prompt.trim() } }),
              });
              if (res.ok) { setDescription(''); setPrompt(''); await reload(); }
            }}
            className="grid gap-2 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-4"
          >
            <input required value={slashCommand} onChange={(e) => setSlashCommand(e.target.value)} placeholder="/comando" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descripción (opcional)" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
            <input required value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Instrucción del comando" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
            <button type="submit" className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
              <Plus className="h-3.5 w-3.5" /> Crear
            </button>
          </form>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-2">
          {data.skills.map((s) => (
            <div key={s.id} className="flex items-start justify-between gap-3 border border-black/15 bg-[#F9F9F9] p-4">
              <div>
                <p className="font-mono text-[13px] font-semibold text-[#E5412D]">{s.slashCommand}</p>
                <p className="mt-1 text-[12px] text-[#52565E]">{s.description ?? s.prompt}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(apiBase, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: AbortSignal.timeout(8000),
                    body: JSON.stringify(embeddedInPortal ? { slashCommand: s.slashCommand } : { action: 'run', data: { slashCommand: s.slashCommand } }),
                  });
                  if (res.ok) await reload();
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#050609] px-3 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]"
              >
                <Play className="h-3 w-3" /> Ejecutar
              </button>
            </div>
          ))}
        </section>

        <section className="space-y-2 border border-black/15 p-4">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Propuestas generadas ({data.proposals.length})</h2>
          {data.proposals.map((p) => (
            <div key={p.id} className="flex items-center justify-between border-b border-black/5 py-2 text-[13px]">
              <div>
                <span className="font-mono text-[11px] text-[#E5412D]">{p.slashCommand}</span> · {p.summary}
              </div>
              {p.status === 'pending' && !embeddedInPortal ? (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(apiBase, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      signal: AbortSignal.timeout(8000),
                      body: JSON.stringify({ action: 'apply', proposalId: p.id }),
                    });
                    await reload();
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#15803D] px-3 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]"
                >
                  <Check className="h-3 w-3" /> Aplicar
                </button>
              ) : (
                <span className="font-mono text-[10px] uppercase text-[#52565E]">{p.status}</span>
              )}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
