'use client';

import React, { useState } from 'react';
import { CheckSquare, Plus, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface TasksOverviewData {
  readonly tenantId: string;
  readonly overdueCount: number;
  readonly taskTypes: Array<{ id: string; name: string; color: string }>;
  readonly tasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    isRecurring: boolean;
    recurrencePattern: string | null;
    isOverdue: boolean;
    taskType: { name: string; color: string } | null;
  }>;
}

export function AlmacenTareasClient({
  initialData,
  apiBase = '/api/admin/almacen/tareas',
  embeddedInPortal = false,
}: {
  readonly initialData: TasksOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<TasksOverviewData>(initialData);
  const [filter, setFilter] = useState<'all' | 'overdue'>('all');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [dueDate, setDueDate] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) setData(json);
    }
  }

  const shown = filter === 'overdue' ? data.tasks.filter((t) => t.isOverdue) : data.tasks;

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Operaciones · Seguimiento</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <CheckSquare strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Tareas & Recurrencia
            </h1>
            <AlmacenSubNav active="tareas" />
          </header>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] px-4 py-2.5 text-[13px]">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setFilter('all')} className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase ${filter === 'all' ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]' : 'border-black/15 bg-[#FFFFFF]'}`}>
            Todas ({data.tasks.length})
          </button>
          <button type="button" onClick={() => setFilter('overdue')} className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase ${filter === 'overdue' ? 'border-[#E5412D] bg-[#E5412D] text-[#FFFFFF]' : 'border-black/15 bg-[#FFFFFF]'}`}>
            Vencidas ({data.overdueCount})
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim()) return;
            const res = await fetch(apiBase, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(8000),
              body: JSON.stringify({
                title: title.trim(),
                priority,
                dueDate: dueDate ? new Date(dueDate).toISOString() : undefined,
                isRecurring,
                recurrencePattern: isRecurring ? 'weekly' : undefined,
              }),
            });
            if (res.ok) { setTitle(''); setDueDate(''); setIsRecurring(false); await reload(); setFeedback('Tarea registrada.'); }
          }}
          className="grid gap-2 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-6"
        >
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título de tarea" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px] sm:col-span-2" />
          <select value={priority} onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 text-[12px]">
            <option value="low">Baja</option>
            <option value="medium">Media</option>
            <option value="high">Alta</option>
            <option value="urgent">Urgente</option>
          </select>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 font-mono text-[11px]" />
          <label className="inline-flex items-center gap-2 text-[12px]">
            <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
            Semanal
          </label>
          <button type="submit" className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus className="h-3.5 w-3.5" /> Crear
          </button>
        </form>

        <div className="divide-y divide-black/10 border border-black/15">
          {shown.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-[#52565E]">No hay tareas en esta vista.</p>
          ) : (
            shown.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]">
                <div>
                  <span className="font-medium">{t.title}</span>
                  <div className="mt-0.5 flex flex-wrap gap-2 font-mono text-[10px] uppercase text-[#52565E]">
                    <span>{t.priority}</span>
                    {t.dueDate ? <span className={t.isOverdue ? 'text-[#E5412D]' : ''}>Vence {t.dueDate.slice(0, 10)}</span> : null}
                    {t.isRecurring ? <span>Recurrente ({t.recurrencePattern})</span> : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const nextStatus = t.status === 'done' ? 'open' : 'done';
                    const res = await fetch(apiBase, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      signal: AbortSignal.timeout(8000),
                      body: JSON.stringify({ id: t.id, status: nextStatus }),
                    });
                    if (res.ok) {
                      const json = await res.json();
                      await reload();
                      setFeedback(json.nextSpawnedId ? 'Tarea completada y siguiente ocurrencia programada.' : 'Estado actualizado.');
                    }
                  }}
                  className={`cursor-pointer rounded-[2px] border px-3 py-1 font-mono text-[10px] uppercase ${t.status === 'done' ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]' : 'border-black/15 bg-[#FFFFFF] text-[#050609]'}`}
                >
                  {t.status === 'done' ? 'Completada' : 'Marcar hecha'}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
