'use client';

/**
 * 👥 PANEL · CLIENTES, PROVEEDORES Y CENTRALITA
 * ───────────────────────────────────────────────────────────────────────────
 * Lee cuatro fuentes vivas: `/api/admin/managed-vendors` (clientes que gestiona
 * la casa), `/api/admin/providers`, `/api/admin/artists` y `/api/admin/therapists`.
 * Ofrece salida humana directa a la centralita y al portal del proveedor.
 *
 * INV-06: la centralita es el único número publicable. Las fichas sin teléfono
 * propio se canalizan a la centralita y se dice, no se maquilla.
 */

import React, { useMemo, useState } from 'react';
import { useLiveJson, asArray, asRecord, num, str } from './useLiveJson';
import type { CockpitContext } from './cockpit-preferences';
import { GuardNotice, Metric, PanelStatus, RowShell } from './PanelPrimitives';

const CENTRALITA_TEL = '+34693693048';
const CENTRALITA_LABEL = '+34 693 693 048';

export interface DirectoryEntry {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
  readonly kind: 'PROVEEDOR' | 'ARTISTA' | 'TERAPEUTA';
}

function extractManagedVendors(body: unknown): readonly DirectoryEntry[] {
  return asArray(asRecord(body)?.vendors).map((raw, index) => {
    const row = asRecord(raw) ?? {};
    const pending = num(row.pendingLeadsCount);
    return {
      id: str(row.id, `vendor-${index}`),
      name: str(row.stageName, 'Proveedor homologado'),
      detail: `${str(row.category, 'Sin categoría')} · ${pending} solicitud(es) abiertas`,
      kind: 'PROVEEDOR' as const,
    };
  });
}

function extractProviders(body: unknown): readonly DirectoryEntry[] {
  return asArray(asRecord(body)?.data).map((raw, index) => {
    const row = asRecord(raw) ?? {};
    return {
      id: str(row.id, `provider-${index}`),
      name: str(row.name ?? row.companyName, 'Proveedor sin nombre'),
      detail: `${str(row.category, 'Sin categoría')} · ${str(row.province ?? row.city, 'Sin provincia')}`,
      kind: 'PROVEEDOR' as const,
    };
  });
}

function extractArtists(body: unknown): readonly DirectoryEntry[] {
  return asArray(asRecord(body)?.data).map((raw, index) => {
    const row = asRecord(raw) ?? {};
    return {
      id: str(row.id, `artist-${index}`),
      name: str(row.stageName ?? row.displayName, 'Artista sin nombre'),
      detail: str(row.slug, 'Sin enlace público'),
      kind: 'ARTISTA' as const,
    };
  });
}

function extractTherapists(body: unknown): readonly DirectoryEntry[] {
  return asArray(asRecord(body)?.data).map((raw, index) => {
    const row = asRecord(raw) ?? {};
    return {
      id: str(row.id, `therapist-${index}`),
      name: str(row.fullName ?? row.name, 'Terapeuta sin nombre'),
      detail: str(row.specialty ?? row.city, 'VIMUME'),
      kind: 'TERAPEUTA' as const,
    };
  });
}

const KIND_LABEL: Record<DirectoryEntry['kind'], string> = {
  PROVEEDOR: 'Proveedor',
  ARTISTA: 'Artista',
  TERAPEUTA: 'VIMUME',
};

export interface DirectoryPanelProps {
  readonly enabled: boolean;
  readonly context: CockpitContext | null;
  readonly onSelectContext: (context: CockpitContext | null) => void;
}

