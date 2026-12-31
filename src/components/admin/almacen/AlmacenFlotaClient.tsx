'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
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
    const res = await fetch('/api/admin/almacen/flota', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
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
        setFeedback({ kind: 'ok', text: `${json.count} alertas operativas encoladas en cola de avisos automáticos.` });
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
      <div className="flex flex-col gap-4 border-b border-black/10 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E5412D]">
            Flota Propia, Control ITV y Avisos Diarios
          </p>
          <h2 className="mt-1 font-sans font-semibold text-2xl sm:text-3xl font-normal uppercase tracking-[-0.02em] text-[#050609]">Flota Propia, Control ITV & Outbox</h2>
          <AlmacenSubNav active="flota" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/almacen/calendario" className="inline-flex h-9 items-center rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 font-mono text-[11px] uppercase text-[#050609] hover:border-[#E5412D]">
            Indisponibilidades
          </Link>
          <button
            type="button"
            disabled={enqueueing}
            onClick={() => void handleEnqueueAlerts()}
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] border border-[#E5412D]/40 bg-[#FFEEC8]/30 px-3 text-xs font-semibold text-[#E5412D] cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            {enqueueing ? 'Programando...' : 'Programar 5 avisos diarios'}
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
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-4 text-xs font-semibold text-[#FFFFFF] cursor-pointer"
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
              ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800'
              : 'border-red-500/40 bg-red-50 text-red-800'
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
                ? 'bg-[#050609] font-semibold text-[#FFFFFF]'
                : 'border border-black/15 bg-[#FFFFFF] text-[#050609] hover:border-[#E5412D]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Fleet Table */}
      <div className="overflow-x-auto rounded-none border border-black/10 bg-[#FFFFFF]">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[11px] uppercase text-[#52565E]">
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
          <tbody className="divide-y divide-black/10">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#52565E]">
                  <Truck className="mx-auto mb-2 h-6 w-6 text-[#52565E]" />
                  Sin vehículos que coincidan.
                </td>
              </tr>
            ) : (
              filtered.map((v) => (
                <tr key={v.id} className="hover:bg-[#F9F9F9]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#050609]">{v.name}</div>
                    <div className="font-mono text-[10px] text-[#52565E]">
                      {v.unitCode} · {v.currentLocation ?? 'Hub Méntrida'}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[#050609]/90">{v.registrationNumber ?? '—'}</td>
                  <td className="px-4 py-3 font-mono text-[#050609]/90">
                    {v.payloadKg ?? '—'} kg · {v.seats ?? '—'} pl
                  </td>
                  <td className="px-4 py-3 font-mono text-[#E5412D]">{formatEur(v.costPerKmCents)}</td>
                  <td className="px-4 py-3 font-mono text-[#050609]/90">
                    {v.nextItvDate ? v.nextItvDate.slice(0, 10) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {v.itvAlert.itvStatus === 'OVERDUE' ? (
                      <span className="inline-flex items-center gap-1 rounded-[2px] bg-red-50 px-2 py-0.5 font-mono text-[10px] text-red-700 border border-red-200">
                        <AlertTriangle className="h-3 w-3" /> VENCIDA ({v.itvAlert.daysRemaining}d)
                      </span>
                    ) : v.itvAlert.itvStatus === 'DUE_SOON' ? (
                      <span className="inline-flex items-center gap-1 rounded-[2px] bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] text-amber-800">
                        <AlertTriangle className="h-3 w-3" /> {v.itvAlert.daysRemaining}d restantes
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-[2px] bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> {v.itvAlert.itvStatus}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[11px] text-[#050609] hover:border-[#E5412D] cursor-pointer"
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
      <section className="space-y-3 rounded-none border border-black/10 bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-sm font-bold text-[#050609]">
            <Bell className="h-4 w-4 text-[#E5412D]" />
            Cadencia Operativa Diaria (5 Alertas → Cola de avisos automáticos)
          </h2>
          <span className="font-mono text-[10px] text-[#52565E]">
            07:00 · 08:05 · 08:15 · 08:30 · 09:05 UTC
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {data.alertsPreview.map((alert) => (
            <div key={alert.slug} className="rounded-[2px] border border-black/10 bg-[#F9F9F9] p-3 text-xs">
              <div className="font-mono text-[10px] text-[#E5412D]">{alert.cadenceTime}</div>
              <div className="mt-1 font-semibold text-[#050609]">{alert.title}</div>
              <div className="mt-1 font-mono text-[10px] text-[#52565E] break-all">{alert.slug}</div>
            </div>
          ))}
        </div>
        {data.recentOutbox.length > 0 && (
          <div className="pt-2">
            <h3 className="mb-2 font-mono text-[10px] uppercase text-[#52565E]">Últimos envíos en cola outbox</h3>
            <ul className="max-h-40 space-y-1 overflow-y-auto font-mono text-[11px]">
              {data.recentOutbox.map((ev) => (
                <li key={ev.id} className="flex items-center justify-between rounded-[2px] bg-[#F9F9F9] px-3 py-1.5 text-[#050609]/90">
                  <span>{ev.slug}</span>
                  <span className="text-[#E5412D]">{ev.status} · {ev.createdAt.slice(0, 16).replace('T', ' ')}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Modal Upsert Vehicle */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/45 p-4">
          <form onSubmit={handleSaveVehicle} className="w-full max-w-lg space-y-4 rounded-none border border-black/10 bg-[#FFFFFF] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#050609]">Guardar vehículo</h2>
              <button type="button" onClick={() => setShowModal(false)} className="text-[#52565E] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[#050609]/90">
                Código unidad *
                <input required value={unitCode} onChange={(e) => setUnitCode(e.target.value)} placeholder="VAN-03" className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Matrícula
                <input value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} placeholder="4821 MNB" className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="col-span-2 text-xs text-[#050609]/90">
                Nombre *
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Mercedes Sprinter 314" className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Carga útil (kg)
                <input type="number" value={payloadKg} onChange={(e) => setPayloadKg(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Plazas
                <input type="number" min={1} value={seats} onChange={(e) => setSeats(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Coste €/km
                <input value={costPerKmEur} onChange={(e) => setCostPerKmEur(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Próxima ITV
                <input type="date" value={nextItvDate} onChange={(e) => setNextItvDate(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Estado
                <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]">
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="IDLE">IDLE</option>
                  <option value="IN_TRANSIT">IN_TRANSIT</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </label>
              <label className="text-xs text-[#050609]/90">
                Ubicación
                <input value={currentLocation} onChange={(e) => setCurrentLocation(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="rounded-[2px] border border-black/10 px-4 py-2 text-xs text-[#050609]/90 cursor-pointer">Cancelar</button>
              <button type="submit" className="rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] cursor-pointer">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
