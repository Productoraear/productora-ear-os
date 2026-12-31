'use client';

import React, { useState } from 'react';
import { ArrowLeftRight, Plus, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface StockOperationsData {
  readonly tenantId: string;
  readonly serializedItems: Array<{
    id: string;
    code: string;
    serialNumber: string | null;
    status: string;
    condition: string;
    inventoryType: string;
    ownedPercentBps: number;
    ownedNetBookValueCents: number | null;
    equipment: { id: string; modelName: string; sku: string | null; category: string };
  }>;
  readonly bulkEntries: Array<{
    id: string;
    variantName: string;
    stockType: string;
    quantity: number;
    equipment: { id: string; modelName: string; sku: string | null };
    space: { id: string; name: string; isWarehouse: boolean };
  }>;
  readonly additions: Array<{
    id: string;
    quantity: number;
    unitCostCents: number;
    reason: string;
    spaceName: string;
    createdAt: string;
    equipment: { id: string; modelName: string; sku: string | null };
  }>;
  readonly counts: Array<{
    id: string;
    expectedQty: number;
    countedQty: number;
    deltaQty: number;
    reason: string;
    spaceName: string;
    countedAt: string;
    equipment: { id: string; modelName: string; sku: string | null };
  }>;
  readonly transfers: Array<{
    id: string;
    code: string;
    quantity: number;
    status: string;
    fromSpaceName: string;
    toSpaceName: string;
    transferredAt: string;
    equipment: { id: string; modelName: string; sku: string | null };
  }>;
  readonly spaces: Array<{ id: string; name: string; isWarehouse: boolean }>;
  readonly equipment: Array<{ id: string; modelName: string; sku: string | null; quantityTotal: number }>;
}

type StockTab = 'transfers' | 'serialized' | 'bulk' | 'additions' | 'counts';

function fmtEur(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—';
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export function AlmacenTransferenciasClient({
  initialData,
  apiBase = '/api/admin/almacen/stock',
  embeddedInPortal = false,
  initialTab = 'transfers',
}: {
  readonly initialData: StockOperationsData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
  readonly initialTab?: StockTab;
}): React.JSX.Element {
  const [data, setData] = useState<StockOperationsData>(initialData);
  const [tab, setTab] = useState<StockTab>(initialTab);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const firstEq = initialData.equipment[0]?.id ?? '';
  const firstSp = initialData.spaces[0]?.id ?? '';
  const secondSp = initialData.spaces[1]?.id ?? firstSp;

  const [addForm, setAddForm] = useState({ equipmentId: firstEq, spaceId: firstSp, quantity: '1', unitCostEuros: '0', reason: 'Reposición de almacén' });
  const [cntForm, setCntForm] = useState({ equipmentId: firstEq, spaceId: firstSp, countedQty: '0', reason: 'Recuento físico periódico' });
  const [trfForm, setTrfForm] = useState({ equipmentId: firstEq, fromSpaceId: firstSp, toSpaceId: secondSp, quantity: '1', notes: '' });
  const [serForm, setSerForm] = useState({ equipmentId: firstEq, code: '', serialNumber: '', costEuros: '500' });

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) {
        setData({
          tenantId: json.tenantId,
          serializedItems: json.serializedItems ?? [],
          bulkEntries: json.bulkEntries ?? [],
          additions: json.additions ?? [],
          counts: json.counts ?? [],
          transfers: json.transfers ?? [],
          spaces: json.spaces ?? [],
          equipment: json.equipment ?? [],
        });
      }
    }
  }

  async function submitPost(action: string, payload: Record<string, unknown>, okText: string): Promise<void> {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ action, data: payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'Operación no completada.' });
        return;
      }
      await reload();
      setFeedback({ kind: 'ok', text: okText });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Control de Inventario</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <ArrowLeftRight strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Stock, Serializados & Transferencias
            </h1>
            <AlmacenSubNav active="transferencias" />
          </header>
        ) : null}

        {feedback ? (
          <div className={`flex items-center justify-between border px-4 py-2.5 text-[13px] ${feedback.kind === 'ok' ? 'border-black/15 bg-[#F9F9F9]' : 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#C9301F]'}`}>
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X strokeWidth={1.5} className="h-4 w-4" /></button>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2 border-b border-black/10 pb-3">
          {([
            ['transfers', `Transferencias (${data.transfers.length})`],
            ['serialized', `Serializados (${data.serializedItems.length})`],
            ['bulk', `Bultos (${data.bulkEntries.length})`],
            ['additions', `Entradas (${data.additions.length})`],
            ['counts', `Recuentos (${data.counts.length})`],
          ] as Array<[StockTab, string]>).map(([id, label]) => (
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

        {tab === 'transfers' ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPost(
                  'transfer',
                  {
                    equipmentId: trfForm.equipmentId,
                    fromSpaceId: trfForm.fromSpaceId,
                    toSpaceId: trfForm.toSpaceId,
                    quantity: Math.max(1, Number(trfForm.quantity) || 1),
                    notes: trfForm.notes || null,
                  },
                  'Transferencia completada entre almacenes.',
                );
              }}
              className="grid gap-3 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-5"
            >
              <select value={trfForm.equipmentId} onChange={(e) => setTrfForm((p) => ({ ...p, equipmentId: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
                {data.equipment.map((eq) => <option key={eq.id} value={eq.id}>{eq.modelName}</option>)}
              </select>
              <select value={trfForm.fromSpaceId} onChange={(e) => setTrfForm((p) => ({ ...p, fromSpaceId: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
                {data.spaces.map((sp) => <option key={sp.id} value={sp.id}>Desde: {sp.name}</option>)}
              </select>
              <select value={trfForm.toSpaceId} onChange={(e) => setTrfForm((p) => ({ ...p, toSpaceId: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
                {data.spaces.map((sp) => <option key={sp.id} value={sp.id}>Hacia: {sp.name}</option>)}
              </select>
              <input type="number" min={1} value={trfForm.quantity} onChange={(e) => setTrfForm((p) => ({ ...p, quantity: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
              <button type="submit" disabled={saving} className="cursor-pointer rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">Trasladar</button>
            </form>
            <div className="overflow-x-auto border border-black/15">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                  <tr><th className="px-4 py-2.5">Código</th><th className="px-4 py-2.5">Artículo</th><th className="px-4 py-2.5">Origen → Destino</th><th className="px-4 py-2.5 text-right">Cant.</th></tr>
                </thead>
                <tbody>
                  {data.transfers.map((t) => (
                    <tr key={t.id} className="border-b border-black/10">
                      <td className="px-4 py-2.5 font-mono">{t.code}</td>
                      <td className="px-4 py-2.5">{t.equipment.modelName}</td>
                      <td className="px-4 py-2.5 text-[#52565E]">{t.fromSpaceName} → {t.toSpaceName}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">{t.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {tab === 'serialized' ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPost(
                  'serialized',
                  {
                    equipmentId: serForm.equipmentId,
                    code: serForm.code.trim(),
                    serialNumber: serForm.serialNumber.trim() || null,
                    costCents: Math.max(0, Math.round((Number(serForm.costEuros.replace(',', '.')) || 0) * 100)),
                  },
                  'Unidad serializada registrada.',
                );
                setSerForm((p) => ({ ...p, code: '', serialNumber: '' }));
              }}
              className="grid gap-3 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-5"
            >
              <select value={serForm.equipmentId} onChange={(e) => setSerForm((p) => ({ ...p, equipmentId: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
                {data.equipment.map((eq) => <option key={eq.id} value={eq.id}>{eq.modelName}</option>)}
              </select>
              <input required value={serForm.code} onChange={(e) => setSerForm((p) => ({ ...p, code: e.target.value }))} placeholder="Código único (UNIT-01)" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
              <input value={serForm.serialNumber} onChange={(e) => setSerForm((p) => ({ ...p, serialNumber: e.target.value }))} placeholder="N.º serie fabricante" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
              <input value={serForm.costEuros} onChange={(e) => setSerForm((p) => ({ ...p, costEuros: e.target.value }))} placeholder="Coste €" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
              <button type="submit" disabled={saving} className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#050609] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]"><Plus className="h-3.5 w-3.5" />Alta unidad</button>
            </form>
            <div className="overflow-x-auto border border-black/15">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                  <tr><th className="px-4 py-2.5">Código</th><th className="px-4 py-2.5">Artículo</th><th className="px-4 py-2.5">Estado</th><th className="px-4 py-2.5 text-right">Valor neto propio</th></tr>
                </thead>
                <tbody>
                  {data.serializedItems.map((s) => (
                    <tr key={s.id} className="border-b border-black/10">
                      <td className="px-4 py-2.5 font-mono">{s.code}</td>
                      <td className="px-4 py-2.5">{s.equipment.modelName}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{s.status}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{fmtEur(s.ownedNetBookValueCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {tab === 'bulk' ? (
          <div className="overflow-x-auto border border-black/15">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                <tr><th className="px-4 py-2.5">Artículo</th><th className="px-4 py-2.5">Almacén</th><th className="px-4 py-2.5">Variante / Tipo</th><th className="px-4 py-2.5 text-right">Cantidad</th></tr>
              </thead>
              <tbody>
                {data.bulkEntries.map((b) => (
                  <tr key={b.id} className="border-b border-black/10">
                    <td className="px-4 py-2.5">{b.equipment.modelName}</td>
                    <td className="px-4 py-2.5">{b.space.name}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{b.variantName} · {b.stockType}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">{b.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {tab === 'additions' ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPost(
                  'addition',
                  {
                    equipmentId: addForm.equipmentId,
                    spaceId: addForm.spaceId,
                    quantity: Math.max(1, Number(addForm.quantity) || 1),
                    unitCostCents: Math.max(0, Math.round((Number(addForm.unitCostEuros.replace(',', '.')) || 0) * 100)),
                    reason: addForm.reason.trim(),
                  },
                  'Entrada de stock registrada.',
                );
              }}
              className="grid gap-3 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-5"
            >
              <select value={addForm.equipmentId} onChange={(e) => setAddForm((p) => ({ ...p, equipmentId: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
                {data.equipment.map((eq) => <option key={eq.id} value={eq.id}>{eq.modelName}</option>)}
              </select>
              <select value={addForm.spaceId} onChange={(e) => setAddForm((p) => ({ ...p, spaceId: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
                {data.spaces.map((sp) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
              </select>
              <input type="number" min={1} value={addForm.quantity} onChange={(e) => setAddForm((p) => ({ ...p, quantity: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
              <input value={addForm.reason} onChange={(e) => setAddForm((p) => ({ ...p, reason: e.target.value }))} placeholder="Motivo" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
              <button type="submit" disabled={saving} className="cursor-pointer rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">Registrar entrada</button>
            </form>
            <div className="overflow-x-auto border border-black/15">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                  <tr><th className="px-4 py-2.5">Artículo</th><th className="px-4 py-2.5">Almacén</th><th className="px-4 py-2.5 text-right">Cantidad</th><th className="px-4 py-2.5">Motivo</th></tr>
                </thead>
                <tbody>
                  {data.additions.map((a) => (
                    <tr key={a.id} className="border-b border-black/10">
                      <td className="px-4 py-2.5">{a.equipment.modelName}</td>
                      <td className="px-4 py-2.5">{a.spaceName}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">+{a.quantity}</td>
                      <td className="px-4 py-2.5 text-[#52565E]">{a.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {tab === 'counts' ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPost(
                  'count',
                  {
                    equipmentId: cntForm.equipmentId,
                    spaceId: cntForm.spaceId,
                    countedQty: Math.max(0, Number(cntForm.countedQty) || 0),
                    reason: cntForm.reason.trim(),
                  },
                  'Recuento físico aplicado.',
                );
              }}
              className="grid gap-3 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-5"
            >
              <select value={cntForm.equipmentId} onChange={(e) => setCntForm((p) => ({ ...p, equipmentId: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
                {data.equipment.map((eq) => <option key={eq.id} value={eq.id}>{eq.modelName}</option>)}
              </select>
              <select value={cntForm.spaceId} onChange={(e) => setCntForm((p) => ({ ...p, spaceId: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
                {data.spaces.map((sp) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
              </select>
              <input type="number" min={0} value={cntForm.countedQty} onChange={(e) => setCntForm((p) => ({ ...p, countedQty: e.target.value }))} placeholder="Contado" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
              <input required value={cntForm.reason} onChange={(e) => setCntForm((p) => ({ ...p, reason: e.target.value }))} placeholder="Motivo del ajuste" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
              <button type="submit" disabled={saving} className="cursor-pointer rounded-[2px] bg-[#050609] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">Aplicar recuento</button>
            </form>
            <div className="overflow-x-auto border border-black/15">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                  <tr><th className="px-4 py-2.5">Artículo</th><th className="px-4 py-2.5">Almacén</th><th className="px-4 py-2.5 text-right">Esperado / Contado</th><th className="px-4 py-2.5 text-right">Ajuste</th><th className="px-4 py-2.5">Motivo</th></tr>
                </thead>
                <tbody>
                  {data.counts.map((c) => (
                    <tr key={c.id} className="border-b border-black/10">
                      <td className="px-4 py-2.5">{c.equipment.modelName}</td>
                      <td className="px-4 py-2.5">{c.spaceName}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{c.expectedQty} → {c.countedQty}</td>
                      <td className={`px-4 py-2.5 text-right font-mono font-semibold ${c.deltaQty < 0 ? 'text-[#E5412D]' : ''}`}>{c.deltaQty > 0 ? `+${c.deltaQty}` : c.deltaQty}</td>
                      <td className="px-4 py-2.5 text-[#52565E]">{c.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
