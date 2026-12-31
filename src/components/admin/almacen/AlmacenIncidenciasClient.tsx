'use client';

import React, { useState } from 'react';
import Link from 'next/link';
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
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');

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
    const res = await fetch('/api/admin/almacen/incidents', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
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
      <div className="flex flex-col gap-4 border-b border-black/10 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E5412D]">
            Partes de Daños y Registro Fotográfico
          </p>
          <h2 className="mt-1 font-sans font-semibold text-2xl sm:text-3xl font-normal uppercase tracking-[-0.02em] text-[#050609]">Incidencias, Reparaciones & Bloqueo de Stock</h2>
          <AlmacenSubNav active="incidencias" />
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-[2px] border border-black/15 bg-[#F9F9F9] p-0.5 font-mono text-[11px] uppercase">
            <button type="button" onClick={() => setViewMode('list')} className={`cursor-pointer px-2.5 py-1 ${viewMode === 'list' ? 'bg-[#050609] text-[#FFFFFF]' : 'text-[#52565E]'}`}>Lista</button>
            <button type="button" onClick={() => setViewMode('kanban')} className={`cursor-pointer px-2.5 py-1 ${viewMode === 'kanban' ? 'bg-[#050609] text-[#FFFFFF]' : 'text-[#52565E]'}`}>Kanban (6)</button>
          </div>
          <Link href="/admin/almacen/reparaciones" className="inline-flex h-9 items-center rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 font-mono text-[11px] uppercase text-[#050609] hover:border-[#E5412D]">
            Partes de reparación
          </Link>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-4 text-xs font-semibold text-[#FFFFFF] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Nueva incidencia
          </button>
        </div>
      </div>

      {viewMode === 'kanban' ? (
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          {([
            ['draft', 'Borrador'],
            ['open', 'Abierta'],
            ['waiting', 'En espera'],
            ['repairing', 'Reparando'],
            ['complete', 'Completa'],
            ['lost', 'Perdida'],
          ] as const).map(([colKey, colLabel]) => {
            const colItems = incidents.filter((inc) => {
              const s = inc.status.toLowerCase();
              if (colKey === 'complete') return s === 'complete' || s === 'closed' || s === 'invoiced';
              return s === colKey;
            });
            return (
              <div key={colKey} className="space-y-2 border border-black/15 bg-[#F9F9F9] p-3">
                <div className="flex items-center justify-between border-b border-black/10 pb-1.5 font-mono text-[10px] uppercase">
                  <span>{colLabel}</span>
                  <span className="font-semibold text-[#E5412D]">{colItems.length}</span>
                </div>
                {colItems.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-[#52565E]">—</p>
                ) : (
                  colItems.map((inc) => (
                    <div key={inc.id} className="space-y-1 border border-black/10 bg-[#FFFFFF] p-2.5 text-[12px]">
                      <p className="font-mono text-[10px] text-[#E5412D]">{inc.code}</p>
                      <p className="font-semibold text-[#050609]">{inc.equipment.modelName}</p>
                      <p className="text-[11px] text-[#52565E] line-clamp-2">{inc.description}</p>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : null}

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

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[340px_1fr]">
        {/* List */}
        <aside className="space-y-2">
          {incidents.length === 0 ? (
            <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-6 text-center text-xs text-[#52565E]">
              Sin incidencias registradas.
            </div>
          ) : (
            incidents.map((inc) => (
              <button
                key={inc.id}
                type="button"
                onClick={() => selectIncident(inc)}
                className={`w-full rounded-none border p-3 text-left transition-colors cursor-pointer ${
                  selected?.id === inc.id
                    ? 'border-[#E5412D] bg-[#FFEEC8]/30'
                    : 'border-black/10 bg-[#FFFFFF] hover:border-black/10'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-[#E5412D]">{inc.code}</span>
                  <span className={inc.blocksAvailability ? 'text-red-600' : 'text-[#52565E]'}>
                    {inc.blocksAvailability ? `BLOQUEA (${inc.affectedQty})` : 'NO BLOQUEA'}
                  </span>
                </div>
                <div className="mt-1 text-xs font-bold text-[#050609]">{inc.equipment.modelName}</div>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-[#52565E]">{inc.description}</p>
                <div className="mt-2 font-mono text-[10px] text-[#52565E]">
                  {inc.status} · {inc.severity} · {inc.imageMarkersJson.length} marcas
                </div>
              </button>
            ))
          )}
        </aside>

        {/* Detail View (Filmo 06.png parity) */}
        {selected && (
          <section className="space-y-5 rounded-none border border-black/10 bg-[#FFFFFF] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/10 pb-4">
              <div>
                <span className="font-mono text-[10px] uppercase text-[#E5412D]">
                  {selected.code} · {selected.detectedIn} · {selected.severity}
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-[#050609]">{selected.equipment.modelName}</h2>
                <p className="mt-1 text-xs text-[#52565E]">{selected.description}</p>
              </div>
              <label className="inline-flex items-center gap-2 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 py-2 font-mono text-[11px] text-[#050609] cursor-pointer">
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
                <AlertTriangle className={`h-3.5 w-3.5 ${selected.blocksAvailability ? 'text-red-600' : 'text-[#52565E]'}`} />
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
                        ? 'border-[#E5412D] bg-[#050609] font-bold text-[#FFFFFF]'
                        : isDone
                          ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'border-black/10 bg-[#F9F9F9] text-[#52565E] hover:border-black/10'
                    }`}
                  >
                    {idx + 1}. {STEP_LABELS[step]}
                  </button>
                );
              })}
            </div>

            {/* Costs Panel (Integer Cents) */}
            <div className="rounded-[2px] border border-black/10 bg-[#F9F9F9] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-mono text-[11px] uppercase text-[#050609]/90">Costes de reparación (importes exactos en euros)</h3>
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
                  className="inline-flex items-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-1 font-mono text-[11px] text-[#FFFFFF] cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar costes
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <label className="text-[11px] text-[#52565E]">
                  Coste estimado (€)
                  <input
                    value={costs.est}
                    onChange={(e) => setDraftCosts({ ...costs, est: e.target.value })}
                    className="mt-1 h-8 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 font-mono text-xs text-[#050609]"
                  />
                </label>
                <label className="text-[11px] text-[#52565E]">
                  Coste real (€)
                  <input
                    value={costs.act}
                    onChange={(e) => setDraftCosts({ ...costs, act: e.target.value })}
                    className="mt-1 h-8 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 font-mono text-xs text-[#050609]"
                  />
                </label>
                <label className="text-[11px] text-[#52565E]">
                  Cargo cliente (€)
                  <input
                    value={costs.bill}
                    onChange={(e) => setDraftCosts({ ...costs, bill: e.target.value })}
                    className="mt-1 h-8 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 font-mono text-xs text-[#050609]"
                  />
                </label>
                <label className="mt-5 flex items-center gap-2 text-xs text-[#050609]/90 cursor-pointer">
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
            <div className="space-y-3 rounded-[2px] border border-black/10 bg-[#F9F9F9] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase text-[#E5412D]">
                  <MapPin className="h-3.5 w-3.5" />
                  Anotaciones / Marcadores sobre foto ({selected.imageMarkersJson.length})
                </h3>
                <span className="font-mono text-[10px] text-[#52565E]">
                  Haz clic en el recuadro para colocar un marcador (x%, y%)
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="URL de foto o dejar vacío para lienzo de inspección"
                  className="h-8 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2.5 text-xs text-[#050609]"
                />
                <input
                  value={pendingNote}
                  onChange={(e) => setPendingNote(e.target.value)}
                  placeholder="Nota del próximo marcador"
                  className="h-8 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2.5 text-xs text-[#050609]"
                />
              </div>
              <div
                onClick={handleCanvasClick}
                data-focus-pull-frame="true"
                data-focused="true"
                className="ear-focus-pull-frame group relative h-64 w-full overflow-hidden rounded-none border border-dashed border-black/15 bg-[#F9F9F9] cursor-crosshair"
              >
                {photoUrl.startsWith('http') || photoUrl.startsWith('data:image/') ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={photoUrl} alt="Evidencia de daño" className="ear-focus-media h-full w-full object-contain pointer-events-none" style={{ filter: 'none' }} />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-mono text-xs text-[#52565E] pointer-events-none">
                    Lienzo de inspección del equipo — Haz clic para marcar zonas de daño
                  </div>
                )}
                <div aria-hidden="true" className="ear-focus-shade pointer-events-none absolute inset-0 bg-[#050609]/20" />
                <div
                  aria-hidden="true"
                  className="ear-focus-reticle pointer-events-none absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-none"
                >
                  <span className="absolute left-0 top-0 h-2.5 w-2.5 border-l border-t border-[#FFEEC8]" />
                  <span className="absolute right-0 top-0 h-2.5 w-2.5 border-r border-t border-[#FFEEC8]" />
                  <span className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l border-[#FFEEC8]" />
                  <span className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r border-[#FFEEC8]" />
                  <span className="h-1 w-1 rounded-none bg-[#FFEEC8]" />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-2.5 rounded-[2px] border border-[#FFEEC8]/75 bg-[#050609]/85 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[#FFEEC8] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                >
                  AF LOCK
                </span>
                {selected.imageMarkersJson.map((m, idx) => (
                  <div
                    key={`${m.x}-${m.y}-${idx}`}
                    style={{ left: `${m.x}%`, top: `${m.y}%` }}
                    title={m.note}
                    onClick={(e) => e.stopPropagation()}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-[2px] border-2 border-white bg-[#E5412D] font-mono text-[10px] font-bold text-[#FFFFFF] shadow"
                  >
                    {idx + 1}
                  </div>
                ))}
              </div>
              {selected.imageMarkersJson.length > 0 && (
                <ul className="space-y-1 text-xs">
                  {selected.imageMarkersJson.map((m, idx) => (
                    <li key={`${m.note}-${idx}`} className="flex items-center justify-between rounded-[2px] bg-[#F9F9F9] px-3 py-1.5">
                      <span className="text-[#050609]">
                        <strong className="font-mono text-[#E5412D]">#{idx + 1}</strong> ({m.x}%, {m.y}%) — {m.note}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeMarker(idx)}
                        aria-label={`Eliminar marcador ${idx + 1}`}
                        className="text-[#52565E] hover:text-red-600 cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/45 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-lg space-y-4 rounded-none border border-black/10 bg-[#FFFFFF] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#050609]">Nueva Incidencia / Daño</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[#52565E] cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 text-xs text-[#050609]/90">
                Equipo
                <select value={eqId} onChange={(e) => setEqId(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]">
                  {equipmentOptions.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.modelName} {eq.sku ? `(${eq.sku})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[#050609]/90">
                Severidad
                <select value={severity} onChange={(e) => setSeverity(e.target.value as typeof severity)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]">
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </label>
              <label className="text-xs text-[#050609]/90">
                Detectado en
                <select value={detectedIn} onChange={(e) => setDetectedIn(e.target.value as typeof detectedIn)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]">
                  <option value="DELIVERY">DELIVERY</option>
                  <option value="RETURN">RETURN</option>
                  <option value="WAREHOUSE">WAREHOUSE</option>
                </select>
              </label>
              <label className="text-xs text-[#050609]/90">
                Unidades afectadas
                <input type="number" min={1} value={affectedQty} onChange={(e) => setAffectedQty(Number(e.target.value))} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Coste estimado (€)
                <input value={estEur} onChange={(e) => setEstEur(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-[#050609]" />
              </label>
              <label className="col-span-2 text-xs text-[#050609]/90">
                Descripción *
                <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] p-2.5 text-[#050609]" />
              </label>
              <label className="col-span-2 flex items-center gap-2 text-xs text-[#050609]/90">
                <input type="checkbox" checked={blocksNew} onChange={(e) => setBlocksNew(e.target.checked)} />
                Bloquear disponibilidad en el motor de disponibilidad
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-[2px] border border-black/10 px-4 py-2 text-xs text-[#050609]/90 cursor-pointer">Cancelar</button>
              <button type="submit" className="rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] cursor-pointer">Registrar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
