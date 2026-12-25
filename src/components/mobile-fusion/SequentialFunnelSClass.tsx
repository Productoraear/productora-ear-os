'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ChevronLeft, Check, Lock, Loader2, Sparkles,
  MapPin, Users, Calendar, Volume2, Award
} from 'lucide-react';
import Archetype1_TinderDeck from './Archetype1_TinderDeck';
import Archetype2_UberRadar from './Archetype2_UberRadar';
import Archetype3_AirbnbBento from './Archetype3_AirbnbBento';
import Archetype4_BodasTimeline from './Archetype4_BodasTimeline';
import { ARTIST_FORMATS, calculateQuote } from './types';
import { useFunnelTracker } from '@/lib/telemetry/funnelAnalytics';
import { useEarStore } from '@/store/useEarStore';
import Sha256StreamingBar from './Sha256StreamingBar';

type StepId = 1 | 2 | 3 | 4 | 5;

export interface SequentialFunnelSClassProps {
  /** Activa el feedback pentatónico Web Audio tras clics del usuario (por defecto true). */
  audioEnabled?: boolean;
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

const ACT_PENTATONIC_HZ: Record<StepId, number> = {
  1: 330,
  2: 392,
  3: 440,
  4: 523,
  5: 659,
};

const ACT_XP_REWARD: Record<StepId, number> = {
  1: 25,
  2: 25,
  3: 25,
  4: 25,
  5: 100,
};

const ACT_ACHIEVEMENT_LABEL: Record<StepId, string> = {
  1: 'Formato S-Class Elegido',
  2: 'Fecha & Aforo Calibrados',
  3: 'Timeline Nupcial Sellado',
  4: 'Radar Logístico Verificado',
  5: 'Bloqueo Atómico Iniciado',
};

let sharedFunnelAudioCtx: AudioContext | null = null;

function playPentatonicTone(frequencyHz: number): void {
  if (typeof window === 'undefined') return;
  try {
    const win = window as WindowWithWebkitAudio;
    const Ctor = typeof AudioContext !== 'undefined' ? AudioContext : win.webkitAudioContext;
    if (!Ctor) return;
    if (!sharedFunnelAudioCtx || sharedFunnelAudioCtx.state === 'closed') {
      sharedFunnelAudioCtx = new Ctor();
    }
    if (sharedFunnelAudioCtx.state === 'suspended') {
      void sharedFunnelAudioCtx.resume();
    }
    const now = sharedFunnelAudioCtx.currentTime;
    const osc = sharedFunnelAudioCtx.createOscillator();
    const gain = sharedFunnelAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequencyHz, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(sharedFunnelAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  } catch {
    // Fail-safe silencioso en entornos sin Web Audio API
  }
}

/** Estado único y compartido del funnel secuencial. Cada arquetipo aporta su slice. */
interface FunnelState {
  formatId: string;
  guestCount: number;
  eventDate: string;
  distanceKm: number;
  milestoneFormatIds: string[];
  includePhotocall: boolean;
}

const INITIAL_FUNNEL_STATE: FunnelState = {
  formatId: 'solista-gala',
  guestCount: 130,
  eventDate: '2026-09-19',
  distanceKm: 45,
  milestoneFormatIds: [],
  includePhotocall: true,
};

const FUNNEL_STEPS: ReadonlyArray<{ id: StepId; tag: string; label: string }> = [
  { id: 1, tag: 'Tinder', label: 'Formato' },
  { id: 2, tag: 'Airbnb', label: 'Fecha' },
  { id: 3, tag: 'Bodas', label: 'Timeline' },
  { id: 4, tag: 'Uber', label: 'Logística' },
  { id: 5, tag: 'Lock', label: 'Bloqueo' },
];

/** Base artística canónica: hitos nupciales asignados o formato cabecera. Cero precios inventados. */
function computeBasePrice(state: FunnelState): number {
  const milestoneSum = state.milestoneFormatIds.reduce((acc, id) => {
    const fmt = ARTIST_FORMATS.find(f => f.id === id);
    return acc + (fmt ? fmt.basePrice : 0);
  }, 0);
  if (milestoneSum > 0) return milestoneSum;
  const fmt = ARTIST_FORMATS.find(f => f.id === state.formatId) ?? ARTIST_FORMATS[0];
  return fmt.basePrice;
}

export default function SequentialFunnelSClass({
  audioEnabled = true,
}: SequentialFunnelSClassProps = {}) {
  const prefersReducedMotion = useReducedMotion();
  const addXp = useEarStore((s) => s.addXp);
  const [step, setStep] = useState<StepId>(1);
  const [state, setState] = useState<FunnelState>(INITIAL_FUNNEL_STATE);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [isLocking, setIsLocking] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockedOrderId, setLockedOrderId] = useState<string | null>(null);
  const [awardedSteps, setAwardedSteps] = useState<readonly StepId[]>([]);
  const [lastBadgeStep, setLastBadgeStep] = useState<StepId | null>(null);
  const awardedStepsRef = useRef<Set<StepId>>(new Set<StepId>());

  const triggerActFeedback = useCallback(
    (targetStep: StepId, awardStep?: StepId) => {
      if (audioEnabled) {
        playPentatonicTone(ACT_PENTATONIC_HZ[targetStep]);
      }
      if (awardStep !== undefined && !awardedStepsRef.current.has(awardStep)) {
        awardedStepsRef.current.add(awardStep);
        setAwardedSteps((prev) => (prev.includes(awardStep) ? prev : [...prev, awardStep]));
        setLastBadgeStep(awardStep);
        addXp(ACT_XP_REWARD[awardStep]);
      }
    },
    [audioEnabled, addXp]
  );

  const selectedFormat = ARTIST_FORMATS.find(f => f.id === state.formatId) ?? ARTIST_FORMATS[0];
  const basePrice = computeBasePrice(state);

  // Cotización 100% SSOT (logística 0,50 €/km desde km 50, hotel +80 € >200 km,
  // depósito 100 €, split 80/10/10, sonido profesional calibrado). Cero precios hardcodeados.
  const quote = calculateQuote({
    basePrice,
    extraMusicians: 0,
    distanceKm: state.distanceKm,
    pax: state.guestCount,
    hasBoseSound: true,
    hasPhotocall: state.includePhotocall,
  });

  const { track } = useFunnelTracker({ funnelKey: 'bodas-parejas', archetype: 'sequential-fusion' });

  useEffect(() => {
    const currentStep = FUNNEL_STEPS.find((s) => s.id === step);
    track('STEP_REACHED', { step, stepTag: currentStep?.tag });
    if (step === 5) {
      track('QUOTE_VIEWED', { step: 5, stepTag: 'Lock', priceSnapshot: quote.total });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, track]);

  const patch = (partial: Partial<FunnelState>) => setState(prev => ({ ...prev, ...partial }));
  const goNext = () => {
    const next: StepId = step < 5 ? ((step + 1) as StepId) : step;
    triggerActFeedback(next, step);
    if (next !== step) {
      setStep(next);
    }
  };
  const goBack = () => {
    const next: StepId = step > 1 ? ((step - 1) as StepId) : step;
    if (next !== step) {
      triggerActFeedback(next);
      setStep(next);
    }
  };

  async function handleStripeLock() {
    if (isLocking || lockedOrderId) return;
    triggerActFeedback(5, 5);
    setIsLocking(true);
    setLockError(null);

    track('LEAD_SUBMITTED', {
      step: 5,
      stepTag: 'Lock',
      priceSnapshot: quote.total,
      leadName: clientName,
      leadPhone: clientPhone,
    });

    try {
      const res = await fetch('/api/reservar/solista/deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha: state.eventDate,
          formato: selectedFormat.musiciansCount > 1 ? 'mariachi' : 'solista',
          distanciaKm: state.distanceKm,
          totalEstimado: quote.total,
        }),
      });

      const data = (await res.json().catch(() => null)) as
        | { url?: string; orderId?: string; priceLockHash?: string; error?: string; reason?: string }
        | null;

      if (data && typeof data.url === 'string') {
        setLockedOrderId(data.orderId ?? null);
        track('DEPOSIT_INITIATED', {
          step: 5,
          stepTag: 'Lock',
          priceSnapshot: quote.total,
          orderId: data.orderId ?? '',
          metadata: { priceLockHash: data.priceLockHash ?? '' },
        });
        window.location.assign(data.url);
        return;
      }

      const failureReason = data?.reason || data?.error || 'No se pudo crear el depósito de reserva.';
      setLockError(failureReason);
      track('DEPOSIT_ERROR', { step: 5, stepTag: 'Lock', error: failureReason });
    } catch (err) {
      const failureReason = err instanceof Error ? err.message : 'Error de red al crear el depósito.';
      setLockError(failureReason);
      track('DEPOSIT_ERROR', { step: 5, stepTag: 'Lock', error: failureReason });
    } finally {
      setIsLocking(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#020203] text-white selection:bg-[#FFEEC8] selection:text-black relative overflow-x-hidden">
      {/* Ambient glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[320px] bg-[#FFEEC8]/5 blur-[140px] pointer-events-none" />

      <header className="relative z-30 w-full max-w-[420px] mx-auto px-3 pt-3 pb-2">
        <div className="bg-[#0d0d12]/90 border border-white/10 rounded-3xl p-3 backdrop-blur-2xl shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#FFEEC8] text-black flex items-center justify-center font-black text-xs">Ω</div>
              <div>
                <h1 className="text-[11px] font-black uppercase tracking-wider text-white">Funnel Secuencial de alta gama</h1>
                <span className="text-[9px] text-[#FFEEC8] font-mono">TINDER → AIRBNB → BODAS → UBER</span>
              </div>
            </div>
            <button
              onClick={goBack}
              disabled={step === 1}
              aria-label="Paso anterior"
              className="p-2 min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none text-white/70 flex items-center justify-center transition-all"
            >
              <ChevronLeft size={16} />
            </button>
          </div>

          <div className="mt-3 flex items-center gap-1">
            {FUNNEL_STEPS.map((s, i) => {
              const isDone = step > s.id;
              const isActive = step === s.id;
              return (
                <React.Fragment key={s.id}>
                  {i > 0 && <div className={`h-px flex-1 ${isDone ? 'bg-[#FFEEC8]' : 'bg-white/10'}`} />}
                  <div className="flex flex-col items-center gap-0.5 min-w-[52px]">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black border transition-colors ${isDone
                        ? 'bg-[#FFEEC8] text-black border-[#FFEEC8]'
                        : isActive
                          ? 'bg-[#FFEEC8]/20 text-[#FFEEC8] border-[#FFEEC8]'
                          : 'bg-white/5 text-white/40 border-white/10'}`}>
                      {isDone ? <Check size={12} strokeWidth={3} /> : s.id}
                    </div>
                    <span className={`text-[8px] font-mono font-bold uppercase ${isActive ? 'text-[#FFEEC8]' : 'text-white/40'}`}>{s.tag}</span>
                  </div>
                </React.Fragment>
              );
            })}
          </div>

          {/* Barra de progreso animada (solo scaleX, CLS = 0) */}
          <div
            className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden"
            role="progressbar"
            aria-valuenow={step}
            aria-valuemin={1}
            aria-valuemax={5}
            aria-label="Progreso de actos del viaje neural"
          >
            <motion.div
              className="h-full w-full origin-left bg-[#FFEEC8]"
              initial={false}
              animate={{ scaleX: step / 5 }}
              transition={prefersReducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 120, damping: 24 }}
            />
          </div>

          {/* Slot reservado de insignia de logro (min-h-[28px], CLS = 0) */}
          <div className="mt-2 min-h-[28px] flex items-center justify-between gap-2 px-2.5 rounded-xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center gap-1.5 min-w-0">
              <Award size={13} className={lastBadgeStep ? 'text-[#FFEEC8] shrink-0' : 'text-white/35 shrink-0'} />
              <span className={`text-[10px] font-mono truncate ${lastBadgeStep ? 'text-[#FFEEC8] font-bold' : 'text-white/50'}`}>
                {lastBadgeStep
                  ? `${ACT_ACHIEVEMENT_LABEL[lastBadgeStep]} · +${ACT_XP_REWARD[lastBadgeStep]} XP`
                  : `Acto 0${step}/05 · Avanza para desbloquear +XP`}
              </span>
            </div>
            <span className="text-[9px] font-mono font-bold text-white/60 shrink-0">
              {awardedSteps.length}/5
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-10 w-full max-w-[420px] mx-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={prefersReducedMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -24 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.22, ease: 'easeOut' }}
          >
            {step === 1 && (
              <Archetype1_TinderDeck
                onBook={(formatId) => {
                  patch({ formatId });
                  triggerActFeedback(1, 1);
                }}
                onNext={goNext}
              />
            )}

