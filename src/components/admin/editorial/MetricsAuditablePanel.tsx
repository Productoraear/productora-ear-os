'use client';

import React, { useState } from 'react';
import { Database, Lock, Plus, Save } from 'lucide-react';
import {
  EDITORIAL_SCHEMA_VERSION,
  MetricBindingPayloadSchema,
  type EditorialMetricQueryKey,
  type EditorialMetricSourceMode,
} from '@/lib/schemas/editorial-spector-contract';
import type {
  AdminMetricBindingItem,
  ComputedDbMetricsSnapshot,
  EditorialNotice,
} from './types';

interface MetricsAuditablePanelProps {
  computedDbMetrics: ComputedDbMetricsSnapshot;
  items: AdminMetricBindingItem[];
  onRefresh: () => Promise<void>;
  onNotice: (notice: EditorialNotice) => void;
}

interface MetricDraft {
  id: string | null;
  key: string;
  label: string;
  suffix: string;
  sourceMode: EditorialMetricSourceMode;
  queryKey: EditorialMetricQueryKey;
  manualValue: number | null;
  sortOrder: number;
  published: boolean;
}

const QUERY_KEY_LABELS: Record<EditorialMetricQueryKey, string> = {
  PROVIDERS_COUNT: 'Proveedores activos (PostgreSQL)',
  PROVINCES_COUNT: 'Provincias cubiertas (PostgreSQL)',
  EVENTS_BOOKINGS_COUNT: 'Eventos y reservas (PostgreSQL)',
  YEARS_OPERATING: 'Años de operación (desde 2016)',
};

const EMPTY_METRIC_DRAFT: MetricDraft = {
  id: null,
  key: '',
  label: '',
  suffix: '+',
  sourceMode: 'COMPUTED_DB',
  queryKey: 'PROVIDERS_COUNT',
  manualValue: null,
  sortOrder: 1,
  published: true,
};

