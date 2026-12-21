'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowDown,
  Award,
  CheckCircle2,
  Layers,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  VanguardEqualizerIcon,
  VanguardCompassOrbitIcon,
  VanguardShieldSparkIcon,
  VanguardRadarIcon,
  VanguardCalendarPulseIcon,
} from './VanguardAnimatedIcons';
import type { OptionQuoteSummary } from '@/lib/presupuesto/presupuesto-engine';
import type { QuoteOptionMode } from '@/lib/schemas/presupuesto-contract';
import {
  readConfiguratorDraft,
  updateConfiguratorDraft,
} from '@/lib/presupuesto/shared-selection-store';

export type PresupuestoPathId = 'rapido' | 'estilo' | 'detallado';

export interface PreselectionInfo {
  readonly kind: 'artista' | 'proveedor';
  readonly slug: string;
  readonly displayName: string;
  readonly province: string;
}

interface PresupuestoExperienceShellProps {
  readonly blackBoxSlot: React.ReactNode;
  readonly matcherSlot: React.ReactNode | null;
  readonly detailedSlot?: React.ReactNode;
  readonly showTinderMatcher: boolean;
  readonly initialPath?: PresupuestoPathId;
  readonly preselection?: PreselectionInfo | null;
  readonly optionComparison: {
    readonly optionA: OptionQuoteSummary;
    readonly optionB: OptionQuoteSummary;
    readonly packSavingsCents: number;
  };
}

const EUR_FMT = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatCents(cents: number): string {
  return `${EUR_FMT.format(cents / 100)} €`;
}

