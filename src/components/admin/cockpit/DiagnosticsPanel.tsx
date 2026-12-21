'use client';

/**
 * PANEL · DIAGNÓSTICO TÉCNICO (5 Sondas Accionables · Modo Dirección)
 * ───────────────────────────────────────────────────────────────────────────
 * Muestra únicamente datos reales devueltos por /api/admin/diagnostics bajo
 * requireAdmin. Sin métricas inventadas ni jerga innecesaria.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw, Terminal } from 'lucide-react';

interface DiagnosticProbe {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly status: 'ok' | 'warn' | 'error' | 'pending';
  readonly value: string;
  readonly detail: string;
}

interface DiagnosticsPayload {
  readonly ok: boolean;
  readonly checkedAt: string;
  readonly durationMs: number;
  readonly probes: readonly DiagnosticProbe[];
}

const TECHNICAL_LINKS: readonly { href: string; label: string }[] = [
  { href: '/admin/telemetria', label: 'Telemetría' },
  { href: '/admin/sentinel', label: 'Centinela' },
  { href: '/admin/scheduler', label: 'Programador' },
  { href: '/admin/control', label: 'Control del sistema' },
];

function statusStyle(status: DiagnosticProbe['status']): string {
  switch (status) {
    case 'ok':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
    case 'warn':
      return 'border-[#FFEEC8]/30 bg-[#FFEEC8]/10 text-[#FFEEC8]';
    case 'error':
      return 'border-[#E5412D]/40 bg-[#E5412D]/15 text-[#E5412D]';
    default:
      return 'border-[#2B2A26] bg-[#1A1A17] text-[#BDBAB3]';
  }
}

function statusLabel(status: DiagnosticProbe['status']): string {
  switch (status) {
    case 'ok':
      return 'OK';
    case 'warn':
      return 'Revisar';
    case 'error':
      return 'Fallo';
    default:
      return 'Pendiente';
  }
}

export default function DiagnosticsPanel({ enabled }: { enabled: boolean }) {
  const [data, setData] = useState<DiagnosticsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runDiagnostics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/diagnostics', {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        setError(`Sin lectura del diagnóstico (HTTP ${res.status})`);
        return;
      }
      const json = (await res.json()) as DiagnosticsPayload;
      if (json && json.ok && Array.isArray(json.probes)) {
        setData(json);
      } else {
        setError('Respuesta de diagnóstico no válida');
      }
    } catch {
      setError('Sin lectura del sistema');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled && !data && !loading) {
      void runDiagnostics();
    }
  }, [enabled, data, loading, runDiagnostics]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#BDBAB3]">
          5 Sondas Accionables
        </p>
        <button
          type="button"
          onClick={() => void runDiagnostics()}
          disabled={loading}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 text-[11px] font-semibold text-[#FFEEC8] transition hover:border-[#FFEEC8]/40 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Ejecutar diagnóstico
        </button>
      </div>

      {error ? (
        <div className="rounded-lg border border-[#E5412D]/40 bg-[#E5412D]/10 px-3 py-2 text-[11px] text-[#FFFBF2]">
          {error}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        {(data?.probes ?? []).map((probe) => (
          <div
            key={probe.id}
            className="rounded-xl border border-[#2B2A26] bg-[#11110F] px-3 py-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#FFFBF2]">{probe.title}</p>
                <p className="mt-0.5 text-[11px] text-[#BDBAB3]">{probe.description}</p>
              </div>
              <span
                className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusStyle(probe.status)}`}
              >
                {statusLabel(probe.status)}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#FFEEC8]">{probe.value}</span>
              <span className="text-[#BDBAB3]">{probe.detail}</span>
            </div>
          </div>
        ))}
      </div>

      {data ? (
        <p className="text-[10px] text-[#BDBAB3]">
          Última lectura: {data.checkedAt.slice(0, 19).replace('T', ' ')} UTC ({data.durationMs} ms)
        </p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        {TECHNICAL_LINKS.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[#2B2A26] bg-[#1A1A17] px-3 text-[11px] font-semibold text-[#FFFBF2] hover:border-[#FFEEC8]/30"
          >
            {link.href.includes('telemetria') ? (
              <Activity className="h-3.5 w-3.5 text-[#BDBAB3]" aria-hidden="true" />
            ) : (
              <Terminal className="h-3.5 w-3.5 text-[#BDBAB3]" aria-hidden="true" />
            )}
            {link.label}
          </a>
        ))}
      </div>
    </div>
  );
}
