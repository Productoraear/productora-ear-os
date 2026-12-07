'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type {
  ProviderFieldCategoryKey,
  ProviderFieldDef,
  ProviderFieldGroupId,
} from '@/lib/providers/provider-field-catalog';

export interface AdminProviderGroupMeta {
  readonly id: ProviderFieldGroupId;
  readonly label: string;
  readonly description: string;
  readonly publicSection: string | null;
  readonly count: number;
}

export interface AdminProviderCategoryOption {
  readonly key: ProviderFieldCategoryKey;
  readonly label: string;
}

interface AdminProviderFieldEditorProps {
  readonly slug: string;
  readonly initialCategory: ProviderFieldCategoryKey;
  readonly initialFields: readonly ProviderFieldDef[];
  readonly initialGroups: readonly AdminProviderGroupMeta[];
  readonly initialValues: Readonly<Record<string, string>>;
  readonly categories: readonly AdminProviderCategoryOption[];
}

type StatusFilter = 'all' | 'filled' | 'empty' | 'sensitive';

interface GetFieldsResponse {
  readonly ok: boolean;
  readonly slug: string;
  readonly category: ProviderFieldCategoryKey;
  readonly filled: number;
  readonly total: number;
  readonly groups: readonly AdminProviderGroupMeta[];
  readonly fields: readonly ProviderFieldDef[];
  readonly values: Readonly<Record<string, string>>;
  readonly error?: string;
}

interface PutFieldsResponse {
  readonly ok: boolean;
  readonly written: number;
  readonly filled: number;
  readonly total: number;
  readonly rejected: readonly string[];
  readonly error?: string;
}

