'use client';

import React, { useState } from 'react';
import { FileEdit } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export function AlmacenAjustesFormulariosClient({ initialForms }: { readonly initialForms: Array<{ id: string; entityType: string; visibleFieldsJson: unknown; requiredFieldsJson: unknown }> }): React.JSX.Element {
  const [forms, setForms] = useState(initialForms);
  const [entityType, setEntityType] = useState('order');
  const [visibleCsv, setVisibleCsv] = useState('name,contact,startDate,endDate');
  const [requiredCsv, setRequiredCsv] = useState('name,startDate');

  return (
    <div className="min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="border-b border-black/10 pb-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Ajustes · Altas Configurables</p>
          <h1 className="mt-1 flex items-center gap-2.5 text-[30px] font-semibold leading-none tracking-[-0.03em]">
            <FileEdit strokeWidth={1.5} className="h-6 w-6 text-[#E5412D]" />
            Formularios de Creación
          </h1>
          <AlmacenSubNav active="archivos" />
        </header>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/admin/almacen/meta', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(8000),
              body: JSON.stringify({
                action: 'creation_form',
                data: {
                  entityType,
                  visibleFields: visibleCsv.split(',').map((s) => s.trim()).filter(Boolean),
                  requiredFields: requiredCsv.split(',').map((s) => s.trim()).filter(Boolean),
                },
              }),
            });
            if (res.ok) {
              const json = await res.json();
              if (json.ok && json.item) setForms((prev) => [...prev.filter((x) => x.entityType !== json.item.entityType), json.item]);
            }
          }}
          className="grid gap-3 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-4"
        >
          <select value={entityType} onChange={(e) => setEntityType(e.target.value)} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 font-mono text-[11px]">
            {['order','project','item','space','vehicle','contact','opportunity','task'].map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <input value={visibleCsv} onChange={(e) => setVisibleCsv(e.target.value)} placeholder="Campos visibles (coma)" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <input value={requiredCsv} onChange={(e) => setRequiredCsv(e.target.value)} placeholder="Obligatorios (coma)" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <button type="submit" className="cursor-pointer rounded-[2px] bg-[#050609] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">Guardar</button>
        </form>

        <div className="divide-y divide-black/10 border border-black/15">
          {forms.map((f) => (
            <div key={f.id} className="flex items-center justify-between px-4 py-2.5 text-[12px]">
              <span className="font-mono font-semibold uppercase">{f.entityType}</span>
              <span className="text-[#52565E]">Visibles: {Array.isArray(f.visibleFieldsJson) ? f.visibleFieldsJson.length : 0} · Obligatorios: {Array.isArray(f.requiredFieldsJson) ? f.requiredFieldsJson.length : 0}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
