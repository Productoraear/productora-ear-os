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
      aria-label="Motor Algorítmico Triple Determinista"
      className="rounded-3xl border border-white/10 bg-[#0a0a0a] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.22em] text-[#ecb613]">
          <ShieldCheck className="h-4 w-4" />
          <span>Motor Triple Determinista · 0 Tokens IA en Cálculo</span>
        </div>
        <Link
          href="/seguimiento/demo"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-mono text-white/80 hover:border-[#ecb613]/50 hover:text-white transition-colors"
        >
          <Navigation className="h-3 w-3 text-[#ecb613]" />
          <span>Live Tracker Despacho</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold uppercase text-white">
            <Zap className="h-4 w-4 text-[#ecb613]" />
            <span>Capa Uber · Upfront + Húngaro</span>
          </div>
          <p className="text-zinc-400">
            Rider auditado: <strong className="text-white">{snap.uber.requiredWatts} W</strong> ({snap.uber.riderRecommendation})
            {snap.uber.needsLineArrayUpgrade ? ' · Upgrade Line Array >3.000 W' : ''}
          </p>
          <p className="font-mono text-[11px] text-[#ecb613]">
            Tarifa cerrada base: {snap.uber.upfrontTotalEur.toFixed(2)} € · Óptimo: {snap.uber.hungarianOptimalCandidateId}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold uppercase text-white">
            <CalendarClock className="h-4 w-4 text-emerald-400" />
            <span>Capa Airbnb · Insta-Book / 24h</span>
          </div>
          <p className="text-zinc-400">
            Disponibilidad atómica real: <strong className="text-emerald-300">Reserva Instantánea</strong> o retención{' '}
            <code className="text-zinc-200">PENDING_ACK</code> ({snap.airbnb.slaHours}h SLA).
          </p>
          <p className="font-mono text-[11px] text-zinc-400">
            Liberación automática ante rechazo o expiración.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
          <div className="flex items-center gap-2 font-bold uppercase text-white">
            <ShoppingBag className="h-4 w-4 text-amber-400" />
            <span>Capa Amazon · Carrito + Price-Lock</span>
          </div>
          <p className="text-zinc-400">
            Depósito único <strong className="text-white">{snap.amazon.depositEur.toFixed(2)} €</strong> SHA-256 · Split{' '}
            80/10/10 exacto en céntimos.
          </p>
          <p className="font-mono text-[11px] text-zinc-400">
            BuyBox Failover ({snap.amazon.maxFailoverHops} saltos) · Centralita {snap.amazon.centralitaDisplay}
          </p>
        </div>
      </div>
    </section>
  );
}
