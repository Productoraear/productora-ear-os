'use client';

/**
 * 🔧 PANEL · DIAGNÓSTICO TÉCNICO (Modo Dirección · cajón secundario)
 * ───────────────────────────────────────────────────────────────────────────
 * Apartado a propósito del día a día: aquí viven los accesos técnicos y la
 * sonda de salud real (`/api/admin/sysinfo`). Solo se pinta lo que el endpoint
 * declara; si no responde se dice «Sin lectura del sistema».
 */

import React from 'react';
import { Activity, Terminal } from 'lucide-react';
import { useLiveJson, asRecord, num, str } from './useLiveJson';
import { PanelStatus } from './PanelPrimitives';

interface SysInfo {
  readonly probed: boolean;
  readonly platform: string;
  readonly release: string;
  readonly freeMemGb: number;
  readonly uptimeHours: number;
}

function extractSysInfo(body: unknown): SysInfo | null {
  const root = asRecord(body);
  const data = asRecord(root?.data) ?? root;
  if (!data) return null;
  return {
    probed: data.probed === true,
    platform: str(data.platform, 'Sin declarar'),
    release: str(data.release, 'Sin declarar'),
    freeMemGb: num(data.freeMemGb ?? data.freeMemoryGb ?? data.freeMem),
    uptimeHours: num(data.uptimeHours ?? data.uptime),
  };
}

const TECHNICAL_LINKS: readonly { href: string; label: string }[] = [
  { href: '/admin/telemetria', label: 'Telemetría' },
  { href: '/admin/sentinel', label: 'Centinela' },
  { href: '/admin/scheduler', label: 'Programador' },
  { href: '/admin/control', label: 'Control del sistema' },
];

export default function DiagnosticsPanel({ enabled }: { enabled: boolean }) {
  const sysinfo = useLiveJson<SysInfo>('/api/admin/sysinfo', extractSysInfo, enabled);

  return (
    <div className="flex flex-col gap-3">
      <PanelStatus probe={sysinfo} what="el estado del sistema" />

      {sysinfo.status === 'LIVE' && sysinfo.data ? (
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-2.5 py-2">
            <p className="text-[10px] uppercase tracking-wide text-zinc-500">Sistema</p>
            <p className="text-xs font-semibold text-white">
              {sysinfo.data.platform} {sysinfo.data.release}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-2.5 py-2">
            <p className="text-[10px] uppercase tracking-wide text-zinc-500">Activo desde</p>
            <p className="text-xs font-semibold text-white">
              {sysinfo.data.uptimeHours > 0 ? `${sysinfo.data.uptimeHours.toFixed(1)} h` : 'Sin declarar'}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        {TECHNICAL_LINKS.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-zinc-300 hover:border-white/25 hover:bg-white/[0.07]"
          >
            {link.href.includes('telemetria') ? (
              <Activity className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            ) : (
              <Terminal className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            )}
            {link.label}
          </a>
        ))}
      </div>

      <p className="text-[10px] leading-relaxed text-zinc-600">
        Este cajón se mantiene fuera de la mesa diaria: la jerga técnica no debe tapar el trabajo
        que da dinero.
      </p>
    </div>
  );
}
