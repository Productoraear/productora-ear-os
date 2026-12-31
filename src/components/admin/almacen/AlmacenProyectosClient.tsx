'use client';

import React, { useMemo, useState } from 'react';
import { Archive, FolderKanban, Link2, Plus, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface ProjectTypeDto {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly description: string | null;
}

export interface ProjectItemDto {
  readonly id: string;
  readonly projectNumber: string;
  readonly name: string;
  readonly color: string;
  readonly externalReference: string | null;
  readonly projectTypeId: string | null;
  readonly projectType: { id: string; name: string; color: string } | null;
  readonly contactName: string | null;
  readonly contactEmail: string | null;
  readonly locationLabel: string | null;
  readonly startDate: string;
  readonly endDate: string;
  readonly status: string;
  readonly archived: boolean;
  readonly totalOrders: number;
  readonly orderIds: string[];
  readonly notes: string | null;
  readonly profitability: {
    readonly virtual: { revenueCents: number; marginCents: number; marginBps: number };
    readonly prevista: { revenueCents: number; marginCents: number; marginBps: number };
    readonly real: { revenueCents: number; marginCents: number; marginBps: number };
  };
}

export interface ProjectsOverviewData {
  readonly tenantId: string;
  readonly projectTypes: ProjectTypeDto[];
  readonly projects: ProjectItemDto[];
  readonly summary: {
    readonly totalProjects: number;
    readonly activeProjects: number;
    readonly confirmedProjects: number;
    readonly archivedProjects: number;
    readonly totalVirtualRevenueCents: number;
    readonly totalRealMarginCents: number;
  };
}

const PROJECT_STATUS_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'draft', label: 'Borrador' },
  { value: 'budgeted', label: 'Presupuestado' },
  { value: 'confirmed', label: 'Confirmado' },
  { value: 'in_progress', label: 'En curso' },
  { value: 'invoiced', label: 'Facturado' },
  { value: 'completed', label: 'Completado' },
  { value: 'cancelled', label: 'Cancelado' },
  { value: 'archived', label: 'Archivado' },
];

function statusLabel(st: string): string {
  return PROJECT_STATUS_OPTIONS.find((s) => s.value === st)?.label ?? st;
}

