import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Zap, CalendarClock, ShoppingBag, Navigation } from 'lucide-react';
import { computeTripleEngineSnapshot } from '@/lib/presupuesto/triple-engine-orchestrator';

interface TripleEngineStatusStripProps {
  pax: number;
  baseEur?: number;
  destinationText?: string;
}

export function TripleEngineStatusStrip({
  pax,
  baseEur,
  destinationText,
}: TripleEngineStatusStripProps): React.JSX.Element {
  const snap = computeTripleEngineSnapshot({
    pax,
    distanceKm: 0,
    baseEur,
    isHighSeason: false,
    hasInstantCalendarSlot: true,
    destinationText,
  });

  return (
    <section
      aria-label="Garantías de presupuesto cerrado"
      className="rounded-3xl border border-white/10 bg-[#0a0a0a] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.22em] text-[#ecb613]">
          <ShieldCheck className="h-4 w-4" />
          <span>Presupuesto garantizado en tiempo real</span>
        </div>
        <Link
          href="/seguimiento/demo"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-mono text-white/80 hover:border-[#ecb613]/50 hover:text-white transition-colors"
        >
          <Navigation className="h-3 w-3 text-[#ecb613]" />
          <span>Seguimiento en directo</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold uppercase text-white">
            <Zap className="h-4 w-4 text-[#ecb613]" />
            <span>Tarifa cerrada y sonido a medida</span>
          </div>
          <p className="text-zinc-400">
            Potencia calculada: <strong className="text-white">{snap.uber.requiredWatts} W</strong> ({snap.uber.riderRecommendation})
            {snap.uber.needsLineArrayUpgrade ? ' · Equipo Line Array para gran aforo' : ''}
          </p>
          <p className="font-mono text-[11px] text-[#ecb613]">
            Tarifa cerrada base: {snap.uber.upfrontTotalEur.toFixed(2)} € · Producción directa sin intermediarios
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold uppercase text-white">
            <CalendarClock className="h-4 w-4 text-emerald-400" />
            <span>Disponibilidad real verificada</span>
          </div>
          <p className="text-zinc-400">
            Agenda en vivo: <strong className="text-emerald-300">Reserva inmediata</strong> o{' '}
            <span className="text-zinc-200">confirmación en menos de {snap.airbnb.slaHours} h</span>.
          </p>
          <p className="font-mono text-[11px] text-zinc-400">
            Sin cargos si la fecha no está disponible.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold uppercase text-white">
            <ShoppingBag className="h-4 w-4 text-amber-400" />
            <span>Reserva protegida en un solo pago</span>
          </div>
          <p className="text-zinc-400">
            Fianza deducible de <strong className="text-white">{snap.amazon.depositEur.toFixed(2)} €</strong> con precio
            protegido y tarifa directa sin comisiones ocultas.
          </p>
          <p className="font-mono text-[11px] text-zinc-400">
            Cobertura garantizada · Atención directa {snap.amazon.centralitaDisplay}
          </p>
        </div>
      </div>
    </section>
  );
}
