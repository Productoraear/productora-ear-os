'use client';

import React, { useState } from 'react';
import { Plus, Printer, Wrench, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';
import {
  RentalPrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/admin/almacen/RentalPrintableDocumentModal';

export interface RepairTicketsOverviewData {
  readonly tenantId: string;
  readonly tickets: Array<{
    id: string;
    ticketNumber: string;
    date: string;
    status: string;
    contactName: string;
    contactNif: string | null;
    subTotalCents: number;
    taxTotalCents: number;
    totalCents: number;
    convertedInvoiceId: string | null;
    convertedQuoteId: string | null;
    convertedPurchaseOrderId: string | null;
    notes: string | null;
    lines: Array<{ id: string; description: string; quantity: number; unitPriceCents: number; lineTotalCents: number }>;
  }>;
  readonly incidents: Array<{
    id: string;
    code: string;
    description: string;
    status: string;
    estimatedCostCents: number;
    modelName: string;
    commentsCount: number;
  }>;
}

function fmtEur(cents: number): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format((cents || 0) / 100);
}

export function AlmacenReparacionesClient({
  initialData,
  apiBase = '/api/admin/almacen/reparaciones',
  embeddedInPortal = false,
}: {
  readonly initialData: RepairTicketsOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<RepairTicketsOverviewData>(initialData);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintableDocumentData | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    contactName: '',
    description: 'Reparación de equipo dañado',
    quantity: '1',
    unitPriceEuros: '150',
    incidentId: '',
  });

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) setData({ tenantId: json.tenantId, tickets: json.tickets ?? [], incidents: json.incidents ?? [] });
    }
  }

  async function handleCreate(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const unitPriceCents = Math.max(0, Math.round((Number(form.unitPriceEuros.replace(',', '.')) || 0) * 100));
      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          action: 'ticket',
          data: {
            contactName: form.contactName.trim(),
            sourceIncidentIds: form.incidentId ? [form.incidentId] : [],
            lines: [
              {
                description: form.description.trim(),
                quantity: Math.max(1, Number(form.quantity) || 1),
                unitPriceCents,
                incidentId: form.incidentId || null,
              },
            ],
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo crear el parte.' });
        return;
      }
      setForm((p) => ({ ...p, contactName: '', incidentId: '' }));
      await reload();
      setFeedback({ kind: 'ok', text: `Parte ${json.item?.ticketNumber ?? ''} creado.` });
    } finally {
      setSaving(false);
    }
  }

  async function handleConvert(id: string, action: 'convert_invoice' | 'convert_quote' | 'convert_po'): Promise<void> {
    const res = await fetch(apiBase, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ action, id }),
    });
    const json = await res.json();
    if (res.ok && json.ok) {
      await reload();
      setFeedback({ kind: 'ok', text: `Convertido a ${json.result?.reference ?? 'documento'}.` });
    } else {
      setFeedback({ kind: 'error', text: json.message ?? 'No se pudo convertir.' });
    }
  }

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Mantenimiento & Refacturación</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <Wrench strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Partes de Reparación
            </h1>
            <AlmacenSubNav active="reparaciones" />
          </header>
        ) : null}

        {feedback ? (
          <div className={`flex items-center justify-between border px-4 py-2.5 text-[13px] ${feedback.kind === 'ok' ? 'border-black/15 bg-[#F9F9F9]' : 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#C9301F]'}`}>
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X strokeWidth={1.5} className="h-4 w-4" /></button>
          </div>
        ) : null}

        <form onSubmit={handleCreate} className="grid gap-3 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-6">
          <input required value={form.contactName} onChange={(e) => setForm((p) => ({ ...p, contactName: e.target.value }))} placeholder="Cliente o taller" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <select value={form.incidentId} onChange={(e) => setForm((p) => ({ ...p, incidentId: e.target.value }))} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
            <option value="">Sin incidencia vinculada</option>
            {data.incidents.map((i) => <option key={i.id} value={i.id}>{i.code} · {i.modelName}</option>)}
          </select>
          <input required value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Concepto reparación" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px] sm:col-span-2" />
          <input value={form.unitPriceEuros} onChange={(e) => setForm((p) => ({ ...p, unitPriceEuros: e.target.value }))} placeholder="Importe €" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]" />
          <button type="submit" disabled={saving} className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus strokeWidth={1.5} className="h-3.5 w-3.5" /> Crear parte
          </button>
        </form>

        <div className="overflow-x-auto border border-black/15">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
              <tr>
                <th className="px-4 py-2.5">Parte</th>
                <th className="px-4 py-2.5">Cliente / Taller</th>
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5 text-right">Conversión 1-clic</th>
              </tr>
            </thead>
            <tbody>
              {data.tickets.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-[#52565E]">No hay partes de reparación aún.</td></tr>
              ) : (
                data.tickets.map((t) => (
                  <tr key={t.id} className="border-b border-black/10">
                    <td className="px-4 py-2.5 font-mono">{t.ticketNumber}</td>
                    <td className="px-4 py-2.5">{t.contactName}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{t.status}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">{fmtEur(t.totalCents)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        <button type="button" onClick={() => void handleConvert(t.id, 'convert_invoice')} className="cursor-pointer rounded-[2px] bg-[#050609] px-2 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]">→ Factura</button>
                        <button type="button" onClick={() => void handleConvert(t.id, 'convert_quote')} className="cursor-pointer rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase">→ Presupuesto</button>
                        <button type="button" onClick={() => void handleConvert(t.id, 'convert_po')} className="cursor-pointer rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase">→ OC Taller</button>
                        <button
                          type="button"
                          onClick={() =>
                            setPrintDoc({
                              kindLabel: 'Parte de Reparación',
                              number: t.ticketNumber,
                              issuedAt: t.date,
                              statusLabel: t.status,
                              customerName: t.contactName,
                              customerNif: t.contactNif,
                              subTotalCents: t.subTotalCents,
                              taxesCents: t.taxTotalCents,
                              netCents: t.subTotalCents,
                              grossCents: t.totalCents,
                              notes: t.notes,
                              lines: t.lines.map((l) => ({
                                itemName: l.description,
                                quantity: l.quantity,
                                unitPriceCents: l.unitPriceCents,
                                linePriceCents: l.lineTotalCents,
                              })),
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase"
                        >
                          <Printer strokeWidth={1.5} className="h-3 w-3" /> A4
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {printDoc ? <RentalPrintableDocumentModal doc={printDoc} onClose={() => setPrintDoc(null)} /> : null}
    </div>
  );
}
