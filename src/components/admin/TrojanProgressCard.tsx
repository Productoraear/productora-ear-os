'use client';

import React from 'react';
import { Activity, CheckCircle2, Clock, GitCommitHorizontal, Layers } from 'lucide-react';
import { useAdminDocument } from '@/app/(admin)/admin/control/useAdminResource';

interface WaveItem {
  id: number;
  title: string;
  status: 'DONE' | 'IN_PROGRESS' | 'QUEUED';
  progressPct: number;
}

interface TrojanProgressPayload {
  ok: boolean;
  commitSha: string;
  buildSha: string;
  enterpriseFields: { active: number; target: number };
  clientFields: { active: number; target: number };
  overallProgressPct: number;
  waves: WaveItem[];
  dbMetrics: {
    providerMarketplaceMetaCount: number;
    providerProfileFieldCount: number;
    clientContactUnlockCount: number;
    clientCreditBalanceTotalCents: number;
    proposalsCount: number;
  };
  measuredAt: string;
}

export function TrojanProgressCard(): React.JSX.Element {
  const { data, status } = useAdminDocument<TrojanProgressPayload>('/api/admin/trojan-progress');

  if (status === 'loading' || status === 'idle') {
    return (
      <section className="mb-6 rounded-3xl border border-white/10 bg-[#09090d]/80 p-5 backdrop-blur-md">
        <p className="font-mono text-xs text-white/50">Cargando contador digital de despliegue...</p>
      </section>
    );
  }

  if (status === 'error' || !data) {
    return (
      <section className="mb-6 rounded-3xl border border-[#E5412D]/30 bg-[#09090d]/80 p-5 backdrop-blur-md">
        <p className="font-mono text-xs text-[#E5412D]">
          No se pudo consultar el contador digital de la cola en tiempo real.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Contador digital Caballo de Troya Total"
      className="mb-6 rounded-3xl border border-[#FFEEC8]/30 bg-[#09090d]/90 p-5 backdrop-blur-md space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#FFEEC8]" />
          <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-[#FFEEC8]">
            Contador Digital · Cola Caballo de Troya Total
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-white/70">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5">
            <GitCommitHorizontal className="h-3.5 w-3.5 text-[#FFEEC8]" />
            Commit: {data.commitSha}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 tabular-nums">
            <Layers className="h-3.5 w-3.5 text-[#FFEEC8]" />
            Progreso global: {data.overallProgressPct}%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-[#050507] p-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-white/45">
            Campos Activos Empresa
          </p>
          <p className="mt-1 text-xl font-semibold text-[#FFFBF2] tabular-nums">
            {data.enterpriseFields.active} / {data.enterpriseFields.target}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#050507] p-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-white/45">
            Campos Activos Cliente
          </p>
          <p className="mt-1 text-xl font-semibold text-[#FFFBF2] tabular-nums">
            {data.clientFields.active} / {data.clientFields.target}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#050507] p-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-white/45">
            Desbloqueos 10 € / Saldo Clientes
          </p>
          <p className="mt-1 text-xl font-semibold text-[#FFEEC8] tabular-nums">
            {data.dbMetrics.clientContactUnlockCount} · {(data.dbMetrics.clientCreditBalanceTotalCents / 100).toFixed(2)} €
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#050507] p-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-white/45">
            Propuestas / Metadatos BD
          </p>
          <p className="mt-1 text-xl font-semibold text-[#FFFBF2] tabular-nums">
            {data.dbMetrics.proposalsCount} · {data.dbMetrics.providerMarketplaceMetaCount} fichas
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {data.waves.map((wave) => (
          <div
            key={wave.id}
            className={`rounded-2xl border p-3 text-xs ${
              wave.status === 'DONE'
                ? 'border-emerald-500/35 bg-emerald-950/20'
                : wave.status === 'IN_PROGRESS'
                  ? 'border-[#FFEEC8]/45 bg-[#FFEEC8]/10'
                  : 'border-white/10 bg-[#050507]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-white/80">
                Oleada {wave.id}
              </span>
              {wave.status === 'DONE' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-[#FFEEC8]" />
              )}
            </div>
            <p className="mt-1 line-clamp-2 text-[11px] text-white/75">{wave.title}</p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-[#FFEEC8] transition-all"
                style={{ width: `${wave.progressPct}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
