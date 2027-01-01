'use client';

import React, { useState } from 'react';
import { Briefcase, Plus, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface ServicesOverviewData {
  readonly tenantId: string;
  readonly services: Array<{ id: string; name: string; category: string; unitPriceCents: number; internalCostCents: number; showInPlanner: boolean; includeInPrice: boolean }>;
  readonly internalServices: Array<{ id: string; name: string; defaultMinutes: number; showInPlanner: boolean }>;
}

function fmtEur(cents: number): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format((cents || 0) / 100);
}

export function AlmacenServiciosClient({
  initialData,
  apiBase = '/api/admin/almacen/servicios',
  embeddedInPortal = false,
}: {
  readonly initialData: ServicesOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<ServicesOverviewData>(initialData);
  const [name, setName] = useState('');
  const [priceEur, setPriceEur] = useState('180');
  const [costEur, setCostEur] = useState('90');
  const [intName, setIntName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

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
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Catálogo Operativo</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <Briefcase strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Servicios & Tareas Internas
            </h1>
            <AlmacenSubNav active="servicios" />
          </header>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] px-4 py-2.5 text-[13px]">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        ) : null}

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3 border border-black/15 p-5">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Servicios facturables ({data.services.length})</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!name.trim()) return;
                const res = await fetch(apiBase, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  signal: AbortSignal.timeout(8000),
                  body: JSON.stringify({
                    action: 'service',
                    data: {
                      name: name.trim(),
                      unitPriceCents: Math.max(0, Math.round((Number(priceEur.replace(',', '.')) || 0) * 100)),
                      internalCostCents: Math.max(0, Math.round((Number(costEur.replace(',', '.')) || 0) * 100)),
                    },
                  }),
                });
                if (res.ok) { setName(''); await reload(); setFeedback('Servicio añadido al catálogo.'); }
              }}
              className="grid gap-2 sm:grid-cols-4"
            >
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Montaje escenario" className="rounded-[2px] border border-black/15 px-2.5 py-1.5 text-[12px] sm:col-span-2" />
              <input value={priceEur} onChange={(e) => setPriceEur(e.target.value)} placeholder="PVP €" className="rounded-[2px] border border-black/15 px-2 py-1.5 font-mono text-[12px]" />
              <input value={costEur} onChange={(e) => setCostEur(e.target.value)} placeholder="Coste €" className="rounded-[2px] border border-black/15 px-2 py-1.5 font-mono text-[12px]" />
              <button type="submit" className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-1.5 font-mono text-[10px] uppercase text-[#FFFFFF] sm:col-span-4">
                <Plus className="h-3 w-3" /> Añadir servicio
              </button>
            </form>
            <ul className="divide-y divide-black/5 text-[12px]">
              {data.services.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2">
                  <span>{s.name}</span>
                  <span className="font-mono">{fmtEur(s.unitPriceCents)} / coste {fmtEur(s.internalCostCents)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 border border-black/15 p-5">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Servicios internos ({data.internalServices.length})</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!intName.trim()) return;
                const res = await fetch(apiBase, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  signal: AbortSignal.timeout(8000),
                  body: JSON.stringify({ action: 'internal', data: { name: intName.trim(), defaultMinutes: 90 } }),
                });
                if (res.ok) { setIntName(''); await reload(); setFeedback('Servicio interno creado.'); }
              }}
              className="flex gap-2"
            >
              <input required value={intName} onChange={(e) => setIntName(e.target.value)} placeholder="Limpieza y chequeo almacén" className="flex-1 rounded-[2px] border border-black/15 px-2.5 py-1.5 text-[12px]" />
              <button type="submit" className="cursor-pointer rounded-[2px] bg-[#050609] px-3 py-1.5 font-mono text-[10px] uppercase text-[#FFFFFF]">Crear</button>
            </form>
            <ul className="divide-y divide-black/5 text-[12px]">
              {data.internalServices.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2">
                  <span>{s.name}</span>
                  <span className="font-mono text-[#52565E]">{s.defaultMinutes} min</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