function fmtEur(cents: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format((cents || 0) / 100);
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

export function AlmacenProyectosClient({
  initialData,
  apiBase = '/api/admin/almacen/proyectos',
  embeddedInPortal = false,
}: {
  readonly initialData: ProjectsOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<ProjectsOverviewData>(initialData);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    projectTypeId: initialData.projectTypes[0]?.id ?? '',
    contactName: '',
    contactEmail: '',
    locationLabel: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    status: 'draft',
    color: '#050609',
    notes: '',
  });

  const [typeName, setTypeName] = useState('');
  const [typeColor, setTypeColor] = useState('#E5412D');

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return data.projects;
    return data.projects.filter((p) => p.status === statusFilter);
  }, [data.projects, statusFilter]);

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const json = await res.json();
    if (res.ok && json.ok) {
      setData({
        tenantId: json.tenantId,
        projectTypes: json.projectTypes ?? [],
        projects: json.projects ?? [],
        summary: json.summary,
      });
    }
  }

  async function handleCreateProject(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          action: 'project',
          data: {
            name: form.name,
            projectTypeId: form.projectTypeId || null,
            contactName: form.contactName || null,
            contactEmail: form.contactEmail || null,
            locationLabel: form.locationLabel || null,
            startDate: form.startDate,
            endDate: form.endDate,
            status: form.status,
            color: form.color,
            notes: form.notes || null,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo crear el proyecto.' });
        return;
      }
      setForm((prev) => ({ ...prev, name: '', contactName: '', contactEmail: '', locationLabel: '', notes: '' }));
      await reload();
      setFeedback({ kind: 'ok', text: `Proyecto ${json.item?.projectNumber ?? ''} creado.` });
    } catch {
      setFeedback({ kind: 'error', text: 'Error de conexión al guardar el proyecto.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateType(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!typeName.trim() || embeddedInPortal) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ action: 'project_type', data: { name: typeName.trim(), color: typeColor } }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo crear el tipo.' });
        return;
      }
      setTypeName('');
      await reload();
      setFeedback({ kind: 'ok', text: 'Tipo de proyecto añadido.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleChangeStatus(id: string, nextStatus: string): Promise<void> {
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ action: 'update_project', data: { id, status: nextStatus } }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo actualizar el estado.' });
        return;
      }
      await reload();
    } catch {
      setFeedback({ kind: 'error', text: 'No se pudo conectar con el servidor.' });
    }
  }

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
                  Operativa & Producción
                </p>
                <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
                  <FolderKanban strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
                  Proyectos
                </h1>
              </div>
              <p className="max-w-md text-[14px] text-[#52565E]">
                Agrupa trabajos, controla fechas de producción y revisa el margen acumulado en cada evento.
              </p>
            </div>
            <AlmacenSubNav active="proyectos" />
          </header>
        ) : null}

        {feedback ? (
          <div
            className={`flex items-center justify-between rounded-[2px] border px-4 py-2.5 text-[13px] ${
              feedback.kind === 'ok'
                ? 'border-[#050609]/20 bg-[#F9F9F9] text-[#050609]'
                : 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#C9301F]'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X strokeWidth={1.5} className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Proyectos totales</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{data.summary.totalProjects}</p>
          </div>
          <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Activos</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{data.summary.activeProjects}</p>
          </div>
          <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Ingresos estimados</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{fmtEur(data.summary.totalVirtualRevenueCents)}</p>
          </div>
          <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Margen real</p>
            <p className="mt-2 font-mono text-[26px] font-semibold text-[#E5412D]">
              {fmtEur(data.summary.totalRealMarginCents)}
            </p>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-3">
          <form onSubmit={handleCreateProject} className="space-y-3 rounded-none border border-black/15 bg-[#FFFFFF] p-5 lg:col-span-2">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#050609]">Nuevo proyecto</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Nombre del proyecto o evento"
                className="rounded-[2px] border border-black/15 px-3 py-2 text-[14px] text-[#050609] focus:border-[#050609] focus:outline-none sm:col-span-2"
              />
              <select
                value={form.projectTypeId}
                onChange={(e) => setForm((p) => ({ ...p, projectTypeId: e.target.value }))}
                className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-[13px]"
              >
                <option value="">Sin tipo asignado</option>
                {data.projectTypes.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.name}
                  </option>
                ))}
              </select>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-[13px]"
              >
                {PROJECT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                value={form.contactName}
                onChange={(e) => setForm((p) => ({ ...p, contactName: e.target.value }))}
                placeholder="Cliente / Contacto"
                className="rounded-[2px] border border-black/15 px-3 py-2 text-[13px]"
              />
              <input
                value={form.locationLabel}
                onChange={(e) => setForm((p) => ({ ...p, locationLabel: e.target.value }))}
                placeholder="Ubicación / Finca / Recinto"
                className="rounded-[2px] border border-black/15 px-3 py-2 text-[13px]"
              />
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                className="rounded-[2px] border border-black/15 px-3 py-2 font-mono text-[13px]"
              />
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                className="rounded-[2px] border border-black/15 px-3 py-2 font-mono text-[13px]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#FFFFFF] hover:bg-[#c83422] disabled:opacity-50"
              >
                <Plus strokeWidth={1.5} className="h-3.5 w-3.5" />
                Crear proyecto
              </button>
            </div>
          </form>

          <div className="space-y-3 rounded-none border border-black/10 bg-[#F9F9F9] p-5">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#050609]">Tipos de proyecto</h2>
            <ul className="space-y-2">
              {data.projectTypes.map((pt) => (
                <li key={pt.id} className="flex items-center gap-2 text-[13px]">
                  <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: pt.color }} />
                  <span className="font-medium text-[#050609]">{pt.name}</span>
                </li>
              ))}
            </ul>
            {!embeddedInPortal ? (
              <form onSubmit={handleCreateType} className="flex gap-2 border-t border-black/10 pt-3">
                <input
                  value={typeName}
                  onChange={(e) => setTypeName(e.target.value)}
                  placeholder="Nuevo tipo"
                  className="min-w-0 flex-1 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-1.5 text-[12px]"
                />
                <input
                  type="color"
                  value={typeColor}
                  onChange={(e) => setTypeColor(e.target.value)}
                  className="h-8 w-9 cursor-pointer border border-black/15 bg-[#FFFFFF]"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-[2px] bg-[#050609] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFFFFF]"
                >
                  Añadir
                </button>
              </form>
            ) : null}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`cursor-pointer rounded-[2px] border px-2.5 py-1 font-mono text-[11px] uppercase ${
                statusFilter === 'ALL'
                  ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                  : 'border-black/15 bg-[#FFFFFF] text-[#52565E]'
              }`}
            >
              Todos ({data.projects.length})
            </button>
            {PROJECT_STATUS_OPTIONS.map((opt) => {
              const count = data.projects.filter((p) => p.status === opt.value).length;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`cursor-pointer rounded-[2px] border px-2.5 py-1 font-mono text-[11px] uppercase ${
                    statusFilter === opt.value
                      ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                      : 'border-black/15 bg-[#FFFFFF] text-[#52565E]'
                  }`}
                >
                  {opt.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="overflow-x-auto border border-black/15">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-[#F9F9F9] font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
                <tr className="border-b border-black/10">
                  <th className="px-4 py-3">Proyecto</th>
                  <th className="px-4 py-3">Cliente / Lugar</th>
                  <th className="px-4 py-3">Fechas</th>
                  <th className="px-4 py-3 text-center">Trabajos</th>
                  <th className="px-4 py-3 text-right">Estimado</th>
                  <th className="px-4 py-3 text-right">Margen real</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-[#52565E]">
                      No hay proyectos en este estado todavía.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => (
                    <tr key={p.id} className="border-b border-black/10 hover:bg-[#F9F9F9]/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: p.projectType?.color ?? p.color }} />
                          <div>
                            <p className="font-semibold text-[#050609]">{p.name}</p>
                            <p className="font-mono text-[11px] text-[#52565E]">
                              {p.projectNumber} {p.projectType ? `· ${p.projectType.name}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[#050609]">{p.contactName ?? '—'}</p>
                        <p className="text-[11px] text-[#52565E]">{p.locationLabel ?? ''}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[#52565E]">
                        {fmtDate(p.startDate)} → {fmtDate(p.endDate)}
                      </td>
                      <td className="px-4 py-3 text-center font-mono">
                        <span className="inline-flex items-center gap-1 rounded-[2px] border border-black/15 px-2 py-0.5 text-[11px]">
                          <Link2 strokeWidth={1.5} className="h-3 w-3 text-[#E5412D]" />
                          {p.totalOrders}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{fmtEur(p.profitability.virtual.revenueCents)}</td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-[#E5412D]">
                        {fmtEur(p.profitability.real.marginCents)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Estado de ${p.name}`}
                          value={p.status}
                          onChange={(e) => void handleChangeStatus(p.id, e.target.value)}
                          className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-1 font-mono text-[11px]"
                        >
                          {PROJECT_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.status !== 'archived' ? (
                          <button
                            type="button"
                            onClick={() => void handleChangeStatus(p.id, 'archived')}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase text-[#52565E] hover:border-[#050609] hover:text-[#050609]"
                          >
                            <Archive strokeWidth={1.5} className="h-3 w-3" />
                            Archivar
                          </button>
                        ) : (
                          <span className="font-mono text-[10px] uppercase text-[#52565E]">{statusLabel(p.status)}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
