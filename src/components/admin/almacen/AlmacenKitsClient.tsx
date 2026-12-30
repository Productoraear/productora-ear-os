'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Layers, Plus, Trash2, X } from 'lucide-react';
import type { InventoryItemWithMetrics, KitWithAvailability } from '@/lib/inventory/almacen-service';

interface AlmacenKitsClientProps {
  initialKits: KitWithAvailability[];
  inventoryItems: InventoryItemWithMetrics[];
  defaultStart: string;
  defaultEnd: string;
}

function formatEur(cents: number): string {
  return `${(cents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function AlmacenKitsClient({
  initialKits,
  inventoryItems,
  defaultStart,
  defaultEnd,
}: AlmacenKitsClientProps) {
  const [kits, setKits] = useState<KitWithAvailability[]>(initialKits);
  const [startsAt, setStartsAt] = useState(defaultStart.slice(0, 16));
  const [endsAt, setEndsAt] = useState(defaultEnd.slice(0, 16));
  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dailyEur, setDailyEur] = useState('250');
  const [selectedLines, setSelectedLines] = useState<Array<{ equipmentId: string; quantity: number }>>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function refreshKits(s = startsAt, e = endsAt) {
    const qs = new URLSearchParams({
      startsAt: new Date(s).toISOString(),
      endsAt: new Date(e).toISOString(),
    });
    const res = await fetch(`/api/admin/almacen/kits?${qs.toString()}`, { cache: 'no-store' });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.kits)) setKits(data.kits);
  }

  async function handleCreateKit(ev: React.FormEvent) {
    ev.preventDefault();
    if (selectedLines.length === 0) {
      setFeedback('Añade al menos 1 componente al kit.');
      return;
    }
    const dailyCents = Math.round((Number(dailyEur.replace(',', '.')) || 0) * 100);
    const res = await fetch('/api/admin/almacen/kits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, name, description: description || undefined, dailyCents, items: selectedLines }),
    });
    const data = await res.json();
    if (res.ok && data?.ok) {
      setShowCreate(false);
      setCode('');
      setName('');
      setDescription('');
      setSelectedLines([]);
      setFeedback('Kit creado y calculado en tiempo real.');
      await refreshKits();
    } else {
      setFeedback(data?.errorCode || 'No se pudo crear el kit.');
    }
  }

  async function handleDeleteKit(id: string) {
    const res = await fetch(`/api/admin/almacen/kits?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) await refreshKits();
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-zinc-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#FFEEC8]">
            RFC-OPS-1 · Packs Compuestos
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Kits & Disponibilidad por Mínimo Común</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/admin/almacen" className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-300">
              Inventario QR
            </Link>
            <Link href="/admin/almacen/kits" className="rounded border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-3 py-1.5 font-mono text-xs text-[#FFEEC8]">
              Kits & Packs
            </Link>
            <Link href="/admin/almacen/conflictos" className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-300">
              Conflictos & Subalquileres
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-zinc-400">
            Inicio
            <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="mt-1 block h-9 rounded border border-zinc-700 bg-zinc-950 px-2 font-mono text-xs text-white" />
          </label>
          <label className="text-[11px] text-zinc-400">
            Fin
            <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="mt-1 block h-9 rounded border border-zinc-700 bg-zinc-950 px-2 font-mono text-xs text-white" />
          </label>
          <button type="button" onClick={() => void refreshKits()} className="h-9 rounded border border-zinc-700 bg-zinc-900 px-3 font-mono text-xs text-white cursor-pointer">
            Recalcular
          </button>
          <button type="button" onClick={() => setShowCreate(true)} className="inline-flex h-9 items-center gap-1.5 rounded bg-[#E5412D] px-4 text-xs font-semibold text-white cursor-pointer">
            <Plus className="h-4 w-4" />
            Nuevo kit
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs text-[#FFEEC8]">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
      )}

      {kits.length === 0 ? (
        <div className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-10 text-center text-sm text-zinc-400">
          <Layers className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
          Aún no hay kits compuestos. Crea tu primer pack (ej. <em>Pack Sonido + Microfonía</em>) para calcular stock en tiempo real.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {kits.map((kit) => (
            <article key={kit.id} className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{kit.code}</span>
                  <h2 className="text-base font-bold text-white">{kit.name}</h2>
                </div>
                <button type="button" onClick={() => void handleDeleteKit(kit.id)} aria-label={`Eliminar ${kit.name}`} className="text-zinc-500 hover:text-red-400 cursor-pointer">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {kit.description && <p className="mt-1.5 text-xs text-zinc-400">{kit.description}</p>}
              <div className="mt-4 flex items-center justify-between rounded bg-zinc-950 px-3 py-2 font-mono text-xs">
                <span className="text-zinc-400">Kits disponibles</span>
                <span className={kit.availability.maxAvailableKits > 0 ? 'font-bold text-emerald-300' : 'font-bold text-red-400'}>
                  {kit.availability.maxAvailableKits} uds
                </span>
              </div>
              <ul className="mt-3 space-y-1.5 text-xs">
                {kit.items.map((c) => (
                  <li key={c.equipmentId} className="flex items-center justify-between text-zinc-300">
                    <span>
                      {c.quantity}× {c.modelName}
                      {kit.availability.bottleneckEquipmentId === c.equipmentId && (
                        <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">CUELLO</span>
                      )}
                    </span>
                    <span className="font-mono text-zinc-500">{c.availableUnits} libres</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 border-t border-zinc-800 pt-3 font-mono text-xs text-[#FFEEC8]">
                Tarifa día: {formatEur(kit.dailyCents)}
              </div>
            </article>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={handleCreateKit} className="w-full max-w-lg space-y-4 rounded-lg border border-zinc-700 bg-[#0d0d10] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Nuevo Kit / Pack</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-zinc-400 cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-zinc-300">
                Código *
                <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="KIT-SONIDO-300" className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Tarifa día (€)
                <input value={dailyEur} onChange={(e) => setDailyEur(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="col-span-2 text-xs text-zinc-300">
                Nombre *
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Pack Sonido + Microfonía" className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white" />
              </label>
              <label className="col-span-2 text-xs text-zinc-300">
                Descripción
                <input value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white" />
              </label>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-300">Componentes del kit:</p>
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded border border-zinc-800 bg-zinc-950 p-2">
                {inventoryItems.map((eq) => {
                  const found = selectedLines.find((l) => l.equipmentId === eq.id);
                  return (
                    <div key={eq.id} className="flex items-center justify-between gap-2 text-xs text-zinc-200">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(found)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedLines((prev) => [...prev, { equipmentId: eq.id, quantity: 1 }]);
                            else setSelectedLines((prev) => prev.filter((l) => l.equipmentId !== eq.id));
                          }}
                        />
                        {eq.modelName} ({eq.quantityTotal})
                      </label>
                      {found && (
                        <input
                          type="number"
                          min={1}
                          value={found.quantity}
                          onChange={(e) => {
                            const qty = Math.max(1, Number(e.target.value) || 1);
                            setSelectedLines((prev) => prev.map((l) => (l.equipmentId === eq.id ? { ...l, quantity: qty } : l)));
                          }}
                          className="h-7 w-16 rounded border border-zinc-700 bg-zinc-900 px-2 font-mono text-white"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded border border-zinc-700 px-4 py-2 text-xs text-zinc-300 cursor-pointer">Cancelar</button>
              <button type="submit" className="rounded bg-[#E5412D] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Guardar kit</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