export function AdminProviderFieldEditor({
  slug,
  initialCategory,
  initialFields,
  initialGroups,
  initialValues,
  categories,
}: AdminProviderFieldEditorProps) {
  const [category, setCategory] = useState<ProviderFieldCategoryKey>(initialCategory);
  const [fields, setFields] = useState<readonly ProviderFieldDef[]>(initialFields);
  const [groups, setGroups] = useState<readonly AdminProviderGroupMeta[]>(initialGroups);
  const [savedValues, setSavedValues] = useState<Record<string, string>>({ ...initialValues });
  const [values, setValues] = useState<Record<string, string>>({ ...initialValues });

  const [selectedGroup, setSelectedGroup] = useState<ProviderFieldGroupId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState<string>('');

  const [loadingCategory, setLoadingCategory] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);

  const dirtyKeys = useMemo(() => {
    const keys: string[] = [];
    for (const def of fields) {
      const current = (values[def.key] ?? '').trim();
      const baseline = (savedValues[def.key] ?? '').trim();
      if (current !== baseline) {
        keys.push(def.key);
      }
    }
    return keys;
  }, [fields, values, savedValues]);

  const kpis = useMemo(() => {
    let filled = 0;
    let sensitiveTotal = 0;
    let sensitiveFilled = 0;
    for (const def of fields) {
      const hasVal = (values[def.key] ?? '').trim().length > 0;
      if (hasVal) filled += 1;
      if (def.sensitive === true) {
        sensitiveTotal += 1;
        if (hasVal) sensitiveFilled += 1;
      }
    }
    const total = fields.length;
    const empty = Math.max(0, total - filled);
    const pct = total > 0 ? Math.round((filled / total) * 100) : 0;
    return { filled, total, empty, pct, sensitiveTotal, sensitiveFilled };
  }, [fields, values]);

  const groupCounts = useMemo(() => {
    const map = new Map<ProviderFieldGroupId, { filled: number; total: number }>();
    for (const def of fields) {
      const prev = map.get(def.group) ?? { filled: 0, total: 0 };
      const hasVal = (values[def.key] ?? '').trim().length > 0;
      map.set(def.group, {
        filled: prev.filled + (hasVal ? 1 : 0),
        total: prev.total + 1,
      });
    }
    return map;
  }, [fields, values]);

  const filteredByGroup = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const result: { group: AdminProviderGroupMeta; items: ProviderFieldDef[] }[] = [];

    for (const group of groups) {
      if (selectedGroup !== 'all' && group.id !== selectedGroup) continue;
      const items = fields.filter((def) => {
        if (def.group !== group.id) return false;
        const val = (values[def.key] ?? '').trim();
        const isFilled = val.length > 0;
        if (statusFilter === 'filled' && !isFilled) return false;
        if (statusFilter === 'empty' && isFilled) return false;
        if (statusFilter === 'sensitive' && def.sensitive !== true) return false;
        if (needle.length > 0) {
          const haystack = `${def.key} ${def.label} ${def.hint ?? ''} ${val}`.toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        return true;
      });
      if (items.length > 0) {
        result.push({ group, items });
      }
    }
    return result;
  }, [fields, groups, selectedGroup, statusFilter, search, values]);

  const visibleCount = useMemo(
    () => filteredByGroup.reduce((acc, section) => acc + section.items.length, 0),
    [filteredByGroup],
  );

  async function handleCategoryChange(nextCategory: ProviderFieldCategoryKey) {
    setLoadingCategory(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/proveedores/${encodeURIComponent(slug)}/fields?category=${encodeURIComponent(nextCategory)}`,
        { cache: 'no-store' },
      );
      const data = (await res.json()) as GetFieldsResponse;
      if (!res.ok || !data.ok) {
        setFeedback({ kind: 'error', message: data.error ?? `Error HTTP ${res.status}` });
        return;
      }
      setCategory(data.category);
      setFields(data.fields);
      setGroups(data.groups);
      setSavedValues({ ...data.values });
      setValues({ ...data.values });
      setSelectedGroup('all');
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Error cargando categoría',
      });
    } finally {
      setLoadingCategory(false);
    }
  }

  async function handleSave() {
    if (dirtyKeys.length === 0) return;
    setSaving(true);
    setFeedback(null);

    const payload: Record<string, string> = {};
    for (const key of dirtyKeys) {
      payload[key] = values[key] ?? '';
    }

    try {
      const res = await fetch(`/api/admin/proveedores/${encodeURIComponent(slug)}/fields`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, values: payload }),
      });
      const data = (await res.json()) as PutFieldsResponse;
      if (!res.ok || !data.ok) {
        setFeedback({ kind: 'error', message: data.error ?? `Error HTTP ${res.status}` });
        return;
      }

      const nextSaved = { ...savedValues };
      for (const key of dirtyKeys) {
        const trimmed = (values[key] ?? '').trim();
        if (trimmed.length === 0) {
          delete nextSaved[key];
        } else {
          nextSaved[key] = trimmed;
        }
      }
      setSavedValues(nextSaved);
      const rejectedMsg =
        data.rejected.length > 0 ? ` · Rechazados: ${data.rejected.join(', ')}` : '';
      setFeedback({
        kind: 'ok',
        message: `Guardado en PostgreSQL (${data.written} escritos · ${data.filled}/${data.total} rellenos${rejectedMsg}).`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Error guardando cambios',
      });
    } finally {
      setSaving(false);
    }
  }

  function updateField(key: string, nextValue: string) {
    setValues((prev) => ({ ...prev, [key]: nextValue }));
  }

  function revertField(key: string) {
    setValues((prev) => {
      const next = { ...prev };
      const baseline = savedValues[key];
      if (baseline === undefined) {
        delete next[key];
      } else {
        next[key] = baseline;
      }
      return next;
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#09090D] p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider text-[#ecb613]">
            <span>Admin · Auditoría &amp; Editor de Ficha</span>
            <span className="text-white/30">/</span>
            <span className="font-mono text-white/80">{slug}</span>
          </div>
          <h1 className="text-2xl font-bold text-[#F4F1EA]">
            Editor de Campos del Proveedor
          </h1>
          <p className="text-sm text-[#8E8A80]">
            Edición directa contra PostgreSQL (<code className="text-xs text-white/70">ProviderProfileField</code>).
            Los campos marcados como <span className="text-rose-400">SENSIBLE / INTERNO</span> jamás se exponen en la ficha pública.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-xs text-[#8E8A80]">
            <span>Categoría:</span>
            <select
              value={category}
              disabled={loadingCategory || saving}
              onChange={(e) => handleCategoryChange(e.target.value as ProviderFieldCategoryKey)}
              className="bg-transparent font-medium text-[#F4F1EA] focus:outline-none"
            >
              {categories.map((cat) => (
                <option key={cat.key} value={cat.key} className="bg-[#09090D] text-[#F4F1EA]">
                  {cat.label}
                </option>
              ))}
            </select>
          </label>

          <Link
            href={`/proveedores/${encodeURIComponent(slug)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-[#F4F1EA] transition-colors hover:border-[#ecb613]/60 hover:text-[#ecb613]"
          >
            Ver ficha pública ↗
          </Link>

          <button
            type="button"
            disabled={dirtyKeys.length === 0 || saving || loadingCategory}
            onClick={handleSave}
            className="inline-flex items-center justify-center rounded-xl bg-[#ecb613] px-5 py-2 text-sm font-bold text-black transition-colors hover:bg-[#f7cb45] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving
              ? 'Guardando...'
              : dirtyKeys.length > 0
                ? `Guardar cambios (${dirtyKeys.length})`
                : 'Sin cambios'}
          </button>
        </div>
      </header>

      {/* Feedback Banner */}
      {feedback !== null && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Audit KPIs */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-[#09090D] p-4">
          <p className="text-xs uppercase tracking-wider text-[#8E8A80]">Rellenos / Total</p>
          <p className="mt-1 text-2xl font-bold text-[#F4F1EA]">
            {kpis.filled} <span className="text-base font-normal text-[#8E8A80]">/ {kpis.total}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#09090D] p-4">
          <p className="text-xs uppercase tracking-wider text-[#8E8A80]">% Completitud</p>
          <p className="mt-1 text-2xl font-bold text-[#ecb613]">{kpis.pct}%</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#09090D] p-4">
          <p className="text-xs uppercase tracking-wider text-[#8E8A80]">Vacíos</p>
          <p className="mt-1 text-2xl font-bold text-[#F4F1EA]">{kpis.empty}</p>
        </div>
        <div className="rounded-2xl border border-rose-500/25 bg-[#09090D] p-4">
          <p className="text-xs uppercase tracking-wider text-rose-300">Sensibles (rellenos / total)</p>
          <p className="mt-1 text-2xl font-bold text-rose-200">
            {kpis.sensitiveFilled}{' '}
            <span className="text-base font-normal text-rose-300/70">/ {kpis.sensitiveTotal}</span>
          </p>
        </div>
      </section>

      {/* Filters */}
      <section className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#09090D] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por clave, etiqueta o valor..."
            className="w-full rounded-xl border border-white/10 bg-[#030305] px-4 py-2 text-sm text-[#F4F1EA] placeholder:text-[#6F6B62] focus:border-[#ecb613]/60 focus:outline-none sm:max-w-sm"
          />

          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value as ProviderFieldGroupId | 'all')}
            aria-label="Filtrar por grupo"
            className="rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-sm text-[#F4F1EA] focus:border-[#ecb613]/60 focus:outline-none"
          >
            <option value="all" className="bg-[#09090D]">
              Todos los grupos ({groups.length})
            </option>
            {groups.map((g) => {
              const counts = groupCounts.get(g.id) ?? { filled: 0, total: g.count };
              return (
                <option key={g.id} value={g.id} className="bg-[#09090D]">
                  {g.label} ({counts.filled}/{counts.total})
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'filled', label: 'Rellenos' },
              { id: 'empty', label: 'Vacíos' },
              { id: 'sensitive', label: 'Sensibles' },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === pill.id
                  ? 'bg-[#ecb613] text-black'
                  : 'border border-white/10 bg-[#030305] text-[#8E8A80] hover:text-[#F4F1EA]'
              }`}
            >
              {pill.label}
            </button>
          ))}
          <span className="ml-2 text-xs text-[#8E8A80]">{visibleCount} visibles</span>
        </div>
      </section>

      {/* Field Groups */}
      {filteredByGroup.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#09090D] p-10 text-center text-sm text-[#8E8A80]">
          No hay campos que coincidan con los filtros actuales.
        </div>
      ) : (
        <div className="space-y-6">
          {filteredByGroup.map(({ group, items }) => {
            const counts = groupCounts.get(group.id) ?? { filled: 0, total: group.count };
            return (
              <section
                key={group.id}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#09090D]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.02] px-5 py-4">
                  <div>
                    <h2 className="text-base font-bold text-[#F4F1EA]">{group.label}</h2>
                    <p className="text-xs text-[#8E8A80]">{group.description}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded-md border border-white/10 bg-[#030305] px-2.5 py-1 font-mono text-[#F4F1EA]">
                      {counts.filled} / {counts.total}
                    </span>
                    {group.publicSection === null ? (
                      <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-300">
                        BLOQUE INTERNO
                      </span>
                    ) : (
                      <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-300">
                        SECCIÓN: {group.publicSection}
                      </span>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-white/5">
                  {items.map((def) => {
                    const currentVal = values[def.key] ?? '';
                    const baselineVal = savedValues[def.key] ?? '';
                    const isDirty = currentVal.trim() !== baselineVal.trim();
                    const isSensitive = def.sensitive === true;
                    const isPublic = def.publicVisible === true && !isSensitive;

                    return (
                      <div
                        key={def.key}
                        className={`grid grid-cols-1 gap-3 px-5 py-4 lg:grid-cols-12 lg:items-start ${
                          isDirty ? 'bg-[#ecb613]/[0.04]' : ''
                        }`}
                      >
                        <div className="space-y-1 lg:col-span-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={`field-${def.key}`}
                              className="text-sm font-semibold text-[#F4F1EA]"
                            >
                              {def.label}
                            </label>
                            {isSensitive ? (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-rose-300">
                                SENSIBLE / INTERNO
                              </span>
                            ) : isPublic ? (
                              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-300">
                                PÚBLICO
                              </span>
                            ) : (
                              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#8E8A80]">
                                INTERNO
                              </span>
                            )}
                            {def.requiredForSale === true && (
                              <span className="rounded bg-[#ecb613]/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#ecb613]">
                                VENTA
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6F6B62]">
                            <code className="font-mono text-[#8E8A80]">{def.key}</code>
                            <span>·</span>
                            <span>{def.type}</span>
                            {def.hint !== undefined && (
                              <>
                                <span>·</span>
                                <span>{def.hint}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-start gap-2 lg:col-span-7">
                          <div className="flex-1">
                            {def.type === 'boolean' ? (
                              <select
                                id={`field-${def.key}`}
                                value={currentVal}
                                onChange={(e) => updateField(def.key, e.target.value)}
                                className="w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-sm text-[#F4F1EA] focus:border-[#ecb613]/60 focus:outline-none"
                              >
                                <option value="" className="bg-[#09090D]">
                                  — Sin definir —
                                </option>
                                <option value="true" className="bg-[#09090D]">
                                  Sí (true)
                                </option>
                                <option value="false" className="bg-[#09090D]">
                                  No (false)
                                </option>
                              </select>
                            ) : def.type === 'select' && def.options !== undefined ? (
                              <select
                                id={`field-${def.key}`}
                                value={currentVal}
                                onChange={(e) => updateField(def.key, e.target.value)}
                                className="w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-sm text-[#F4F1EA] focus:border-[#ecb613]/60 focus:outline-none"
                              >
                                <option value="" className="bg-[#09090D]">
                                  — Sin definir —
                                </option>
                                {def.options.map((opt) => (
                                  <option key={opt} value={opt} className="bg-[#09090D]">
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : def.type === 'textarea' || def.type === 'list' ? (
                              <textarea
                                id={`field-${def.key}`}
                                rows={3}
                                value={currentVal}
                                onChange={(e) => updateField(def.key, e.target.value)}
                                placeholder={def.hint ?? (def.type === 'list' ? 'Un elemento por línea' : '')}
                                className="w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-sm text-[#F4F1EA] placeholder:text-[#6F6B62] focus:border-[#ecb613]/60 focus:outline-none"
                              />
                            ) : (
                              <input
                                id={`field-${def.key}`}
                                type={
                                  def.type === 'date'
                                    ? 'date'
                                    : def.type === 'email'
                                      ? 'email'
                                      : def.type === 'url'
                                        ? 'url'
                                        : 'text'
                                }
                                value={currentVal}
                                onChange={(e) => updateField(def.key, e.target.value)}
                                placeholder={def.hint ?? ''}
                                className="w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-sm text-[#F4F1EA] placeholder:text-[#6F6B62] focus:border-[#ecb613]/60 focus:outline-none"
                              />
                            )}
                          </div>

                          {isDirty && (
                            <button
                              type="button"
                              onClick={() => revertField(def.key)}
                              title="Revertir cambio"
                              className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-2 text-xs text-[#8E8A80] hover:text-[#F4F1EA]"
                            >
                              Deshacer
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
