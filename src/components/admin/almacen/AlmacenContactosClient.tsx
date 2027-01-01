'use client';

import React, { useState } from 'react';
import { Contact2, Plus, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface ContactsOverviewData {
  readonly tenantId: string;
  readonly contacts: Array<{
    id: string;
    contactType: string;
    name: string;
    nif: string | null;
    roles: string[];
    status: string;
    billingEmail: string | null;
    phones: string[];
    relatedContacts: Array<{ id: string; fullName: string; position: string | null }>;
  }>;
}

export function AlmacenContactosClient({
  initialData,
  apiBase = '/api/admin/almacen/contactos',
  embeddedInPortal = false,
}: {
  readonly initialData: ContactsOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<ContactsOverviewData>(initialData);
  const [name, setName] = useState('');
  const [nif, setNif] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'client' | 'provider' | 'lead'>('client');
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
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Comercial · Directorio</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <Contact2 strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Contactos & Empresas
            </h1>
            <AlmacenSubNav active="contactos" />
          </header>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] px-4 py-2.5 text-[13px]">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        ) : null}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const res = await fetch(apiBase, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(8000),
              body: JSON.stringify({
                name: name.trim(),
                nif: nif.trim() || undefined,
                billingEmail: email.trim() || undefined,
                roles: [role],
              }),
            });
            if (res.ok) { setName(''); setNif(''); setEmail(''); await reload(); setFeedback('Contacto creado.'); }
          }}
          className="grid gap-2 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-5"
        >
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre o razón social" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <input value={nif} onChange={(e) => setNif(e.target.value)} placeholder="NIF / CIF" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="correo@empresa.es" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <select value={role} onChange={(e) => setRole(e.target.value as 'client' | 'provider' | 'lead')} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 text-[12px]">
            <option value="client">Cliente</option>
            <option value="provider">Proveedor</option>
            <option value="lead">Contacto potencial</option>
          </select>
          <button type="submit" className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#050609] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus className="h-3.5 w-3.5" /> Añadir
          </button>
        </form>

        <section className="overflow-x-auto border border-black/15">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
              <tr>
                <th className="px-4 py-2.5">Nombre</th>
                <th className="px-4 py-2.5">NIF</th>
                <th className="px-4 py-2.5">Roles</th>
                <th className="px-4 py-2.5">Correo</th>
                <th className="px-4 py-2.5">Relacionados</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {data.contacts.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-2.5 font-medium">{c.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{c.nif ?? '—'}</td>
                  <td className="px-4 py-2.5 font-mono text-[10px] uppercase">{c.roles.join(', ')}</td>
                  <td className="px-4 py-2.5 text-[12px] text-[#52565E]">{c.billingEmail ?? '—'}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{c.relatedContacts.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
