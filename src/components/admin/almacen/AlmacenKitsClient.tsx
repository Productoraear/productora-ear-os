'use client';

import React, { useMemo, useState } from 'react';
import { Layers, Plus, Trash2, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';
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

  const equipmentById = useMemo(() => {
    const map = new Map<string, InventoryItemWithMetrics>();
    for (const eq of inventoryItems) map.set(eq.id, eq);
    return map;
  }, [inventoryItems]);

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
            RFC-OPS-2 · Packs Compuestos (Paridad Filmo)
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Kits & Disponibilidad por Mínimo Común</h1>
          <AlmacenSubNav active="kits" />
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
        <div className="space-y-4">
          {kits.map((kit) => {
            const sumComponentsCents = kit.items.reduce((acc, c) => {
              const eq = equipmentById.get(c.equipmentId);
              return acc + (eq?.dailyRateCents ?? 0) * c.quantity;
            }, 0);
            const discountCents = Math.max(0, sumComponentsCents - kit.dailyCents);
            const kitAlternatives = Array.from(
              new Set(
                kit.items.flatMap((c) => equipmentById.get(c.equipmentId)?.alternatives ?? []),
              ),
            );

            return (
              <article key={kit.id} className="overflow-hidden rounded-lg border border-zinc-800 bg-[#0d0d10]">
                <div className="flex flex-col gap-3 border-b border-zinc-800 bg-zinc-950 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{kit.code}</span>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          kit.availability.maxAvailableKits > 0
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-red-500/15 text-red-300'
                        }`}
                      >
                        {kit.availability.maxAvailableKits} kits disponibles
                      </span>
                    </div>
                    <h2 className="mt-1 text-base font-bold text-white">{kit.name}</h2>
                    {kit.description && <p className="mt-0.5 text-xs text-zinc-400">{kit.description}</p>}
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right font-mono">
                      <span className="block text-[10px] uppercase text-zinc-500">Tarifa Pack / día</span>
                      <span className="text-lg font-bold text-[#FFEEC8]">{formatEur(kit.dailyCents)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteKit(kit.id)}
                      aria-label={`Eliminar ${kit.name}`}
                      className="rounded border border-zinc-800 p-2 text-zinc-500 hover:border-red-500/40 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Component Pricing Table (Filmo 03.png parity) */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="border-b border-zinc-800/80 font-mono text-[10px] uppercase text-zinc-500">
                      <tr>
                        <th className="px-4 py-2.5">Artículo</th>
                        <th className="px-4 py-2.5">Cantidad</th>
                        <th className="px-4 py-2.5">Precio unitario/día</th>
                        <th className="px-4 py-2.5">Libres</th>
                        <th className="px-4 py-2.5 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/50">
                      {kit.items.map((c) => {
                        const eq = equipmentById.get(c.equipmentId);
                        const unitCents = eq?.dailyRateCents ?? 0;
                        const subtotalCents = unitCents * c.quantity;
                        const isBottleneck = kit.availability.bottleneckEquipmentId === c.equipmentId;
                        return (
                          <tr key={c.equipmentId} className="hover:bg-zinc-900/40">
                            <td className="px-4 py-2.5 text-zinc-200">
                              <span className="font-medium text-white">{c.modelName}</span>
                              {c.sku && <span className="ml-2 font-mono text-[10px] text-zinc-500">{c.sku}</span>}
                              {isBottleneck && (
                                <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                                  CUELLO DE BOTELLA
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-white">{c.quantity}×</td>
                            <td className="px-4 py-2.5 font-mono text-zinc-300">{formatEur(unitCents)}</td>
                            <td className={`px-4 py-2.5 font-mono ${c.availableUnits < c.quantity ? 'text-red-300' : 'text-emerald-300'}`}>
                              {c.availableUnits} uds
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-white">{formatEur(subtotalCents)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="border-t border-zinc-800 bg-zinc-950/70 font-mono text-xs">
                      <tr>
                        <td colSpan={4} className="px-4 py-2 text-right text-zinc-400">
                          Suma componentes por separado
                        </td>
                        <td className="px-4 py-2 text-right text-zinc-300">{formatEur(sumComponentsCents)}</td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="px-4 py-2 text-right text-zinc-400">
                          Descuento pack incluido
                        </td>
                        <td className="px-4 py-2 text-right text-emerald-300">-{formatEur(discountCents)}</td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="px-4 py-2.5 text-right font-semibold text-white">
                          Total Kit / día
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-[#FFEEC8]">
                          {formatEur(kit.dailyCents)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {kitAlternatives.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/80 px-4 py-2.5 text-[11px]">
                    <span className="font-mono uppercase text-zinc-500">Alternativas:</span>
                    {kitAlternatives.map((alt) => (
                      <span
                        key={alt}
                        className="rounded border border-[#FFEEC8]/30 bg-[#FFEEC8]/10 px-2 py-0.5 font-mono text-[#FFEEC8]"
                      >
                        {alt}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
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
