'use client';

import React, { useState } from 'react';
import { Plus, Trash2, Save, Archive } from 'lucide-react';
import {
  CaseStudyPayloadSchema,
  EDITORIAL_SCHEMA_VERSION,
  type CaseStudyMetricItem,
} from '@/lib/schemas/editorial-spector-contract';
import type { AdminCaseStudyItem, EditorialNotice } from './types';

interface CaseStudiesPanelProps {
  items: AdminCaseStudyItem[];
  onRefresh: () => Promise<void>;
  onNotice: (notice: EditorialNotice) => void;
}

interface CaseStudyDraft {
  id: string | null;
  slug: string;
  clientName: string;
  sector: string;
  headline: string;
  problemTitle: string;
  problemBody: string;
  solutionTitle: string;
  solutionBody: string;
  metrics: CaseStudyMetricItem[];
  ceoQuote: string;
  ceoName: string;
  ceoRole: string;
  published: boolean;
}

const EMPTY_DRAFT: CaseStudyDraft = {
  id: null,
  slug: '',
  clientName: '',
  sector: '',
  headline: '',
  problemTitle: 'El reto inicial',
  problemBody: '',
  solutionTitle: 'La ejecución',
  solutionBody: '',
  metrics: [{ label: 'Puntualidad', value: 100, suffix: '%', progressPct: 100 }],
  ceoQuote: '',
  ceoName: '',
  ceoRole: '',
  published: false,
};

