'use client';

import React, { useState } from 'react';
import { Plus, Tag } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export function AlmacenAjustesEtiquetasClient({ initialTags }: { readonly initialTags: Array<{ id: string; name: string; color: string; scope: string; assignmentsCount: number }> }): React.JSX.Element {
  const [tags, setTags] = useState(initialTags);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#E5412D');

  return (
    <div className="min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="border-b border-black/10 pb-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Ajustes · Clasificación Transversal</p>
          <h1 className="mt-1 flex items-center gap-2.5 text-[30px] font-semibold leading-none tracking-[-0.03em]">
            <Tag strokeWidth={1.5} className="h-6 w-6 text-[#E5412D]" />
            Etiquetas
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
              body: JSON.stringify({ action: 'tag', data: { name: name.trim(), color, scope: 'global' } }),
            });
            if (res.ok) {
              const json = await res.json();
              if (json.ok && json.item) setTags((prev) => [...prev, { ...json.item, assignmentsCount: 0 }]);
              setName('');
            }
          }}
          className="flex flex-wrap gap-2 border border-black/15 bg-[#F9F9F9] p-4"
        >
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de etiqueta" className="flex-1 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 cursor-pointer border border-black/15" />
          <button type="submit" className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus className="h-3.5 w-3.5" /> Crear
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <span key={t.id} className="inline-flex items-center gap-2 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-3 py-1.5 text-[12px]">
              <span className="h-2.5 w-2.5 rounded-none" style={{ backgroundColor: t.color }} />
              {t.name}
              <span className="font-mono text-[10px] text-[#52565E]">({t.assignmentsCount})</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
