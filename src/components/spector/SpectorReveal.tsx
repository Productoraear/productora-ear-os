'use client';

import React, { useEffect, useRef, useState } from 'react';

interface SpectorRevealProps {
  readonly children: React.ReactNode;
  readonly className?: string;
  readonly immediate?: boolean;
  readonly delayMs?: number;
  readonly variant?: 'default' | 'sweep';
}

export function SpectorReveal({
  children,
  className = '',
  immediate = false,
  delayMs = 0,
  variant = 'default',
}: SpectorRevealProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState<boolean>(immediate);

  useEffect(() => {
    if (immediate) {
      setRevealed(true);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setRevealed(true);
      return;
    }

    const node = ref.current;
    if (!node) return;

    const rect = node.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.96) {
      setRevealed(true);
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -30px 0px' },
    );

    observer.observe(node);
    const safetyTimer = window.setTimeout(() => {
      if (ref.current) {
        const r = ref.current.getBoundingClientRect();
        if (r.top <= window.innerHeight * 1.1) {
          setRevealed(true);
        }
      }
    }, 900);

    return () => {
      observer.disconnect();
      window.clearTimeout(safetyTimer);
    };
  }, [immediate]);

  return (
    <div
      ref={ref}
      data-spector-reveal="true"
      data-spector-revealed={revealed ? 'true' : 'false'}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`${variant === 'sweep' ? 'spector-sweep' : 'spector-reveal'} ${className}`}
    >
      {children}
    </div>
  );
}
