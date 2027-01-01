'use client';

import React from 'react';
import { CalendarClock } from 'lucide-react';
import Link from 'next/link';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface AgendaOverviewData {
  readonly assignments: Array<{ id: string; eventId: string; roleInEvent: string; startsAt: string; endsAt: string; visibility: string; status: string }>;
  readonly tasks: Array<{ id: string; title: string; dueDate: string | null; status: string; isOverdue: boolean }>;
  readonly overdueCount: number;
  readonly unsentPlanCount: number;
  readonly openOffersCount: number;
}

export function AlmacenAgendaClient({ initialData }: { readonly initialData: AgendaOverviewData }): React.JSX.Element {
  return (
    <div className="min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="border-b border-black/10 pb-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Operaciones · Agenda Unificada</p>
          <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
            <CalendarClock strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
            Agenda & Vencimientos
          </h1>
          <AlmacenSubNav active="agenda" />
        </header>

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="border border-black/15 bg-[#050609] p-4 text-[#FFFFFF]">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#FFFFFF]/70">Tareas vencidas</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{initialData.overdueCount}</p>
            <Link href="/admin/almacen/tareas" className="mt-1 inline-block font-mono text-[10px] uppercase text-[#FFEEC8] underline">Ver tareas</Link>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Turnos en borrador</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{initialData.unsentPlanCount}</p>
            <Link href="/admin/almacen/planner" className="mt-1 inline-block font-mono text-[10px] uppercase text-[#E5412D] underline">Abrir planificador</Link>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Plazas abiertas</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{initialData.openOffersCount}</p>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="border border-black/15 p-5">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Próximas asignaciones ({initialData.assignments.length})</h2>
            <ul className="mt-3 divide-y divide-black/5 text-[13px]">
              {initialData.assignments.slice(0, 20).map((a) => (
                <li key={a.id} className="flex items-center justify-between py-2">
                  <span>{a.eventId} · {a.roleInEvent}</span>
                  <span className="font-mono text-[11px] text-[#52565E]">{a.startsAt.slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="border border-black/15 p-5">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Tareas próximas ({initialData.tasks.length})</h2>
            <ul className="mt-3 divide-y divide-black/5 text-[13px]">
              {initialData.tasks.slice(0, 20).map((t) => (
                <li key={t.id} className="flex items-center justify-between py-2">
                  <span className={t.isOverdue ? 'text-[#E5412D]' : ''}>{t.title}</span>
                  <span className="font-mono text-[11px] text-[#52565E]">{t.dueDate ? t.dueDate.slice(0, 10) : 'Sin fecha'}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