export default function DirectoryPanel({ enabled, context, onSelectContext }: DirectoryPanelProps) {
  const vendors = useLiveJson<readonly DirectoryEntry[]>(
    '/api/admin/managed-vendors',
    extractManagedVendors,
    enabled,
  );
  const providers = useLiveJson<readonly DirectoryEntry[]>(
    '/api/admin/providers',
    extractProviders,
    enabled,
  );
  const artists = useLiveJson<readonly DirectoryEntry[]>('/api/admin/artists', extractArtists, enabled);
  const therapists = useLiveJson<readonly DirectoryEntry[]>(
    '/api/admin/therapists',
    extractTherapists,
    enabled,
  );

  const [query, setQuery] = useState('');

  const all = useMemo<readonly DirectoryEntry[]>(
    () => [
      ...(vendors.data ?? []),
      ...(providers.data ?? []),
      ...(artists.data ?? []),
      ...(therapists.data ?? []),
    ],
    [artists.data, providers.data, therapists.data, vendors.data],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (needle.length === 0) return all.slice(0, 12);
    return all
      .filter(
        (entry) =>
          entry.name.toLowerCase().includes(needle) || entry.detail.toLowerCase().includes(needle),
      )
      .slice(0, 20);
  }, [all, query]);

  const anyLive =
    vendors.status === 'LIVE' ||
    providers.status === 'LIVE' ||
    artists.status === 'LIVE' ||
    therapists.status === 'LIVE';

  const count = (probe: { status: string; data: readonly DirectoryEntry[] | null }) =>
    probe.status === 'LIVE' ? String((probe.data ?? []).length) : '—';

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Metric label="Gestionados" value={count(vendors)} />
        <Metric label="Proveedores" value={count(providers)} />
        <Metric label="Artistas" value={count(artists)} tone="gold" />
        <Metric label="VIMUME" value={count(therapists)} tone="cyan" />
      </div>

      {!anyLive ? (
        <PanelStatus
          probe={vendors.status === 'ERROR' ? vendors : { status: 'LOADING', data: null, message: null }}
          what="los contactos"
        />
      ) : null}

      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar por nombre, categoría o provincia"
        aria-label="Buscar en clientes y proveedores"
        className="min-h-[44px] w-full rounded-lg border border-white/10 bg-[#050508] px-3 text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#FFEEC8]/60 focus:outline-none"
      />

      <div className="flex flex-col gap-1.5">
        {filtered.length === 0 ? (
          <p className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-2 text-[11px] text-zinc-500">
            Sin datos aún. Cuando entre el primer cliente o proveedor aparecerá aquí.
          </p>
        ) : (
          filtered.map((entry) => {
            const selected = context?.id === entry.id;
            return (
              <RowShell
                key={entry.id}
                selected={selected}
                onClick={() =>
                  onSelectContext(
                    selected ? null : { id: entry.id, label: entry.name, kind: 'PROVEEDOR' },
                  )
                }
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{entry.name}</p>
                  <p className="truncate text-[10px] text-zinc-500">{entry.detail}</p>
                </div>
                <span className="shrink-0 rounded border border-white/10 px-1.5 py-0.5 text-[9px] text-zinc-400">
                  {KIND_LABEL[entry.kind]}
                </span>
              </RowShell>
            );
          })
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-2xl border border-[#FFEEC8]/30 bg-[#FFEEC8]/[0.06] p-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wide text-[#FFEEC8]">Centralita oficial</p>
          <p className="text-sm font-bold text-white">{CENTRALITA_LABEL}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`tel:${CENTRALITA_TEL.replace(/[^\d+]/g, '')}`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#FFEEC8] px-3 text-[11px] font-bold text-black hover:bg-[#d8a40f]"
          >
            Llamar
          </a>
          <a
            href="https://wa.me/34693693048"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] px-3 text-[11px] font-bold text-zinc-100 hover:bg-white/10"
          >
            WhatsApp
          </a>
          <a
            href="/portal/proveedor"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] px-3 text-[11px] font-bold text-zinc-100 hover:bg-white/10"
          >
            Portal del proveedor
          </a>
        </div>
      </div>

      <GuardNotice text="Los teléfonos personales de proveedores no se publican aquí: toda la atención se canaliza por la centralita oficial." />
    </div>
  );
}
