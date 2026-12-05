'use client';

/**
 * 🗓️ PANEL · AGENDA DE EVENTOS Y RESERVAS (datos vivos de la cola de despacho)
 * ───────────────────────────────────────────────────────────────────────────
 * Lee `/api/admin/dispatch` (eventos sellados + reservas de proveedores) y
 * permite abrir el expediente de un evento (que propaga el contexto al resto de
 * la mesa) y sellar una fecha con el motor real `POST /api/admin/dispatch/lock`.
 *
 * Regla de oro: si la base de datos no responde se pinta «Sin conexión con la
 * agenda». Nunca una fila inventada.
 */

import React, { useCallback, useState } from 'react';
import { CalendarClock, Lock, RefreshCcw } from 'lucide-react';
import { useLiveJson, asArray, asRecord, num, str } from './useLiveJson';
import { eurFromEuros, humanDate } from './cockpit-preferences';
import type { CockpitContext } from './cockpit-preferences';
import { GuardNotice, Metric, PanelStatus, RowShell } from './PanelPrimitives';

export interface AgendaRow {
  readonly id: string;
  readonly title: string;
  readonly client: string;
  readonly dateIso: string;
  readonly location: string;
  readonly artist: string;
  readonly status: 'LOCKED_ACID' | 'DISPATCHED' | 'PENDING_ASSIGNMENT';
  readonly totalEur: number;
  readonly depositEur: number;
}

const STATUS_LABEL: Record<AgendaRow['status'], { text: string; tone: string }> = {
  LOCKED_ACID: { text: 'Fecha sellada', tone: 'text-emerald-400 border-emerald-400/40' },
  DISPATCHED: { text: 'Despachado', tone: 'text-cyan-300 border-cyan-400/40' },
  PENDING_ASSIGNMENT: { text: 'Pendiente', tone: 'text-amber-400 border-amber-400/40' },
};

export function extractAgenda(body: unknown): readonly AgendaRow[] {
  const root = asRecord(body);
  const items = asArray(root?.items);
  return items.map((raw, index) => {
    const row = asRecord(raw) ?? {};
    const rawStatus = str(row.status, 'DISPATCHED');
    const status: AgendaRow['status'] =
      rawStatus === 'LOCKED_ACID' || rawStatus === 'PENDING_ASSIGNMENT' ? rawStatus : 'DISPATCHED';
    return {
      id: str(row.id, `evt-${index}`),
      title: str(row.eventName, 'Evento sin nombre'),
      client: str(row.clientName, 'Cliente EAR OS'),
      dateIso: str(row.eventDate, ''),
      location: str(row.location, 'Ubicación por confirmar'),
      artist: str(row.assignedArtist, 'Pendiente de asignación'),
      status,
      totalEur: num(row.totalEur),
      depositEur: num(row.depositPaidEur),
    };
  });
}

export interface AgendaPanelProps {
  readonly enabled: boolean;
  readonly canOperate: boolean;
  readonly context: CockpitContext | null;
  readonly onSelectContext: (context: CockpitContext | null) => void;
}