export default function PresupuestoExperienceShell({
  blackBoxSlot,
  matcherSlot,
  detailedSlot,
  showTinderMatcher,
  initialPath = 'rapido',
  preselection = null,
  optionComparison,
}: PresupuestoExperienceShellProps): React.JSX.Element {
  const safeInitialPath: PresupuestoPathId =
    initialPath === 'estilo' && !showTinderMatcher ? 'rapido' : initialPath;

  const [activePath, setActivePath] = useState<PresupuestoPathId>(safeInitialPath);
  const [selectedOptionMode, setSelectedOptionMode] = useState<QuoteOptionMode>(
    safeInitialPath === 'detallado' ? 'seleccion_a_medida' : 'pack_llave_en_mano'
  );
  const [preselectionState, setPreselectionState] = useState<
    'pending' | 'confirmed' | 'cleared'
  >('pending');

  const heroRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const draft = readConfiguratorDraft();
    if (draft?.optionMode) {
      setSelectedOptionMode(draft.optionMode);
    }
    if (preselection) {
      if (
        draft?.preselectedSlug === preselection.slug &&
        draft.preselectedConfirmed === true
      ) {
        setPreselectionState('confirmed');
      } else {
        setPreselectionState('pending');
      }
    }
  }, [preselection]);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  const bgY = useTransform(
    scrollYProgress,
    [0, 1],
    reduceMotion ? ['0%', '0%'] : ['0%', '24%']
  );
  const titleY = useTransform(
    scrollYProgress,
    [0, 1],
    reduceMotion ? ['0%', '0%'] : ['0%', '14%']
  );
  const opacityFade = useTransform(
    scrollYProgress,
    [0, 0.85],
    reduceMotion ? [1, 1] : [1, 0.35]
  );

  const handleSelectMode = (mode: QuoteOptionMode, path: PresupuestoPathId) => {
    setSelectedOptionMode(mode);
    setActivePath(path);
    updateConfiguratorDraft({ optionMode: mode });

    if (path === 'detallado') {
      const target = document.getElementById('configurador-partidas');
      if (target) {
        target.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        });
        return;
      }
    }
    if (workspaceRef.current) {
      workspaceRef.current.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const handleConfirmPreselection = () => {
    if (!preselection) return;
    setPreselectionState('confirmed');
    updateConfiguratorDraft(
      {
        preselectedSlug: preselection.slug,
        preselectedConfirmed: true,
        province: preselection.province,
      },
      { immediate: true }
    );
  };

  const handleClearPreselection = () => {
    setPreselectionState('cleared');
    updateConfiguratorDraft(
      {
        preselectedSlug: null,
        preselectedConfirmed: false,
      },
      { immediate: true }
    );
  };

  const pathCards: Array<{
    readonly id: PresupuestoPathId;
    readonly badge: string;
    readonly title: string;
    readonly subtitle: string;
    readonly bestFor: string;
    readonly mode: QuoteOptionMode;
    readonly icon: React.ComponentType<{ size?: number; className?: string }>;
  }> = [
    {
      id: 'rapido',
      badge: 'Opción A · Pack llave en mano',
      title: 'Pack recomendado llave en mano',
      subtitle:
        'Coordinación integral en una sola reserva con ahorro de conjunto y disponibilidad filtrada en las 52 provincias.',
      bestFor: 'Ideal si buscas una propuesta cerrada con menos gestiones.',
      mode: 'pack_llave_en_mano',
      icon: VanguardEqualizerIcon,
    },
    {
      id: 'detallado',
      badge: 'Opción B · Partida por partida',
      title: 'Selección a medida partida por partida',
      subtitle:
        'Ajusta cada partida con candados independientes, elige proveedores y valida condiciones B2G o cupones.',
      bestFor: 'Ideal para comparar cada servicio y controlar cada euro.',
      mode: 'seleccion_a_medida',
      icon: VanguardShieldSparkIcon,
    },
  ];

  if (showTinderMatcher && matcherSlot !== null) {
    pathCards.push({
      id: 'estilo',
      badge: 'Explorador visual',
      title: 'Explorar por Estilo',
      subtitle:
        'Compara formatos musicales y escénicos mediante tarjetas interactivas según el tono de tu celebración.',
      bestFor: 'Ideal si estás descubriendo el formato que mejor encaja contigo.',
      mode: 'seleccion_a_medida',
      icon: VanguardCompassOrbitIcon,
    });
  }

  return (
    <div className="min-w-0 w-full max-w-full overflow-x-hidden space-y-8 sm:space-y-10 pb-6">
      {/* PASO 01 · CABECERA EDITORIAL VARENO */}
      <section
        ref={heroRef}
        aria-label="Paso 01. Propósito y punto de partida"
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#050507] px-5 py-10 sm:px-10 sm:py-14"
      >
        <motion.div
          style={{ y: bgY }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          <div className="absolute -top-24 left-1/2 h-72 w-full max-w-[40rem] -translate-x-1/2 rounded-full bg-[#FFEEC8]/15 blur-[100px]" />
          <div className="absolute -bottom-24 right-0 h-64 w-64 rounded-full bg-amber-500/10 blur-[90px]" />
        </motion.div>

        <motion.div
          style={{ y: titleY, opacity: opacityFade }}
          className="relative z-10 mx-auto max-w-4xl space-y-5 text-center"
        >
          <div className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-[#FFEEC8]/30 bg-[#FFEEC8]/10 px-4 py-1.5 text-xs font-mono uppercase tracking-wider text-[#FFEEC8]">
            <VanguardShieldSparkIcon size={16} />
            <span>01 · Diseño editorial · Tarifa transparente</span>
          </div>

          <h2 className="font-serif text-3xl font-normal tracking-tight text-[#FFFBF2] text-balance sm:text-5xl leading-[1.08]">
            Diseña tu evento a medida,{' '}
            <span className="italic text-[#FFEEC8]">sin letra pequeña</span>
          </h2>

          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
            Configura tu celebración en 5 pasos numerados. Compara nuestro pack integral frente al desglose partida por partida en las 52 provincias.
          </p>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center justify-center gap-2.5 sm:gap-5 pt-1 text-xs text-zinc-300">
            <span className="inline-flex items-center justify-center gap-1.5">
              <VanguardRadarIcon size={15} className="text-[#FFEEC8] shrink-0" />
              52 provincias reales
            </span>
            <span className="inline-flex items-center justify-center gap-1.5">
              <CheckCircle2
                size={14}
                className="text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              Sin costes ocultos
            </span>
            <span className="inline-flex items-center justify-center gap-1.5">
              <VanguardCalendarPulseIcon
                size={15}
                className="text-emerald-400 shrink-0"
              />
              Centralita directa · +34 693 693 048
            </span>
          </div>

          <div className="pt-2">
            <a
              href="#selector-opciones"
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-6 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:border-[#FFEEC8]/50 hover:bg-white/10 active:scale-[0.99] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]"
            >
              Ver opciones de presupuesto <ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>
        </motion.div>
      </section>

      {/* BANNER DE CONFIRMACIÓN DE PRESELECCIÓN EN PASO 01 */}
      {preselection && preselectionState !== 'cleared' ? (
        <section
          aria-label="Confirmación de ficha preseleccionada"
          className="min-h-[120px] rounded-2xl border border-[#FFEEC8]/50 bg-[#100e08] p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
        >
          <div className="space-y-1.5 min-w-0">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              01 · Ficha preseleccionada ({preselection.kind === 'artista' ? 'Artista' : 'Espacio / Proveedor'})
            </p>
            <h3 className="font-serif text-xl text-[#FFFBF2]">
              Has llegado desde{' '}
              <span className="text-[#FFEEC8]">{preselection.displayName}</span> (
              {preselection.province})
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed max-w-2xl">
              {preselectionState === 'confirmed'
                ? 'Preselección confirmada en tu presupuesto. Ya puedes completar el resto de servicios compatibles para tu fecha.'
                : 'Confirma si deseas mantener esta ficha pre-fijada como base de tu presupuesto antes de añadir el resto de servicios.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {preselectionState === 'confirmed' ? (
              <span className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Preselección confirmada
              </span>
            ) : (
              <button
                type="button"
                onClick={handleConfirmPreselection}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#FFEEC8] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black hover:bg-[#f5c83b] transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                Confirmar preselección
              </button>
            )}
            <button
              type="button"
              onClick={handleClearPreselection}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
            >
              Cambiar selección
            </button>
          </div>
        </section>
      ) : null}

      {/* PASO 02 · COMPARATIVA CLARA OPCIÓN A vs OPCIÓN B + BLOQUE PLANNERS/FESTIVALES */}
      <section id="selector-opciones" className="scroll-mt-28 space-y-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between px-1">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              02 · Dos maneras claras de construir tu presupuesto
            </p>
            <h2 className="mt-1 font-serif text-2xl sm:text-3xl text-[#FFFBF2]">
              Compara Pack Llave en Mano frente a Selección a Medida
            </h2>
          </div>
          {optionComparison.packSavingsCents > 0 ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold text-emerald-300">
              <Award className="h-4 w-4 shrink-0" />
              Ahorro estimado del Pack completo:{' '}
              <span className="font-mono font-bold">
                {formatCents(optionComparison.packSavingsCents)}
              </span>
            </div>
          ) : null}
        </div>

        {/* Tabla comparativa directa de las 2 opciones */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            className={`rounded-2xl border p-5 sm:p-6 space-y-3 transition-colors ${
              selectedOptionMode === 'pack_llave_en_mano'
                ? 'border-[#FFEEC8] bg-[#FFEEC8]/10'
                : 'border-white/10 bg-[#09090d]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFEEC8] px-3 py-1 text-[11px] font-bold text-black">
                <PackageCheck className="h-3.5 w-3.5" />
                Opción A
              </span>
              <span className="font-mono text-xs text-zinc-300 tabular-nums">
                Estimado: {formatCents(optionComparison.optionA.totalCents)} (IVA incl.)
              </span>
            </div>
            <h3 className="font-serif text-xl text-white">
              {optionComparison.optionA.title}
            </h3>
            <p className="text-xs leading-relaxed text-zinc-300">
              {optionComparison.optionA.summary}
            </p>
            <p className="text-[11px] text-emerald-300 font-medium">
              Incluye coordinación unificada y ahorro estimado de{' '}
              {formatCents(optionComparison.packSavingsCents)} respecto a contratación suelta.
            </p>
          </div>

          <div
            className={`rounded-2xl border p-5 sm:p-6 space-y-3 transition-colors ${
              selectedOptionMode === 'seleccion_a_medida'
                ? 'border-[#FFEEC8] bg-[#FFEEC8]/10'
                : 'border-white/10 bg-[#09090d]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-white">
                <Layers className="h-3.5 w-3.5" />
                Opción B
              </span>
              <span className="font-mono text-xs text-zinc-300 tabular-nums">
                Estimado: {formatCents(optionComparison.optionB.totalCents)} (IVA incl.)
              </span>
            </div>
            <h3 className="font-serif text-xl text-white">
              {optionComparison.optionB.title}
            </h3>
            <p className="text-xs leading-relaxed text-zinc-300">
              {optionComparison.optionB.summary}
            </p>
            <p className="text-[11px] text-zinc-300 font-medium">
              Control granular con candados por partida, validaciones B2G y ajuste individual de proveedores.
            </p>
          </div>
        </div>

        {/* Botones de selección de modo de trabajo */}
        <div
          className={`grid grid-cols-1 gap-3.5 ${
            pathCards.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          {pathCards.map((opt) => {
            const Icon = opt.icon;
            const isSelected = activePath === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectMode(opt.mode, opt.id)}
                aria-pressed={isSelected}
                className={`group flex min-h-[132px] w-full flex-col justify-between rounded-2xl border p-5 text-left transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] ${
                  isSelected
                    ? 'border-[#FFEEC8] bg-[#FFEEC8]/10 shadow-[0_0_28px_rgba(236,182,19,0.14)]'
                    : 'border-white/10 bg-[#09090d] hover:border-white/25 hover:bg-white/[0.03]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                        isSelected
                          ? 'bg-[#FFEEC8] text-black'
                          : 'bg-white/10 text-zinc-200'
                      }`}
                    >
                      {opt.badge}
                    </span>
                    <Icon
                      size={20}
                      className={
                        isSelected
                          ? 'text-[#FFEEC8]'
                          : 'text-zinc-300 group-hover:text-white'
                      }
                    />
                  </div>
                  <h3 className="font-syne text-base font-bold text-white">
                    {opt.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-zinc-300">
                    {opt.subtitle}
                  </p>
                </div>
                <p className="mt-3 border-t border-white/10 pt-2.5 text-[11px] text-zinc-300">
                  {opt.bestFor}
                </p>
              </button>
            );
          })}
        </div>

        {/* Bloque de valor específico para Wedding Planners, coordinadores y festivales */}
        <aside
          aria-label="Ventajas para Wedding Planners, coordinadores y festivales"
          className="rounded-2xl border border-white/15 bg-[#09090e] p-5 sm:p-6"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
                <Users className="h-3.5 w-3.5" />
                Para Wedding Planners, coordinadores y festivales
              </p>
              <h3 className="font-serif text-lg sm:text-xl text-[#FFFBF2]">
                Un único expediente compartible, cobertura técnica en 52 provincias y ventana operativa de 2 horas
              </h3>
              <p className="text-xs leading-relaxed text-zinc-300">
                Centraliza espacio, catering, música en vivo y sonorización calibrada en un presupuesto con enlace único para tus novios o comité técnico. Incluye respaldo de Centralita (+34 693 693 048) y documentación administrativa lista para ayuntamientos y grandes producciones.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-mono text-zinc-200 shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Enlace compartible socios/novios
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#FFEEC8]" />
                Alternativa rápida en limítrofes
              </span>
            </div>
          </div>
        </aside>
      </section>

      <div ref={workspaceRef} className="min-w-0 scroll-mt-28">
        {activePath === 'rapido' && (
          <div className="min-w-0 space-y-4">{blackBoxSlot}</div>
        )}
        {activePath === 'estilo' && showTinderMatcher && matcherSlot !== null && (
          <div className="min-w-0 space-y-4">{matcherSlot}</div>
        )}
        {activePath === 'detallado' && detailedSlot ? (
          <div className="min-w-0 space-y-4">{detailedSlot}</div>
        ) : null}
      </div>
    </div>
  );
}
