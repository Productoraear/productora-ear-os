'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, Users } from 'lucide-react';
import { MariachiCopyPhoneButton } from './MariachiCopyPhoneButton';

const ACTS: ReadonlyArray<{ readonly id: string; readonly num: string; readonly label: string }> = [
  { id: 'acto-01', num: '01', label: 'Promesa' },
  { id: 'acto-02', num: '02', label: 'Packs' },
  { id: 'acto-03', num: '03', label: 'Garantía' },
  { id: 'acto-04', num: '04', label: 'Prueba Social' },
];

export function MariachiActProgressNav(): React.JSX.Element {
  const [progress, setProgress] = useState(0);
  const [activeId, setActiveId] = useState('acto-01');

  useEffect(() => {
    const updateScroll = (): void => {
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / scrollable));
      setProgress(ratio);

      let current = 'acto-01';
      for (const act of ACTS) {
        const el = document.getElementById(act.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.38) {
          current = act.id;
        }
      }
      setActiveId(current);
    };

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    return () => window.removeEventListener('scroll', updateScroll);
  }, []);

  return (
    <div
      className="sticky top-14 sm:top-16 z-30 w-full border-b border-black/10 bg-[#FFFFFF]/95"
      style={{ backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
      data-mariachi-act-nav="true"
    >
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-10">
        <nav aria-label="Recorrido por actos" className="flex items-center gap-1 sm:gap-2 overflow-x-auto min-w-0">
          {ACTS.map((act) => {
            const isActive = activeId === act.id;
            return (
              <a
                key={act.id}
                href={`#${act.id}`}
                className={`spector-mono inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-[11px] uppercase tracking-[0.06em] whitespace-nowrap transition-colors duration-[280ms] ${
                  isActive
                    ? 'bg-[#E5412D] text-[#FFFFFF]'
                    : 'text-[#52565E] hover:bg-[#F9F9F9] hover:text-[#050609]'
                }`}
              >
                <span className={isActive ? 'text-[#FFFFFF]/90' : 'text-[#E5412D]'}>{act.num}</span>
                <span>{act.label}</span>
              </a>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          <Link
            href="/mariachis/unirse"
            className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-3 py-1.5 text-[11px] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D] transition-colors whitespace-nowrap"
          >
            <Users className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
            <span>Únete (0 €)</span>
          </Link>
          <Link
            href="/studio/artist"
            className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-1.5 text-[11px] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D] transition-colors whitespace-nowrap"
          >
            <Lock className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
            <span>Área Artistas</span>
          </Link>
          <MariachiCopyPhoneButton variant="compact" />
        </div>
      </div>

      {/* GPU-only scroll progress bar */}
      <div className="h-[2px] w-full bg-black/10 overflow-hidden" aria-hidden="true">
        <div
          className="h-full w-full origin-left bg-[#E5412D]"
          style={{
            transform: `scaleX(${progress.toFixed(4)})`,
            transition: 'transform 0.28s cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        />
      </div>
    </div>
  );
}