export default function AgendaPanel({
  enabled,
  canOperate,
  context,
  onSelectContext,
}: AgendaPanelProps) {
  const agenda = useLiveJson<readonly AgendaRow[]>('/api/admin/dispatch', extractAgenda, enabled);
  const [lockDate, setLockDate] = useState('');
  const [lockClient, setLockClient] = useState('');
  const [lockState, setLockState] = useState<{ busy: boolean; message: string | null; ok: boolean }>({
    busy: false,
    message: null,
    ok: false,
  });

  const refresh = agenda.refresh;

  const submitLock = useCallback(async () => {
    if (!canOperate) return;
    setLockState({ busy: true, message: null, ok: false });
    try {
      const response = await fetch('/api/admin/dispatch/lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventDate: lockDate, clientName: lockClient, totalEur: 0 }),
      });
      const body = asRecord(await response.json().catch(() => null));
      if (response.ok && body?.success === true) {
        setLockState({
          busy: false,
          ok: true,
          message: `Fecha sellada. Expediente ${str(body.productionId, 'creado')}.`,
        });
        setLockDate('');
        setLockClient('');
        refresh();
        return;
      }
      if (response.status === 409) {
        setLockState({
          busy: false,
          ok: false,
          message: str(body?.message, 'Esa fecha ya está ocupada.'),
        });
        return;
      }
      setLockState({
        busy: false,
        ok: false,
        message: str(body?.message ?? body?.error, 'No se pudo sellar la fecha.'),
      });
    } catch {
      setLockState({ busy: false, ok: false, message: 'Sin conexión con la agenda.' });
    }
  }, [canOperate, lockClient, lockDate, refresh]);

  const rows = agenda.data ?? [];
  const locked = rows.filter((row) => row.status === 'LOCKED_ACID').length;
  const pending = rows.filter((row) => row.status === 'PENDING_ASSIGNMENT').length;
  const canSubmit = lockDate !== '' && lockClient.trim().length > 0 && !lockState.busy;
  const live = agenda.status === 'LIVE';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PanelStatus probe={agenda} what="la agenda" />
        <button
          type="button"
          onClick={refresh}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[11px] font-semibold text-zinc-300 hover:bg-white/10"
        >
          <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Actualizar
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Metric label="Eventos" value={live ? String(rows.length) : '—'} />
        <Metric label="Fechas selladas" value={live ? String(locked) : '—'} tone="emerald" />
        <Metric label="Sin asignar" value={live ? String(pending) : '—'} tone="gold" />
      </div>

      <div className="flex flex-col gap-1.5">
        {rows.length === 0
          ? live
            ? <PanelStatus probe={{ status: 'EMPTY', data: null, message: null }} what="la agenda" />
            : null
          : rows.slice(0, 10).map((row) => {
              const selected = context?.id === row.id;
              const label = STATUS_LABEL[row.status];
              return (
                <RowShell
                  key={row.id}
                  selected={selected}
                  onClick={() =>
                    onSelectContext(
                      selected
                        ? null
                        : { id: row.id, label: `${row.title} · ${row.client}`, kind: 'EVENTO' },
                    )
                  }
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <CalendarClock className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">{row.title}</p>
                      <p className="truncate text-[10px] text-zinc-500">
                        {humanDate(row.dateIso)} · {row.location} · {row.artist}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold tabular-nums text-white">
                      {eurFromEuros(row.totalEur)}
                    </p>
                    <span className={`rounded border px-1.5 py-0.5 text-[9px] ${label.tone}`}>
                      {label.text}
                    </span>
                  </div>
                </RowShell>
              );
            })}
      </div>

      {canOperate ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.02] p-2.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Sellar una fecha</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-[10px] text-zinc-500">
              Día
              <input
                type="date"
                value={lockDate}
                onChange={(event) => setLockDate(event.target.value)}
                className="min-h-[44px] rounded-lg border border-white/10 bg-[#050508] px-2 text-xs text-zinc-100 focus:border-[#ecb613]/60 focus:outline-none"
              />
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-[10px] text-zinc-500">
              Cliente
              <input
                type="text"
                value={lockClient}
                onChange={(event) => setLockClient(event.target.value)}
                placeholder="Nombre del cliente"
                className="min-h-[44px] rounded-lg border border-white/10 bg-[#050508] px-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#ecb613]/60 focus:outline-none"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={submitLock}
            disabled={!canSubmit}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-xs font-bold ${
              canSubmit
                ? 'bg-[#ecb613] text-black hover:bg-[#d8a40f]'
                : 'cursor-not-allowed bg-white/[0.06] text-zinc-500'
            }`}
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            {lockState.busy ? 'Sellando…' : 'Sellar fecha'}
          </button>
          {lockState.message ? (
            <p
              className={`text-[11px] ${lockState.ok ? 'text-emerald-400' : 'text-[#FF2B44]'}`}
              role="status"
            >
              {lockState.message}
            </p>
          ) : null}
          {context ? <p className="text-[10px] text-zinc-500">Contexto activo: {context.label}</p> : null}
        </div>
      ) : (
        <GuardNotice text="El sellado de fechas mueve calendario y dinero: solo el perfil de Dirección puede ejecutarlo." />
      )}
    </div>
  );
}
