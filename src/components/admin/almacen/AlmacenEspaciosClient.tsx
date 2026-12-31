'use client';

import React, { useState } from 'react';
import { Building2, FolderTree, MapPin, Plus, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface SpaceLocationDto {
  readonly id: string;
  readonly aisle: string;
  readonly rack: string;
  readonly level: string;
  readonly code: string;
  readonly notes: string | null;
}

export interface SpaceDto {
  readonly id: string;
  readonly name: string;
  readonly internalReference: string | null;
  readonly isWarehouse: boolean;
  readonly building: string | null;
  readonly floor: number | null;
  readonly locationLabel: string | null;
  readonly capacity: number | null;
  readonly areaM2: number | null;
  readonly dailyRateCents: number;
  readonly isActive: boolean;
  readonly totalBulkUnits: number;
  readonly locations: SpaceLocationDto[];
}

export interface CollectionDto {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly entityType: string;
  readonly parentId: string | null;
  readonly depth: number;
}

export interface SpacesOverviewData {
  readonly tenantId: string;
  readonly spaces: SpaceDto[];
  readonly collections: CollectionDto[];
  readonly summary: {
    readonly totalSpaces: number;
    readonly warehousesCount: number;
    readonly rentableSpacesCount: number;
    readonly totalLocations: number;
  };
}

function fmtEur(cents: number): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format((cents || 0) / 100);
}