export function MetricsAuditablePanel({
  computedDbMetrics,
  items,
  onRefresh,
  onNotice,
}: MetricsAuditablePanelProps): React.JSX.Element {
  const [draft, setDraft] = useState<MetricDraft>(EMPTY_METRIC_DRAFT);
  const [saving, setSaving] = useState(false);

  const isComputedMode = draft.sourceMode === 'COMPUTED_DB';

  const loadItem = (item: AdminMetricBindingItem): void => {
    setDraft({
      id: item.id,
      key: item.key,
      label: item.label,
      suffix: item.suffix,
      sourceMode: item.sourceMode,
      queryKey: item.queryKey,
      manualValue: item.sourceMode === 'COMPUTED_DB' ? null : item.manualValue,
      sortOrder: item.sortOrder,
      published: item.published,
    });
  };

  const handleModeChange = (nextMode: EditorialMetricSourceMode): void => {
    setDraft((prev) => ({
      ...prev,
      sourceMode: nextMode,
      manualValue: nextMode === 'COMPUTED_DB' ? null : (prev.manualValue ?? 0),
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();

    const parsed = MetricBindingPayloadSchema.safeParse({
      schemaVersion: EDITORIAL_SCHEMA_VERSION,
      key: draft.key,
      label: draft.label,
      suffix: draft.suffix,
      sourceMode: draft.sourceMode,
      queryKey: draft.queryKey,
      manualValue: draft.sourceMode === 'COMPUTED_DB' ? null : draft.manualValue,
      sortOrder: draft.sortOrder,
      published: draft.published,
    });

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
                entity: 'metricBinding',
                id: draft.id,
                data: parsed.data,
              }
            : {
                schemaVersion: EDITORIAL_SCHEMA_VERSION,
                entity: 'metricBinding',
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
          text: `Error al guardar métrica (${body.errorCode ?? res.status}) · traceId: ${body.traceId ?? 'n/a'}`,
        });
        return;
      }

      onNotice({
        kind: 'success',
        text: `Odómetro "${parsed.data.label}" guardado en modo ${parsed.data.sourceMode}.`,
      });
      setDraft(EMPTY_METRIC_DRAFT);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(Object.keys(QUERY_KEY_LABELS) as EditorialMetricQueryKey[]).map((qKey) => (
          <div
            key={qKey}
            className="p-4 border border-zinc-800 bg-zinc-950/90 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span>{qKey}</span>
              <Database className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-2xl font-mono font-semibold text-[#FFEEC8] mt-2">
              {computedDbMetrics[qKey].toLocaleString('es-ES')}
            </div>
            <div className="text-xs text-zinc-400 mt-1">{QUERY_KEY_LABELS[qKey]}</div>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#FFEEC8]">
              Odómetros configurados ({items.length})
            </h2>
            <button
              type="button"
              onClick={() => setDraft(EMPTY_METRIC_DRAFT)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 rounded-[2px]"
            >
              <Plus className="w-3.5 h-3.5" /> Nuevo odómetro
            </button>
          </div>

          {items.length === 0 ? (
            <div className="p-4 border border-zinc-800 bg-zinc-950/60 text-xs text-zinc-400">
              Sin overrides personalizados: el showcase público emite automáticamente los 4 odómetros en modo{' '}
              <span className="font-mono text-emerald-300">COMPUTED_DB</span> desde PostgreSQL.
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const dbVal = computedDbMetrics[item.queryKey];
                const effectiveVal =
                  item.sourceMode === 'MANUAL_VERIFIED' && item.manualValue !== null
                    ? item.manualValue
                    : dbVal;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 border border-zinc-800 bg-zinc-950/80 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-white">{item.label}</span>
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-zinc-900 border border-zinc-700 text-zinc-300">
                          {item.sourceMode}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-[#FFEEC8] mt-1">
                        Público: {effectiveVal}
                        {item.suffix} · BD real: {dbVal}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadItem(item)}
                      className="px-2.5 py-1 text-xs border border-zinc-700 hover:border-[#FFEEC8] text-zinc-200"
                    >
                      Editar
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="xl:col-span-7 border border-zinc-800 bg-zinc-950/80 p-5">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white mb-4">
            {draft.id ? 'Editar fuente de odómetro' : 'Configurar odómetro público'}
          </h3>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="block text-xs text-zinc-400">
                Clave (snake_case)
                <input
                  type="text"
                  required
                  value={draft.key}
                  onChange={(e) => setDraft({ ...draft, key: e.target.value })}
                  placeholder="active_providers"
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block text-xs text-zinc-400">
                Etiqueta pública
                <input
                  type="text"
                  required
                  value={draft.label}
                  onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="block text-xs text-zinc-400">
                Sufijo
                <input
                  type="text"
                  value={draft.suffix}
                  onChange={(e) => setDraft({ ...draft, suffix: e.target.value })}
                  placeholder="+"
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="block text-xs text-zinc-400">
                Modo auditable
                <select
                  value={draft.sourceMode}
                  onChange={(e) =>
                    handleModeChange(e.target.value as EditorialMetricSourceMode)
                  }
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
                >
                  <option value="COMPUTED_DB">COMPUTED_DB (Real PostgreSQL)</option>
                  <option value="MANUAL_VERIFIED">MANUAL_VERIFIED</option>
                </select>
              </label>

              <label className="block text-xs text-zinc-400">
                Consulta PostgreSQL
                <select
                  value={draft.queryKey}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      queryKey: e.target.value as EditorialMetricQueryKey,
                    })
                  }
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
                >
                  {(Object.keys(QUERY_KEY_LABELS) as EditorialMetricQueryKey[]).map((k) => (
                    <option key={k} value={k}>
                      {k} ({computedDbMetrics[k]})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  Valor manual
                  {isComputedMode && <Lock className="w-3 h-3 text-amber-400" />}
                </span>
                <input
                  type="number"
                  min={0}
                  disabled={isComputedMode}
                  value={isComputedMode ? computedDbMetrics[draft.queryKey] : (draft.manualValue ?? 0)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      manualValue: isComputedMode ? null : Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </label>
            </div>

            {isComputedMode && (
              <p className="text-[11px] font-mono text-emerald-300/90">
                Bloqueo activo: en modo COMPUTED_DB no se permite editar cifras manualmente; el valor se calcula en vivo desde PostgreSQL ({computedDbMetrics[draft.queryKey]}).
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-200">
                <input
                  type="checkbox"
                  checked={draft.published}
                  onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
                />
                Publicado en odómetro público
              </label>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider bg-[#FFEEC8] text-[#080807] disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Guardando...' : 'Guardar odómetro'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