            {step === 2 && (
              <Archetype3_AirbnbBento
                initialFormatId={state.formatId}
                initialGuestCount={state.guestCount}
                initialEventDate={state.eventDate}
                onNext={({ formatId, guestCount, eventDate }) => {
                  patch({ formatId, guestCount, eventDate });
                  goNext();
                }}
              />
            )}

            {step === 3 && (
              <Archetype4_BodasTimeline
                initialPaxCount={state.guestCount}
                initialIncludePhotocall={state.includePhotocall}
                onNext={({ milestoneFormatIds, includePhotocall, paxCount }) => {
                  patch({ milestoneFormatIds, includePhotocall, guestCount: paxCount });
                  goNext();
                }}
              />
            )}

            {step === 4 && (
              <Archetype2_UberRadar
                initialFormatId={state.formatId}
                initialPaxCount={state.guestCount}
                initialDistanceKm={state.distanceKm}
                onDispatch={({ formatId, distanceKm, paxCount }) => {
                  patch({ formatId, distanceKm, guestCount: paxCount });
                  goNext();
                }}
              />
            )}

            {step === 5 && (
              <div className="flex flex-col min-h-screen bg-[#050505] text-white p-4 select-none overflow-y-auto no-scrollbar space-y-4 pb-8">
                <div className="space-y-1">
                  <span className="px-3 py-1 rounded-full bg-[#FFEEC8] text-black text-[9px] font-black uppercase font-mono tracking-widest">
                    RESUMEN & BLOQUEO ATÓMICO
                  </span>
                  <h2 className="text-xl font-black uppercase tracking-tight font-syne">{selectedFormat.name}</h2>
                  <p className="text-[11px] text-white/50 font-mono flex items-center gap-1.5">
                    <Calendar size={12} className="text-[#FFEEC8]" /> {state.eventDate}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div className="bg-[#111116] border border-white/10 rounded-2xl p-3 flex items-center gap-2">
                    <Users size={14} className="text-[#FFEEC8]" />
                    <div>
                      <span className="text-[9px] text-white/40 block">AFORO</span>
                      <span className="font-bold">{state.guestCount} pax</span>
                    </div>
                  </div>
                  <div className="bg-[#111116] border border-white/10 rounded-2xl p-3 flex items-center gap-2">
                    <MapPin size={14} className="text-[#FFEEC8]" />
                    <div>
                      <span className="text-[9px] text-white/40 block">DESPLAZAMIENTO</span>
                      <span className="font-bold">{state.distanceKm} km</span>
                    </div>
                  </div>
                  <div className="bg-[#111116] border border-white/10 rounded-2xl p-3 flex items-center gap-2">
                    <Volume2 size={14} className="text-emerald-400" />
                    <div>
                      <span className="text-[9px] text-white/40 block">POTENCIA</span>
                      <span className="font-bold">{quote.requiredWatts}W</span>
                    </div>
                  </div>
                  <div className="bg-[#111116] border border-white/10 rounded-2xl p-3 flex items-center gap-2">
                    <Sparkles size={14} className="text-[#FFEEC8]" />
                    <div>
                      <span className="text-[9px] text-white/40 block">TIMELINE</span>
                      <span className="font-bold">{state.milestoneFormatIds.length} hitos</span>
                    </div>
                  </div>
                </div>

                <div className="bg-[#111116] border border-white/10 rounded-3xl p-4 space-y-2 text-xs font-mono">
                  <h4 className="text-xs font-black uppercase text-white font-syne">Desglose Soberano 80/10/10</h4>
                  <div className="flex justify-between text-white/70">
                    <span>Base Artística</span>
                    <span className="font-bold text-white">{basePrice} €</span>
                  </div>
                  <div className="flex justify-between text-white/70">
                    <span>Logística ({state.distanceKm} km)</span>
                    <span className="font-bold text-white">{quote.kmFee} €</span>
                  </div>
                  {quote.hotelFee > 0 && (
                    <div className="flex justify-between text-white/70">
                      <span>Suplemento Hotel (+200 km)</span>
                      <span className="font-bold text-white">{quote.hotelFee} €</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-white/10 flex justify-between font-black text-sm">
                    <span className="text-white">Total Evento</span>
                    <span className="text-[#FFEEC8]">{quote.total} €</span>
                  </div>
                  <div className="flex justify-between text-white/70">
                    <span>Músicos (80%)</span>
                    <span className="font-bold">{quote.split.artist} €</span>
                  </div>
                  <div className="flex justify-between text-white/70">
                    <span>EAR OS (10%)</span>
                    <span className="font-bold">{quote.split.ear} €</span>
                  </div>
                  <div className="flex justify-between text-white/70">
                    <span>VIMUME (10%)</span>
                    <span className="font-bold text-emerald-400">{quote.split.vimume} €</span>
                  </div>
                </div>

                <div className="bg-[#111116] border border-white/10 rounded-3xl p-4 space-y-3">
                  <h4 className="text-xs font-black uppercase text-white font-syne">Datos de contacto (bloqueo real)</h4>
                  <input
                    type="text"
                    value={clientName}
                    onChange={e => setClientName(e.target.value)}
                    placeholder="Nombre y apellidos"
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-3 min-h-[48px] text-sm text-white placeholder-white/30 outline-none focus:border-[#FFEEC8]/60"
                  />
                  <input
                    type="tel"
                    value={clientPhone}
                    onChange={e => setClientPhone(e.target.value)}
                    placeholder="+34 600 000 000"
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-3 min-h-[48px] text-sm text-white placeholder-white/30 outline-none focus:border-[#FFEEC8]/60"
                  />
                </div>

                <Sha256StreamingBar
                  payload={`${clientName}|${clientPhone}|${state.eventDate}|${quote.total}|EAR-OS`}
                  label="SHA-256 · FIRMA DE BLOQUEO EN VIVO"
                />

                {lockError && (
                  <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-mono">
                    {lockError}
                  </div>
                )}

                <button
                  onClick={handleStripeLock}
                  disabled={isLocking}
                  className="w-full py-4 min-h-[52px] rounded-2xl bg-[#FFEEC8] hover:bg-[#f5c538] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#FFEEC8]/25 active:scale-95 transition-all disabled:opacity-60 disabled:pointer-events-none"
                >
                  {isLocking ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
                  <span>{isLocking ? 'Creando sesión Stripe...' : `Bloquear Fecha · ${quote.deposit}€ Depósito`}</span>
                </button>
                <p className="text-[9px] text-white/40 font-mono text-center pb-4">
                  Depósito 100% deducible · Lock atómico verificación digital · Contratación directa transparente
                </p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
