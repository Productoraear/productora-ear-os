'use client';

import React, { useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Sparkles, Compass, SlidersHorizontal, ArrowDown, ShieldCheck, CheckCircle2 } from 'lucide-react';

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
    subtitle: 'Dinos ocasión, fecha, provincia, invitados y presupuesto orientativo. Calculamos una combinación cerrada al instante.',
    bestFor: 'Ideal si quieres una cifra clara ya mismo sin complicarte.',
    icon: Sparkles,
  },
  {
    id: 'estilo',
    badge: 'Opción 2 · Visual y guiado',
    title: 'Explorar por Estilo',
    subtitle: 'Descubre formatos de música, espacios y ambientes paso a paso según el tono de tu celebración.',
    bestFor: 'Ideal si todavía estás definiendo qué encaja mejor contigo.',
    icon: Compass,
  },
  {
    id: 'detallado',
    badge: 'Opción 3 · Control total',
    title: 'Desglose Partida a Partida',
    subtitle: 'Configura cada servicio, equipo de sonido y detalle técnico con cálculo exacto al céntimo.',
    bestFor: 'Ideal si ya sabes qué necesitas y quieres ajustar cada partida.',
    icon: SlidersHorizontal,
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

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '28%']);
  const titleY = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);
  const opacityFade = useTransform(scrollYProgress, [0, 0.85], [1, 0.25]);

  const handleSelectPath = (id: PresupuestoPathId) => {
    setActivePath(id);
    if (workspaceRef.current) {
      workspaceRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="space-y-10">
      {/* HERO DE BIENVENIDA CON SCROLL PARALLAX */}
      <section
        ref={heroRef}
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#07070c] px-6 py-14 sm:px-10 sm:py-20"
      >
        <motion.div style={{ y: bgY }} aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 left-1/2 h-80 w-[44rem] -translate-x-1/2 rounded-full bg-[#ecb613]/15 blur-[110px]" />
          <div className="absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-amber-500/10 blur-[100px]" />
        </motion.div>

        <motion.div
          style={{ y: titleY, opacity: opacityFade }}
          className="relative z-10 mx-auto max-w-4xl space-y-6 text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-4 py-1.5 text-xs font-medium text-[#ecb613]">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Presupuesto claro, sin sorpresas ni letra pequeña</span>
          </div>

          <h1 className="font-syne text-3xl font-black uppercase tracking-tight text-white sm:text-5xl lg:text-6xl">
            Diseña tu evento a medida, <span className="text-[#ecb613]">a tu ritmo</span>
          </h1>

          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            Elige cómo prefieres calcular tu presupuesto. Siempre verás tarifas reales, disponibilidad verificada y un depósito único deducible de 100 €.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-400" aria-hidden="true" />
              Cobertura en las 52 provincias
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-400" aria-hidden="true" />
              Sin comisiones ocultas
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-400" aria-hidden="true" />
              Atención directa: +34 693 693 048
            </span>
          </div>

          <div className="pt-2">
            <a
              href="#selector-caminos"
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-semibold text-white transition hover:border-[#ecb613]/50 hover:bg-white/10"
            >
              Elegir cómo empezar <ArrowDown size={14} aria-hidden="true" />
            </a>
          </div>
        </motion.div>
      </section>

      {/* SELECTOR DE 3 CAMINOS */}
      <section id="selector-caminos" className="scroll-mt-28 space-y-4">
        <div className="text-center space-y-1">
          <h2 className="font-syne text-xl font-black uppercase text-white sm:text-2xl">
            ¿Cómo prefieres empezar?
          </h2>
          <p className="text-xs text-zinc-400 sm:text-sm">
            Selecciona una opción y mostraremos únicamente esa herramienta para que decidas sin ruido.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PATH_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = activePath === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectPath(opt.id)}
                aria-pressed={isSelected}
                className={`group flex flex-col justify-between rounded-2xl border p-6 text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#ecb613] bg-[#ecb613]/10 shadow-[0_0_30px_rgba(236,182,19,0.12)]'
                    : 'border-white/10 bg-[#0a0a0f] hover:border-white/25 hover:bg-white/[0.03]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                        isSelected ? 'bg-[#ecb613] text-black' : 'bg-white/5 text-zinc-300'
                      }`}
                    >
                      {opt.badge}
                    </span>
                    <Icon
                      size={18}
                      className={isSelected ? 'text-[#ecb613]' : 'text-zinc-400 group-hover:text-white'}
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="font-syne text-lg font-bold text-white">{opt.title}</h3>
                  <p className="text-xs leading-relaxed text-zinc-300">{opt.subtitle}</p>
                </div>
                <p className="mt-4 border-t border-white/10 pt-3 text-[11px] text-zinc-400">{opt.bestFor}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* ÁREA ACTIVA ÚNICA */}
      <div ref={workspaceRef} className="scroll-mt-28">
        {activePath === 'rapido' && <div className="space-y-4">{blackBoxSlot}</div>}
        {activePath === 'estilo' && <div className="space-y-4">{matcherSlot}</div>}
        {activePath === 'detallado' && <div className="space-y-10">{detailedSlot}</div>}
      </div>
    </div>
  );
}
