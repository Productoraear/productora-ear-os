'use client';

import React, { useState } from 'react';
import { Archive, Plus, Save } from 'lucide-react';
import {
  EDITORIAL_SCHEMA_VERSION,
  TeamMemberPayloadSchema,
} from '@/lib/schemas/editorial-spector-contract';
import type { AdminTeamMemberItem, EditorialNotice } from './types';

interface TeamSpecialistsPanelProps {
  items: AdminTeamMemberItem[];
  onRefresh: () => Promise<void>;
  onNotice: (notice: EditorialNotice) => void;
}

interface TeamDraft {
  id: string | null;
  name: string;
  roleLabel: string;
  bio: string;
  sortOrder: number;
  isFeaturedContact: boolean;
  published: boolean;
}

const EMPTY_TEAM_DRAFT: TeamDraft = {
  id: null,
  name: '',
  roleLabel: '',
  bio: '',
  sortOrder: 0,
  isFeaturedContact: false,
  published: false,
};

export function TeamSpecialistsPanel({
  items,
  onRefresh,
  onNotice,
}: TeamSpecialistsPanelProps): React.JSX.Element {
  const [draft, setDraft] = useState<TeamDraft>(EMPTY_TEAM_DRAFT);
  const [saving, setSaving] = useState(false);

  const loadItem = (item: AdminTeamMemberItem): void => {
    setDraft({
      id: item.id,
      name: item.name,
      roleLabel: item.roleLabel,
      bio: item.bio,
      sortOrder: item.sortOrder,
      isFeaturedContact: item.isFeaturedContact,
      published: item.published,
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const parsed = TeamMemberPayloadSchema.safeParse({
      schemaVersion: EDITORIAL_SCHEMA_VERSION,
      name: draft.name,
      roleLabel: draft.roleLabel,
      bio: draft.bio,
      sortOrder: draft.sortOrder,
      isFeaturedContact: draft.isFeaturedContact,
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
                entity: 'teamMember',
                id: draft.id,
                data: parsed.data,
              }
            : {
                schemaVersion: EDITORIAL_SCHEMA_VERSION,
                entity: 'teamMember',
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
          text: `Error al guardar especialista (${body.errorCode ?? res.status}) · traceId: ${body.traceId ?? 'n/a'}`,
        });
        return;
      }

      onNotice({
        kind: 'success',
        text: isEdit
          ? `Especialista "${parsed.data.name}" actualizado.`
          : `Especialista "${parsed.data.name}" creado.`,
      });
      setDraft(EMPTY_TEAM_DRAFT);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (id: string, name: string): Promise<void> => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/editorial', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schemaVersion: EDITORIAL_SCHEMA_VERSION,
          entity: 'teamMember',
          id,
        }),
      });
      if (!res.ok) {
        onNotice({ kind: 'error', text: `No se pudo archivar "${name}" (HTTP ${res.status}).` });
        return;
      }
      onNotice({ kind: 'success', text: `Especialista "${name}" despublicado.` });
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
            Especialistas ({items.length})
          </h2>
          <button
            type="button"
            onClick={() => setDraft(EMPTY_TEAM_DRAFT)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 rounded-[2px]"
          >
            <Plus className="w-3.5 h-3.5" /> Nuevo especialista
          </button>
        </div>

        {items.length === 0 ? (
          <div className="p-4 border border-zinc-800 bg-zinc-950/60 text-xs text-zinc-400">
            No hay especialistas registrados todavía.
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
                    <span className="text-sm font-medium text-white truncate">{item.name}</span>
                    <span className="text-[10px] font-mono text-zinc-500">#{item.sortOrder}</span>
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
                  <p className="text-xs text-[#FFEEC8]/80 mt-0.5">{item.roleLabel}</p>
                  <p className="text-xs text-zinc-400 mt-1 line-clamp-2">{item.bio}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadItem(item)}
                    className="px-2.5 py-1 text-xs border border-zinc-700 hover:border-[#FFEEC8] text-zinc-200"
                  >
                    Editar
                  </button>
                  {item.published && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleArchive(item.id, item.name)}
                      className="p-1.5 border border-zinc-800 hover:border-red-500/60 text-zinc-400 hover:text-red-300"
                      title="Despublicar"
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
          {draft.id ? 'Editar especialista' : 'Añadir especialista'}
        </h3>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="block text-xs text-zinc-400">
              Nombre
              <input
                type="text"
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-zinc-400">
              Rol visible
              <input
                type="text"
                required
                value={draft.roleLabel}
                onChange={(e) => setDraft({ ...draft, roleLabel: e.target.value })}
                className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs text-zinc-400">
              Orden
              <input
                type="number"
                min={0}
                max={9999}
                value={draft.sortOrder}
                onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) })}
                className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
              />
            </label>
          </div>

          <label className="block text-xs text-zinc-400">
            Biografía editorial (sin teléfonos privados ni PII)
            <textarea
              rows={4}
              required
              value={draft.bio}
              onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              className="mt-1 w-full bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-white"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-5">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-200">
                <input
                  type="checkbox"
                  checked={draft.isFeaturedContact}
                  onChange={(e) => setDraft({ ...draft, isFeaturedContact: e.target.checked })}
                />
                Contacto destacado (Centralita +34 693 693 048)
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-200">
                <input
                  type="checkbox"
                  checked={draft.published}
                  onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
                />
                Publicado
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider bg-[#FFEEC8] text-[#080807] disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Guardando...' : draft.id ? 'Guardar especialista' : 'Crear especialista'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
