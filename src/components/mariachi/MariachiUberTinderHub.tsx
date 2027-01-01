'use client';

import React, { useState } from 'react';
import { Navigation, Sparkles } from 'lucide-react';
import MariachiDispatchConsole from '@/components/mariachi/MariachiDispatchConsole';
import MariachiTinderDiscovery from '@/components/mariachi/MariachiTinderDiscovery';

type MariachiModeTab = 'uber' | 'tinder';

export function MariachiUberTinderHub(): React.JSX.Element {
  const [tab, setTab] = useState<MariachiModeTab>('uber');

  return (
    <div data-mariachi-hub="true" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 pb-4">
        <div>
          <p className="spector-mono text-[11px] uppercase tracking-[0.1em] text-[#E5412D]">
            Reserva interactiva · 2 modos
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#050609]">
            Cotiza al momento o descubre tu formato
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Modos de elección de mariachi"
          className="inline-flex items-center rounded-[2px] border border-black/15 bg-[#FFFFFF] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'uber'}
            onClick={() => setTab('uber')}
            className={`spector-mono inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
              tab === 'uber'
                ? 'bg-[#050609] text-[#FFFFFF]'
                : 'text-[#050609]/75 hover:text-[#E5412D]'
            }`}
          >
            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Modo Uber · Cotizador y Tracking</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tinder'}
            onClick={() => setTab('tinder')}
            className={`spector-mono inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
              tab === 'tinder'
                ? 'bg-[#050609] text-[#FFFFFF]'
                : 'text-[#050609]/75 hover:text-[#E5412D]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Modo Tinder · Match de Formato</span>
          </button>
        </div>
      </div>

      <div className="rounded-[2px] border border-black/10 bg-[#FFFFFF] p-2 sm:p-4 overflow-x-clip">
        {tab === 'uber' ? <MariachiDispatchConsole /> : <MariachiTinderDiscovery />}
      </div>
    </div>
  );
}
