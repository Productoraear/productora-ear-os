'use client';

import { useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CloudUpload,
  Link2,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';

import type { ConnectionStatus, SyncMode } from '@/lib/career/platform-registry';
import type { PlatformCardModel, ConnectionActionResult, ManualMetricResult } from './page';

/** Props de la tarjeta: modelo SSOT + acciones reales (Server Actions). */
export interface ConnectionCardProps {
  readonly model: PlatformCardModel;
  readonly artistId: string;
  readonly onDisconnect: (platformId: string) => Promise<ConnectionActionResult>;
  readonly onSyncNow: (platformId: string) => Promise<ConnectionActionResult>;
  readonly onSubmitManual: (
    platformId: string,
    metric: string,
    value: number,
    capturedAt: string,
  ) => Promise<ManualMetricResult>;
}

interface Feedback {
  readonly tone: 'ok' | 'error';
  readonly text: string;
}

const STATUS_LABELS: Readonly<Record<ConnectionStatus, string>> = {
  not_connected: 'Sin conectar',
  pending_oauth: 'Autorización pendiente',
  live: 'Conectada',
  error: 'Error',
};

const SYNC_MODE_LABELS: Readonly<Record<SyncMode, string>> = {
  oauth_api: 'OAuth API',
  csv_import: 'Importación CSV',
  manual: 'Entrada manual',
  webhook: 'Webhook firmado',
};

function formatLastSync(iso: string | null): string {
  if (iso === null) return 'Nunca sincronizada';
  const date = new Date(iso);
  return `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1)
    .toString()
    .padStart(2, '0')}/${date.getFullYear()} ${date.getHours().toString().padStart(2, '0')}:${date
    .getMinutes()
    .toString()
    .padStart(2, '0')}`;
}

/** Píldora de estado con código cerrado de colores. */
function StatusPill({ status }: { status: ConnectionStatus }) {
  const tone =
    status === 'live'
      ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
      : status === 'error'
        ? 'border-red-500/20 bg-red-500/10 text-red-400'
        : 'border-white/10 bg-white/5 text-white/50';
  return (
    <span
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-black uppercase tracking-widest ${tone}`}
    >
      {status === 'error' && <AlertTriangle size={10} aria-hidden="true" />}
      {STATUS_LABELS[status]}
    </span>
  );
}
/**
 * Tarjeta de conexión de una plataforma del SSOT. Componente de cliente ÚNICO
 * para interactividad; toda la lógica de negocio vive en las Server Actions o
 * en los endpoints reales que ya existen en el repo (cada botón = handler real).
 */
export default function ConnectionCard({
  model,
  artistId,
  onDisconnect,
  onSyncNow,
  onSubmitManual,
}: ConnectionCardProps) {
  const { def, connection } = model;
  const status: ConnectionStatus = connection?.status ?? 'not_connected';
  const isLive = status === 'live';

  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const connectHref = `/api/artist/career/connect/${encodeURIComponent(def.id)}?artist=${encodeURIComponent(
    artistId,
  )}`;

  async function runDisconnect(): Promise<void> {
    setBusy(true);
    setFeedback(null);
    const result = await onDisconnect(def.id);
    setBusy(false);
    setFeedback(
      result.ok
        ? { tone: 'ok', text: 'Desconectada. La credencial cifrada se eliminó.' }
        : { tone: 'error', text: result.message ?? result.code },
    );
  }

  async function runSync(): Promise<void> {
    setBusy(true);
    setFeedback(null);
    const result = await onSyncNow(def.id);
    setBusy(false);
    setFeedback(
      result.ok
        ? { tone: 'ok', text: 'Sincronización solicitada.' }
        : { tone: 'error', text: result.message ?? result.code },
    );
  }

  async function runCsv(file: File | undefined): Promise<void> {
    if (file === undefined) return;
    setCsvBusy(true);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('platformId', def.id);
      form.append('artistId', artistId);
      const response = await fetch('/api/career/import', { method: 'POST', body: form });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        summary?: { acceptedPoints?: number; rejectedRows?: number; duplicatesSkipped?: number };
      };
      if (!response.ok || payload.ok !== true) {
        setFeedback({ tone: 'error', text: payload.error ?? 'Importación rechazada.' });
        return;
      }
      setFeedback({
        tone: 'ok',
        text: `CSV aceptado: ${payload.summary?.acceptedPoints ?? 0} puntos, ${
          payload.summary?.rejectedRows ?? 0
        } descartados.`,
      });
    } catch {
      setFeedback({ tone: 'error', text: 'No se pudo contactar con el importador CSV.' });
    } finally {
      setCsvBusy(false);
    }
  }

  async function submitManualForm(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const metric = String(data.get('metric') ?? '');
    const value = Number(data.get('value'));
    const capturedAt = String(data.get('capturedAt') ?? '');
    if (metric === '' || capturedAt === '') return;

    setBusy(true);
    setFeedback(null);
    const result = await onSubmitManual(def.id, metric, value, capturedAt);
    setBusy(false);
    if (result.ok) {
      setFeedback({ tone: 'ok', text: `Punto de dato guardado (${result.count ?? 0} fila).` });
      setManualOpen(false);
      form.reset();
    } else {
      setFeedback({ tone: 'error', text: result.error ?? 'Entrada manual rechazada.' });
    }
  }

  return (
    <article className="flex flex-col rounded-3xl border border-white/5 bg-white/[0.02] p-5">
      {/* Cabecera: estado + nombre de la plataforma. */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-black uppercase tracking-tight">{def.label}</h3>
          <p className="mt-1 text-[10px] text-white/35">
            {SYNC_MODE_LABELS[def.syncMode]} · {def.metrics.join(' · ')}
          </p>
        </div>
        <StatusPill status={status} />
      </div>

      <p className="mt-3 text-[10px] text-white/40">
        Última sincronización: {formatLastSync(connection?.lastSyncAt ?? null)}
      </p>
      {connection?.error !== null && connection?.error !== undefined && (
        <p className="mt-2 break-words text-[10px] leading-relaxed text-red-300/80">
          {connection.error}
        </p>
      )}

      {feedback !== null && (
        <p
          className={`mt-3 rounded-xl border p-3 text-[10px] leading-relaxed ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-300'
              : 'border-red-500/20 bg-red-500/5 text-red-300'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {/* Acciones: cada botón tiene un handler real (done_when de W53_T16). */}
      <div className="mt-auto space-y-2 pt-4">
        {def.syncMode === 'oauth_api' && !isLive && (
          <a
            href={connectHref}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#ecb613]/30 bg-[#ecb613]/10 px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-[#ecb613] transition-colors hover:bg-[#ecb613]/20"
          >
            <Link2 size={13} aria-hidden="true" />
            <span>{status === 'error' ? 'Reconectar (OAuth)' : 'Conectar (OAuth)'}</span>
          </a>
        )}

        {isLive && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void runSync()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-white/70 transition-colors hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Sincronizar ahora</span>
          </button>
        )}

        {def.syncMode === 'csv_import' && (
          <>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(event) => void runCsv(event.target.files?.[0])}
            />
            <button
              type="button"
              disabled={csvBusy}
              onClick={() => fileInput.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-white/70 transition-colors hover:bg-white/10 disabled:opacity-50"
            >
              <CloudUpload size={13} aria-hidden="true" />
              <span>{csvBusy ? 'Importando…' : 'Importar CSV'}</span>
            </button>
          </>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => setManualOpen((open) => !open)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-white/70 transition-colors hover:bg-white/10 disabled:opacity-50"
        >
          <Pencil size={13} aria-hidden="true" />
          <span>Entrada manual</span>
        </button>

        {(isLive || status === 'error' || status === 'pending_oauth') && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void runDisconnect()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-red-300/80 transition-colors hover:bg-red-500/10 disabled:opacity-50"
          >
            <Trash2 size={13} aria-hidden="true" />
            <span>Desconectar</span>
          </button>
        )}
      </div>

      {/* Formulario de entrada manual: misma validación que el webhook (W53_T13). */}
      {manualOpen && (
        <form
          onSubmit={(event) => void submitManualForm(event)}
          className="mt-4 space-y-3 border-t border-white/5 pt-4"
        >
          <label className="block">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">
              Métrica
            </span>
            <select
              name="metric"
              defaultValue={def.metrics[0] ?? 'plays'}
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-xs text-white outline-none focus:border-[#ecb613]"
            >
              {def.metrics.map((metric) => (
                <option key={metric} value={metric}>
                  {metric}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">
              Valor (entero; dinero en céntimos)
            </span>
            <input
              name="value"
              type="number"
              min={0}
              step={1}
              required
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-xs text-white outline-none focus:border-[#ecb613]"
            />
          </label>
          <label className="block">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">
              Fecha (ISO 8601)
            </span>
            <input
              name="capturedAt"
              type="datetime-local"
              required
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-xs text-white outline-none focus:border-[#ecb613]"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#ecb613] px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-black transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            Guardar punto de dato
          </button>
          <p className="text-[9px] leading-relaxed text-white/30">
            Sin OAuth real la procedencia queda declarada como source=manual
            (AF-2): nunca se finge una captura de API.
          </p>
        </form>
      )}
    </article>
  );
}
