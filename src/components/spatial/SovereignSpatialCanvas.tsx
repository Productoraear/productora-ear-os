'use client';

import React, { useEffect, useRef } from 'react';
import type {
  AcousticWorkerInbound,
  AcousticWorkerOutbound,
} from '@/components/sclass/acousticDispersion.worker';

export interface SovereignSpatialCanvasProps {
  /** Número de partículas. Se acota a 24..120 para acotar el presupuesto de CPU. */
  count?: number;
  /** Canales RGB "r,g,b" del color de las partículas. Por defecto Oro Mate. */
  rgb?: string;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
}

const MIN_PARTICLES = 24;
const MAX_PARTICLES = 120;
const POINTER_RADIUS = 120;
const POINTER_FORCE = 0.6;
const MAX_DPR = 2;
const SCROLL_DRIFT = 0.15;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function clampCount(count: number): number {
  return Math.min(MAX_PARTICLES, Math.max(MIN_PARTICLES, Math.round(count)));
}

function supportsOffscreenWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function'
  );
}

/**
 * Capa 0 · Lienzo volumétrico 2D sobre #030305.
 * - Desacopla partículas en Web Worker con `OffscreenCanvas` (`transferControlToOffscreen`),
 *   con fallback limpio al hilo principal si el navegador no soporta OffscreenCanvas.
 * - Pausa el bucle rAF fuera de viewport (IntersectionObserver) y en pestaña oculta (`visibilitychange`).
 * - `prefers-reduced-motion`: no arranca rAF y CSS (`motion-reduce:`) muestra un degradado estático.
 * - Solo escribe en canvas; ningún cambio de geometría del DOM (CLS 0).
 */
