import type { AdminMetric } from '@/lib/admin/metrics-provenance';

/**
 * Tarjeta única de indicador del cockpit (90 % Spector Luminoso):
 * - Fondo `#FFFFFF`, borde `border-black/10`, geometría afilada `rounded-none`.
 * - Badge `rounded-[2px]` en Fragment Mono, cifras tabulares en `#050609`.
 */

const SOURCE_LABEL: Record<AdminMetric['source'], string> = {
  live: 'EN VIVO',
  static: 'OFICIAL',
  empty: 'SIN DATOS',
};

export default function AdminKpiCard({ metric }: { metric: AdminMetric }) {
  const probed = metric.probed;
  const isSimulado = metric.mode === 'SIMULADO';

  return (
    <div className="flex flex-col gap-2 rounded-none border border-black/10 bg-[#FFFFFF] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[10px] uppercase tracking-[0.1em] text-[#52565E]">
          {metric.label}
        </span>
        <span
          className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] ${
            probed
              ? 'border-[#E5412D]/30 bg-[#FFEEC8]/35 text-[#050609]'
              : 'border-black/10 bg-[#F9F9F9] text-[#52565E]'
          }`}
        >
          {SOURCE_LABEL[metric.source]}
        </span>
      </div>

      <div className="font-mono text-2xl font-normal tabular-nums text-[#050609]">
        {metric.formattedValue ?? String(metric.value)}
      </div>

      <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#52565E]">
        <span className="truncate" title={metric.ref}>
          {metric.ref}
        </span>
        {isSimulado ? <span className="shrink-0 text-[#E5412D]">SIMULADO</span> : null}
      </div>
    </div>
  );
}
