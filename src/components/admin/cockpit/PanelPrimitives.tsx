'use client';

/**
 * Piezas compartidas por los paneles de la Mesa de Mando: estado de la sonda,
 * cifra grande, fila de lista y aviso. Todo en lenguaje de negocio.
 */

import React from 'react';
import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import type { LiveProbe } from './cockpit-preferences';

export function PanelStatus({ probe, what }: { probe: LiveProbe<unknown>; what: string }) {
  if (probe.status === 'LOADING' || probe.status === 'IDLE') {
    return (
      <p className="flex items-center gap-2 text-[11px] text-zinc-500" role="status">
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        Leyendo {what}…
      </p>
    );
  }

  if (probe.status === 'ERROR') {
    return (
      <p
        className="flex items-start gap-2 rounded-lg border border-[#FF2B44]/40 bg-[#FF2B44]/10 px-2.5 py-2 text-[11px] text-[#FF2B44]"
        role="alert"
      >
        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
        {probe.message ?? 'Sin conexión con el sistema.'}
      </p>
    );
  }

  if (probe.status === 'EMPTY') {
    return (
      <p className="flex items-center gap-2 text-[11px] text-zinc-500" role="status">
        <Inbox className="h-3 w-3 shrink-0" aria-hidden="true" />
        Sin datos aún en {what}. Aquí aparecerá lo primero que entre.
      </p>
    );
  }

  return (
    <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-400">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
      Datos en vivo
    </p>
  );
}

export function Metric({
  label,
  value,
  tone = 'neutral',
  hint,
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'gold' | 'emerald' | 'cyan';
  hint?: string;
}) {
  const toneClass =
    tone === 'gold'
      ? 'text-[#ecb613]'
      : tone === 'emerald'
        ? 'text-emerald-400'
        : tone === 'cyan'
          ? 'text-cyan-300'
          : 'text-white';

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-0.5 text-lg font-bold tabular-nums ${toneClass}`}>{value}</p>
      {hint ? <p className="mt-0.5 text-[10px] text-zinc-500">{hint}</p> : null}
    </div>
  );
}

export function RowShell({
  children,
  selected,
  onClick,
}: {
  children: React.ReactNode;
  selected?: boolean;
  onClick?: () => void;
}) {
  const className = `flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
    selected
      ? 'border-[#ecb613]/60 bg-[#ecb613]/10'
      : 'border-white/10 bg-white/[0.02] hover:border-white/25'
  }`;

  if (!onClick) return <div className={className}>{children}</div>;

  return (
    <button type="button" onClick={onClick} aria-pressed={Boolean(selected)} className={className}>
      {children}
    </button>
  );
}

export function GuardNotice({ text }: { text: string }) {
  return (
    <p className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] text-zinc-400">
      {text}
    </p>
  );
}
