'use client';

import React, { useEffect, useRef, useState } from 'react';

interface GpuParallaxLayerProps {
  children: React.ReactNode;
  speed?: number;
  className?: string;
}

/**
 * Capa Parallax composited-only (GPU): anima exclusivamente `transform: translate3d`
 * y `opacity`, se pausa fuera del viewport con `IntersectionObserver` y se desactiva
 * con `prefers-reduced-motion: reduce`.
 */
export function GpuParallaxLayer({
  children,
  speed = 0.08,
  className = '',
}: GpuParallaxLayerProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) {
      el.style.transform = 'translate3d(0, 0, 0)';
      return;
    }

    let inView = false;
    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      if (!inView || reducedMotion.matches) return;
      const rect = el.getBoundingClientRect();
      const viewportCenter = window.innerHeight * 0.5;
      const elementCenter = rect.top + rect.height * 0.5;
      const offsetY = Math.round((viewportCenter - elementCenter) * speed * 100) / 100;
      el.style.transform = `translate3d(0, ${offsetY}px, 0)`;
    };

    const onScroll = () => {
      if (!inView || rafId !== null) return;
      rafId = requestAnimationFrame(update);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        setIsActive(inView);
        if (inView) {
          onScroll();
        }
      },
      { threshold: 0.01 },
    );

    observer.observe(el);
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [speed]);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        willChange: isActive ? 'transform' : 'auto',
        transform: 'translate3d(0, 0, 0)',
      }}
    >
      {children}
    </div>
  );
}

interface SovereignTabularCounterProps {
  value: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Contador animado con `tabular-nums` y ancho reservado (CLS = 0.000).
 * Disparo único al entrar en viewport y valor final instantáneo en `prefers-reduced-motion`.
 */
export function SovereignTabularCounter({
  value,
  suffix = '',
  prefix = '',
  durationMs = 900,
  className = '',
}: SovereignTabularCounterProps): React.JSX.Element {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [displayValue, setDisplayValue] = useState<number>(value);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) {
      setDisplayValue(value);
      return;
    }

    let rafId: number | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (hasAnimatedRef.current) return;
        if (!entries.some((e) => e.isIntersecting)) return;
        hasAnimatedRef.current = true;
        observer.disconnect();

        const start = performance.now();
        const tick = (now: number) => {
          const progress = Math.min((now - start) / durationMs, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          setDisplayValue(Math.round(value * eased));
          if (progress < 1) {
            rafId = requestAnimationFrame(tick);
          }
        };
        rafId = requestAnimationFrame(tick);
      },
      { threshold: 0.2 },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [value, durationMs]);

  return (
    <span
      ref={ref}
      className={`inline-block tabular-nums ${className}`}
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      {prefix}
      {displayValue.toLocaleString('es-ES')}
      {suffix}
    </span>
  );
}
