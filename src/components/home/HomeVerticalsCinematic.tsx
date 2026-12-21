'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { ArrowRight, MoveDown, TriangleAlert } from 'lucide-react';
import { HOME_ACT_VERTICAL_LABELS, type HomeAct } from '@/lib/home-acts/home-acts-contract';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🎬 HOME VERTICALS CINEMATIC — SCROLLYTELLING DATA-DRIVEN (DIRECTIVA CEO §2)
 * ════════════════════════════════════════════════════════════════════════════
 * Cada pantalla completa del scroll es un ACTO / vertical soberana leída del
 * almacén canónico (`HomeAct`). El reloj de scroll reparte el progreso en N
 * tramos contiguos; el copy alterna SIN solaparse (opacidad estricta) y las
 * placas visuales hacen cross-fade (nunca dos titulares legibles superpuestos).
 *
 * GEOMETRÍA (INV-11 · INV-18 · CLS 0.000): el track y el stage declaran su
 * altura desde el primer byte (`100dvh * N`); las capas son `absolute` y sólo
 * mutan `opacity`/`scale`/`translate`. Cero layout shift por montaje.
 *
 * CTA POR ACTO: «Explorar Universo de [Vertical] ➔» → `act.destinationUrl`
 * (0 clics muertos · INV-09). Si el almacén es SIMULADO se pinta el disclaimer
 * AF-2, jamás se finge un dato real.
 * ════════════════════════════════════════════════════════════════════════════
 */

const FADE = 0.07;

/** Ventana de scroll del acto `index` sobre el progreso global 0..1. */
function actWindow(index: number, count: number): { start: number; end: number } {
  return { start: index / count, end: (index + 1) / count };
}

/** Opacidad de la PLACA VISUAL: cross-fade cinematográfico permitido. */
function useBackdropOpacity(
  progress: MotionValue<number>,
  index: number,
  count: number,
): MotionValue<number> {
  const { start, end } = actWindow(index, count);
  const isFirst = index === 0;
  const isLast = index === count - 1;
  const input: number[] = isFirst
    ? [0, Math.max(end - FADE, 0.02), end + FADE]
    : isLast
      ? [start - FADE, Math.min(start + FADE, 0.98), 1]
      : [start - FADE, start + FADE, end - FADE, end + FADE];
  const output: number[] = isFirst ? [1, 1, 0] : isLast ? [0, 1, 1] : [0, 1, 1, 0];
  return useTransform(progress, input, output);
}

/** Opacidad del COPY: alternancia ESTRICTA (jamás dos titulares superpuestos). */
function useCopyOpacity(
  progress: MotionValue<number>,
  index: number,
  count: number,
): MotionValue<number> {
  const { start, end } = actWindow(index, count);
  const isFirst = index === 0;
  const isLast = index === count - 1;
  const fade = Math.min(FADE, (end - start) / 2);
  const input: number[] = isFirst
    ? [0, end - fade, end]
    : isLast
      ? [start, start + fade, 1]
      : [start, start + fade, end - fade, end];
  const output: number[] = isFirst ? [1, 1, 0] : isLast ? [0, 1, 1] : [0, 1, 1, 0];
  return useTransform(progress, input, output);
}

function ActBackdrop({
  act,
  index,
  count,
  progress,
}: {
  readonly act: HomeAct;
  readonly index: number;
  readonly count: number;
  readonly progress: MotionValue<number>;
}): React.JSX.Element {
  const opacity = useBackdropOpacity(progress, index, count);
  const { start, end } = actWindow(index, count);
  const scale = useTransform(progress, [start, end], [1.14, 1.02]);

  return (
    <motion.div style={{ opacity }} className="absolute inset-0 z-0" aria-hidden="true">
      <motion.div style={{ scale }} className="absolute inset-0">
        <Image
          src={act.imageUrl}
          alt={act.title}
          fill
          priority={index === 0}
          unoptimized
          sizes="100vw"
          className="object-cover"
        />
      </motion.div>
    </motion.div>
  );
}

const DIRECT_VERTICAL_CTA: Record<HomeAct['verticalKey'], string> = {
  musica: '/artistas/edwin-agudelo',
  fincas: '/fincas',
  catering: '/proveedores?categoria=catering',
  sonido: '/proveedores?categoria=sonido',
  decoracion_cad: '/presupuesto',
  ecuestre: '/ayuntamientos',
  vimume: '/vimume',
};

