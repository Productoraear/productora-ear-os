'use client';

import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

export function SpectorAmbientCanvas(): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let width = 0;
    let height = 0;
    let pointerX = 0.72;
    let pointerY = 0.38;
    let scrollFactor = 0;
    let rafId: number | null = null;
    let isVisible = true;
    let isTabActive = typeof document === 'undefined' || document.visibilityState === 'visible';
    let isReduced = reducedMotionQuery?.matches ?? false;

    const particles: Particle[] = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      vx: (((i % 5) - 2) * 0.00018) || 0.00012,
      vy: (((i % 7) - 3) * 0.00014) || -0.0001,
      r: 1.2 + (i % 3) * 0.7,
      alpha: 0.14 + (i % 4) * 0.06,
    }));

    const resize = () => {
      const parent = canvas.parentElement;
      const rect = parent ? parent.getBoundingClientRect() : canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      const cx = width * (pointerX * 0.6 + 0.25);
      const cy = height * Math.min(0.85, Math.max(0.15, pointerY + scrollFactor * 0.12));
      const radius = Math.max(width, height) * 0.55;

      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      grad.addColorStop(0, 'rgba(229, 65, 45, 0.26)');
      grad.addColorStop(0.45, 'rgba(229, 65, 45, 0.08)');
      grad.addColorStop(1, 'rgba(5, 6, 9, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      for (const p of particles) {
        if (!isReduced) {
          p.x = (p.x + p.vx + 1) % 1;
          p.y = (p.y + p.vy + 1) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(242, 242, 242, ${p.alpha})`;
        ctx.fill();
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = () => {
      if (isReduced || !isVisible || !isTabActive) {
        rafId = null;
        return;
      }
      drawFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (isReduced) {
        stopLoop();
        drawFrame();
        return;
      }
      if (isVisible && isTabActive && rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      } else if ((!isVisible || !isTabActive) && rafId !== null) {
        stopLoop();
      }
    };

    const onMove = (e: MouseEvent) => {
      if (!isVisible || !isTabActive || isReduced) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        pointerY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      }
    };

    const onScroll = () => {
      scrollFactor = Math.min(1, Math.max(0, window.scrollY / 900));
    };

    const onVisibilityChange = () => {
      isTabActive = document.visibilityState === 'visible';
      syncLoop();
    };

    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      isReduced = e.matches;
      syncLoop();
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries.some((entry) => entry.isIntersecting);
              syncLoop();
            },
            { threshold: 0.01 },
          )
        : null;

    resize();
    drawFrame();
    observer?.observe(canvas);
    document.addEventListener('visibilitychange', onVisibilityChange);
    reducedMotionQuery?.addEventListener('change', onReducedMotionChange);
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    syncLoop();

    return () => {
      stopLoop();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery?.removeEventListener('change', onReducedMotionChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-spector-ambient-canvas="true"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-80"
    />
  );
}
