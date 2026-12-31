'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';
import type { ConflictRow } from '@/lib/inventory/almacen-service';

export interface GanttReservationRow {
  id: string;
  eventId: string;
  equipmentId: string;
  modelName: string;
  sku: string | null;
  quantity: number;
  status: string;
  startsAt: string;
  endsAt: string;
  effectiveStart: string;
  effectiveEnd: string;
}

interface SubrentalRow {
  id: string;
  eventId: string;
  equipmentId: string;
  providerFichaKey: string | null;
  supplierName: string;
  quantity: number;
  supplierCostCents: number;
  pickupAt: string;
  returnAt: string;
  status: string;
  equipment: { modelName: string; sku: string | null };
}

interface ConflictsOverview {
  windowStart: string;
  windowEnd: string;
  summary: {
    totalItems: number;
    shortageCount: number;
    missingUnits: number;
    activeIncidentsCount: number;
    activeSubrentalsCount: number;
  };
  rows: ConflictRow[];
  subrentals: SubrentalRow[];
}

interface PrivateProviderHit {
  key: string;
  name: string;
  category: string | null;
  province: string | null;
  municipality: string | null;
  phone: string | null;
}

const SUBRENTAL_STEPS = ['TO_RECEIVE', 'RECEIVED', 'IN_PROGRESS', 'TO_RETURN', 'RETURNED'] as const;

