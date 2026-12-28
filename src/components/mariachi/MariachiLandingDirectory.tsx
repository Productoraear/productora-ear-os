import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { MARIACHI_LANDINGS } from '@/lib/mariachi/mariachiLandingCatalog';

export default function MariachiLandingDirectory(): React.JSX.Element {
  return (
    <div id="ocasiones" className="space-y-8">
      <div className="mx-auto max-w-3xl space-y-3 text-center">
        <div className="spector-mono inline-flex items-center gap-2 rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/10 px-4 py-1.5 text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          Guías por ocasión
        </div>
        <h2 className="text-[32px] sm:text-[48px] font-semibold tracking-[-0.04em] leading-[1.05] text-[#262A2D]">
          Elige tu momento
        </h2>
        <p className="text-[15px] text-[#262A2D]/70">
          Cada celebración tiene su formato recomendado, repertorio ideal y presupuesto transparente.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MARIACHI_LANDINGS.map((landing) => (
          <Link
            key={landing.slug}
            href={`/mariachis/${landing.slug}`}
            className="spector-card-hover group flex flex-col justify-between gap-6 rounded-[2px] border border-black/15 bg-[#FFFFFF] p-6"
          >
            <div className="space-y-2">
              <span className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#E5412D]">
                {landing.navLabel}
              </span>
              <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#262A2D] group-hover:text-[#E5412D] transition-colors">
                {landing.h1}
              </h3>
              <p className="line-clamp-3 text-[14px] leading-[1.5] text-[#262A2D]/70">
                {landing.heroSubheadline}
              </p>
            </div>
            <span className="spector-mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] text-[#262A2D] group-hover:text-[#E5412D] transition-colors">
              Ver guía y reservar
              <ArrowUpRight className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
