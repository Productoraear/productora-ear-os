'use client';

import React, { useState } from 'react';
import { Bell } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface NotificationPrefRow {
  readonly id: string;
  readonly userEmail: string;
  readonly area: string;
  readonly inAppEnabled: boolean;
  readonly emailEnabled: boolean;
  readonly onlyAssigned: boolean;
}

export function AlmacenAjustesNotificacionesClient({ initialPrefs, userEmail }: { readonly initialPrefs: NotificationPrefRow[]; readonly userEmail: string }): React.JSX.Element {
  const [prefs, setPrefs] = useState(initialPrefs);

  async function toggle(row: NotificationPrefRow, field: 'inAppEnabled' | 'emailEnabled' | 'onlyAssigned'): Promise<void> {
    const updated = { ...row, [field]: !row[field] };
    setPrefs((prev) => prev.map((p) => (p.area === row.area ? updated : p)));
    await fetch('/api/admin/almacen/notificaciones', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        userEmail,
        area: row.area,
        inAppEnabled: updated.inAppEnabled,
        emailEnabled: updated.emailEnabled,
        onlyAssigned: updated.onlyAssigned,
      }),
    });
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="border-b border-black/10 pb-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Ajustes · Canales por Área</p>
          <h1 className="mt-1 flex items-center gap-2.5 text-[30px] font-semibold leading-none tracking-[-0.03em]">
            <Bell strokeWidth={1.5} className="h-6 w-6 text-[#E5412D]" />
            Preferencias de Notificación
          </h1>
          <AlmacenSubNav active="bandeja" />
        </header>

        <section className="overflow-x-auto border border-black/15">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
              <tr>
                <th className="px-4 py-2.5">Área</th>
                <th className="px-4 py-2.5">App</th>
                <th className="px-4 py-2.5">Correo</th>
                <th className="px-4 py-2.5">Solo asignados</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {prefs.map((p) => (
                <tr key={p.area}>
                  <td className="px-4 py-2.5 font-mono text-[12px] uppercase">{p.area}</td>
                  <td className="px-4 py-2.5"><input type="checkbox" checked={p.inAppEnabled} onChange={() => toggle(p, 'inAppEnabled')} /></td>
                  <td className="px-4 py-2.5"><input type="checkbox" checked={p.emailEnabled} onChange={() => toggle(p, 'emailEnabled')} /></td>
                  <td className="px-4 py-2.5"><input type="checkbox" checked={p.onlyAssigned} onChange={() => toggle(p, 'onlyAssigned')} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
