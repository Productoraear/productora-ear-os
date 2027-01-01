'use client';

import React, { useState } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface ApiKeysOverviewData {
  readonly scopesCount: number;
  readonly operationsCount: number;
  readonly mcpToolsCount: number;
  readonly keys: Array<{ id: string; name: string; prefix: string; rateLimitPerMin: number; isActive: boolean; createdAt: string }>;
}

export function AlmacenAjustesApiClient({ initialData }: { readonly initialData: ApiKeysOverviewData }): React.JSX.Element {
  const [data, setData] = useState(initialData);
  const [name, setName] = useState('');
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="border-b border-black/10 pb-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Desarrolladores · API v1 & MCP</p>
          <h1 className="mt-1 flex items-center gap-2.5 text-[30px] font-semibold leading-none tracking-[-0.03em]">
            <KeyRound strokeWidth={1.5} className="h-6 w-6 text-[#E5412D]" />
            Claves API & Herramientas MCP
          </h1>
          <AlmacenSubNav active="workflows" />
        </header>

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase text-[#52565E]">Scopes granulares</p>
            <p className="mt-1 font-mono text-[24px] font-semibold">{data.scopesCount}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase text-[#52565E]">Operaciones REST v1</p>
            <p className="mt-1 font-mono text-[24px] font-semibold">{data.operationsCount}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase text-[#52565E]">Herramientas MCP</p>
            <p className="mt-1 font-mono text-[24px] font-semibold">{data.mcpToolsCount}</p>
          </div>
        </section>

        {createdSecret ? (
          <div className="border border-[#E5412D] bg-[#FFF5F3] p-4 font-mono text-[12px]">
            Guarda esta clave ahora (no volverá a mostrarse): <strong>{createdSecret}</strong>
          </div>
        ) : null}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/admin/almacen/api-keys', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(8000),
              body: JSON.stringify({ name: name.trim(), scopes: ['orders:read', 'items:read', 'invoices:read', 'workflows:execute'] }),
            });
            if (res.ok) {
              const json = await res.json();
              if (json.ok && json.key) {
                setCreatedSecret(json.key.plaintextKey);
                setName('');
                setData((prev) => ({ ...prev, keys: [{ id: json.key.id, name: json.key.name, prefix: json.key.prefix, rateLimitPerMin: json.key.rateLimitPerMin, isActive: true, createdAt: new Date().toISOString() }, ...prev.keys] }));
              }
            }
          }}
          className="flex gap-2 border border-black/15 bg-[#F9F9F9] p-4"
        >
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la clave (ej. Integración contabilidad)" className="flex-1 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <button type="submit" className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus className="h-3.5 w-3.5" /> Crear clave
          </button>
        </form>

        <div className="divide-y divide-black/10 border border-black/15">
          {data.keys.map((k) => (
            <div key={k.id} className="flex items-center justify-between px-4 py-2.5 text-[13px]">
              <span><strong>{k.name}</strong> <span className="font-mono text-[11px] text-[#52565E]">{k.prefix}…</span></span>
              <span className="font-mono text-[10px] uppercase">{k.isActive ? `${k.rateLimitPerMin} rpm` : 'Revocada'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
