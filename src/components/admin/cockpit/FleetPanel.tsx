'use client';

/**
 * 🚚 PANEL · FLOTA Y LOGÍSTICA (Modo Operación)
 * ───────────────────────────────────────────────────────────────────────────
 * Lee `/api/admin/fleet` (unidades reales con su última posición conocida) y
 * ofrece la ruta viva `/admin/flota` para el detalle. Sin datos = se dice.
 */

import React from 'react';
import { RefreshCcw, Truck } from 'lucide-react';
import { useLiveJson, asArray, asRecord, num, str } from './useLiveJson';
import { humanDate } from './cockpit-preferences';
import { Metric, PanelStatus, RowShell } from './PanelPrimitives';

interface FleetRow {
  readonly id: string;
  readonly code: string;
  readonly status: string;
  readonly location: string;
  readonly lastSeen: string;
  readonly speed: number | null;
}

function extractFleet(body: unknown): readonly FleetRow[] {
  return asArray(asRecord(body)?.data).map((raw, index) => {
    const row = asRecord(raw) ?? {};
    const positions = asArray(row.positions);
    const last = asRecord(positions[0]);
    return {
      id: str(row.id, `unit-${index}`),
      code: str(row.unitCode ?? row.code, `Unidad ${index + 1}`),
      status: str(row.status, 'Sin estado'),
      location: str(row.currentLocation, 'Sin posición registrada'),
      lastSeen: str(last?.timestamp ?? row.updatedAt, ''),
      speed: last?.speed === undefined ? null : num(last.speed),
    };
  });
}

export default function FleetPanel({ enabled }: { enabled: boolean }) {
  const fleet = useLiveJson<readonly FleetRow[]>('/api/admin/fleet', extractFleet, enabled);
  const rows = fleet.data ?? [];
  const moving = rows.filter((row) => row.speed !== null && row.speed > 3).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PanelStatus probe={fleet} what="la flota" />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={fleet.refresh}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[11px] font-semibold text-zinc-300 hover:bg-white/10"
          >
            <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Actualizar
          </button>
          <a
            href="/admin/flota"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-[#ecb613]/40 bg-[#ecb613]/10 px-3 text-[11px] font-bold text-[#ecb613] hover:bg-[#ecb613]/20"
          >
            Ver flota
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Metric label="Unidades" value={fleet.status === 'LIVE' ? String(rows.length) : '—'} />
        <Metric label="En marcha" value={fleet.status === 'LIVE' ? String(moving) : '—'} tone="emerald" />
      </div>

      <div className="flex flex-col gap-1.5">
        {rows.length === 0 ? (
          fleet.status === 'LIVE' ? (
            <PanelStatus probe={{ status: 'EMPTY', data: null, message: null }} what="la flota" />
          ) : null
        ) : (
          rows.slice(0, 8).map((row) => (
            <RowShell key={row.id}>
              <div className="flex min-w-0 items-center gap-2">
                <Truck className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{row.code}</p>
                  <p className="truncate text-[10px] text-zinc-500">{row.location}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-zinc-400">{row.status}</p>
                <p className="text-[10px] text-zinc-500">{humanDate(row.lastSeen)}</p>
              </div>
            </RowShell>
          ))
        )}
      </div>
    </div>
  );
}
