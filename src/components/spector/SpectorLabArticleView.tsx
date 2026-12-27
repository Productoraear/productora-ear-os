import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { SpectorNavbar } from './SpectorNavbar';
import { SpectorFooter } from './SpectorFooter';
import { SPECTOR_LAB_ARTICLES, type LabArticle } from './SpectorLabCatalog';

interface SpectorLabArticleViewProps {
  article: LabArticle;
}

export function SpectorLabArticleView({ article }: SpectorLabArticleViewProps): React.JSX.Element {
  const moreLabs = SPECTOR_LAB_ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3);

  return (
    <div className="spector-root pt-24 min-h-screen bg-[#FFFFFF] text-[#262A2D]">
      <SpectorNavbar activePath="/lab" />

      <main className="mx-auto max-w-[1440px] px-6 lg:px-10 py-14 lg:py-20 space-y-20">
        <div className="space-y-6 border-b border-black/10 pb-12">
          <Link
            href="/lab"
            className="inline-flex items-center gap-2 spector-mono text-[12px] uppercase tracking-[0.06em] text-[#262A2D]/70 hover:text-[#E5412D]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Volver a Guías EAR
          </Link>

          <div className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#E5412D]">
            {article.date} · {article.category} · {article.readTime}
          </div>

          <h1 className="text-[36px] sm:text-[58px] lg:text-[84px] font-normal leading-[1.0] tracking-[-0.05em] text-[#262A2D] max-w-5xl">
            {article.title}
          </h1>

          <p className="text-[20px] leading-[1.35] tracking-[-0.03em] text-[#262A2D]/75 max-w-3xl">
            {article.excerpt}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-28 border border-black/10 bg-[#F9F9F9] p-6">
            <h2 className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D]">
              Overview
            </h2>
            <ul className="space-y-3 text-[15px] leading-[1.4] text-[#262A2D]/80">
              {article.overview.map((point) => (
                <li key={point} className="border-t border-black/10 pt-3 first:border-t-0 first:pt-0">
                  {point}
                </li>
              ))}
            </ul>
            <div className="border-t border-black/10 pt-4 space-y-2">
              <p className="spector-mono text-[11px] uppercase tracking-[0.06em] text-[#262A2D]/65">
                Centralita directa
              </p>
              <p className="spector-mono text-[13px] text-[#262A2D]">{CENTRALITA_EAR_OS}</p>
              <Link
                href="/presupuesto"
                className="inline-flex items-center gap-2 text-[14px] font-medium text-[#E5412D] hover:underline pt-1"
              >
                Calcular presupuesto <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </aside>

          <article className="lg:col-span-8 space-y-12">
            {article.sections.map((sec) => (
              <section key={sec.id} id={sec.id} className="space-y-4">
                <h2 className="text-[26px] sm:text-[34px] font-normal leading-[1.1] tracking-[-0.04em] normal-case text-[#262A2D]">
                  {sec.heading}
                </h2>
                {sec.paragraphs.map((p) => (
                  <p key={p} className="text-[18px] leading-[1.55] tracking-[-0.01em] text-[#262A2D]/80">
                    {p}
                  </p>
                ))}
              </section>
            ))}
          </article>
        </div>

        <section className="border-t border-black/10 pt-16 space-y-10" data-spector-section="more-labs">
          <h2 className="text-[36px] sm:text-[60px] lg:text-[90px] font-normal leading-[0.97] tracking-[-0.05em] uppercase text-[#ADADAD]">
            MÁS GUÍAS
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {moreLabs.map((item) => (
              <Link
                key={item.slug}
                href={`/lab/${item.slug}`}
                className="group border border-black/15 p-6 space-y-4 hover:border-[#E5412D] transition-colors"
              >
                <div className="spector-mono text-[11px] uppercase tracking-[0.06em] text-[#E5412D]">
                  {item.date} · {item.category}
                </div>
                <div className="text-[22px] font-normal leading-[1.15] tracking-[-0.03em] text-[#262A2D] group-hover:text-[#E5412D]">
                  {item.title}
                </div>
                <span className="inline-flex items-center gap-1.5 spector-mono text-[11px] uppercase tracking-[0.06em]">
                  Leer <ArrowRight className="w-3.5 h-3.5 text-[#E5412D]" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <SpectorFooter sourceRoute={`/lab/${article.slug}`} />
    </div>
  );
}