function formatEur(cents: number): string {
  return `${(cents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function AlmacenConflictsClient({
  initialData,
  initialReservations,
}: {
  initialData: ConflictsOverview;
  initialReservations: GanttReservationRow[];
}) {
  const [data, setData] = useState<ConflictsOverview>(initialData);
  const [reservations, setReservations] = useState<GanttReservationRow[]>(initialReservations);
  const [startsAt, setStartsAt] = useState(initialData.windowStart.slice(0, 16));
  const [endsAt, setEndsAt] = useState(initialData.windowEnd.slice(0, 16));
  const [ganttDays, setGanttDays] = useState<7 | 14>(14);
  const [activeRow, setActiveRow] = useState<ConflictRow | null>(null);
  const [providerQuery, setProviderQuery] = useState('');
  const [providerHits, setProviderHits] = useState<PrivateProviderHit[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<PrivateProviderHit | null>(null);
  const [manualSupplier, setManualSupplier] = useState('');
  const [eventId, setEventId] = useState('EVT-MANUAL-001');
  const [qty, setQty] = useState(1);
  const [costEur, setCostEur] = useState('120');
  const [swapSelection, setSwapSelection] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const dayColumns = useMemo(() => {
    const start = new Date(data.windowStart);
    start.setUTCHours(0, 0, 0, 0);
    return Array.from({ length: ganttDays }, (_, idx) => {
      const d = new Date(start.getTime() + idx * 86_400_000);
      return {
        iso: d.toISOString(),
        startMs: d.getTime(),
        endMs: d.getTime() + 86_400_000,
        label: d.toLocaleDateString('es-ES', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' }),
      };
    });
  }, [data.windowStart, ganttDays]);

  const todayIsoDate = new Date().toISOString().slice(0, 10);

  async function refreshOverview() {
    const qs = new URLSearchParams({
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(endsAt).toISOString(),
    });
    const res = await fetch(`/api/admin/almacen/availability?${qs.toString()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const json = await res.json();
    if (json?.ok) {
      setData(json);
      if (Array.isArray(json.reservations)) setReservations(json.reservations);
    }
  }

  async function handleSwapReservation(reservationId: string, swapEquipmentId: string) {
    if (!swapEquipmentId) return;
    const res = await fetch('/api/admin/almacen/availability', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reservationId, swapEquipmentId }),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setFeedback({ kind: 'ok', text: 'Reserva reasignada atómicamente al equipo alternativo.' });
      await refreshOverview();
    } else {
      setFeedback({ kind: 'err', text: json?.errorCode || 'No se pudo realizar el swap (posible conflicto).' });
    }
  }

  async function handleSubrentalStep(id: string, status: (typeof SUBRENTAL_STEPS)[number]) {
    const res = await fetch('/api/admin/almacen/subrentals', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setFeedback({ kind: 'ok', text: `Subalquiler actualizado a ${status}.` });
      await refreshOverview();
    } else {
      setFeedback({ kind: 'err', text: json?.errorCode || 'Error actualizando subalquiler.' });
    }
  }

  async function searchProviders() {
    if (providerQuery.trim().length < 2) return;
    const res = await fetch(
      `/api/admin/almacen/subrentals?providerSearch=${encodeURIComponent(providerQuery.trim())}`,
      { cache: 'no-store' },
    );
    const json = await res.json();
    if (json?.ok && Array.isArray(json.providers)) setProviderHits(json.providers);
  }

  async function submitSubrental(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRow) return;
    const supplierName = selectedProvider?.name || manualSupplier.trim();
    if (!supplierName) {
      setFeedback({ kind: 'err', text: 'Selecciona un proveedor de la BD interna o escribe el nombre manualmente.' });
      return;
    }
    const supplierCostCents = Math.round((Number(costEur.replace(',', '.')) || 0) * 100);
    const res = await fetch('/api/admin/almacen/subrentals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId,
        equipmentId: activeRow.equipmentId,
        providerFichaKey: selectedProvider?.key,
        supplierName,
        quantity: qty,
        supplierCostCents,
        pickupAt: new Date(startsAt).toISOString(),
        returnAt: new Date(endsAt).toISOString(),
        status: 'TO_RECEIVE',
      }),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setFeedback({ kind: 'ok', text: `Subalquiler creado con ${supplierName} (pendiente de recepción).` });
      setActiveRow(null);
      setSelectedProvider(null);
      setProviderHits([]);
      await refreshOverview();
    } else {
      setFeedback({ kind: 'err', text: json?.errorCode || 'No se pudo crear el subalquiler.' });
    }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-black/10 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E5412D]">
            Calendario de Ocupación y Red Interna
          </p>
          <h2 className="mt-1 font-sans font-semibold text-2xl sm:text-3xl font-normal uppercase tracking-[-0.02em] text-[#050609]">Conflictos, Shortages & Subalquileres</h2>
          <AlmacenSubNav active="conflictos" />
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-[#52565E]">
            Desde
            <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="mt-1 block h-9 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 font-mono text-xs text-[#050609]" />
          </label>
          <label className="text-[11px] text-[#52565E]">
            Hasta
            <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="mt-1 block h-9 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 font-mono text-xs text-[#050609]" />
          </label>
          <button type="button" onClick={() => void refreshOverview()} className="h-9 rounded-[2px] bg-[#E5412D] px-4 font-mono text-xs font-semibold text-[#FFFFFF] cursor-pointer">
            Analizar ventana
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-4">
          <div className="font-mono text-[10px] uppercase text-[#52565E]">Equipos monitorizados</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#050609]">{data.summary.totalItems}</div>
        </div>
        <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-4">
          <div className="font-mono text-[10px] uppercase text-[#52565E]">Escaseces (shortages)</div>
          <div className={`mt-1 font-mono text-2xl font-bold ${data.summary.shortageCount > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
            {data.summary.shortageCount}
          </div>
        </div>
        <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-4">
          <div className="font-mono text-[10px] uppercase text-[#52565E]">Incidencias bloqueantes</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-800">{data.summary.activeIncidentsCount}</div>
        </div>
        <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-4">
          <div className="font-mono text-[10px] uppercase text-[#52565E]">Subalquileres activos</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#E5412D]">{data.summary.activeSubrentalsCount}</div>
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

      {/* Visual Gantt Timeline (Filmo 01.png parity) */}
      <section className="overflow-hidden rounded-none border border-black/10 bg-[#FFFFFF]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 bg-[#F9F9F9] px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#050609]">
            <Calendar className="h-4 w-4 text-[#E5412D]" />
            Cronograma Gantt con Buffers & Solapes
          </div>
          <div className="flex items-center gap-2 font-mono text-[10px]">
            <span className="inline-flex items-center gap-1 text-[#52565E]">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500/80" /> Evento
            </span>
            <span className="inline-flex items-center gap-1 text-[#52565E]">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-amber-500/40" /> Buffer
            </span>
            <span className="inline-flex items-center gap-1 text-[#52565E]">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-red-500/90" /> Conflicto
            </span>
            <div className="ml-2 inline-flex rounded-[2px] border border-black/10">
              <button
                type="button"
                onClick={() => setGanttDays(7)}
                className={`px-2 py-0.5 cursor-pointer ${ganttDays === 7 ? 'bg-[#050609] text-[#FFFFFF]' : 'text-[#52565E]'}`}
              >
                7d
              </button>
              <button
                type="button"
                onClick={() => setGanttDays(14)}
                className={`px-2 py-0.5 cursor-pointer ${ganttDays === 14 ? 'bg-[#050609] text-[#FFFFFF]' : 'text-[#52565E]'}`}
              >
                14d
              </button>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[10px] text-[#52565E]">
                <th className="sticky left-0 z-10 w-56 border-r border-black/10 bg-[#F9F9F9] px-3 py-2">
                  Equipo (stock)
                </th>
                {dayColumns.map((col) => {
                  const isToday = col.iso.slice(0, 10) === todayIsoDate;
                  return (
                    <th
                      key={col.iso}
                      className={`border-r border-black/10 px-1 py-2 text-center ${
                        isToday ? 'bg-[#FFEEC8]/40 text-[#050609]' : ''
                      }`}
                    >
                      {col.label}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {data.rows.map((row) => {
                const rowRes = reservations.filter((r) => r.equipmentId === row.equipmentId);
                return (
                  <tr key={row.equipmentId} className="hover:bg-[#F9F9F9]">
                    <td className="sticky left-0 z-10 border-r border-black/10 bg-[#FFFFFF] px-3 py-2">
                      <div className="font-medium text-[#050609] truncate max-w-[200px]">{row.modelName}</div>
                      <div className="font-mono text-[10px] text-[#52565E]">
                        Stock {row.availability.totalStock}
                        {row.availability.blockedByIncidentQty > 0
                          ? ` (-${row.availability.blockedByIncidentQty} roto)`
                          : ''}
                      </div>
                    </td>
                    {dayColumns.map((col) => {
                      let eventQty = 0;
                      let bufferOnly = false;
                      for (const r of rowRes) {
                        const rStart = new Date(r.startsAt).getTime();
                        const rEnd = new Date(r.endsAt).getTime();
                        const eStart = new Date(r.effectiveStart).getTime();
                        const eEnd = new Date(r.effectiveEnd).getTime();
                        if (rStart < col.endMs && rEnd > col.startMs) {
                          eventQty += r.quantity;
                        } else if (eStart < col.endMs && eEnd > col.startMs) {
                          bufferOnly = true;
                        }
                      }
                      const usable = Math.max(
                        0,
                        row.availability.totalStock - row.availability.blockedByIncidentQty + row.availability.subrentedConfirmedQty,
                      );
                      const isOver = eventQty > usable;
                      return (
                        <td
                          key={col.iso}
                          className={`border-r border-black/10 p-1 text-center font-mono ${
                            isOver
                              ? 'bg-red-100 font-bold text-red-800'
                              : eventQty > 0
                                ? 'bg-emerald-100 text-emerald-900'
                                : bufferOnly
                                  ? 'bg-[#FFEEC8]/55 text-[#050609]'
                                  : ''
                          }`}
                        >
                          {eventQty > 0 ? eventQty : bufferOnly ? 'B' : ''}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Shortages table */}
      <div className="overflow-x-auto rounded-none border border-black/10 bg-[#FFFFFF]">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[11px] uppercase text-[#52565E]">
            <tr>
              <th className="px-4 py-3">Equipo</th>
              <th className="px-4 py-3">Ocupación</th>
              <th className="px-4 py-3">Rotos / Subrent</th>
              <th className="px-4 py-3">Alternativas</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {data.rows.map((row) => {
              const a = row.availability;
              const pct = a.totalStock > 0 ? Math.min(100, Math.round(((a.peakCommittedQty + a.blockedByIncidentQty) / a.totalStock) * 100)) : 0;
              const hasConflict = a.minRemaining < 0 || a.shortfall > 0;
              return (
                <tr key={row.equipmentId} className="hover:bg-[#F9F9F9]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#050609]">{row.modelName}</div>
                    <div className="font-mono text-[11px] text-[#52565E]">{row.sku ?? row.category}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="mb-1 flex justify-between font-mono text-[10px] text-[#52565E]">
                      <span>Pico: {a.peakCommittedQty}/{a.totalStock}</span>
                      <span>Min libre: {a.minRemaining}</span>
                    </div>
                    <div className="h-2 w-44 overflow-hidden rounded-[2px] bg-[#EFEFEF]">
                      <div className={`h-full ${hasConflict ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[#050609]/90">
                    -{a.blockedByIncidentQty} / +{a.subrentedConfirmedQty}
                  </td>
                  <td className="px-4 py-3 text-[#52565E]">
                    {row.alternatives.length > 0 ? row.alternatives.join(', ') : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {hasConflict ? (
                      <span className="inline-flex items-center gap-1 rounded-[2px] bg-red-50 px-2 py-0.5 font-mono text-[10px] text-red-700 border border-red-200">
                        <AlertTriangle className="h-3 w-3" /> FALTA {Math.max(a.shortfall, Math.abs(Math.min(0, a.minRemaining)))}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-[2px] bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> OK
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRow(row);
                        setQty(Math.max(1, a.shortfall || 1));
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E5412D]/35 bg-[#FFEEC8]/30 px-2.5 py-1 font-mono text-[11px] text-[#E5412D] cursor-pointer"
                    >
                      <Truck className="h-3.5 w-3.5" />
                      Subalquilar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Reservations with 1-click Swap to Alternative */}
      {reservations.length > 0 && (
        <section className="overflow-x-auto rounded-none border border-black/10 bg-[#FFFFFF]">
          <div className="border-b border-black/10 bg-[#F9F9F9] px-4 py-3 text-xs font-semibold text-[#050609]">
            Reservas activas en ventana — Swap 1-clic a alternativa (reasignación segura)
          </div>
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-black/10 font-mono text-[10px] uppercase text-[#52565E]">
              <tr>
                <th className="px-4 py-2.5">Evento</th>
                <th className="px-4 py-2.5">Equipo actual</th>
                <th className="px-4 py-2.5">Cant.</th>
                <th className="px-4 py-2.5">Fechas</th>
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5 text-right">Reasignar a alternativa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {reservations.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 font-mono text-[#E5412D]">{r.eventId}</td>
                  <td className="px-4 py-2.5 text-[#050609]">{r.modelName}</td>
                  <td className="px-4 py-2.5 font-mono">{r.quantity}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#52565E]">
                    {r.startsAt.slice(0, 10)} → {r.endsAt.slice(0, 10)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-emerald-700">{r.status}</td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <select
                        value={swapSelection[r.id] ?? ''}
                        onChange={(e) => setSwapSelection((prev) => ({ ...prev, [r.id]: e.target.value }))}
                        className="h-8 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 text-[11px] text-[#050609]"
                      >
                        <option value="">Elegir equipo...</option>
                        {data.rows
                          .filter((opt) => opt.equipmentId !== r.equipmentId)
                          .map((opt) => (
                            <option key={opt.equipmentId} value={opt.equipmentId}>
                              {opt.modelName} (libre: {opt.availability.minRemaining})
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleSwapReservation(r.id, swapSelection[r.id] ?? '')}
                        className="inline-flex h-8 items-center gap-1 rounded-[2px] bg-[#EFEFEF] px-2.5 font-mono text-[11px] text-[#050609] hover:bg-[#E5412D] cursor-pointer"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Swap
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Subrentals table with status stepper (Filmo 04.png parity) */}
      <section className="overflow-x-auto rounded-none border border-black/10 bg-[#FFFFFF]">
        <div className="border-b border-black/10 bg-[#F9F9F9] px-4 py-3 text-xs font-semibold text-[#050609]">
          Órdenes de Subalquiler ({data.subrentals.length}) — Stepper de Recepción
        </div>
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-black/10 font-mono text-[10px] uppercase text-[#52565E]">
            <tr>
              <th className="px-4 py-2.5">Proveedor</th>
              <th className="px-4 py-2.5">Equipo / Cant.</th>
              <th className="px-4 py-2.5">Coste</th>
              <th className="px-4 py-2.5">Recogida / Retorno</th>
              <th className="px-4 py-2.5">Ciclo de estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {data.subrentals.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-[#52565E]">
                  Sin órdenes de subalquiler registradas.
                </td>
              </tr>
            ) : (
              data.subrentals.map((sub) => (
                <tr key={sub.id}>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-[#050609]">{sub.supplierName}</div>
                    <div className="font-mono text-[10px] text-[#52565E]">{sub.eventId}</div>
                  </td>
                  <td className="px-4 py-2.5 text-[#050609]/90">
                    {sub.quantity}× {sub.equipment.modelName}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#E5412D]">{formatEur(sub.supplierCostCents)}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#52565E]">
                    {sub.pickupAt.slice(0, 10)} → {sub.returnAt.slice(0, 10)}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {SUBRENTAL_STEPS.map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => void handleSubrentalStep(sub.id, step)}
                          className={`rounded px-2 py-0.5 font-mono text-[10px] cursor-pointer ${
                            sub.status === step
                              ? 'bg-[#050609] font-semibold text-[#FFFFFF]'
                              : 'border border-black/10 bg-[#F9F9F9] text-[#52565E] hover:text-[#FFFFFF]'
                          }`}
                        >
                          {step}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {/* Subrental Modal (private ProviderFicha search) */}
      {activeRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/45 p-4">
          <form onSubmit={submitSubrental} className="w-full max-w-lg space-y-4 rounded-none border border-black/10 bg-[#FFFFFF] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#050609]">Subalquiler · {activeRow.modelName}</h2>
              <button type="button" onClick={() => setActiveRow(null)} className="text-[#52565E] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-2 rounded-[2px] border border-black/10 bg-[#F9F9F9] p-3">
              <p className="font-mono text-[10px] uppercase text-[#E5412D]">
                Buscar en BD interna privada (red interna de proveedores)
              </p>
              <div className="flex gap-2">
                <input
                  value={providerQuery}
                  onChange={(e) => setProviderQuery(e.target.value)}
                  placeholder="Ej. sonido Madrid, iluminación..."
                  className="h-9 flex-1 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-xs text-[#050609]"
                />
                <button type="button" onClick={() => void searchProviders()} className="inline-flex h-9 items-center gap-1 rounded-[2px] bg-[#EFEFEF] px-3 text-xs text-[#050609] cursor-pointer">
                  <Search className="h-3.5 w-3.5" />
                  Buscar
                </button>
              </div>
              {providerHits.length > 0 && (
                <ul className="max-h-40 space-y-1 overflow-y-auto pt-1 text-xs">
                  {providerHits.map((p) => (
                    <li key={p.key}>
                      <button
                        type="button"
                        onClick={() => setSelectedProvider(p)}
                        className={`w-full rounded px-2 py-1.5 text-left cursor-pointer ${
                          selectedProvider?.key === p.key ? 'bg-[#FFEEC8]/45 text-[#050609]' : 'hover:bg-[#F9F9F9] text-[#050609]/90'
                        }`}
                      >
                        <strong>{p.name}</strong> · {p.province ?? 'ES'} {p.category ? `(${p.category})` : ''}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 text-xs text-[#050609]/90">
                Proveedor seleccionado / manual
                <input
                  value={selectedProvider?.name ?? manualSupplier}
                  onChange={(e) => {
                    setSelectedProvider(null);
                    setManualSupplier(e.target.value);
                  }}
                  placeholder="Nombre del proveedor"
                  className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]"
                />
              </label>
              <label className="text-xs text-[#050609]/90">
                ID Evento
                <input required value={eventId} onChange={(e) => setEventId(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Cantidad
                <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="col-span-2 text-xs text-[#050609]/90">
                Coste proveedor (€)
                <input value={costEur} onChange={(e) => setCostEur(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveRow(null)} className="rounded-[2px] border border-black/10 px-4 py-2 text-xs text-[#050609]/90 cursor-pointer">Cancelar</button>
              <button type="submit" className="rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] cursor-pointer">Crear Subalquiler</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
