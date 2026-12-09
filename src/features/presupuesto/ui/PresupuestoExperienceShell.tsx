'use client';

import React, { useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ArrowDown, CheckCircle2 } from 'lucide-react';
import {
  VanguardEqualizerIcon,
  VanguardCompassOrbitIcon,
  VanguardShieldSparkIcon,
  VanguardRadarIcon,
  VanguardCalendarPulseIcon,
} from './VanguardAnimatedIcons';

export type PresupuestoPathId = 'rapido' | 'estilo' | 'detallado';

interface PresupuestoExperienceShellProps {
  readonly blackBoxSlot: React.ReactNode;
  readonly matcherSlot: React.ReactNode;
  readonly detailedSlot: React.ReactNode;
  readonly initialPath?: PresupuestoPathId;
}

const PATH_OPTIONS: ReadonlyArray<{
  readonly id: PresupuestoPathId;
  readonly badge: string;
  readonly title: string;
  readonly subtitle: string;
  readonly bestFor: string;
  readonly icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  {
    id: 'rapido',
    badge: 'Opción 1 · 30 segundos',
    title: 'Propuesta Automática',
    subtitle: 'Indica ocasión, fecha, provincia, invitados y presupuesto. Calculamos tu combinación y proveedores compatibles al instante.',
    bestFor: 'Ideal si quieres una cifra clara y disponibilidad ya mismo.',
    icon: VanguardEqualizerIcon,
  },
  {
    id: 'estilo',
    badge: 'Opción 2 · Visual y guiado',
    title: 'Explorar por Estilo',
    subtitle: 'Descubre formatos de música, espacios y ambientes paso a paso según el tono de tu celebración.',
    bestFor: 'Ideal si todavía estás definiendo qué encaja mejor contigo.',
    icon: VanguardCompassOrbitIcon,
  },
  {
    id: 'detallado',
    badge: 'Opción 3 · Control total',
    title: 'Desglose Partida a Partida',
    subtitle: 'Configura cada servicio, equipo de sonido y detalle técnico con cálculo exacto al céntimo.',
    bestFor: 'Ideal si ya sabes qué necesitas y quieres ajustar cada partida.',
    icon: VanguardShieldSparkIcon,
  },
];

export default function PresupuestoExperienceShell({
  blackBoxSlot,
  matcherSlot,
  detailedSlot,
  initialPath = 'rapido',
}: PresupuestoExperienceShellProps): React.JSX.Element {
  const [activePath, setActivePath] = useState<PresupuestoPathId>(initialPath);
  const heroRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const bgY = useTransform(scrollYProgress, [0, 1], reduceMotion ? ['0%', '0%'] : ['0%', '24%']);
  const titleY = useTransform(scrollYProgress, [0, 1], reduceMotion ? ['0%', '0%'] : ['0%', '14%']);
  const opacityFade = useTransform(scrollYProgress, [0, 0.85], reduceMotion ? [1, 1] : [1, 0.35]);

  const handleSelectPath = (id: PresupuestoPathId) => {
    setActivePath(id);
    if (workspaceRef.current) {
      workspaceRef.current.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-w-0 w-full max-w-full overflow-x-hidden space-y-8 sm:space-y-10 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-10">
      <section
        ref={heroRef}
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#050507] px-5 py-10 sm:px-10 sm:py-16"
      >
        <motion.div style={{ y: bgY }} aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 left-1/2 h-72 w-full max-w-[40rem] -translate-x-1/2 rounded-full bg-[#ecb613]/15 blur-[100px]" />
          <div className="absolute -bottom-24 right-0 h-64 w-64 rounded-full bg-amber-500/10 blur-[90px]" />
        </motion.div>

        <motion.div
          style={{ y: titleY, opacity: opacityFade }}
          className="relative z-10 mx-auto max-w-4xl space-y-5 text-center"
        >
          <div className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-4 py-1.5 text-xs font-medium text-[#ecb613]">
            <VanguardShieldSparkIcon size={16} />
            <span>Presupuesto claro, sin sorpresas ni letra pequeña</span>
          </div>

          <h1 className="font-syne text-3xl font-black uppercase tracking-tight text-white text-balance sm:text-5xl lg:text-6xl leading-[1.06]">
            Diseña tu evento a medida, <span className="text-[#ecb613]">a tu ritmo</span>
          </h1>

          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            Elige cómo prefieres calcular tu presupuesto. Siempre verás tarifas reales, disponibilidad verificada y un depósito único deducible de 100 €.
          </p>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center justify-center gap-2.5 sm:gap-5 pt-1 text-xs text-zinc-300">
            <span className="inline-flex items-center justify-center gap-1.5">
              <VanguardRadarIcon size={15} className="text-[#ecb613] shrink-0" />
              Cobertura en las 52 provincias
            </span>
            <span className="inline-flex items-center justify-center gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" aria-hidden="true" />
              Sin comisiones ocultas
            </span>
            <span className="inline-flex items-center justify-center gap-1.5">
              <VanguardCalendarPulseIcon size={15} className="text-emerald-400 shrink-0" />
              Agenda en vivo · +34 693 693 048
            </span>
          </div>

          <div className="pt-2">
            <a
              href="#selector-caminos"
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-6 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:border-[#ecb613]/50 hover:bg-white/10 active:scale-[0.99] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613]"
            >
              Elegir cómo empezar <ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>
        </motion.div>
      </section>

      <section id="selector-caminos" className="scroll-mt-28 space-y-4">
        <div className="text-center space-y-1 px-1">
          <h2 className="font-syne text-xl font-black uppercase text-white sm:text-2xl">
            ¿Cómo prefieres empezar?
          </h2>
          <p className="text-xs text-zinc-300 sm:text-sm">
            Toca una opción y mostraremos únicamente esa herramienta para que decidas sin ruido.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3 md:gap-4">
          {PATH_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = activePath === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectPath(opt.id)}
                aria-pressed={isSelected}
                className={`group flex min-h-[140px] w-full flex-col justify-between rounded-2xl border p-5 text-left transition-all cursor-pointer touch-manipulation active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] ${
                  isSelected
                    ? 'border-[#ecb613] bg-[#ecb613]/10 shadow-[0_0_28px_rgba(236,182,19,0.14)]'
                    : 'border-white/10 bg-[#09090d] hover:border-white/25 hover:bg-white/[0.03]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                        isSelected ? 'bg-[#ecb613] text-black' : 'bg-white/10 text-zinc-200'
                      }`}
                    >
                      {opt.badge}
                    </span>
                    <Icon
                      size={20}
                      className={isSelected ? 'text-[#ecb613]' : 'text-zinc-300 group-hover:text-white'}
                    />
                  </div>
                  <h3 className="font-syne text-lg font-bold text-white">{opt.title}</h3>
                  <p className="text-xs leading-relaxed text-zinc-300">{opt.subtitle}</p>
                </div>
                <p className="mt-3 border-t border-white/10 pt-2.5 text-[11px] text-zinc-300">{opt.bestFor}</p>
              </button>
            );
          })}
        </div>
      </section>

      <div ref={workspaceRef} className="min-w-0 scroll-mt-28">
        {activePath === 'rapido' && <div className="min-w-0 space-y-4">{blackBoxSlot}</div>}
        {activePath === 'estilo' && <div className="min-w-0 space-y-4">{matcherSlot}</div>}
        {activePath === 'detallado' && <div className="min-w-0 space-y-10">{detailedSlot}</div>}
      </div>
    </div>
  );
}