"use client";

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Car,
  Clock,
  Compass,
  MapPin,
  Navigation,
  Play,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Key,
  CheckCircle2,
} from 'lucide-react';
import {
  runHighTrafficMariachiSimulation,
  type MariachiBookingSimulated,
  type MariachiSimulationReport,
} from '@/lib/matchmaker/mariachiHighTrafficSimulator';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import type { MariachiQuoteCalculation } from '@/lib/mariachi/mariachiDispatchCore';

const UberFleetVisualizer = dynamic(
  () =>
    import('@/components/neural/UberFleetVisualizer').then(
      (mod) => mod.UberFleetVisualizer,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[620px] sm:h-[700px] rounded-3xl bg-[#050508] border border-white/10 flex flex-col items-center justify-center gap-3 text-xs font-mono text-zinc-400">
        <RefreshCw size={22} className="text-[#ecb613] animate-spin" />
        <span>Cargando cartografía GPS HD y radar Uber de Mariachis...</span>
      </div>
    ),
  },
);

export interface MariachiUberLiveTrackerProps {
  quote: MariachiQuoteCalculation;
  destinationCoords: { lat: number; lng: number };
  arrivalNotes?: string;
  totalWithExtrasEur: number;
}

export default function MariachiUberLiveTracker({
  quote,
  destinationCoords,
  arrivalNotes = '',
  totalWithExtrasEur,
}: MariachiUberLiveTrackerProps) {
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [injectOvertime, setInjectOvertime] = useState<boolean>(false);
  const [progressPct, setProgressPct] = useState<number>(18);

  const etaMinutes = useMemo(() => {
    return Math.max(12, Math.round(quote.distanceKm * 1.25));
  }, [quote.distanceKm]);

  const remainingMinutes = useMemo(() => {
    const remaining = Math.round((etaMinutes * (100 - progressPct)) / 100);
    return Math.max(1, remaining);
  }, [etaMinutes, progressPct]);

  useEffect(() => {
    if (!isRunning) return;
    const interval = window.setInterval(() => {
      setProgressPct((prev) => (prev >= 100 ? 12 : prev + 4));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning]);

  const simulationReport: MariachiSimulationReport = useMemo(() => {
    const baseReport = runHighTrafficMariachiSimulation(injectOvertime);

    const activeUserBooking: MariachiBookingSimulated = {
      id: `LIVE-${quote.format.id.toUpperCase()}`,
      squadId: 'SQUAD-EAR-LIVE',
      squadName: quote.format.name,
      timeSlot: 'Reserva Activa • En Ruta',
      startTime: 'Inmediato',
      durationMinutes: 60,
      municipality: quote.destinationName,
      lat: destinationCoords.lat,
      lng: destinationCoords.lng,
      distanceFromPlazaElipticaKm: Math.max(1, Math.round(quote.distanceKm)),
      pax: quote.format.members * 25,
      acousticWatts: quote.format.members * 300,
      basePrice: quote.basePrice,
      vatAmount: quote.vatAmount,
      logisticsFee: quote.logistics.totalLogisticsFee,
      totalGrossPrice: totalWithExtrasEur,
      status: injectOvertime ? 'UBER_REASSIGNED' : 'IN_PROGRESS',
      logNotes: 'Tracking en vivo sincronizado desde el cotizador de /mariachis.',
      venueName: `Tu Evento: ${quote.destinationName}`,
      exactAddress: quote.destinationName,
      clientAccessNotes:
        arrivalNotes.trim() ||
        'Coordinación de acceso sorpresa vía Centralita (+34 693 693 048).',
      parkingInstructions: 'Zona de descarga próxima al recinto (confirmada tras Reserva Garantizada).',
      clientContactPerson: 'Titular de la Reserva',
      clientContactPhone: '+34 693 693 048',
      mariachiLeadName: 'Edwin Agudelo · Dirección Artística',
      mariachiPhone: '+34 693 693 048',
      mariachiVehiclePlate: 'EAR-OS-VIP (Furgoneta Acústica Bose F1)',
      depositConfirmed: true,
      stripePaymentId: quote.priceLockHash.slice(0, 12),
    };

    return {
      ...baseReport,
      originBaseName: quote.hub.name,
      originBaseCoords: { lat: quote.hub.lat, lng: quote.hub.lng },
      bookings: [activeUserBooking, ...baseReport.bookings.slice(0, 11)],
    };
  }, [
    injectOvertime,
    quote,
    destinationCoords.lat,
    destinationCoords.lng,
    arrivalNotes,
    totalWithExtrasEur,
  ]);

  const stageIndex = progressPct < 35 ? 1 : progressPct < 85 ? 2 : 3;

  return (
    <div id="ver-por-donde-va" className="space-y-6">
      {/* CABECERA UBER TRACKING SINCRONIZADA CON EL PACK ELEGIDO */}
      <div className="rounded-[2rem] border border-[#00E5FF]/30 bg-[#050508] p-6 md:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#00E5FF]/10 border border-[#00E5FF]/30 text-[#00E5FF] text-[10px] font-mono uppercase tracking-[0.25em]">
              <Compass size={13} className={isRunning ? 'animate-spin' : ''} />
              RADAR UBER EN VIVO // VER POR DÓNDE VA TU MARIACHI
            </div>
            <h3 className="text-xl sm:text-2xl font-black font-syne uppercase text-white tracking-tight">
              Seguimiento GPS en Tiempo Real: {quote.format.name}
            </h3>
            <p className="text-xs text-white/60 font-sans">
              Salida desde <strong className="text-[#00E5FF]">{quote.hub.name}</strong> hasta{' '}
              <strong className="text-white">{quote.destinationName}</strong> ({quote.distanceKm} km).
              Tras bloquear con <strong className="text-[#00E5FF]">{DEPOSITO_STRIPE_EUR} €</strong> recibes el enlace de radar activo y contacto directo del jefe de cuadrilla.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsRunning((prev) => !prev)}
              className="px-5 py-3 min-h-[44px] rounded-2xl bg-[#ecb613] hover:bg-amber-300 text-black font-syne font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all shadow-lg shadow-[#ecb613]/20 cursor-pointer"
            >
              {isRunning ? <RefreshCw size={15} className="animate-spin" /> : <Play size={15} />}
              <span>{isRunning ? 'Pausar Simulación GPS' : 'Ver por dónde va en vivo'}</span>
            </button>

            <button
              type="button"
              onClick={() => setInjectOvertime((prev) => !prev)}
              className={`px-4 py-3 min-h-[44px] rounded-2xl font-mono text-[11px] font-bold uppercase tracking-wider border flex items-center gap-1.5 transition-all cursor-pointer ${
                injectOvertime
                  ? 'bg-rose-500 text-white border-rose-400'
                  : 'bg-white/5 border-white/15 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <AlertTriangle size={14} />
              <span>{injectOvertime ? 'Relevo Uber Activo' : 'Probar Relevo Uber'}</span>
            </button>
          </div>
        </div>

        {/* TELEMETRÍA EN DIRECTO (4 TARJETAS + BARRA DE PROGRESO) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-4 rounded-2xl bg-black/50 border border-white/10 space-y-1">
            <span className="text-[10px] text-zinc-400 uppercase flex items-center gap-1">
              <Navigation size={11} className="text-[#00E5FF]" /> Base de Salida
            </span>
            <strong className="text-white block truncate">{quote.hub.city}</strong>
            <span className="text-[10px] text-[#00E5FF]">{quote.distanceKm} km ruta directa</span>
          </div>

          <div className="p-4 rounded-2xl bg-black/50 border border-white/10 space-y-1">
            <span className="text-[10px] text-zinc-400 uppercase flex items-center gap-1">
              <Clock size={11} className="text-[#ecb613]" /> ETA Estimado
            </span>
            <strong className="text-[#ecb613] text-base block">{remainingMinutes} min</strong>
            <span className="text-[10px] text-zinc-400">
              {isRunning ? 'Vehículo avanzando en GPS' : `Total trayecto: ${etaMinutes} min`}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-black/50 border border-white/10 space-y-1">
            <span className="text-[10px] text-zinc-400 uppercase flex items-center gap-1">
              <Car size={11} className="text-emerald-400" /> Unidad Asignada
            </span>
            <strong className="text-white block truncate">
              {quote.format.members} {quote.format.members === 1 ? 'Músico' : 'Músicos'} Gala
            </strong>
            <span className="text-[10px] text-emerald-400">Furgoneta Bose F1 · SLA 100%</span>
          </div>

          <div className="p-4 rounded-2xl bg-black/50 border border-white/10 space-y-1">
            <span className="text-[10px] text-zinc-400 uppercase flex items-center gap-1">
              <Key size={11} className="text-amber-300" /> Señas de Acceso
            </span>
            <strong className="text-white block truncate">
              {arrivalNotes.trim() ? arrivalNotes.trim() : 'Entrada sorpresa estándar'}
            </strong>
            <span className="text-[10px] text-zinc-400">Sincronizado con el conductor</span>
          </div>
        </div>

        {/* BARRA DE PROGRESO UBER: VER POR DÓNDE VA */}
        <div className="space-y-3 p-4 rounded-2xl bg-black/60 border border-white/10">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-white/80 flex items-center gap-2">
              <MapPin size={14} className="text-[#ecb613]" />
              {quote.hub.city} &rarr; {quote.destinationName}
            </span>
            <span className="text-[#ecb613] font-bold">{progressPct}% del recorrido</span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] via-[#ecb613] to-emerald-400 transition-all duration-700"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-[10px] font-mono">
            <div className={`flex items-center gap-1.5 ${stageIndex >= 1 ? 'text-emerald-400' : 'text-zinc-500'}`}>
              <CheckCircle2 size={12} />
              <span>1. Reserva Garantizada 100 €</span>
            </div>
            <div className={`flex items-center justify-center gap-1.5 ${stageIndex >= 2 ? 'text-[#ecb613]' : 'text-zinc-500'}`}>
              <Car size={12} />
              <span>2. Mariachi en Ruta</span>
            </div>
            <div className={`flex items-center justify-end gap-1.5 ${stageIndex >= 3 ? 'text-[#00E5FF]' : 'text-zinc-500'}`}>
              <ShieldCheck size={12} />
              <span>3. Llegada &amp; Show</span>
            </div>
          </div>
        </div>
      </div>

      {/* MAPA TÁCTICO REUTILIZADO DE /simulacion-mariachis (SSR-SAFE, ZERO CLS) */}
      <UberFleetVisualizer
        report={simulationReport}
        isRunning={isRunning}
        onTogglePlay={() => setIsRunning((prev) => !prev)}
        onToggleOvertime={() => setInjectOvertime((prev) => !prev)}
        injectOvertime={injectOvertime}
      />
    </div>
  );
}
