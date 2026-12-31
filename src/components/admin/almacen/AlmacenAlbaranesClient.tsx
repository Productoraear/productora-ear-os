'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  PenTool,
  Plus,
  Printer,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';
import type { AlbaranRowDto } from '@/lib/inventory/almacen-ops2-service';

const RESERVATION_STEPS = ['DRAFT', 'RESERVED', 'PREPARED', 'PICKED_UP', 'RETURNED', 'CHECKED_IN'] as const;
type ProfitLayer = 'virtual' | 'prevista' | 'real';

function formatEur(cents: number): string {
  return `${(cents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function AlmacenAlbaranesClient({
  initialAlbaranes,
}: {
  initialAlbaranes: AlbaranRowDto[];
}) {
  const [albaranes, setAlbaranes] = useState<AlbaranRowDto[]>(initialAlbaranes);
  const [selectedId, setSelectedId] = useState<string | null>(initialAlbaranes[0]?.id ?? null);
  const [profitLayer, setProfitLayer] = useState<ProfitLayer>('virtual');
  const [qrInput, setQrInput] = useState('');
  const [qrDirection, setQrDirection] = useState<'OUT' | 'IN'>('OUT');
  const [signerName, setSignerName] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [destinationLabel, setDestinationLabel] = useState('');
  const [originLabel, setOriginLabel] = useState('Nave Central EAR · Méntrida');
  const [revenueEur, setRevenueEur] = useState('1800');
  const [extCostEur, setExtCostEur] = useState('250');
  const [intCostEur, setIntCostEur] = useState('320');
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState(1);

  // Canvas signature state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  const selected = albaranes.find((a) => a.id === selectedId) ?? albaranes[0] ?? null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#050609';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    setHasStroke(false);
  }, [selected?.id]);

  function getCanvasPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
    setHasStroke(true);
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  function onPointerUp() {
    drawingRef.current = false;
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  }

  async function refresh() {
    const res = await fetch('/api/admin/almacen/albaranes', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const json = await res.json();
    if (json?.ok && Array.isArray(json.waybills)) {
      setAlbaranes(json.waybills);
      if (!selectedId && json.waybills[0]?.id) setSelectedId(json.waybills[0].id);
    }
  }

  async function patchAlbaran(payload: Record<string, unknown>, okMessage: string) {
    const res = await fetch('/api/admin/almacen/albaranes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setFeedback({ kind: 'ok', text: okMessage });
      await refresh();
    } else {
      setFeedback({ kind: 'err', text: json?.errorCode || 'No se pudo actualizar el albarán.' });
    }
  }

  async function handleToggleCheck(kind: 'OUT' | 'IN', idx: number) {
    if (!selected) return;
    const source = kind === 'OUT' ? selected.checklistOut : selected.checklistIn;
    const next = source.map((entry, i) => (i === idx ? { ...entry, checked: !entry.checked } : entry));
    await patchAlbaran(
      {
        id: selected.id,
        ...(kind === 'OUT' ? { checklistOut: next } : { checklistIn: next }),
      },
      `Checklist ${kind} actualizado.`,
    );
  }

  async function handleAppendQrScan(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !qrInput.trim()) return;
    await patchAlbaran(
      {
        id: selected.id,
        appendQrScan: {
          code: qrInput.trim(),
          direction: qrDirection,
          scannedAt: new Date().toISOString(),
        },
      },
      `Lectura QR (${qrDirection}) registrada: ${qrInput.trim()}`,
    );
    setQrInput('');
  }

  async function handleSaveSignature() {
    if (!selected || !canvasRef.current || !hasStroke) {
      setFeedback({ kind: 'err', text: 'Dibuja una firma manuscrita antes de sellar el albarán.' });
      return;
    }
    const name = signerName.trim();
    if (name.length < 2) {
      setFeedback({ kind: 'err', text: 'Indica el nombre completo de quien firma.' });
      return;
    }
    const dataUrl = canvasRef.current.toDataURL('image/png');
    await patchAlbaran(
      {
        id: selected.id,
        signerName: name,
        signatureDataUrl: dataUrl,
      },
      'Albarán firmado y con sello digital de integridad.',
    );
  }

  async function handleTransitionReservation(reservationId: string, nextStatus: string) {
    const res = await fetch('/api/admin/almacen/availability', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reservationId, nextStatus }),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setFeedback({ kind: 'ok', text: `Reserva movida a ${nextStatus}.` });
      await refresh();
    } else {
      setFeedback({ kind: 'err', text: json?.errorCode || 'Transición no permitida.' });
    }
  }

  async function handleCreateAlbaran(e: React.FormEvent) {
    e.preventDefault();
    const toCents = (raw: string) => Math.max(0, Math.round((Number(raw.replace(',', '.')) || 0) * 100));
    const res = await fetch('/api/admin/almacen/albaranes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originLabel,
        destinationLabel,
        revenueCents: toCents(revenueEur),
        externalCostCents: toCents(extCostEur),
        internalCostCents: toCents(intCostEur),
        items: [{ name: itemName, quantity: Number(itemQty) || 1 }],
      }),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setShowCreate(false);
      setDestinationLabel('');
      setItemName('');
      setSelectedId(json.waybill.id);
      setFeedback({ kind: 'ok', text: `Albarán ${json.waybill.referenceCode} creado.` });
      await refresh();
    } else {
      setFeedback({ kind: 'err', text: json?.errorCode || 'No se pudo crear el albarán.' });
    }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-black/10 pb-5 lg:flex-row lg:items-end lg:justify-between print:hidden">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E5412D]">
            Albaranes Imprimibles, Firma Digital y Rentabilidad
          </p>
          <h2 className="mt-1 font-sans font-semibold text-2xl sm:text-3xl font-normal uppercase tracking-[-0.02em] text-[#050609]">Albaranes, Checklists & Firma Digital</h2>
          <AlmacenSubNav active="albaranes" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-xs text-[#050609] hover:border-[#E5412D]/40 cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[#E5412D]" />
            Imprimir A4
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-4 text-xs font-semibold text-[#FFFFFF] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Nuevo albarán
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded border px-4 py-2 text-xs print:hidden ${
            feedback.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800'
              : 'border-red-500/40 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Selector pills */}
      <div className="flex flex-wrap gap-2 print:hidden">
        {albaranes.map((alb) => (
          <button
            key={alb.id}
            type="button"
            onClick={() => setSelectedId(alb.id)}
            className={`inline-flex items-center gap-2 rounded border px-3 py-1.5 font-mono text-xs cursor-pointer ${
              selected?.id === alb.id
                ? 'border-[#E5412D] bg-[#FFEEC8]/40 text-[#050609]'
                : 'border-black/10 bg-[#F9F9F9] text-[#050609]/90 hover:border-black/10'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            {alb.referenceCode ?? alb.id.slice(0, 8)}
            {alb.signatureHash && <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />}
          </button>
        ))}
      </div>

      {!selected ? (
        <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-10 text-center text-sm text-[#52565E]">
          No hay albaranes aún. Crea uno nuevo o ejecuta el seed de referencia.
        </div>
      ) : (
        /* Split-pane Filmo 05.png parity */
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_0.9fr]">
          {/* Left: Printable A4 Preview */}
          <article className="space-y-5 rounded-none border border-zinc-300 bg-white p-6 text-zinc-900 shadow-sm print:border-0 print:shadow-none">
            <header className="flex items-start justify-between border-b border-zinc-300 pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#52565E]">
                  Productora EAR · Albarán Oficial de Material
                </p>
                <h2 className="mt-1 text-xl font-bold">{selected.referenceCode ?? selected.id}</h2>
                <p className="mt-1 text-xs text-[#52565E]">
                  {selected.originLabel ?? '—'} → <strong>{selected.destinationLabel ?? '—'}</strong>
                </p>
              </div>
              <div className="text-right font-mono text-[11px] text-[#52565E]">
                <div>Estado: <strong className="text-[#080807]">{selected.status}</strong></div>
                <div>Fecha: {selected.startsAt ? selected.startsAt.slice(0, 10) : '—'}</div>
              </div>
            </header>

            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-300 font-mono text-[10px] uppercase text-[#52565E]">
                <tr>
                  <th className="py-2">Concepto / Equipo</th>
                  <th className="py-2 text-right">Cantidad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {selected.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 font-medium">{item.name}</td>
                    <td className="py-2 text-right font-mono">{item.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Inherited OUT / IN Checklists */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-[2px] border border-zinc-200 p-3">
                <h3 className="mb-2 font-mono text-[10px] font-bold uppercase text-[#52565E]">
                  Checklist Salida (OUT)
                </h3>
                <ul className="space-y-1.5 text-xs">
                  {selected.checklistOut.map((c, idx) => (
                    <li key={`${c.label}-${idx}`}>
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={c.checked}
                          onChange={() => void handleToggleCheck('OUT', idx)}
                          className="mt-0.5"
                        />
                        <span className={c.checked ? 'line-through text-[#52565E]' : ''}>{c.label}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[2px] border border-zinc-200 p-3">
                <h3 className="mb-2 font-mono text-[10px] font-bold uppercase text-[#52565E]">
                  Checklist Retorno (IN)
                </h3>
                <ul className="space-y-1.5 text-xs">
                  {selected.checklistIn.map((c, idx) => (
                    <li key={`${c.label}-${idx}`}>
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={c.checked}
                          onChange={() => void handleToggleCheck('IN', idx)}
                          className="mt-0.5"
                        />
                        <span className={c.checked ? 'line-through text-[#52565E]' : ''}>{c.label}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Seal / Signature Display */}
            <div className="border-t border-zinc-300 pt-4">
              {selected.signatureHash ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      FIRMADO POR: {selected.signerName ?? '—'}
                    </div>
                    <p className="font-mono text-[10px] text-[#52565E] break-all">
                      Sello de integridad: {selected.signatureHash}
                    </p>
                    <p className="font-mono text-[10px] text-[#52565E]">
                      {selected.signedAt ? new Date(selected.signedAt).toLocaleString('es-ES') : ''}
                    </p>
                  </div>
                  {selected.signatureDataUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={selected.signatureDataUrl}
                      alt="Firma manuscrita"
                      className="h-20 w-44 rounded-[2px] border border-zinc-300 bg-white object-contain"
                    />
                  )}
                </div>
              ) : (
                <p className="font-mono text-[11px] text-amber-700">
                  Pendiente de firma manuscrita y sello digital de integridad.
                </p>
              )}
            </div>
          </article>

          {/* Right: Control Panel (Profitability 3-layers + Signature Pad + QR Log + Reservations) */}
          <div className="space-y-4 print:hidden">
            {/* 3-Layer Profitability Card (Filmo 05.png parity) */}
            <section className="rounded-none border border-black/10 bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#E5412D]">
                  Rentabilidad en 3 capas
                </h3>
                <div className="inline-flex rounded-[2px] border border-black/10 bg-[#F9F9F9] p-0.5 font-mono text-[10px]">
                  {(['virtual', 'prevista', 'real'] as const).map((layer) => (
                    <button
                      key={layer}
                      type="button"
                      onClick={() => setProfitLayer(layer)}
                      className={`rounded px-2 py-1 cursor-pointer ${
                        profitLayer === layer ? 'bg-[#050609] font-semibold text-[#FFFFFF]' : 'text-[#52565E]'
                      }`}
                    >
                      {layer === 'virtual' ? 'Virtual' : layer === 'prevista' ? 'Prevista' : 'Real'}
                    </button>
                  ))}
                </div>
              </div>
              {(() => {
                const p = selected.profitability[profitLayer];
                return (
                  <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="rounded-[2px] bg-[#F9F9F9] p-2.5">
                      <span className="block text-[10px] text-[#52565E]">Ingresos</span>
                      <span className="font-bold text-[#050609]">{formatEur(p.revenueCents)}</span>
                    </div>
                    <div className="rounded-[2px] bg-[#F9F9F9] p-2.5">
                      <span className="block text-[10px] text-[#52565E]">Coste externo</span>
                      <span className="text-[#050609]/90">{formatEur(p.externalCostCents)}</span>
                    </div>
                    <div className="rounded-[2px] bg-[#F9F9F9] p-2.5">
                      <span className="block text-[10px] text-[#52565E]">Coste interno</span>
                      <span className="text-[#050609]/90">{formatEur(p.internalCostCents)}</span>
                    </div>
                    <div className="rounded-[2px] bg-[#F9F9F9] p-2.5">
                      <span className="block text-[10px] text-[#52565E]">Margen ({p.marginPct}%)</span>
                      <span className={`font-bold ${p.marginCents >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {formatEur(p.marginCents)}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </section>

            {/* Handwritten Signature Pad */}
            <section className="space-y-3 rounded-none border border-black/10 bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#050609]">
                  <PenTool className="h-3.5 w-3.5 text-[#E5412D]" />
                  Firma manuscrita + sello digital de integridad
                </h3>
                <button type="button" onClick={clearCanvas} className="font-mono text-[10px] text-[#52565E] hover:text-[#050609] cursor-pointer">
                  Limpiar
                </button>
              </div>
              <input
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="Nombre completo del firmante"
                className="h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-xs text-[#050609]"
              />
              <canvas
                ref={canvasRef}
                width={460}
                height={140}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerLeave={onPointerUp}
                className="w-full touch-none rounded-[2px] border border-black/10 bg-white cursor-crosshair"
              />
              <button
                type="button"
                onClick={() => void handleSaveSignature()}
                className="w-full rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#c93624] cursor-pointer"
              >
                Firmar y sellar albarán
              </button>
            </section>

            {/* QR Scan Log */}
            <section className="space-y-2 rounded-none border border-black/10 bg-[#FFFFFF] p-4">
              <h3 className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#050609]">
                <QrCode className="h-3.5 w-3.5 text-[#E5412D]" />
                Registro de escaneos QR ({selected.qrScanLog.length})
              </h3>
              <form onSubmit={handleAppendQrScan} className="flex gap-2">
                <select
                  value={qrDirection}
                  onChange={(e) => setQrDirection(e.target.value as 'OUT' | 'IN')}
                  className="h-8 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 font-mono text-[11px] text-[#050609]"
                >
                  <option value="OUT">OUT</option>
                  <option value="IN">IN</option>
                </select>
                <input
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Escanear código EAR-EQ-..."
                  className="h-8 flex-1 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 font-mono text-[11px] text-[#050609]"
                />
                <button type="submit" className="h-8 rounded-[2px] bg-[#EFEFEF] px-3 font-mono text-[11px] text-[#050609] cursor-pointer">
                  Log
                </button>
              </form>
              {selected.qrScanLog.length > 0 && (
                <ul className="max-h-28 space-y-1 overflow-y-auto pt-1 font-mono text-[10px] text-[#52565E]">
                  {selected.qrScanLog.map((s, idx) => (
                    <li key={`${s.code}-${idx}`} className="flex justify-between rounded-[2px] bg-[#F9F9F9] px-2 py-1">
                      <span>[{s.direction}] {s.code}</span>
                      <span>{s.scannedAt.slice(11, 16)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Linked Reservation Status Stepper */}
            {selected.reservations.length > 0 && (
              <section className="space-y-2 rounded-none border border-black/10 bg-[#FFFFFF] p-4">
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#050609]">
                  Reservas vinculadas ({selected.reservations.length})
                </h3>
                {selected.reservations.map((r) => (
                  <div key={r.id} className="space-y-1.5 rounded-[2px] border border-black/10 bg-[#F9F9F9] p-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium text-[#050609]">{r.quantity}× {r.modelName}</span>
                      <span className="font-mono text-[10px] text-[#E5412D]">{r.status}</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {RESERVATION_STEPS.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleTransitionReservation(r.id, st)}
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] cursor-pointer ${
                            r.status === st ? 'bg-[#050609] font-bold text-[#FFFFFF]' : 'border border-black/10 text-[#52565E] hover:text-[#FFFFFF]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      )}

      {/* Modal Nuevo Albarán */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/45 p-4 print:hidden">
          <form onSubmit={handleCreateAlbaran} className="w-full max-w-lg space-y-4 rounded-none border border-black/10 bg-[#FFFFFF] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#050609]">Nuevo Albarán</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[#52565E] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 text-xs text-[#050609]/90">
                Origen
                <input required value={originLabel} onChange={(e) => setOriginLabel(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]" />
              </label>
              <label className="col-span-2 text-xs text-[#050609]/90">
                Destino / Finca *
                <input required value={destinationLabel} onChange={(e) => setDestinationLabel(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]" />
              </label>
              <label className="col-span-2 text-xs text-[#050609]/90">
                Primer equipo / concepto *
                <input required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Sistema Bose F1 812" className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Cantidad
                <input type="number" min={1} value={itemQty} onChange={(e) => setItemQty(Number(e.target.value))} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Ingresos (€)
                <input value={revenueEur} onChange={(e) => setRevenueEur(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Coste externo (€)
                <input value={extCostEur} onChange={(e) => setExtCostEur(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Coste interno (€)
                <input value={intCostEur} onChange={(e) => setIntCostEur(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-[2px] border border-black/10 px-4 py-2 text-xs text-[#050609]/90 cursor-pointer">Cancelar</button>
              <button type="submit" className="rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] cursor-pointer">Crear</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
