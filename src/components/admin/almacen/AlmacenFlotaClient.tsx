'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Plus,
  Send,
  Truck,
  X,
} from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';
import type { FleetUnitWithItvDto } from '@/lib/inventory/almacen-ops2-service';
import type { OperationalOutboxDraft } from '@/lib/inventory/sweep-line-engine';

interface FleetOverviewData {
  vehicles: FleetUnitWithItvDto[];
  alertsPreview: OperationalOutboxDraft[];
  recentOutbox: Array<{
    id: string;
    slug: string;
    status: string;
    createdAt: string;
    payload: unknown;
  }>;
}

type FleetFilter = 'ALL' | 'ACTIVE' | 'DUE_SOON' | 'OVERDUE' | 'MAINTENANCE';

function formatEur(cents: number | null): string {
  if (cents === null) return '—';
  return `${(cents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €/km`;
}

export function AlmacenFlotaClient({ initialData }: { initialData: FleetOverviewData }) {
  const [data, setData] = useState<FleetOverviewData>(initialData);
  const [filter, setFilter] = useState<FleetFilter>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [enqueueing, setEnqueueing] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Form state
  const [unitCode, setUnitCode] = useState('');
  const [name, setName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [payloadKg, setPayloadKg] = useState('1200');
  const [seats, setSeats] = useState('3');
  const [costPerKmEur, setCostPerKmEur] = useState('0.50');
  const [nextItvDate, setNextItvDate] = useState('');
  const [status, setStatus] = useState<'IDLE' | 'ACTIVE' | 'IN_TRANSIT' | 'MAINTENANCE' | 'INACTIVE'>('ACTIVE');
  const [currentLocation, setCurrentLocation] = useState('Hub Méntrida');

  const counts = useMemo(() => {
    const v = data.vehicles;
    return {
      ALL: v.length,
      ACTIVE: v.filter((u) => u.status === 'ACTIVE' || u.status === 'IDLE' || u.status === 'IN_TRANSIT').length,
      DUE_SOON: v.filter((u) => u.itvAlert.itvStatus === 'DUE_SOON').length,
      OVERDUE: v.filter((u) => u.itvAlert.itvStatus === 'OVERDUE').length,
      MAINTENANCE: v.filter((u) => u.status === 'MAINTENANCE').length,
    };
  }, [data.vehicles]);

  const filtered = useMemo(() => {
    return data.vehicles.filter((u) => {
      if (filter === 'ACTIVE') return u.status === 'ACTIVE' || u.status === 'IDLE' || u.status === 'IN_TRANSIT';
      if (filter === 'DUE_SOON') return u.itvAlert.itvStatus === 'DUE_SOON';
      if (filter === 'OVERDUE') return u.itvAlert.itvStatus === 'OVERDUE';
      if (filter === 'MAINTENANCE') return u.status === 'MAINTENANCE';
      return true;
    });
  }, [data.vehicles, filter]);

  async function refresh() {
    const res = await fetch('/api/admin/almacen/flota', { cache: 'no-store' });
    const json = await res.json();
    if (json?.ok) setData({ vehicles: json.vehicles, alertsPreview: json.alertsPreview, recentOutbox: json.recentOutbox });
  }

  function openEdit(u: FleetUnitWithItvDto) {
    setUnitCode(u.unitCode);
    setName(u.name);
    setRegistrationNumber(u.registrationNumber ?? '');
    setPayloadKg(String(u.payloadKg ?? 1200));
    setSeats(String(u.seats ?? 3));
    setCostPerKmEur(u.costPerKmCents !== null ? (u.costPerKmCents / 100).toFixed(2) : '0.50');
    setNextItvDate(u.nextItvDate ? u.nextItvDate.slice(0, 10) : '');
    setStatus(u.status as typeof status);
    setCurrentLocation(u.currentLocation ?? 'Hub Méntrida');
    setShowModal(true);
  }

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    const costPerKmCents = Math.max(0, Math.round((Number(costPerKmEur.replace(',', '.')) || 0) * 100));
    const res = await fetch('/api/admin/almacen/flota', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        unitCode,
        name,
        registrationNumber: registrationNumber || undefined,
        payloadKg: Number(payloadKg) || 0,
        seats: Number(seats) || 1,
        costPerKmCents,
        nextItvDate: nextItvDate ? new Date(`${nextItvDate}T09:00:00.000Z`).toISOString() : null,
        status,
        currentLocation: currentLocation || undefined,
      }),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setShowModal(false);
      setFeedback({ kind: 'ok', text: `Vehículo ${unitCode.toUpperCase()} guardado correctamente.` });
      await refresh();
    } else {
      setFeedback({ kind: 'err', text: json?.errorCode || 'No se pudo guardar el vehículo.' });
    }
  }

  async function handleEnqueueAlerts() {
    setEnqueueing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/almacen/flota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enqueueAlerts: true }),
      });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setFeedback({ kind: 'ok', text: `${json.count} alertas operativas encoladas en N8nOutboxEvent (PENDING_RETRY).` });
        await refresh();
      } else {
        setFeedback({ kind: 'err', text: json?.errorCode || 'No se pudieron encolar las alertas.' });
      }
    } finally {
      setEnqueueing(false);
    }
  }

  const pills: Array<{ id: FleetFilter; label: string }> = [
    { id: 'ALL', label: `Todos ${counts.ALL}` },
    { id: 'ACTIVE', label: `Activos ${counts.ACTIVE}` },
    { id: 'DUE_SOON', label: `ITV <= 30d ${counts.DUE_SOON}` },
    { id: 'OVERDUE', label: `ITV Vencida ${counts.OVERDUE}` },
    { id: 'MAINTENANCE', label: `Mantenimiento ${counts.MAINTENANCE}` },
  ];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-zinc-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#FFEEC8]">
            RFC-OPS-2 · Flota, ITV & Cadencia de 5 Alertas n8n
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Flota Propia, Control ITV & Outbox</h1>
          <AlmacenSubNav active="flota" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={enqueueing}
            onClick={() => void handleEnqueueAlerts()}
            className="inline-flex h-9 items-center gap-1.5 rounded border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-3 text-xs font-semibold text-[#FFEEC8] cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            {enqueueing ? 'Encolando...' : 'Encolar 5 alertas n8n'}
          </button>
          <button
            type="button"
            onClick={() => {
              setUnitCode('');
              setName('');
              setRegistrationNumber('');
              setNextItvDate('');
              setShowModal(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-[#E5412D] px-4 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Nuevo vehículo
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded border px-4 py-2 text-xs ${
            feedback.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/40 bg-red-500/10 text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Status Pills */}
      <div className="flex flex-wrap gap-1.5">
        {pills.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setFilter(p.id)}
            className={`rounded px-3 py-1.5 font-mono text-xs cursor-pointer ${
              filter === p.id
                ? 'bg-[#FFEEC8] font-semibold text-black'
                : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Fleet Table */}
      <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-[#0d0d10]">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-zinc-800 bg-zinc-950 font-mono text-[11px] uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Vehículo</th>
              <th className="px-4 py-3">Matrícula</th>
              <th className="px-4 py-3">Carga / Plazas</th>
              <th className="px-4 py-3">Coste km</th>
              <th className="px-4 py-3">Próxima ITV</th>
              <th className="px-4 py-3">Estado ITV</th>
              <th className="px-4 py-3 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-400">
                  <Truck className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
                  Sin vehículos que coincidan.
                </td>
              </tr>
            ) : (
              filtered.map((v) => (
                <tr key={v.id} className="hover:bg-zinc-900/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{v.name}</div>
                    <div className="font-mono text-[10px] text-zinc-500">
                      {v.unitCode} · {v.currentLocation ?? 'Hub Méntrida'}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300">{v.registrationNumber ?? '—'}</td>
                  <td className="px-4 py-3 font-mono text-zinc-300">
                    {v.payloadKg ?? '—'} kg · {v.seats ?? '—'} pl
                  </td>
                  <td className="px-4 py-3 font-mono text-[#FFEEC8]">{formatEur(v.costPerKmCents)}</td>
                  <td className="px-4 py-3 font-mono text-zinc-300">
                    {v.nextItvDate ? v.nextItvDate.slice(0, 10) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {v.itvAlert.itvStatus === 'OVERDUE' ? (
                      <span className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-0.5 font-mono text-[10px] text-red-300">
                        <AlertTriangle className="h-3 w-3" /> VENCIDA ({v.itvAlert.daysRemaining}d)
                      </span>
                    ) : v.itvAlert.itvStatus === 'DUE_SOON' ? (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                        <AlertTriangle className="h-3 w-3" /> {v.itvAlert.daysRemaining}d restantes
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> {v.itvAlert.itvStatus}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-200 hover:border-[#FFEEC8] cursor-pointer"
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* 5-Cadence Operational Alerts (07:00..09:05) */}
      <section className="space-y-3 rounded-lg border border-zinc-800 bg-[#0d0d10] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-sm font-bold text-white">
            <Bell className="h-4 w-4 text-[#FFEEC8]" />
            Cadencia Operativa Diaria (5 Alertas → N8nOutboxEvent)
          </h2>
          <span className="font-mono text-[10px] text-zinc-400">
            07:00 · 08:05 · 08:15 · 08:30 · 09:05 UTC
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {data.alertsPreview.map((alert) => (
            <div key={alert.slug} className="rounded border border-zinc-800 bg-zinc-950 p-3 text-xs">
              <div className="font-mono text-[10px] text-[#FFEEC8]">{alert.cadenceTime}</div>
              <div className="mt-1 font-semibold text-white">{alert.title}</div>
              <div className="mt-1 font-mono text-[10px] text-zinc-500 break-all">{alert.slug}</div>
            </div>
          ))}
        </div>
        {data.recentOutbox.length > 0 && (
          <div className="pt-2">
            <h3 className="mb-2 font-mono text-[10px] uppercase text-zinc-500">Últimos envíos en cola outbox</h3>
            <ul className="max-h-40 space-y-1 overflow-y-auto font-mono text-[11px]">
              {data.recentOutbox.map((ev) => (
                <li key={ev.id} className="flex items-center justify-between rounded bg-zinc-950 px-3 py-1.5 text-zinc-300">
                  <span>{ev.slug}</span>
                  <span className="text-[#FFEEC8]">{ev.status} · {ev.createdAt.slice(0, 16).replace('T', ' ')}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Modal Upsert Vehicle */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={handleSaveVehicle} className="w-full max-w-lg space-y-4 rounded-lg border border-zinc-700 bg-[#0d0d10] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Guardar vehículo</h2>
              <button type="button" onClick={() => setShowModal(false)} className="text-zinc-400 cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-zinc-300">
                Código unidad *
                <input required value={unitCode} onChange={(e) => setUnitCode(e.target.value)} placeholder="VAN-03" className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Matrícula
                <input value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} placeholder="4821 MNB" className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="col-span-2 text-xs text-zinc-300">
                Nombre *
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Mercedes Sprinter 314" className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Carga útil (kg)
                <input type="number" value={payloadKg} onChange={(e) => setPayloadKg(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Plazas
                <input type="number" min={1} value={seats} onChange={(e) => setSeats(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Coste €/km
                <input value={costPerKmEur} onChange={(e) => setCostPerKmEur(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Próxima ITV
                <input type="date" value={nextItvDate} onChange={(e) => setNextItvDate(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Estado
                <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white">
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="IDLE">IDLE</option>
                  <option value="IN_TRANSIT">IN_TRANSIT</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </label>
              <label className="text-xs text-zinc-300">
                Ubicación
                <input value={currentLocation} onChange={(e) => setCurrentLocation(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="rounded border border-zinc-700 px-4 py-2 text-xs text-zinc-300 cursor-pointer">Cancelar</button>
              <button type="submit" className="rounded bg-[#E5412D] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
