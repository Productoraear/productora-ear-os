'use client';

import React, { useState } from 'react';
import { CalendarDays, Send, Users, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface PlannerOverviewData {
  readonly tenantId: string;
  readonly staff: Array<{ id: string; fullName: string; specialty: string; hasDrivingLicense: boolean; staffType: string }>;
  readonly vehicles: Array<{ id: string; name: string; registrationNumber: string | null; status: string }>;
  readonly teams: Array<{ id: string; name: string; color: string }>;
  readonly unsentPlanCount: number;
  readonly openOffersCount: number;
  readonly capacity: { availableMinutes: number; plannedMinutes: number; utilizationPct: number; freeMinutes: number };
  readonly ganttRows: Array<{
    id: string;
    rowKind: 'summary' | 'detail';
    group: 'crew' | 'fleet';
    label: string;
    subtitle?: string;
    blocks: Array<{ id: string; label: string; startsAt: string; endsAt: string; visibility: string; status: string }>;
  }>;
}

export function AlmacenPlannerClient({
  initialData,
  apiBase = '/api/admin/almacen/planner',
  embeddedInPortal = false,
}: {
  readonly initialData: PlannerOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<PlannerOverviewData>(initialData);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [staffId, setStaffId] = useState(initialData.staff[0]?.id ?? '');
  const [eventId, setEventId] = useState('');
  const [roleInEvent, setRoleInEvent] = useState('Técnico sonido');
  const [startsAt, setStartsAt] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
  const [endsAt, setEndsAt] = useState(() => new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 16));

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
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Operaciones · Cuadrante</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <CalendarDays strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Planificador de Equipo & Flota
            </h1>
            <AlmacenSubNav active="planner" />
          </header>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] px-4 py-2.5 text-[13px]">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-4">
          <div className="border border-black/15 bg-[#050609] p-4 text-[#FFFFFF]">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#FFFFFF]/70">Capacidad mensual</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{data.capacity.utilizationPct} %</p>
            <p className="font-mono text-[10px] text-[#FFEEC8]">{Math.round(data.capacity.plannedMinutes / 60)}h / {Math.round(data.capacity.availableMinutes / 60)}h</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Plan sin enviar</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{data.unsentPlanCount}</p>
            <button
              type="button"
              disabled={data.unsentPlanCount === 0}
              onClick={async () => {
                const res = await fetch(apiBase, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  signal: AbortSignal.timeout(8000),
                  body: JSON.stringify({ action: 'publish_unsent' }),
                });
                if (res.ok) { await reload(); setFeedback('Plan borrador publicado al equipo.'); }
              }}
              className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#E5412D] px-2.5 py-1 font-mono text-[10px] uppercase text-[#FFFFFF] disabled:opacity-40"
            >
              <Send className="h-3 w-3" /> Publicar
            </button>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Plazas abiertas</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{data.openOffersCount}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Recursos activos</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{data.staff.length} / {data.vehicles.length}</p>
            <p className="font-mono text-[10px] text-[#52565E]">Personas / Vehículos</p>
          </div>
        </section>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!staffId || !eventId.trim()) return;
            const res = await fetch(apiBase, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(8000),
              body: JSON.stringify({
                action: 'assign',
                data: {
                  staffId,
                  eventId: eventId.trim(),
                  roleInEvent: roleInEvent.trim(),
                  startsAt: new Date(startsAt).toISOString(),
                  endsAt: new Date(endsAt).toISOString(),
                  visibility: 'draft',
                },
              }),
            });
            if (res.ok) { setEventId(''); await reload(); setFeedback('Asignación añadida en borrador al planificador.'); }
          }}
          className="grid gap-2 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-6"
        >
          <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
            {data.staff.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
          </select>
          <input required value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="Trabajo / Evento" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <input value={roleInEvent} onChange={(e) => setRoleInEvent(e.target.value)} placeholder="Rol" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 font-mono text-[11px]" />
          <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 font-mono text-[11px]" />
          <button type="submit" className="cursor-pointer rounded-[2px] bg-[#050609] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">Asignar</button>
        </form>

        <section className="overflow-x-auto border border-black/15">
          <table className="w-full min-w-[680px] text-left text-[12px]">
            <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
              <tr>
                <th className="px-4 py-2.5">Recurso</th>
                <th className="px-4 py-2.5">Grupo</th>
                <th className="px-4 py-2.5">Asignaciones activas</th>
              </tr>
            </thead>
            <tbody>
              {data.ganttRows.map((row) => (
                <tr key={row.id} className={row.rowKind === 'summary' ? 'border-b border-black/15 bg-[#F9F9F9] font-semibold' : 'border-b border-black/5'}>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-2">
                      {row.rowKind === 'summary' ? <Users className="h-3.5 w-3.5 text-[#E5412D]" /> : null}
                      {row.label}
                    </span>
                    {row.subtitle ? <span className="block font-mono text-[10px] text-[#52565E]">{row.subtitle}</span> : null}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[10px] uppercase text-[#52565E]">{row.group === 'crew' ? 'Personal' : 'Flota'}</td>
                  <td className="px-4 py-2.5">
                    {row.blocks.length === 0 ? (
                      <span className="font-mono text-[10px] text-[#52565E]">Disponible</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {row.blocks.slice(0, 8).map((b) => (
                          <span key={b.id} className={`rounded-[2px] border px-2 py-0.5 font-mono text-[10px] ${b.visibility === 'draft' ? 'border-[#E5412D]/40 bg-[#FFF5F3] text-[#E5412D]' : 'border-[#050609]/20 bg-[#FFFFFF] text-[#050609]'}`}>
                            {b.label} · {b.startsAt.slice(5, 10)}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