function ActCopy({
  act,
  index,
  count,
  progress,
  isActive,
}: {
  readonly act: HomeAct;
  readonly index: number;
  readonly count: number;
  readonly progress: MotionValue<number>;
  readonly isActive: boolean;
}): React.JSX.Element {
  const opacity = useCopyOpacity(progress, index, count);
  const { start, end } = actWindow(index, count);
  const y = useTransform(progress, [start, end], [28, -28]);

  return (
    <motion.article
      style={{ opacity, y, visibility: isActive ? 'visible' : 'hidden' }}
      aria-hidden={isActive ? undefined : true}
      className="pointer-events-none absolute inset-x-0 bottom-40 z-20 mx-auto flex max-w-3xl flex-col gap-3 px-6 sm:bottom-44 lg:bottom-32 lg:px-0"
    >
      <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-[#FFEEC8]">
        {act.badgeText ?? HOME_ACT_VERTICAL_LABELS[act.verticalKey]}
      </span>
      <h2 className="max-w-2xl text-3xl font-semibold leading-[1.05] text-white sm:text-4xl lg:text-5xl">
        {act.title}
      </h2>
      <p className="max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">{act.subtitle}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
        {act.kpiMetrics.map((kpi, i) => (
          <span key={`${kpi.label}-${i}`} className="flex items-baseline gap-2">
            <span className="font-mono text-[9px] uppercase tracking-[0.24em] text-white/40">
              {kpi.label}
            </span>
            <span className="font-mono text-xs font-semibold text-[#f5d97a]">{kpi.value}</span>
          </span>
        ))}
      </div>
      <Link
        href={DIRECT_VERTICAL_CTA[act.verticalKey] ?? act.destinationUrl}
        data-viewfinder-label={HOME_ACT_VERTICAL_LABELS[act.verticalKey]}
        className="pointer-events-auto mt-2 inline-flex w-fit items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8]/10 px-6 py-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8] hover:text-[#080807]"
      >
        Explorar {HOME_ACT_VERTICAL_LABELS[act.verticalKey]}
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </Link>
    </motion.article>
  );
}

/**
 * Orquestador del túnel: reloj de scroll sobre un track de `N * 100dvh`,
 * un acto por pantalla. Muestra el disclaimer SIMULADO si el almacén no es
 * PostgreSQL real (AF-2: jamás se finge un dato real).
 */
export function HomeVerticalsCinematic({
  acts,
  mode,
}: {
  readonly acts: readonly HomeAct[];
  readonly mode: 'REAL' | 'SIMULADO';
}): React.JSX.Element {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const count = Math.max(1, acts.length);
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });
  const [activeAct, setActiveAct] = useState<number>(0);

  useMotionValueEvent(scrollYProgress, 'change', (value: number) => {
    const next = Math.min(count - 1, Math.max(0, Math.floor(value * count)));
    setActiveAct((current) => (current === next ? current : next));
  });

  return (
    <section
      className="relative w-full bg-[#080807]"
      aria-label="Scrollytelling de las siete verticales soberanas de Productora EAR"
    >
      <div ref={trackRef} className="relative w-full" style={{ height: `${count * 100}dvh` }}>
        <div className="sticky top-0 h-[100dvh] w-full overflow-hidden bg-[#080807]">
          {acts.map((act, i) => (
            <ActBackdrop
              key={act.id}
              act={act}
              index={i}
              count={count}
              progress={scrollYProgress}
            />
          ))}

          {/* Scrim de legibilidad: negro OLED, nunca color de acento. */}
          <div
            className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_20%_88%,rgba(3,3,5,0.94)_0%,rgba(3,3,5,0.6)_36%,rgba(3,3,5,0)_68%)]"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-40 bg-gradient-to-b from-[#080807]/85 via-[#080807]/25 to-transparent"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[58%] bg-gradient-to-t from-[#080807]/95 via-[#080807]/55 to-transparent"
            aria-hidden="true"
          />

          {acts.map((act, i) => (
            <ActCopy
              key={act.id}
              act={act}
              index={i}
              count={count}
              progress={scrollYProgress}
              isActive={activeAct === i}
            />
          ))}

          <div className="absolute bottom-24 right-6 z-30 hidden items-center gap-2 font-mono text-[9px] uppercase tracking-[0.24em] text-white/40 sm:right-10 lg:right-16 lg:flex">
            Scroll
            <MoveDown size={12} strokeWidth={1.5} aria-hidden="true" />
          </div>

          {/* Hairline de progreso global (scaleX: capas compuestas, cero layout). */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-px w-full bg-white/10"
            aria-hidden="true"
          >
            <motion.div
              style={{ scaleX: scrollYProgress }}
              className="h-px w-full origin-left bg-[#FFEEC8] will-change-transform"
            />
          </div>

          {/* Disclaimer AF-2 si el almacén no es PostgreSQL real. */}
          {mode === 'SIMULADO' && (
            <div className="absolute right-4 top-4 z-30 flex items-center gap-1.5 rounded-full bg-black/70 border border-amber-500/40 px-3 py-1 font-mono text-[9px] uppercase tracking-wider text-amber-300/90 backdrop-blur-sm">
              <TriangleAlert className="w-3 h-3" aria-hidden="true" />
              Contenido del scroll en modo SIMULADO · datos canónicos de respaldo
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default HomeVerticalsCinematic;

