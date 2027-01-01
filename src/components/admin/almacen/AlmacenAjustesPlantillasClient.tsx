'use client';

import React, { useState } from 'react';
import { FileCode2, Link2 } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export function AlmacenAjustesPlantillasClient({
  initialTemplates,
  initialIntegrations,
}: {
  readonly initialTemplates: Array<{ id: string; docType: string; name: string; accentHex: string }>;
  readonly initialIntegrations: Array<{ id: string; provider: string; status: string }>;
}): React.JSX.Element {
  const [templates, setTemplates] = useState(initialTemplates);
  const [integrations, setIntegrations] = useState(initialIntegrations);
  const [name, setName] = useState('');
  const [docType, setDocType] = useState('invoice');

  return (
    <div className="min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="border-b border-black/10 pb-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Ajustes · Documentos & Contabilidad</p>
          <h1 className="mt-1 flex items-center gap-2.5 text-[30px] font-semibold leading-none tracking-[-0.03em]">
            <FileCode2 strokeWidth={1.5} className="h-6 w-6 text-[#E5412D]" />
            Plantillas PDF & Integraciones
          </h1>
          <AlmacenSubNav active="analitica" />
        </header>

        <section className="space-y-3 border border-black/15 p-5">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Plantillas de documento</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/admin/almacen/analytics', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(8000),
                body: JSON.stringify({ action: 'template', data: { docType, name: name.trim(), accentHex: '#E5412D' } }),
              });
              if (res.ok) {
                const json = await res.json();
                if (json.ok && json.item) setTemplates((prev) => [...prev, json.item]);
                setName('');
              }
            }}
            className="flex flex-wrap gap-2"
          >
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className="rounded-[2px] border border-black/15 px-2.5 py-2 font-mono text-[11px]">
              {['quote','proforma','contract','invoice','credit_note','waybill'].map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de plantilla" className="flex-1 rounded-[2px] border border-black/15 px-2.5 py-2 text-[12px]" />
            <button type="submit" className="cursor-pointer rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">Guardar</button>
          </form>
          <ul className="divide-y divide-black/5 text-[13px]">
            {templates.map((t) => (
              <li key={t.id} className="flex justify-between py-2">
                <span>{t.name}</span>
                <span className="font-mono text-[10px] uppercase text-[#52565E]">{t.docType}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          {(['xero', 'holded', 'quickbooks'] as const).map((provider) => {
            const current = integrations.find((i) => i.provider === provider);
            const connected = current?.status === 'connected';
            return (
              <div key={provider} className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] p-4">
                <div>
                  <p className="flex items-center gap-1.5 font-mono text-[12px] font-semibold uppercase"><Link2 className="h-3.5 w-3.5 text-[#E5412D]" /> {provider}</p>
                  <p className="font-mono text-[10px] text-[#52565E]">{connected ? 'Conectado' : 'Desconectado'}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const nextStatus = connected ? 'disconnected' : 'connected';
                    const res = await fetch('/api/admin/almacen/analytics', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      signal: AbortSignal.timeout(8000),
                      body: JSON.stringify({ action: 'integration', data: { provider, status: nextStatus } }),
                    });
                    if (res.ok) {
                      const json = await res.json();
                      if (json.ok && json.item) {
                        setIntegrations((prev) => [...prev.filter((i) => i.provider !== provider), json.item]);
                      }
                    }
                  }}
                  className="cursor-pointer rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-1 font-mono text-[10px] uppercase"
                >
                  {connected ? 'Desconectar' : 'Conectar'}
                </button>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
