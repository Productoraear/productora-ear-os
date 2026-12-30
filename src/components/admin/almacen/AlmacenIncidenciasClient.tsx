'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  MapPin,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface ImageMarker {
  url: string;
  x: number;
  y: number;
  note: string;
}

export interface IncidentRowDto {
  id: string;
  code: string;
  equipmentId: string;
  eventId: string | null;
  severity: string;
  detectedIn: string;
  blocksAvailability: boolean;
  affectedQty: number;
  description: string;
  status: string;
  estimatedCostCents: number | null;
  actualCostCents: number | null;
  billableCents: number | null;
  chargeToClient: boolean;
  imageMarkersJson: ImageMarker[];
  createdAt: string;
  equipment: { modelName: string; sku: string | null; serialNumber: string };
}

const INCIDENT_STEPS = ['OPEN', 'WAITING', 'REPAIRING', 'INVOICED', 'CLOSED'] as const;

const STEP_LABELS: Record<(typeof INCIDENT_STEPS)[number], string> = {
  OPEN: 'Abierta',
  WAITING: 'En espera',
  REPAIRING: 'Reparando',
  INVOICED: 'Facturada',
  CLOSED: 'Cerrada',
};

function toEurInput(cents: number | null): string {
  return cents === null ? '' : (cents / 100).toFixed(2);
}

function parseCents(raw: string): number {
  const n = Number(raw.replace(',', '.').trim());
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0;
}

