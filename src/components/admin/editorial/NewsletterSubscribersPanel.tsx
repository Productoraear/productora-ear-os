'use client';

import React, { useMemo, useState } from 'react';
import type { AdminNewsletterSubscriberItem } from './types';

interface NewsletterSubscribersPanelProps {
  items: AdminNewsletterSubscriberItem[];
}

export function NewsletterSubscribersPanel({
  items,
}: NewsletterSubscribersPanelProps): React.JSX.Element {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (row) =>
        row.email.toLowerCase().includes(q) ||
        row.sourceRoute.toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <section className="border border-zinc-800 bg-zinc-950/80 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#FFEEC8]">
            Suscriptores Newsletter ({items.length})
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Registro auditable con consentimiento RGPD y ruta de origen.
          </p>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrar por email o ruta..."
          className="bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs text-white w-64"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="p-4 border border-zinc-800 bg-zinc-950 text-xs text-zinc-400">
          Sin suscriptores para el filtro actual.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400 font-mono uppercase text-[11px]">
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Origen</th>
                <th className="py-2 pr-4">RGPD</th>
                <th className="py-2 pr-4">Estado</th>
                <th className="py-2">Alta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-900">
              {filtered.map((row) => (
                <tr key={row.id} className="text-zinc-200">
                  <td className="py-2.5 pr-4 font-mono">{row.email}</td>
                  <td className="py-2.5 pr-4 font-mono text-zinc-400">{row.sourceRoute}</td>
                  <td className="py-2.5 pr-4">
                    {row.rgpdAccepted ? 'Aceptado' : 'Pendiente'}
                  </td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono uppercase ${
                        row.active
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                          : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
                      }`}
                    >
                      {row.active ? 'Activo' : 'Baja'}
                    </span>
                  </td>
                  <td className="py-2.5 font-mono text-zinc-400">
                    {row.createdAt.slice(0, 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
