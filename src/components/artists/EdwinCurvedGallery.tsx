'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronUp, ChevronDown, Maximize2, Pause, Play, X } from 'lucide-react';
import { FocusPullFrame } from '@/components/ui/ViewfinderPrimitives';
import type { GaleriaFotoSeo } from '@/lib/artists/edwin-galeria';

interface EdwinCurvedGalleryProps {
  items: readonly GaleriaFotoSeo[];
}

function focalClass(focal?: string): string {
  if (focal === 'top') return 'object-top';
  if (focal === 'bottom') return 'object-bottom';
  return 'object-center';
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/**
 * Galería curva interactiva para Edwin Agudelo (`/artistas/edwin-agudelo`).
 * Mecanismo curvo: x = (0.55 * |d|^2 + 1.5 * |d|) rem, y = 5.25 * d rem.
 * Soporta arrastre vertical, teclado, controles Anterior/Siguiente y `prefers-reduced-motion`.
 */
export function EdwinCurvedGallery({ items }: EdwinCurvedGalleryProps): React.JSX.Element | null {
  const count = items.length;
  const [logicalIndex, setLogicalIndex] = useState<number>(0);
  const [dragOffset, setDragOffset] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const pointerRef = useRef<{ active: boolean; startY: number; dragging: boolean }>({
    active: false,
    startY: 0,
    dragging: false,
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const activeIdx = count > 0 ? mod(Math.round(logicalIndex + dragOffset), count) : 0;
  const activeItem = items[activeIdx];

  const stepBy = useCallback(
    (delta: number) => {
      if (count === 0) return;
      setLogicalIndex((prev) => prev + delta);
    },
    [count],
  );

  const selectCategory = useCallback(
    (targetIdx: number) => {
      if (count === 0) return;
      const currentMod = mod(logicalIndex, count);
      let diff = targetIdx - currentMod;
      if (diff > count / 2) diff -= count;
      if (diff < -count / 2) diff += count;
      setLogicalIndex((prev) => prev + diff);
    },
    [count, logicalIndex],
  );

  useEffect(() => {
    if (isPaused || reducedMotion || count <= 1) return;
    let inView = false;
    const el = sectionRef.current;
    if (!el) return;

    const timer = window.setInterval(() => {
      if (inView && document.visibilityState === 'visible' && !pointerRef.current.active) {
        setLogicalIndex((prev) => prev + 1);
      }
    }, 4500);

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.15 },
    );
    observer.observe(el);

    return () => {
      window.clearInterval(timer);
      observer.disconnect();
    };
  }, [isPaused, reducedMotion, count]);

  if (count === 0 || !activeItem) return null;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerRef.current = { active: true, startY: e.clientY, dragging: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerRef.current.active) return;
    const deltaY = e.clientY - pointerRef.current.startY;
    if (!pointerRef.current.dragging && Math.abs(deltaY) < 4) return;
    pointerRef.current.dragging = true;
    const unitPx = 16 * 5.25;
    setDragOffset(-deltaY / unitPx);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerRef.current.active) return;
    if (pointerRef.current.dragging) {
      const snapped = Math.round(logicalIndex + dragOffset);
      setLogicalIndex(snapped);
    }
    setDragOffset(0);
    pointerRef.current = { active: false, startY: 0, dragging: false };
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBy(-1);
    }
  };

  const currentFloat = logicalIndex + dragOffset;

  return (
    <section
      ref={sectionRef}
      aria-label="Galería curva interactiva de Edwin Agudelo"
      onKeyDown={onKeyDown}
      className="relative overflow-hidden rounded-3xl border border-[#ecb613]/25 bg-[#030305]"
    >
      {/* Galería táctil nativa con scroll-snap en móvil */}
      <div className="md:hidden flex gap-3 overflow-x-auto snap-x snap-mandatory p-4 scroll-smooth">
        {items.map((item, idx) => (
          <figure
            key={`snap-${item.src}`}
            className="snap-center shrink-0 w-[84%] overflow-hidden rounded-[2px] border border-white/15 bg-[#080807]"
          >
            <img
              src={item.src}
              alt={item.alt}
              width={600}
              height={420}
              loading="lazy"
              className={`h-64 w-full object-cover ${focalClass(item.focal)}`}
            />
            <figcaption className="px-3 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFEEC8]">
              {String(idx + 1).padStart(2, '0')} · {item.title}
            </figcaption>
          </figure>
        ))}
      </div>

      <div className="relative hidden md:block h-[520px] sm:h-[600px] w-full overflow-hidden">
        <FocusPullFrame className="h-full w-full" label="AF Lock · Archivo">
          <img
            key={activeItem.src}
            src={activeItem.src}
            alt={activeItem.alt}
            title={activeItem.title}
            className={`h-full w-full object-cover transition-opacity duration-500 ${focalClass(activeItem.focal)}`}
          />
        </FocusPullFrame>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#030305]/90 via-[#030305]/45 to-[#030305]/20"
        />

        {/* Selector curvo izquierdo */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="absolute inset-y-0 left-0 z-10 flex w-full max-w-md cursor-grab touch-none items-center pl-6 sm:pl-10 active:cursor-grabbing"
        >
          <div className="relative h-[320px] w-full select-none">
            {items.map((item, idx) => {
              let d = idx - mod(currentFloat, count);
              if (d > count / 2) d -= count;
              if (d < -count / 2) d += count;
              if (Math.abs(d) > 3.2) return null;

              const absD = Math.abs(d);
              const xRem = 0.55 * absD * absD + 1.5 * absD;
              const yRem = 5.25 * d;
              const isCurrent = idx === activeIdx;

              return (
                <button
                  key={item.src}
                  type="button"
                  aria-current={isCurrent ? 'true' : undefined}
                  onClick={() => selectCategory(idx)}
                  style={{
                    transform: `translate3d(${xRem}rem, ${yRem}rem, 0)`,
                    opacity: isCurrent ? 1 : 0.45,
                    transition: pointerRef.current.dragging || reducedMotion
                      ? 'none'
                      : 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease',
                  }}
                  className="absolute left-0 top-1/2 -translate-y-1/2 text-left font-serif text-xl sm:text-2xl tracking-tight text-[#F4F1EA] hover:text-[#ecb613] focus:outline-none focus-visible:text-[#ecb613]"
                >
                  {item.title}
                </button>
              );
            })}
          </div>
        </div>

        {/* Controles externos accesibles */}
        <div className="absolute bottom-4 left-6 right-6 z-20 flex flex-wrap items-center justify-between gap-3">
          <div className="rounded-full border border-white/15 bg-black/70 px-3.5 py-1.5 text-xs text-[#F4F1EA]/90 backdrop-blur-md">
            {activeIdx + 1} / {count} · {activeItem.title}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              aria-label="Foto anterior"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/70 text-[#F4F1EA] hover:border-[#ecb613]/60 hover:text-[#ecb613]"
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => stepBy(1)}
              aria-label="Foto siguiente"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/70 text-[#F4F1EA] hover:border-[#ecb613]/60 hover:text-[#ecb613]"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Abrir fotografía a pantalla completa"
              className="flex h-9 items-center gap-1.5 rounded-full border border-[#ecb613]/40 bg-black/70 px-3 text-xs text-[#ecb613] hover:bg-[#ecb613] hover:text-[#030305]"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ampliar</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-label={isPaused ? 'Reanudar galería' : 'Pausar galería'}
              className="flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 text-xs text-[#F4F1EA] hover:border-[#ecb613]/60 hover:text-[#ecb613]"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{isPaused ? 'Reanudar' : 'Pausar'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* LIGHTBOX A PANTALLA COMPLETA CON BRACKETS 1PX Y PIE EDITORIAL */}
      {lightboxOpen && activeItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/90 p-4 sm:p-8 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl w-full border border-[#ecb613]/40 bg-[#050507] p-3 sm:p-5 rounded-[2px]"
          >
            <span aria-hidden="true" className="pointer-events-none absolute left-2 top-2 h-4 w-4 border-l border-t border-[#ecb613]" />
            <span aria-hidden="true" className="pointer-events-none absolute right-2 top-2 h-4 w-4 border-r border-t border-[#ecb613]" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 h-4 w-4 border-b border-l border-[#ecb613]" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 h-4 w-4 border-b border-r border-[#ecb613]" />

            <div className="mb-3 flex items-center justify-between gap-4">
              <span className="font-mono text-xs text-[#ecb613]">
                {activeIdx + 1} / {count} · {activeItem.title}
              </span>
              <button
                type="button"
                aria-label="Cerrar lightbox"
                onClick={() => setLightboxOpen(false)}
                className="rounded-[2px] p-1 text-[#F4F1EA]/80 hover:text-[#ecb613]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative max-h-[72vh] overflow-hidden bg-black">
              <img
                src={activeItem.src}
                alt={activeItem.alt}
                className="mx-auto max-h-[72vh] w-auto object-contain"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#BDBAB3]">
              <p>{activeItem.caption || activeItem.alt}</p>
              <a
                href="https://drive.google.com/drive/u/1/folders/1rPxwYyY-evLP-ayAhTBDaZ7Ws03rgFPJ"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] text-[#ecb613] hover:underline"
              >
                Ver las 24 fotos oficiales en EPK →
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