export default function SovereignSpatialCanvas({
  count = 80,
  rgb = '236,182,19',
  className,
}: SovereignSpatialCanvasProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const host = canvasHostRef.current;
    if (!container || !host) return undefined;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return undefined;

    const total = clampCount(count);
    let disposed = false;
    let worker: Worker | null = null;
    let activeCanvas: HTMLCanvasElement | null = null;
    let fallbackCanvas: HTMLCanvasElement | null = null;
    let cleanupWorkerListeners: (() => void) | null = null;
    let cleanupFallback: (() => void) | null = null;

    const createManagedCanvas = (): HTMLCanvasElement => {
      const el = document.createElement('canvas');
      el.setAttribute('aria-hidden', 'true');
      el.className = 'absolute inset-0 h-full w-full motion-reduce:hidden';
      host.replaceChildren(el);
      return el;
    };

    const startMainThreadFallback = (): void => {
      if (disposed) return;
      const canvas = createManagedCanvas();
      fallbackCanvas = canvas;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const pointer = { x: 0, y: 0, active: false };
      let width = 1;
      let height = 1;
      let particles: Particle[] = [];
      let scrollOffset = window.scrollY;
      let frame = 0;
      let running = false;
      let inView = false;

      const createParticles = (): Particle[] => {
        const list: Particle[] = [];
        for (let i = 0; i < total; i += 1) {
          list.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.18,
            vy: -0.05 - Math.random() * 0.16,
            r: 0.6 + Math.random() * 1.4,
            a: 0.15 + Math.random() * 0.45,
          });
        }
        return list;
      };

      const paint = (): void => {
        ctx.clearRect(0, 0, width, height);
        for (const p of particles) {
          if (pointer.active) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 0 && dist < POINTER_RADIUS) {
              const force = (1 - dist / POINTER_RADIUS) * POINTER_FORCE;
              p.x += (dx / dist) * force;
              p.y += (dy / dist) * force;
            }
          }
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -4) p.y = height + 4;
          if (p.x < -4) p.x = width + 4;
          if (p.x > width + 4) p.x = -4;

          const shiftedY = p.y - scrollOffset * SCROLL_DRIFT;
          const drawY = ((shiftedY % height) + height) % height;
          ctx.beginPath();
          ctx.arc(p.x, drawY, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb},${p.a})`;
          ctx.fill();
        }
      };

      const stop = (): void => {
        running = false;
        if (frame !== 0) {
          window.cancelAnimationFrame(frame);
          frame = 0;
        }
      };

      const tick = (): void => {
        if (!running || disposed || !inView || document.hidden) {
          stop();
          return;
        }
        paint();
        frame = window.requestAnimationFrame(tick);
      };

      const start = (): void => {
        if (running || disposed || !inView || document.hidden) return;
        running = true;
        frame = window.requestAnimationFrame(tick);
      };

      const resize = (): void => {
        const rect = container.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        canvas.width = Math.max(1, Math.round(width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        particles = createParticles();
        if (!running) paint();
      };

      const onPointerMove = (event: PointerEvent): void => {
        if (event.pointerType !== 'mouse') return;
        const rect = container.getBoundingClientRect();
        pointer.x = event.clientX - rect.left;
        pointer.y = event.clientY - rect.top;
        pointer.active = true;
      };
      const onPointerLeave = (): void => {
        pointer.active = false;
      };
      const onScroll = (): void => {
        scrollOffset = window.scrollY;
      };
      const onVisibility = (): void => {
        if (document.hidden) stop();
        else if (inView) start();
      };

      resize();

      const observer = new IntersectionObserver((entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView && !document.hidden) start();
        else stop();
      });
      observer.observe(container);

      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(container);

      container.addEventListener('pointermove', onPointerMove, { passive: true });
      container.addEventListener('pointerleave', onPointerLeave, { passive: true });
      window.addEventListener('scroll', onScroll, { passive: true });
      document.addEventListener('visibilitychange', onVisibility);

      cleanupFallback = () => {
        stop();
        observer.disconnect();
        resizeObserver.disconnect();
        container.removeEventListener('pointermove', onPointerMove);
        container.removeEventListener('pointerleave', onPointerLeave);
        window.removeEventListener('scroll', onScroll);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    };

    const teardownWorker = (): void => {
      if (cleanupWorkerListeners) {
        cleanupWorkerListeners();
        cleanupWorkerListeners = null;
      }
      if (worker) {
        try {
          worker.postMessage({ type: 'dispose' } satisfies AcousticWorkerInbound);
        } catch {
          // Worker ya cerrado
        }
        worker.terminate();
        worker = null;
      }
    };

    if (supportsOffscreenWorker()) {
      try {
        activeCanvas = createManagedCanvas();
        const offscreen = activeCanvas.transferControlToOffscreen();
        const nextWorker = new Worker(
          new URL('../sclass/acousticDispersion.worker.ts', import.meta.url),
          { type: 'module' },
        );
        worker = nextWorker;

        let inView = false;
        const rect = container.getBoundingClientRect();

        const syncWorkerAnimation = (): void => {
          if (!worker) return;
          const shouldRun = inView && !document.hidden;
          worker.postMessage({ type: 'animate', running: shouldRun } satisfies AcousticWorkerInbound);
        };

        const fallbackFromWorker = (): void => {
          if (disposed) return;
          teardownWorker();
          startMainThreadFallback();
        };

        nextWorker.addEventListener('message', (event: MessageEvent<AcousticWorkerOutbound>) => {
          if (disposed) return;
          if (event.data.type === 'ready') {
            syncWorkerAnimation();
          } else if (event.data.type === 'unsupported' || event.data.type === 'error') {
            fallbackFromWorker();
          }
        });

        nextWorker.addEventListener('error', () => {
          fallbackFromWorker();
        });

        const initMsg: AcousticWorkerInbound = {
          type: 'init',
          canvas: offscreen,
          mode: 'particles',
          width: Math.max(1, rect.width || container.clientWidth || 1),
          height: Math.max(1, rect.height || container.clientHeight || 1),
          devicePixelRatio: Math.min(window.devicePixelRatio || 1, MAX_DPR),
          particleCount: total,
          rgb,
          targetFps: 60,
        };
        nextWorker.postMessage(initMsg, [offscreen]);

        const onPointerMove = (event: PointerEvent): void => {
          if (!worker || event.pointerType !== 'mouse') return;
          const bounds = container.getBoundingClientRect();
          worker.postMessage({
            type: 'pointer',
            x: event.clientX - bounds.left,
            y: event.clientY - bounds.top,
            active: true,
          } satisfies AcousticWorkerInbound);
        };
        const onPointerLeave = (): void => {
          if (!worker) return;
          worker.postMessage({
            type: 'pointer',
            x: 0,
            y: 0,
            active: false,
          } satisfies AcousticWorkerInbound);
        };
        const onScroll = (): void => {
          if (!worker) return;
          worker.postMessage({
            type: 'scroll',
            scrollY: window.scrollY,
          } satisfies AcousticWorkerInbound);
        };
        const onVisibility = (): void => {
          syncWorkerAnimation();
        };

        const observer = new IntersectionObserver((entries) => {
          inView = entries.some((entry) => entry.isIntersecting);
          syncWorkerAnimation();
        });
        observer.observe(container);

        const resizeObserver = new ResizeObserver(() => {
          if (!worker) return;
          const nextRect = container.getBoundingClientRect();
          worker.postMessage({
            type: 'resize',
            width: Math.max(1, nextRect.width),
            height: Math.max(1, nextRect.height),
            devicePixelRatio: Math.min(window.devicePixelRatio || 1, MAX_DPR),
          } satisfies AcousticWorkerInbound);
        });
        resizeObserver.observe(container);

        container.addEventListener('pointermove', onPointerMove, { passive: true });
        container.addEventListener('pointerleave', onPointerLeave, { passive: true });
        window.addEventListener('scroll', onScroll, { passive: true });
        document.addEventListener('visibilitychange', onVisibility);

        cleanupWorkerListeners = () => {
          observer.disconnect();
          resizeObserver.disconnect();
          container.removeEventListener('pointermove', onPointerMove);
          container.removeEventListener('pointerleave', onPointerLeave);
          window.removeEventListener('scroll', onScroll);
          document.removeEventListener('visibilitychange', onVisibility);
        };
      } catch {
        teardownWorker();
        startMainThreadFallback();
      }
    } else {
      startMainThreadFallback();
    }

    return () => {
      disposed = true;
      teardownWorker();
      if (cleanupFallback) {
        cleanupFallback();
        cleanupFallback = null;
      }
      if (activeCanvas) {
        activeCanvas.remove();
      }
      if (fallbackCanvas) {
        fallbackCanvas.remove();
      }
    };
  }, [count, rgb]);

  return (
    <div ref={containerRef} className={`absolute inset-0 z-0 overflow-hidden bg-[#030305] ${className ?? ''}`}>
      <div
        aria-hidden="true"
        className="absolute inset-0 hidden bg-[radial-gradient(ellipse_at_top,rgba(236,182,19,0.18),#030305_70%)] motion-reduce:block"
      />
      <div ref={canvasHostRef} aria-hidden="true" className="absolute inset-0 h-full w-full motion-reduce:hidden" />
    </div>
  );
}