export function CaseStudiesPanel({
  items,
  onRefresh,
  onNotice,
}: CaseStudiesPanelProps): React.JSX.Element {
  const [draft, setDraft] = useState<CaseStudyDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);

  const loadIntoForm = (item: AdminCaseStudyItem): void => {
    setDraft({
      id: item.id,
      slug: item.slug,
      clientName: item.clientName,
      sector: item.sector,
      headline: item.headline,
      problemTitle: item.problemTitle,
      problemBody: item.problemBody,
      solutionTitle: item.solutionTitle,
      solutionBody: item.solutionBody,
      metrics: item.metrics.slice(0, 4),
      ceoQuote: item.ceoQuote,
      ceoName: item.ceoName,
      ceoRole: item.ceoRole,
      published: item.published,
    });
  };

  const addMetricRow = (): void => {
    if (draft.metrics.length >= 4) return;
    setDraft((prev) => ({
      ...prev,
      metrics: [...prev.metrics, { label: '', value: 0, suffix: '%', progressPct: 50 }],
    }));
  };

  const updateMetricRow = (
    idx: number,
    patch: Partial<CaseStudyMetricItem>
  ): void => {
    setDraft((prev) => ({
      ...prev,
      metrics: prev.metrics.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    }));
  };

  const removeMetricRow = (idx: number): void => {
    setDraft((prev) => ({
      ...prev,
      metrics: prev.metrics.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const payloadCandidate = {
      schemaVersion: EDITORIAL_SCHEMA_VERSION,
      slug: draft.slug,
      clientName: draft.clientName,
      sector: draft.sector,
      headline: draft.headline,
      problemTitle: draft.problemTitle,
      problemBody: draft.problemBody,
      solutionTitle: draft.solutionTitle,
      solutionBody: draft.solutionBody,
      metrics: draft.metrics,
      ceoQuote: draft.ceoQuote,
      ceoName: draft.ceoName,
      ceoRole: draft.ceoRole,
      published: draft.published,
    };

    const parsed = CaseStudyPayloadSchema.safeParse(payloadCandidate);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      onNotice({
        kind: 'error',
        text: `Validación Zod: ${firstIssue?.path.join('.') || 'payload'} — ${firstIssue?.message || 'inválido'}`,
      });
      return;
    }

    setSaving(true);
    try {
      const isEdit = Boolean(draft.id);
      const res = await fetch('/api/admin/editorial', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEdit
            ? {
                schemaVersion: EDITORIAL_SCHEMA_VERSION,
                entity: 'caseStudy',
                id: draft.id,
                data: parsed.data,
              }
            : {
                schemaVersion: EDITORIAL_SCHEMA_VERSION,
                entity: 'caseStudy',
                data: parsed.data,
              }
        ),
      });

      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        errorCode?: string;
        traceId?: string;
      };

      if (!res.ok || !body.ok) {
        onNotice({
          kind: 'error',
          text: `Error al guardar caso (${body.errorCode ?? res.status}) · traceId: ${body.traceId ?? 'n/a'}`,
        });
        return;
      }

      onNotice({
        kind: 'success',
        text: isEdit
          ? `Caso "${parsed.data.clientName}" actualizado correctamente.`
          : `Caso "${parsed.data.clientName}" creado correctamente.`,
      });
      setDraft(EMPTY_DRAFT);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (id: string, clientName: string): Promise<void> => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/editorial', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schemaVersion: EDITORIAL_SCHEMA_VERSION,
          entity: 'caseStudy',
          id,
        }),
      });
      if (!res.ok) {
        onNotice({ kind: 'error', text: `No se pudo archivar "${clientName}" (HTTP ${res.status}).` });
        return;
      }
      onNotice({ kind: 'success', text: `Caso "${clientName}" despublicado (baja lógica).` });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <section className="xl:col-span-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#FFEEC8]">
            Casos registrados ({items.length})
          </h2>
          <button
            type="button"
            onClick={() => setDraft(EMPTY_DRAFT)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 rounded-[2px]"
          >
            <Plus className="w-3.5 h-3.5" /> Nuevo caso
          </button>
        </div>

        {items.length === 0 ? (
          <div className="p-4 border border-zinc-800 bg-zinc-950/60 text-xs text-zinc-400">
            Aún no hay casos de éxito editoriales. Crea el primero desde el formulario.
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-3.5 border border-zinc-800 bg-zinc-950/80 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white truncate">{item.clientName}</span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono uppercase ${
                        item.published
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                          : 'bg-zinc-900 text-zinc-400 border border-zinc-700'
                      }`}
                    >
                      {item.published ? 'Publicado' : 'Borrador'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1 truncate">{item.headline}</p>
                  <p className="text-[11px] font-mono text-zinc-500 mt-1">
                    /{item.slug} · {item.metrics.length}/4 métricas
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadIntoForm(item)}
                    className="px-2.5 py-1 text-xs border border-zinc-700 hover:border-[#FFEEC8] text-zinc-200"
                  >
                    Editar
                  </button>
                  {item.published && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleArchive(item.id, item.clientName)}
                      className="p-1.5 border border-zinc-800 hover:border-red-500/60 text-zinc-400 hover:text-red-300"
                      title="Despublicar (baja lógica)"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="xl:col-span-7 border border-zinc-800 bg-zinc-950/80 p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-white mb-4">
          {draft.id ? 'Editar caso de éxito' : 'Crear caso de éxito'}
        </h3>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="block text-xs text-zinc-400">
              Slug (kebab-case)
              <input
                type="text"
                required
                value={draft.slug}
                onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                placeholder="otzarreta-gala-2026"
                className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-zinc-400">
              Cliente
              <input
                type="text"
                required
                value={draft.clientName}
                onChange={(e) => setDraft({ ...draft, clientName: e.target.value })}
                className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-zinc-400">
              Sector
              <input
                type="text"
                required
                value={draft.sector}
                onChange={(e) => setDraft({ ...draft, sector: e.target.value })}
                className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
              />
            </label>
          </div>

          <label className="block text-xs text-zinc-400">
            Titular editorial
            <input
              type="text"
              required
              value={draft.headline}
              onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
              className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-2">
              <label className="block text-xs text-zinc-400">
                Título Problema
                <input
                  type="text"
                  required
                  value={draft.problemTitle}
                  onChange={(e) => setDraft({ ...draft, problemTitle: e.target.value })}
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block text-xs text-zinc-400">
                Detalle Problema
                <textarea
                  rows={3}
                  required
                  value={draft.problemBody}
                  onChange={(e) => setDraft({ ...draft, problemBody: e.target.value })}
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
                />
              </label>
            </div>
            <div className="space-y-2">
              <label className="block text-xs text-zinc-400">
                Título Solución
                <input
                  type="text"
                  required
                  value={draft.solutionTitle}
                  onChange={(e) => setDraft({ ...draft, solutionTitle: e.target.value })}
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block text-xs text-zinc-400">
                Detalle Solución
                <textarea
                  rows={3}
                  required
                  value={draft.solutionBody}
                  onChange={(e) => setDraft({ ...draft, solutionBody: e.target.value })}
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
                />
              </label>
            </div>
          </div>

          <div className="border-t border-zinc-800 pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase text-zinc-300">
                Métricas del caso ({draft.metrics.length}/4 máx.)
              </span>
              <button
                type="button"
                disabled={draft.metrics.length >= 4}
                onClick={addMetricRow}
                className="px-2 py-1 text-xs border border-zinc-700 text-zinc-200 disabled:opacity-40"
              >
                + Añadir métrica
              </button>
            </div>
            {draft.metrics.map((m, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Etiqueta"
                  value={m.label}
                  onChange={(e) => updateMetricRow(idx, { label: e.target.value })}
                  className="col-span-5 bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                />
                <input
                  type="number"
                  placeholder="Valor"
                  value={m.value}
                  onChange={(e) => updateMetricRow(idx, { value: Number(e.target.value) })}
                  className="col-span-2 bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Sufijo"
                  value={m.suffix}
                  onChange={(e) => updateMetricRow(idx, { suffix: e.target.value })}
                  className="col-span-2 bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="%"
                  value={m.progressPct}
                  onChange={(e) => updateMetricRow(idx, { progressPct: Number(e.target.value) })}
                  className="col-span-2 bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => removeMetricRow(idx)}
                  className="col-span-1 p-1.5 text-zinc-400 hover:text-red-300"
                  aria-label="Eliminar métrica"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-zinc-800 pt-3">
            <label className="block text-xs text-zinc-400 md:col-span-2">
              Cita CEO / Dirección del cliente
              <textarea
                rows={2}
                required
                value={draft.ceoQuote}
                onChange={(e) => setDraft({ ...draft, ceoQuote: e.target.value })}
                className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-zinc-400">
              Nombre firmante
              <input
                type="text"
                required
                value={draft.ceoName}
                onChange={(e) => setDraft({ ...draft, ceoName: e.target.value })}
                className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-zinc-400">
              Cargo firmante
              <input
                type="text"
                required
                value={draft.ceoRole}
                onChange={(e) => setDraft({ ...draft, ceoRole: e.target.value })}
                className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
              />
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={draft.published}
                onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
              />
              Publicado en showcase público
            </label>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider bg-[#FFEEC8] text-[#080807] disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : draft.id ? 'Guardar cambios' : 'Crear caso'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
