'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';

/**
 * Retícula de enfoque GPU (translate3d) activa únicamente en dispositivos
 * con puntero fino (@media (pointer: fine)) y sin prefers-reduced-motion.
 */
export function ViewfinderCursor(): React.JSX.Element | null {
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const updateState = () => {
      setEnabled(finePointer.matches && !reducedMotion.matches);
    };
    updateState();

    finePointer.addEventListener('change', updateState);
    reducedMotion.addEventListener('change', updateState);
    return () => {
      finePointer.removeEventListener('change', updateState);
      reducedMotion.removeEventListener('change', updateState);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let rafId = 0;
    let targetX = -100;
    let targetY = -100;
    let visible = false;

    const render = () => {
      rafId = 0;
      const el = cursorRef.current;
      if (!el) return;
      el.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
      el.style.opacity = visible ? '1' : '0';
    };

    const onMove = (e: PointerEvent) => {
      if (document.visibilityState !== 'visible') return;
      targetX = e.clientX;
      targetY = e.clientY;
      visible = true;
      if (!rafId) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const onLeave = () => {
      visible = false;
      if (!rafId) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[90] -ml-4 -mt-4 hidden h-8 w-8 items-center justify-center opacity-0 transition-opacity duration-200 md:flex"
      style={{ willChange: 'transform, opacity' }}
    >
      <span className="absolute inset-0 rounded-full border border-[#ecb613]/45" />
      <Crosshair className="h-3.5 w-3.5 text-[#ecb613]/80" />
    </div>
  );
}

interface ScrollTelemetryRulerProps {
  sectionIds?: string[];
}

const DEFAULT_SECTIONS = [
  'interprete',
  'videos',
  'formatos',
  'galeria',
  'contratacion-epk',
];

/**
 * Regla HUD lateral fija (hidden xl:flex) con progreso de escena SC 01 / 05 .. SC 05 / 05.
 */
export function ScrollTelemetryRuler({
  sectionIds = DEFAULT_SECTIONS,
}: ScrollTelemetryRulerProps): React.JSX.Element {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (document.visibilityState !== 'visible') return;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = sectionIds.indexOf(entry.target.id);
            if (idx !== -1) setActiveIndex(idx);
          }
        }
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: 0.01 }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sectionIds]);

  const total = sectionIds.length;
  const currentLabel = String(activeIndex + 1).padStart(2, '0');
  const totalLabel = String(total).padStart(2, '0');

  return (
    <aside
      aria-hidden="true"
      className="pointer-events-none fixed right-5 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-3 xl:flex"
    >
      <span className="font-mono text-[10px] tracking-[0.22em] text-[#ecb613]">
        SC {currentLabel} / {totalLabel}
      </span>
      <div className="flex flex-col items-end gap-1.5">
        {sectionIds.map((id, idx) => {
          const active = idx === activeIndex;
          return (
            <span
              key={id}
              className="h-[1px] transition-all duration-300"
              style={{
                width: active ? '22px' : '10px',
                backgroundColor: active ? '#ecb613' : 'rgba(244, 241, 234, 0.28)',
              }}
            />
          );
        })}
      </div>
    </aside>
  );
}

interface FocusPullFrameProps {
  children: React.ReactNode;
  className?: string;
  label?: string;
}

/**
 * Contenedor con Brackets (TL/TR/BL/BR 1px), etiqueta monospace AF Lock,
 * degradado Shade y transición de enfoque GPU.
 */
export function FocusPullFrame({
  children,
  className = '',
  label = 'AF Lock',
}: FocusPullFrameProps): React.JSX.Element {
  return (
    <div
      className={`group relative overflow-hidden bg-[#030305] transition-transform duration-[1400ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${className}`}
    >
      {children}

      {/* Degradado Shade */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030305]/80 via-transparent to-[#030305]/25 opacity-80 transition-opacity duration-500 group-hover:opacity-60"
      />

      {/* Brackets TL / TR / BL / BR */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 border-l border-t border-[#ecb613]/75"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 border-r border-t border-[#ecb613]/75"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 border-b border-l border-[#ecb613]/75"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 border-b border-r border-[#ecb613]/75"
      />

      {/* Etiqueta monospace AF Lock */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-4 top-3.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#ecb613]/90"
      >
        {label}
      </span>
    </div>
  );
}
