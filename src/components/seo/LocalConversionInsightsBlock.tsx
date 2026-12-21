import React from 'react';
import Link from 'next/link';
import { CalendarClock, Clock, ShieldCheck, Star, TrendingUp } from 'lucide-react';
import type { LocalConversionStats } from '@/lib/seo/local-conversion-stats';

interface LocalConversionInsightsBlockProps {
  readonly stats: LocalConversionStats;
}

const EUR_FMT = new Intl.NumberFormat('es-ES', {
  maximumFractionDigits: 0,
});

export default function LocalConversionInsightsBlock({
  stats,
}: LocalConversionInsightsBlockProps): React.JSX.Element {
  return (
    <section
      aria-label={`Referencia real de mercado en ${stats.provinceName}`}
      className="mx-auto max-w-7xl px-4 py-8 sm:px-8"
    >
      <div className="rounded-[2px] border border-white/10 bg-[#0d0d0b] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              Datos Verificados de Contratación · {stats.provinceName}
            </p>
            <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-[#FFFBF2]">
              Referencia de tarifas y plazos en {stats.provinceName}
            </h2>
          </div>

          {stats.canEmitAggregateRating && stats.averageRating !== null && (
            <div className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-3.5 py-2 font-mono text-xs text-[#FFEEC8] tabular-nums">
              <Star className="h-3.5 w-3.5 text-[#FFEEC8]" aria-hidden="true" />
              <span>
                {stats.averageRating.toFixed(1)} / 5 ({stats.reviewCount} valoraciones verificadas)
              </span>
            </div>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-[2px] border border-white/10 bg-[#121210] p-4 space-y-1.5">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#BDBAB3]">
              <TrendingUp className="h-3.5 w-3.5 text-[#FFEEC8]" aria-hidden="true" />
              <span>Rango Orientativo Local</span>
            </div>
            {stats.avgPriceEur !== null && stats.minPriceEur !== null && stats.maxPriceEur !== null ? (
              <>
                <p className="font-mono text-2xl font-bold text-[#FFFBF2] tabular-nums">
                  {EUR_FMT.format(stats.avgPriceEur)} € media
                </p>
                <p className="text-xs text-[#BDBAB3] tabular-nums">
                  Entre {EUR_FMT.format(stats.minPriceEur)} € y {EUR_FMT.format(stats.maxPriceEur)} € según {stats.providerCount} fichas activas de {stats.categoryLabel.toLowerCase()}.
                </p>
              </>
            ) : (
              <>
                <p className="font-mono text-lg font-bold text-[#FFFBF2]">
                  {stats.providerCount} opciones catalogadas
                </p>
                <p className="text-xs text-[#BDBAB3]">
                  Calculamos tu desglose exacto sin estimaciones genéricas al seleccionar fecha e invitados.
                </p>
              </>
            )}
          </div>

          <div className="rounded-[2px] border border-white/10 bg-[#121210] p-4 space-y-1.5">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#BDBAB3]">
              <CalendarClock className="h-3.5 w-3.5 text-[#FFEEC8]" aria-hidden="true" />
              <span>Estacionalidad y Antelación</span>
            </div>
            <p className="font-mono text-2xl font-bold text-[#FFFBF2] tabular-nums">
              ~{stats.avgLeadTimeDays} días
            </p>
            <p className="text-xs text-[#BDBAB3] leading-relaxed">{stats.seasonalityInsight}</p>
          </div>

          <div className="rounded-[2px] border border-[#FFEEC8]/25 bg-[#14130e] p-4 space-y-2">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
              <Clock className="h-3.5 w-3.5 text-[#FFEEC8]" aria-hidden="true" />
              <span>Protocolo Urgencia &lt; 7 días</span>
            </div>
            <p className="text-xs text-[#E4DFD3] leading-relaxed">
              {stats.urgencyUnder7DaysRule}
            </p>
            <Link
              href={`/presupuesto?provincia=${encodeURIComponent(stats.provinceName)}`}
              className="inline-block font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8] hover:text-[#FFEEC8]"
            >
              Comprobar fecha en {stats.provinceName} &rarr;
            </Link>
          </div>
        </div>

        {stats.closedExamples.length > 0 && (
          <div className="border-t border-white/10 pt-4 space-y-2">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#BDBAB3]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Presupuestos Reales Anonimizados
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {stats.closedExamples.map((ex) => (
                <div
                  key={ex.label}
                  className="rounded-[2px] border border-white/10 bg-[#121210] px-4 py-3 text-xs"
                >
                  <p className="text-[#BDBAB3]">{ex.label}</p>
                  <p className="mt-1 font-mono font-bold text-[#FFFBF2] tabular-nums">
                    Precio final: {EUR_FMT.format(ex.priceEur)} € ({ex.itemsCount} partidas)
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
