'use client';

import React, { useState } from 'react';
import { Plus, Sliders } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface MetaCustomFieldRow {
  readonly id: string;
  readonly key: string;
  readonly label: string;
  readonly fieldType: string;
  readonly applyAt: string;
  readonly isRequired: boolean;
}

export function AlmacenAjustesCamposClient({ initialFields }: { readonly initialFields: MetaCustomFieldRow[] }): React.JSX.Element {
  const [fields, setFields] = useState(initialFields);
  const [key, setKey] = useState('');
  const [label, setLabel] = useState('');
  const [fieldType, setFieldType] = useState('text');
  const [applyAt, setApplyAt] = useState('order');

  return (
    <div className="min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="border-b border-black/10 pb-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Ajustes · 12 tipos × 27 entidades</p>
          <h1 className="mt-1 flex items-center gap-2.5 text-[30px] font-semibold leading-none tracking-[-0.03em]">
            <Sliders strokeWidth={1.5} className="h-6 w-6 text-[#E5412D]" />
            Campos Personalizados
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
              body: JSON.stringify({ action: 'custom_field', data: { key: key.trim().toLowerCase(), label: label.trim(), fieldType, applyAt } }),
            });
            if (res.ok) {
              const json = await res.json();
              if (json.ok && json.item) setFields((prev) => [...prev, json.item]);
              setKey(''); setLabel('');
            }
          }}
          className="grid gap-2 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-5"
        >
          <input required value={key} onChange={(e) => setKey(e.target.value)} placeholder="clave_snake_case" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
          <input required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Etiqueta visible" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <select value={fieldType} onChange={(e) => setFieldType(e.target.value)} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 font-mono text-[11px]">
            {['text','multitext','number','dropdown','checkbox','radio','date','contact','item','space','staff_member','vehicle'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={applyAt} onChange={(e) => setApplyAt(e.target.value)} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 font-mono text-[11px]">
            {['order','project','item','serialized_item','kit','space','vehicle','staff','service','contact','opportunity','quote','proforma','contract','invoice','credit_note','waybill','incident','repair_ticket','purchase_order','supplier_invoice','task'].map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <button type="submit" className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus className="h-3.5 w-3.5" /> Añadir
          </button>
        </form>

        <div className="divide-y divide-black/10 border border-black/15">
          {fields.map((f) => (
            <div key={f.id} className="flex items-center justify-between px-4 py-2.5 text-[13px]">
              <span><strong>{f.label}</strong> <span className="font-mono text-[11px] text-[#52565E]">({f.key})</span></span>
              <span className="font-mono text-[10px] uppercase">{f.fieldType} · {f.applyAt}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
