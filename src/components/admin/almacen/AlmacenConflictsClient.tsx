'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Search, Truck, X } from 'lucide-react';
import type { ConflictRow } from '@/lib/inventory/almacen-service';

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

export function AlmacenConflictsClient({ initialData }: { initialData: ConflictsOverview }) {
  const [data, setData] = useState<ConflictsOverview>(initialData);
  const [startsAt, setStartsAt] = useState(initialData.windowStart.slice(0, 16));
  const [endsAt, setEndsAt] = useState(initialData.windowEnd.slice(0, 16));
  const [activeRow, setActiveRow] = useState<ConflictRow | null>(null);
  const [providerQuery, setProviderQuery] = useState('');
  const [providerHits, setProviderHits] = useState<PrivateProviderHit[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<PrivateProviderHit | null>(null);
  const [manualSupplier, setManualSupplier] = useState('');
  const [eventId, setEventId] = useState('EVT-MANUAL-001');
  const [qty, setQty] = useState(1);
  const [costEur, setCostEur] = useState('120');
  const [feedback, setFeedback] = useState<string | null>(null);

  async function refreshOverview() {
    const qs = new URLSearchParams({
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(endsAt).toISOString(),
    });
    const res = await fetch(`/api/admin/almacen/availability?${qs.toString()}`, { cache: 'no-store' });
    const json = await res.json();
    if (json?.ok) setData(json);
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
      setFeedback('Selecciona un proveedor de la BD interna o escribe el nombre manualmente.');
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
      setFeedback(`Subalquiler creado con ${supplierName} (TO_RECEIVE).`);
      setActiveRow(null);
      setSelectedProvider(null);
      setProviderHits([]);
      await refreshOverview();
    } else {
      setFeedback(json?.errorCode || 'No se pudo crear el subalquiler.');
    }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-zinc-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#FFEEC8]">
            RFC-OPS-1 · Sweep-Line + BD Privada ProviderFicha
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Conflictos, Shortages & Subalquileres</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/admin/almacen" className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-300">
              Inventario QR
            </Link>
            <Link href="/admin/almacen/kits" className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-300">
              Kits & Packs
            </Link>
            <Link href="/admin/almacen/conflictos" className="rounded border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-3 py-1.5 font-mono text-xs text-[#FFEEC8]">
              Conflictos & Subalquileres
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-zinc-400">
            Desde
            <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="mt-1 block h-9 rounded border border-zinc-700 bg-zinc-950 px-2 font-mono text-xs text-white" />
          </label>
          <label className="text-[11px] text-zinc-400">
            Hasta
            <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="mt-1 block h-9 rounded border border-zinc-700 bg-zinc-950 px-2 font-mono text-xs text-white" />
          </label>
          <button type="button" onClick={() => void refreshOverview()} className="h-9 rounded bg-[#E5412D] px-4 font-mono text-xs font-semibold text-white cursor-pointer">
            Analizar ventana
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4">
          <div className="font-mono text-[10px] uppercase text-zinc-400">Equipos monitorizados</div>
          <div className="mt-1 font-mono text-2xl font-bold text-white">{data.summary.totalItems}</div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4">
          <div className="font-mono text-[10px] uppercase text-zinc-400">Escaseces (shortages)</div>
          <div className={`mt-1 font-mono text-2xl font-bold ${data.summary.shortageCount > 0 ? 'text-red-400' : 'text-emerald-300'}`}>
            {data.summary.shortageCount}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4">
          <div className="font-mono text-[10px] uppercase text-zinc-400">Incidencias bloqueantes</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-300">{data.summary.activeIncidentsCount}</div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-4">
          <div className="font-mono text-[10px] uppercase text-zinc-400">Subalquileres activos</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#FFEEC8]">{data.summary.activeSubrentalsCount}</div>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Timeline / Shortages table */}
      <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-[#0d0d10]">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-zinc-800 bg-zinc-950 font-mono text-[11px] uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Equipo</th>
              <th className="px-4 py-3">Ocupación</th>
              <th className="px-4 py-3">Rotos / Subrent</th>
              <th className="px-4 py-3">Alternativas</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {data.rows.map((row) => {
              const a = row.availability;
              const pct = a.totalStock > 0 ? Math.min(100, Math.round(((a.peakCommittedQty + a.blockedByIncidentQty) / a.totalStock) * 100)) : 0;
              const hasConflict = a.minRemaining < 0 || a.shortfall > 0;
              return (
                <tr key={row.equipmentId} className="hover:bg-zinc-900/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{row.modelName}</div>
                    <div className="font-mono text-[11px] text-zinc-500">{row.sku ?? row.category}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="mb-1 flex justify-between font-mono text-[10px] text-zinc-400">
                      <span>Pico: {a.peakCommittedQty}/{a.totalStock}</span>
                      <span>Min libre: {a.minRemaining}</span>
                    </div>
                    <div className="h-2 w-44 overflow-hidden rounded bg-zinc-800">
                      <div className={`h-full ${hasConflict ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300">
                    -{a.blockedByIncidentQty} / +{a.subrentedConfirmedQty}
                  </td>
                  <td className="px-4 py-3 text-zinc-400">
                    {row.alternatives.length > 0 ? row.alternatives.join(', ') : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {hasConflict ? (
                      <span className="inline-flex items-center gap-1 rounded bg-red-500/15 px-2 py-0.5 font-mono text-[10px] text-red-300">
                        <AlertTriangle className="h-3 w-3" /> FALTA {Math.max(a.shortfall, Math.abs(Math.min(0, a.minRemaining)))}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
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
                      className="inline-flex items-center gap-1.5 rounded border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-2.5 py-1 font-mono text-[11px] text-[#FFEEC8] cursor-pointer"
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

      {/* Subrental Modal (private ProviderFicha search) */}
      {activeRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={submitSubrental} className="w-full max-w-lg space-y-4 rounded-lg border border-zinc-700 bg-[#0d0d10] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Subalquiler · {activeRow.modelName}</h2>
              <button type="button" onClick={() => setActiveRow(null)} className="text-zinc-400 cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-2 rounded border border-zinc-800 bg-zinc-950 p-3">
              <p className="font-mono text-[10px] uppercase text-[#FFEEC8]">
                Buscar en BD interna privada (11.450 ProviderFicha)
              </p>
              <div className="flex gap-2">
                <input
                  value={providerQuery}
                  onChange={(e) => setProviderQuery(e.target.value)}
                  placeholder="Ej. sonido Madrid, iluminación..."
                  className="h-9 flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 text-xs text-white"
                />
                <button type="button" onClick={() => void searchProviders()} className="inline-flex h-9 items-center gap-1 rounded bg-zinc-800 px-3 text-xs text-white cursor-pointer">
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
                          selectedProvider?.key === p.key ? 'bg-[#FFEEC8]/20 text-[#FFEEC8]' : 'hover:bg-zinc-900 text-zinc-300'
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
              <label className="col-span-2 text-xs text-zinc-300">
                Proveedor seleccionado / manual
                <input
                  value={selectedProvider?.name ?? manualSupplier}
                  onChange={(e) => {
                    setSelectedProvider(null);
                    setManualSupplier(e.target.value);
                  }}
                  placeholder="Nombre del proveedor"
                  className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white"
                />
              </label>
              <label className="text-xs text-zinc-300">
                ID Evento
                <input required value={eventId} onChange={(e) => setEventId(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Cantidad
                <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="col-span-2 text-xs text-zinc-300">
                Coste proveedor (€)
                <input value={costEur} onChange={(e) => setCostEur(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveRow(null)} className="rounded border border-zinc-700 px-4 py-2 text-xs text-zinc-300 cursor-pointer">Cancelar</button>
              <button type="submit" className="rounded bg-[#E5412D] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Crear Subalquiler</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