export function AlmacenIncidenciasClient({
  initialIncidents,
  equipmentOptions,
}: {
  initialIncidents: IncidentRowDto[];
  equipmentOptions: Array<{ id: string; modelName: string; sku: string | null }>;
}) {
  const [incidents, setIncidents] = useState<IncidentRowDto[]>(initialIncidents);
  const [selectedId, setSelectedId] = useState<string | null>(initialIncidents[0]?.id ?? null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [eqId, setEqId] = useState(equipmentOptions[0]?.id ?? '');
  const [severity, setSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [detectedIn, setDetectedIn] = useState<'DELIVERY' | 'RETURN' | 'WAREHOUSE'>('RETURN');
  const [affectedQty, setAffectedQty] = useState(1);
  const [description, setDescription] = useState('');
  const [estEur, setEstEur] = useState('150');
  const [blocksNew, setBlocksNew] = useState(true);

  // Photo marker editor state
  const [photoUrl, setPhotoUrl] = useState('');
  const [pendingNote, setPendingNote] = useState('Arañazo / golpe detectado');
  const [draftCosts, setDraftCosts] = useState<{
    est: string;
    act: string;
    bill: string;
    charge: boolean;
  } | null>(null);

  const selected = incidents.find((i) => i.id === selectedId) ?? incidents[0] ?? null;

  function selectIncident(inc: IncidentRowDto) {
    setSelectedId(inc.id);
    setDraftCosts({
      est: toEurInput(inc.estimatedCostCents),
      act: toEurInput(inc.actualCostCents),
      bill: toEurInput(inc.billableCents),
      charge: inc.chargeToClient,
    });
    setPhotoUrl(inc.imageMarkersJson[0]?.url ?? '');
  }

  async function refresh() {
    const res = await fetch('/api/admin/almacen/incidents', { cache: 'no-store' });
    const json = await res.json();
    if (json?.ok && Array.isArray(json.incidents)) {
      const mapped: IncidentRowDto[] = json.incidents.map((i: IncidentRowDto & { imageMarkersJson: unknown }) => ({
        ...i,
        imageMarkersJson: Array.isArray(i.imageMarkersJson) ? (i.imageMarkersJson as ImageMarker[]) : [],
      }));
      setIncidents(mapped);
    }
  }

  async function patchIncident(payload: Record<string, unknown>, okText: string) {
    const res = await fetch('/api/admin/almacen/incidents', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setFeedback({ kind: 'ok', text: okText });
      await refresh();
    } else {
      setFeedback({ kind: 'err', text: json?.errorCode || 'No se pudo actualizar la incidencia.' });
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/almacen/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        equipmentId: eqId,
        severity,
        detectedIn,
        affectedQty: Number(affectedQty) || 1,
        blocksAvailability: blocksNew,
        description,
        estimatedCostCents: estEur ? parseCents(estEur) : undefined,
      }),
    });
    const json = await res.json();
    if (res.ok && json?.ok) {
      setShowCreate(false);
      setDescription('');
      setSelectedId(json.incident.id);
      setFeedback({ kind: 'ok', text: `Incidencia ${json.incident.code} creada.` });
      await refresh();
    } else {
      setFeedback({ kind: 'err', text: json?.errorCode || 'Error creando incidencia.' });
    }
  }

  function handleCanvasClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!selected) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    const nextMarkers: ImageMarker[] = [
      ...selected.imageMarkersJson,
      {
        url: photoUrl.trim() || 'evidence-canvas://damage-map',
        x: Math.max(0, Math.min(100, x)),
        y: Math.max(0, Math.min(100, y)),
        note: pendingNote.trim() || 'Marca de daño',
      },
    ];
    void patchIncident({ id: selected.id, imageMarkers: nextMarkers }, `Marcador añadido en (${x}%, ${y}%).`);
  }

  function removeMarker(index: number) {
    if (!selected) return;
    const next = selected.imageMarkersJson.filter((_, idx) => idx !== index);
    void patchIncident({ id: selected.id, imageMarkers: next }, 'Marcador eliminado.');
  }

  const costs = draftCosts ?? {
    est: toEurInput(selected?.estimatedCostCents ?? null),
    act: toEurInput(selected?.actualCostCents ?? null),
    bill: toEurInput(selected?.billableCents ?? null),
    charge: selected?.chargeToClient ?? false,
  };

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-zinc-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#FFEEC8]">
            RFC-OPS-2 · Partes de Daños & Marcadores sobre Foto
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Incidencias, Reparaciones & Bloqueo de Stock</h1>
          <AlmacenSubNav active="incidencias" />
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded bg-[#E5412D] px-4 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Nueva incidencia
        </button>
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

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[340px_1fr]">
        {/* List */}
        <aside className="space-y-2">
          {incidents.length === 0 ? (
            <div className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-6 text-center text-xs text-zinc-500">
              Sin incidencias registradas.
            </div>
          ) : (
            incidents.map((inc) => (
              <button
                key={inc.id}
                type="button"
                onClick={() => selectIncident(inc)}
                className={`w-full rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                  selected?.id === inc.id
                    ? 'border-[#FFEEC8] bg-[#FFEEC8]/10'
                    : 'border-zinc-800 bg-[#0d0d10] hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-[#FFEEC8]">{inc.code}</span>
                  <span className={inc.blocksAvailability ? 'text-red-400' : 'text-zinc-500'}>
                    {inc.blocksAvailability ? `BLOQUEA (${inc.affectedQty})` : 'NO BLOQUEA'}
                  </span>
                </div>
                <div className="mt-1 text-xs font-bold text-white">{inc.equipment.modelName}</div>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-400">{inc.description}</p>
                <div className="mt-2 font-mono text-[10px] text-zinc-500">
                  {inc.status} · {inc.severity} · {inc.imageMarkersJson.length} marcas
                </div>
              </button>
            ))
          )}
        </aside>

        {/* Detail View (Filmo 06.png parity) */}
        {selected && (
          <section className="space-y-5 rounded-lg border border-zinc-800 bg-[#0d0d10] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800 pb-4">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#FFEEC8]">
                  {selected.code} · {selected.detectedIn} · {selected.severity}
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-white">{selected.equipment.modelName}</h2>
                <p className="mt-1 text-xs text-zinc-400">{selected.description}</p>
              </div>
              <label className="inline-flex items-center gap-2 rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-[11px] text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected.blocksAvailability}
                  onChange={(e) =>
                    void patchIncident(
                      { id: selected.id, blocksAvailability: e.target.checked },
                      e.target.checked ? 'Incidencia ahora bloquea stock.' : 'Incidencia liberada de stock.',
                    )
                  }
                />
                <AlertTriangle className={`h-3.5 w-3.5 ${selected.blocksAvailability ? 'text-red-400' : 'text-zinc-500'}`} />
                Bloquea disponibilidad
              </label>
            </div>

            {/* 5-step horizontal stepper */}
            <div className="grid grid-cols-5 gap-1.5">
              {INCIDENT_STEPS.map((step, idx) => {
                const activeIdx = INCIDENT_STEPS.indexOf(selected.status as (typeof INCIDENT_STEPS)[number]);
                const isDone = idx <= activeIdx;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => void patchIncident({ id: selected.id, status: step }, `Estado cambiado a ${STEP_LABELS[step]}.`)}
                    className={`rounded border px-2 py-2 text-center font-mono text-[10px] transition-colors cursor-pointer ${
                      selected.status === step
                        ? 'border-[#FFEEC8] bg-[#FFEEC8] font-bold text-black'
                        : isDone
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-600'
                    }`}
                  >
                    {idx + 1}. {STEP_LABELS[step]}
                  </button>
                );
              })}
            </div>

            {/* Costs Panel (Integer Cents) */}
            <div className="rounded border border-zinc-800 bg-zinc-950 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-mono text-[11px] uppercase text-zinc-300">Costes de reparación (céntimos enteros)</h3>
                <button
                  type="button"
                  onClick={() =>
                    void patchIncident(
                      {
                        id: selected.id,
                        estimatedCostCents: parseCents(costs.est),
                        actualCostCents: parseCents(costs.act),
                        billableCents: parseCents(costs.bill),
                        chargeToClient: costs.charge,
                      },
                      'Costes de incidencia guardados.',
                    )
                  }
                  className="inline-flex items-center gap-1 rounded bg-[#E5412D] px-3 py-1 font-mono text-[11px] text-white cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar costes
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <label className="text-[11px] text-zinc-400">
                  Coste estimado (€)
                  <input
                    value={costs.est}
                    onChange={(e) => setDraftCosts({ ...costs, est: e.target.value })}
                    className="mt-1 h-8 w-full rounded border border-zinc-700 bg-zinc-900 px-2 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[11px] text-zinc-400">
                  Coste real (€)
                  <input
                    value={costs.act}
                    onChange={(e) => setDraftCosts({ ...costs, act: e.target.value })}
                    className="mt-1 h-8 w-full rounded border border-zinc-700 bg-zinc-900 px-2 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[11px] text-zinc-400">
                  Cargo cliente (€)
                  <input
                    value={costs.bill}
                    onChange={(e) => setDraftCosts({ ...costs, bill: e.target.value })}
                    className="mt-1 h-8 w-full rounded border border-zinc-700 bg-zinc-900 px-2 font-mono text-xs text-white"
                  />
                </label>
                <label className="mt-5 flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={costs.charge}
                    onChange={(e) => setDraftCosts({ ...costs, charge: e.target.checked })}
                  />
                  Facturar al cliente
                </label>
              </div>
            </div>

            {/* Interactive Click-to-Place Photo Marker Editor */}
            <div className="space-y-3 rounded border border-zinc-800 bg-zinc-950 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase text-[#FFEEC8]">
                  <MapPin className="h-3.5 w-3.5" />
                  Anotaciones / Marcadores sobre foto ({selected.imageMarkersJson.length})
                </h3>
                <span className="font-mono text-[10px] text-zinc-500">
                  Haz clic en el recuadro para colocar un marcador (x%, y%)
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="URL de foto o dejar vacío para lienzo de inspección"
                  className="h-8 rounded border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-white"
                />
                <input
                  value={pendingNote}
                  onChange={(e) => setPendingNote(e.target.value)}
                  placeholder="Nota del próximo marcador"
                  className="h-8 rounded border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-white"
                />
              </div>
              <div
                onClick={handleCanvasClick}
                className="relative h-64 w-full overflow-hidden rounded border border-dashed border-zinc-600 bg-zinc-900 cursor-crosshair"
              >
                {photoUrl.startsWith('http') || photoUrl.startsWith('data:image/') ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={photoUrl} alt="Evidencia de daño" className="h-full w-full object-contain pointer-events-none" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-mono text-xs text-zinc-500 pointer-events-none">
                    Lienzo de inspección del equipo — Haz clic para marcar zonas de daño
                  </div>
                )}
                {selected.imageMarkersJson.map((m, idx) => (
                  <div
                    key={`${m.x}-${m.y}-${idx}`}
                    style={{ left: `${m.x}%`, top: `${m.y}%` }}
                    title={m.note}
                    onClick={(e) => e.stopPropagation()}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#E5412D] font-mono text-[10px] font-bold text-white shadow"
                  >
                    {idx + 1}
                  </div>
                ))}
              </div>
              {selected.imageMarkersJson.length > 0 && (
                <ul className="space-y-1 text-xs">
                  {selected.imageMarkersJson.map((m, idx) => (
                    <li key={`${m.note}-${idx}`} className="flex items-center justify-between rounded bg-zinc-900 px-3 py-1.5">
                      <span className="text-zinc-200">
                        <strong className="font-mono text-[#FFEEC8]">#{idx + 1}</strong> ({m.x}%, {m.y}%) — {m.note}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeMarker(idx)}
                        aria-label={`Eliminar marcador ${idx + 1}`}
                        className="text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-lg space-y-4 rounded-lg border border-zinc-700 bg-[#0d0d10] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Nueva Incidencia / Daño</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-zinc-400 cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 text-xs text-zinc-300">
                Equipo
                <select value={eqId} onChange={(e) => setEqId(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white">
                  {equipmentOptions.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.modelName} {eq.sku ? `(${eq.sku})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-zinc-300">
                Severidad
                <select value={severity} onChange={(e) => setSeverity(e.target.value as typeof severity)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white">
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </label>
              <label className="text-xs text-zinc-300">
                Detectado en
                <select value={detectedIn} onChange={(e) => setDetectedIn(e.target.value as typeof detectedIn)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white">
                  <option value="DELIVERY">DELIVERY</option>
                  <option value="RETURN">RETURN</option>
                  <option value="WAREHOUSE">WAREHOUSE</option>
                </select>
              </label>
              <label className="text-xs text-zinc-300">
                Unidades afectadas
                <input type="number" min={1} value={affectedQty} onChange={(e) => setAffectedQty(Number(e.target.value))} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Coste estimado (€)
                <input value={estEur} onChange={(e) => setEstEur(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-white" />
              </label>
              <label className="col-span-2 text-xs text-zinc-300">
                Descripción *
                <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 p-2.5 text-white" />
              </label>
              <label className="col-span-2 flex items-center gap-2 text-xs text-zinc-300">
                <input type="checkbox" checked={blocksNew} onChange={(e) => setBlocksNew(e.target.checked)} />
                Bloquear disponibilidad en el motor Sweep-Line
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded border border-zinc-700 px-4 py-2 text-xs text-zinc-300 cursor-pointer">Cancelar</button>
              <button type="submit" className="rounded bg-[#E5412D] px-4 py-2 text-xs font-semibold text-white cursor-pointer">Registrar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
