'use client';

import React, { useState } from 'react';
import { CalendarRange, Plus, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface CalendarOverviewData {
  readonly tenantId: string;
  readonly itemRows: Array<{
    id: string;
    name: string;
    sku: string | null;
    quantityTotal: number;
    available: boolean;
    minRemaining: number;
    blockedByUnavailabilityQty: number;
    blockedByIncidentQty: number;
  }>;
  readonly vehicleRows: Array<{
    id: string;
    name: string;
    registrationNumber: string | null;
    status: string;
    activeBlocksCount: number;
  }>;
  readonly unavailabilities: Array<{
    id: string;
    resourceType: string;
    resourceId: string;
    resourceName: string | null;
    startsAt: string;
    endsAt: string;
    quantity: number;
    state: string;
    absenceType: string;
    notes: string | null;
  }>;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

export function AlmacenCalendarioClient({
  initialData,
  apiBase = '/api/admin/almacen/calendario',
  embeddedInPortal = false,
}: {
  readonly initialData: CalendarOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<CalendarOverviewData>(initialData);
  const [tab, setTab] = useState<'items' | 'vehicles' | 'blocks'>('items');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    resourceType: 'item' as 'item' | 'vehicle',
    resourceId: initialData.itemRows[0]?.id ?? '',
    startsAt: new Date().toISOString().slice(0, 10),
    endsAt: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
    quantity: '1',
    absenceType: 'maintenance',
    notes: '',
  });

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) {
        setData({
          tenantId: json.tenantId,
          itemRows: json.itemRows ?? [],
          vehicleRows: json.vehicleRows ?? [],
          unavailabilities: json.unavailabilities ?? [],
        });
      }
    }
  }

  async function handleCreateBlock(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!form.resourceId) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          data: {
            resourceType: form.resourceType,
            resourceId: form.resourceId,
            startsAt: `${form.startsAt}T08:00:00.000Z`,
            endsAt: `${form.endsAt}T20:00:00.000Z`,
            quantity: Math.max(1, Number(form.quantity) || 1),
            absenceType: form.absenceType,
            notes: form.notes.trim() || null,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo registrar el bloqueo.' });
        return;
      }
      setForm((p) => ({ ...p, notes: '' }));
      await reload();
      setFeedback({ kind: 'ok', text: 'Indisponibilidad registrada y aplicada al calendario.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleState(id: string, state: 'resolved' | 'cancelled'): Promise<void> {
    const res = await fetch(apiBase, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ data: { id, state } }),
    });
    if (res.ok) await reload();
  }

  const options = form.resourceType === 'item' ? data.itemRows : data.vehicleRows;

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Disponibilidad & Agenda</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <CalendarRange strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Calendario de Artículos & Vehículos
            </h1>
            <AlmacenSubNav active="calendario" />
          </header>
        ) : null}

        {feedback ? (
          <div className={`flex items-center justify-between border px-4 py-2.5 text-[13px] ${feedback.kind === 'ok' ? 'border-black/15 bg-[#F9F9F9]' : 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#C9301F]'}`}>
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X strokeWidth={1.5} className="h-4 w-4" /></button>
          </div>
        ) : null}

        <form onSubmit={handleCreateBlock} className="grid gap-3 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-6">
          <select
            value={form.resourceType}
            onChange={(e) => {
              const nextType = e.target.value as 'item' | 'vehicle';
              const nextId = nextType === 'item' ? (data.itemRows[0]?.id ?? '') : (data.vehicleRows[0]?.id ?? '');
              setForm((p) => ({ ...p, resourceType: nextType, resourceId: nextId }));
            }}
            className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]"
          >
            <option value="item">Artículo</option>
            <option value="vehicle">Vehículo</option>
          </select>
          <select
            value={form.resourceId}
            onChange={(e) => setForm((p) => ({ ...p, resourceId: e.target.value }))}
            className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]"
          >
            {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <input type="date" value={form.startsAt} onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 font-mono text-[12px]" />
          <input type="date" value={form.endsAt} onChange={(e) => setForm((p) => ({ ...p, endsAt: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 font-mono text-[12px]" />
          <select value={form.absenceType} onChange={(e) => setForm((p) => ({ ...p, absenceType: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-2 text-[12px]">
            <option value="maintenance">Mantenimiento</option>
            <option value="repair">Reparación</option>
            <option value="inspection">Revisión / ITV</option>
            <option value="internal_use">Uso interno</option>
            <option value="blocked">Bloqueo manual</option>
          </select>
          <button type="submit" disabled={saving} className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus strokeWidth={1.5} className="h-3.5 w-3.5" />
            Bloquear
          </button>
        </form>

        <div className="flex flex-wrap gap-2 border-b border-black/10 pb-3">
          {([
            ['items', `Artículos (${data.itemRows.length})`],
            ['vehicles', `Vehículos (${data.vehicleRows.length})`],
            ['blocks', `Indisponibilidades (${data.unavailabilities.length})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase ${
                tab === id ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]' : 'border-black/15 bg-[#FFFFFF] text-[#52565E]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'items' ? (
          <div className="overflow-x-auto border border-black/15">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                <tr><th className="px-4 py-2.5">Artículo</th><th className="px-4 py-2.5 text-right">Stock</th><th className="px-4 py-2.5 text-right">Bloqueado</th><th className="px-4 py-2.5 text-right">Mín. libre (14d)</th></tr>
              </thead>
              <tbody>
                {data.itemRows.map((i) => (
                  <tr key={i.id} className="border-b border-black/10">
                    <td className="px-4 py-2.5 font-medium">{i.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{i.quantityTotal}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#E5412D]">{i.blockedByUnavailabilityQty + i.blockedByIncidentQty}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">{i.minRemaining}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {tab === 'vehicles' ? (
          <div className="overflow-x-auto border border-black/15">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                <tr><th className="px-4 py-2.5">Vehículo</th><th className="px-4 py-2.5">Matrícula</th><th className="px-4 py-2.5">Estado</th><th className="px-4 py-2.5 text-right">Bloqueos activos</th></tr>
              </thead>
              <tbody>
                {data.vehicleRows.map((v) => (
                  <tr key={v.id} className="border-b border-black/10">
                    <td className="px-4 py-2.5 font-medium">{v.name}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px]">{v.registrationNumber ?? '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{v.status}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">{v.activeBlocksCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {tab === 'blocks' ? (
          <div className="overflow-x-auto border border-black/15">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                <tr><th className="px-4 py-2.5">Recurso</th><th className="px-4 py-2.5">Motivo</th><th className="px-4 py-2.5">Fechas</th><th className="px-4 py-2.5">Estado</th><th className="px-4 py-2.5 text-right">Acciones</th></tr>
              </thead>
              <tbody>
                {data.unavailabilities.map((u) => (
                  <tr key={u.id} className="border-b border-black/10">
                    <td className="px-4 py-2.5">{u.resourceName ?? u.resourceId}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{u.absenceType}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px]">{fmtDate(u.startsAt)} → {fmtDate(u.endsAt)}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{u.state}</td>
                    <td className="px-4 py-2.5 text-right">
                      {u.state === 'active' ? (
                        <button type="button" onClick={() => void handleState(u.id, 'resolved')} className="cursor-pointer rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase">
                          Liberar
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  );
}
