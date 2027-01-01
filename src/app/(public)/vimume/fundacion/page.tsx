'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Brain, Heart, Landmark } from 'lucide-react';
import { ROUTES } from '@/lib/routes';
import { TARIFA_BASE_SOLISTA_EUR } from '@/lib/constants/ear-os-ssot';
import { VimumeClinicalPortal } from '@/components/vimume/VimumeClinicalPortal';
import VimumeFiscalCertificateModal from '@/components/vimume/VimumeFiscalCertificateModal';

const PILLARS = [
  {
    title: 'Memoria e Identidad',
    icon: Landmark,
    content:
      'Preservamos la historia viva de cada residente a través de su mapa sonoro y canciones significativas.',
  },
  {
    title: 'Marco Científico',
    icon: Brain,
    content:
      'Intervenciones basadas en neuropsicología y estimulación auditiva calibrada para entornos sociosanitarios.',
  },
  {
    title: 'Relación Humana',
    icon: Heart,
    content:
      'Acompañamiento digno, cercano y profesional junto a familias, equipos médicos y residencias.',
  },
] as const;

export default function FundacionPage(): React.JSX.Element {
  return (
    <main className="spector-root min-h-screen w-full overflow-x-clip bg-[#FFFFFF] text-[#050609] pt-24 pb-24 px-5 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl space-y-12">
        <header className="space-y-4 border-b border-black/10 pb-8 max-w-4xl">
          <p className="spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
            VIMUME · Fundación e Impacto Social
          </p>
          <h1 className="text-[36px] sm:text-[54px] font-semibold leading-[1.0] tracking-[-0.04em] text-[#050609]">
            El fundamento de la <span className="text-[#E5412D]">dignidad sonora</span>.
          </h1>
          <p className="text-base sm:text-lg text-[#050609]/75 max-w-2xl">
            Financiada en parte con el 10 % de cada contratación de Productora EAR y abierta a mecenazgo con deducción fiscal Ley 49/2002 (Modelo 182 AEAT).
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <VimumeFiscalCertificateModal
              triggerLabel="Emitir certificado fiscal (Modelo 182)"
              initialAmount={TARIFA_BASE_SOLISTA_EUR}
              centerName="Fundación VIMUME"
            />
            <Link
              href={ROUTES.blogInvestigacion}
              className="spector-mono inline-flex min-h-[42px] items-center gap-2 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-4 py-2 text-xs uppercase tracking-[0.06em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D]"
            >
              <span>Ver investigación</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PILLARS.map((p) => {
            const Icon = p.icon;
            return (
              <article
                key={p.title}
                className="rounded-[2px] border border-black/12 bg-[#F9F9F9] p-6 space-y-3"
              >
                <Icon className="h-5 w-5 text-[#E5412D]" aria-hidden="true" />
                <h2 className="text-xl font-semibold text-[#050609]">{p.title}</h2>
                <p className="text-sm leading-relaxed text-[#050609]/75">{p.content}</p>
              </article>
            );
          })}
        </section>

        <section className="rounded-[2px] border border-black/12 bg-[#FFFFFF] p-4 sm:p-6 space-y-4">
          <div className="border-b border-black/10 pb-3">
            <p className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#E5412D]">
              Portal clínico y simulador fiscal
            </p>
            <h2 className="text-2xl font-semibold text-[#050609]">
              Colaboración, mecenazgo e impacto verificable
            </h2>
          </div>
          <VimumeClinicalPortal />
        </section>
      </div>
    </main>
  );
}
