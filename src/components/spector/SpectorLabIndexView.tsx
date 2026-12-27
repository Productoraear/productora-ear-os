import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SpectorNavbar } from './SpectorNavbar';
import { SpectorFooter } from './SpectorFooter';
import { SPECTOR_LAB_ARTICLES } from './SpectorLabCatalog';

export function SpectorLabIndexView(): React.JSX.Element {
  return (
    <div className="spector-root pt-24 min-h-screen bg-[#FFFFFF] text-[#262A2D]">
      <SpectorNavbar activePath="/lab" />

      <main className="mx-auto max-w-[1440px] px-6 lg:px-10 py-16 lg:py-24 space-y-16">
        <header className="text-center space-y-5 border-b border-black/10 pb-14">
          <h1 className="text-[48px] sm:text-[84px] lg:text-[120px] font-normal leading-[0.95] tracking-[-0.06em] uppercase text-[#262A2D]">
            GUÍAS <span className="text-[#E5412D]">EAR</span>
          </h1>
          <p className="text-[18px] sm:text-[22px] leading-[1.3] tracking-[-0.03em] text-[#262A2D]/75 max-w-2xl mx-auto">
            Criterio real de producción, sonido y eventos en directo. Guías prácticas de Productora EAR sin relleno.
          </p>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-12" aria-label="Artículos de Guías EAR">
          {SPECTOR_LAB_ARTICLES.map((article, idx) => (
            <Link
              key={article.slug}
              href={`/lab/${article.slug}`}
              className={`group block border-t border-black/15 pt-8 pb-4 space-y-5 ${
                idx === 0 ? 'md:col-span-2' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-4 spector-mono text-[12px] uppercase tracking-[0.06em] text-[#262A2D]/65">
                <span className="inline-flex items-center gap-2">
                  <span className="text-[#E5412D]">✳</span>
                  {article.date} · {article.category}
                </span>
                <span>{article.readTime}</span>
              </div>

              <div className="space-y-3">
                <h2
                  className={`${
                    idx === 0
                      ? 'text-[32px] sm:text-[52px] lg:text-[64px]'
                      : 'text-[26px] sm:text-[34px]'
                  } font-normal leading-[1.05] tracking-[-0.04em] normal-case text-[#262A2D] group-hover:text-[#E5412D] transition-colors`}
                >
                  {article.title}
                </h2>
                <p className="text-[18px] leading-[1.4] tracking-[-0.02em] text-[#262A2D]/75 max-w-3xl">
                  {article.excerpt}
                </p>
              </div>

              <span className="inline-flex items-center gap-2 spector-mono text-[12px] uppercase tracking-[0.06em] text-[#262A2D] group-hover:text-[#E5412D]">
                Leer nota <ArrowRight className="w-4 h-4 text-[#E5412D]" />
              </span>
            </Link>
          ))}
        </section>
      </main>

      <SpectorFooter sourceRoute="/lab" />
    </div>
  );
}