export function AlmacenEspaciosClient({
  initialData,
  apiBase = '/api/admin/almacen/espacios',
  collectionsApiBase = '/api/admin/almacen/colecciones',
  embeddedInPortal = false,
}: {
  readonly initialData: SpacesOverviewData;
  readonly apiBase?: string;
  readonly collectionsApiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<SpacesOverviewData>(initialData);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [spaceForm, setSpaceForm] = useState({
    name: '',
    internalReference: '',
    isWarehouse: true,
    locationLabel: '',
    capacity: '',
    dailyRateEuros: '0',
  });

  const [locForm, setLocForm] = useState({
    spaceId: initialData.spaces[0]?.id ?? '',
    aisle: 'A',
    rack: '01',
    level: '1',
  });

  const [colForm, setColForm] = useState({
    name: '',
    entityType: 'item',
    parentId: '',
    checklistOutText: '',
  });

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) {
        setData({
          tenantId: json.tenantId,
          spaces: json.spaces ?? [],
          collections: json.collections ?? [],
          summary: json.summary,
        });
      }
    }
  }

  async function handleCreateSpace(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          action: 'space',
          data: {
            name: spaceForm.name.trim(),
            internalReference: spaceForm.internalReference.trim() || null,
            isWarehouse: spaceForm.isWarehouse,
            locationLabel: spaceForm.locationLabel.trim() || null,
            capacity: spaceForm.capacity ? Math.max(0, Number(spaceForm.capacity) || 0) : null,
            dailyRateCents: Math.max(0, Math.round((Number(spaceForm.dailyRateEuros.replace(',', '.')) || 0) * 100)),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo crear el espacio.' });
        return;
      }
      setSpaceForm({ name: '', internalReference: '', isWarehouse: true, locationLabel: '', capacity: '', dailyRateEuros: '0' });
      await reload();
      setFeedback({ kind: 'ok', text: 'Espacio / almacén creado.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateLocation(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!locForm.spaceId) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ action: 'location', data: locForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo crear la ubicación.' });
        return;
      }
      await reload();
      setFeedback({ kind: 'ok', text: `Ubicación ${json.item?.code ?? ''} añadida.` });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateCollection(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (embeddedInPortal || !colForm.name.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const checklistOut = colForm.checklistOutText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const res = await fetch(collectionsApiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          data: {
            name: colForm.name.trim(),
            entityType: colForm.entityType,
            parentId: colForm.parentId || null,
            checklistOut,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo crear la colección.' });
        return;
      }
      setColForm({ name: '', entityType: 'item', parentId: '', checklistOutText: '' });
      await reload();
      setFeedback({ kind: 'ok', text: 'Colección añadida.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
              Infraestructura Física
            </p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <Building2 strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Espacios, Almacenes & Colecciones
            </h1>
            <AlmacenSubNav active="espacios" />
          </header>
        ) : null}

        {feedback ? (
          <div
            className={`flex items-center justify-between border px-4 py-2.5 text-[13px] ${
              feedback.kind === 'ok'
                ? 'border-black/15 bg-[#F9F9F9] text-[#050609]'
                : 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#C9301F]'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X strokeWidth={1.5} className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-4">
          {[
            ['Espacios totales', data.summary.totalSpaces],
            ['Almacenes internos', data.summary.warehousesCount],
            ['Salas alquilables', data.summary.rentableSpacesCount],
            ['Ubicaciones P/E/N', data.summary.totalLocations],
          ].map(([label, val]) => (
            <div key={String(label)} className="border border-black/10 bg-[#F9F9F9] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">{label}</p>
              <p className="mt-2 font-mono text-[26px] font-semibold">{val}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-6 lg:grid-cols-3">
          <form onSubmit={handleCreateSpace} className="space-y-3 border border-black/15 bg-[#FFFFFF] p-5 lg:col-span-2">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Nuevo espacio o almacén</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={spaceForm.name}
                onChange={(e) => setSpaceForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Nombre (ej. Nave Méntrida / Sala A)"
                className="rounded-[2px] border border-black/15 px-3 py-2 text-[13px] sm:col-span-2"
              />
              <input
                value={spaceForm.internalReference}
                onChange={(e) => setSpaceForm((p) => ({ ...p, internalReference: e.target.value }))}
                placeholder="Ref. (WH-02)"
                className="rounded-[2px] border border-black/15 px-3 py-2 font-mono text-[13px]"
              />
              <input
                value={spaceForm.locationLabel}
                onChange={(e) => setSpaceForm((p) => ({ ...p, locationLabel: e.target.value }))}
                placeholder="Dirección o zona"
                className="rounded-[2px] border border-black/15 px-3 py-2 text-[13px]"
              />
              <input
                type="number"
                value={spaceForm.capacity}
                onChange={(e) => setSpaceForm((p) => ({ ...p, capacity: e.target.value }))}
                placeholder="Aforo (pers.)"
                className="rounded-[2px] border border-black/15 px-3 py-2 font-mono text-[13px]"
              />
              <input
                value={spaceForm.dailyRateEuros}
                onChange={(e) => setSpaceForm((p) => ({ ...p, dailyRateEuros: e.target.value }))}
                placeholder="Tarifa día €"
                className="rounded-[2px] border border-black/15 px-3 py-2 font-mono text-[13px]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  checked={spaceForm.isWarehouse}
                  onChange={(e) => setSpaceForm((p) => ({ ...p, isWarehouse: e.target.checked }))}
                />
                Almacén interno (custodia de stock)
              </label>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]"
              >
                <Plus strokeWidth={1.5} className="h-3.5 w-3.5" />
                Guardar espacio
              </button>
            </div>
          </form>

          <form onSubmit={handleCreateLocation} className="space-y-3 border border-black/10 bg-[#F9F9F9] p-5">
            <h2 className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em]">
              <MapPin strokeWidth={1.5} className="h-3.5 w-3.5 text-[#E5412D]" />
              Ubicación interna (P/E/N)
            </h2>
            <select
              value={locForm.spaceId}
              onChange={(e) => setLocForm((p) => ({ ...p, spaceId: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]"
            >
              {data.spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={locForm.aisle}
                onChange={(e) => setLocForm((p) => ({ ...p, aisle: e.target.value }))}
                placeholder="Pasillo"
                className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-1.5 font-mono text-[12px]"
              />
              <input
                value={locForm.rack}
                onChange={(e) => setLocForm((p) => ({ ...p, rack: e.target.value }))}
                placeholder="Estant."
                className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-1.5 font-mono text-[12px]"
              />
              <input
                value={locForm.level}
                onChange={(e) => setLocForm((p) => ({ ...p, level: e.target.value }))}
                placeholder="Nivel"
                className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-1.5 font-mono text-[12px]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full cursor-pointer rounded-[2px] bg-[#050609] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]"
            >
              Añadir ubicación
            </button>
          </form>
        </section>

        <section className="overflow-x-auto border border-black/15">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
              <tr>
                <th className="px-4 py-3">Espacio</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3 text-right">Stock bultos</th>
                <th className="px-4 py-3 text-right">Tarifa día</th>
                <th className="px-4 py-3">Ubicaciones</th>
              </tr>
            </thead>
            <tbody>
              {data.spaces.map((s) => (
                <tr key={s.id} className="border-b border-black/10">
                  <td className="px-4 py-3">
                    <p className="font-semibold">{s.name}</p>
                    <p className="font-mono text-[11px] text-[#52565E]">{s.internalReference ?? s.locationLabel ?? ''}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] uppercase">
                    {s.isWarehouse ? 'Almacén' : 'Espacio alquilable'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">{s.totalBulkUnits}</td>
                  <td className="px-4 py-3 text-right font-mono">{fmtEur(s.dailyRateCents)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {s.locations.length === 0 ? (
                        <span className="text-[11px] text-[#52565E]">—</span>
                      ) : (
                        s.locations.map((l) => (
                          <span key={l.id} className="rounded-[2px] border border-black/15 bg-[#F9F9F9] px-1.5 py-0.5 font-mono text-[10px]">
                            {l.code}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {!embeddedInPortal ? (
          <section className="grid gap-6 lg:grid-cols-2">
            <form onSubmit={handleCreateCollection} className="space-y-3 border border-black/15 bg-[#FFFFFF] p-5">
              <h2 className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em]">
                <FolderTree strokeWidth={1.5} className="h-3.5 w-3.5 text-[#E5412D]" />
                Nueva colección jerárquica
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  required
                  value={colForm.name}
                  onChange={(e) => setColForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Nombre (ej. Sonido / Altavoces)"
                  className="rounded-[2px] border border-black/15 px-3 py-2 text-[13px]"
                />
                <select
                  value={colForm.entityType}
                  onChange={(e) => setColForm((p) => ({ ...p, entityType: e.target.value }))}
                  className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-[13px]"
                >
                  <option value="item">Artículos</option>
                  <option value="space">Espacios</option>
                  <option value="vehicle">Vehículos</option>
                  <option value="staff">Personal</option>
                  <option value="service">Servicios</option>
                </select>
                <select
                  value={colForm.parentId}
                  onChange={(e) => setColForm((p) => ({ ...p, parentId: e.target.value }))}
                  className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-[13px] sm:col-span-2"
                >
                  <option value="">Colección raíz</option>
                  {data.collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {'—'.repeat(c.depth)} {c.name} ({c.entityType})
                    </option>
                  ))}
                </select>
                <textarea
                  value={colForm.checklistOutText}
                  onChange={(e) => setColForm((p) => ({ ...p, checklistOutText: e.target.value }))}
                  rows={2}
                  placeholder="Checklist de salida heredado (1 línea por paso)"
                  className="rounded-[2px] border border-black/15 px-3 py-2 text-[12px] sm:col-span-2"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer rounded-[2px] bg-[#050609] px-4 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]"
              >
                Crear colección
              </button>
            </form>

            <div className="border border-black/10 bg-[#F9F9F9] p-5">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Árbol de colecciones ({data.collections.length})</h2>
              <ul className="mt-3 space-y-1.5 text-[13px]">
                {data.collections.length === 0 ? (
                  <li className="text-[#52565E]">Aún no hay colecciones configuradas.</li>
                ) : (
                  data.collections.map((c) => (
                    <li key={c.id} className="flex items-center justify-between border-b border-black/5 py-1">
                      <span style={{ paddingLeft: `${c.depth * 16}px` }}>
                        <strong className="text-[#050609]">{c.name}</strong>{' '}
                        <span className="font-mono text-[10px] text-[#52565E]">{c.path}</span>
                      </span>
                      <span className="font-mono text-[10px] uppercase text-[#E5412D]">{c.entityType}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
