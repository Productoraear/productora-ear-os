'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, CheckCircle2, Clock, Heart, Shield } from 'lucide-react';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { BodasCopyPhoneButton } from '@/components/bodas/BodasCopyPhoneButton';

const GUIDE_CATEGORIES = [
  {
    num: '01',
    id: 'protocolo',
    title: 'Protocolo de Ceremonia',
    icon: Shield,
    desc: 'Desde la entrada hasta el cierre. Domina los tiempos clave sin depender de improvisaciones.',
    articles: 12,
  },
  {
    num: '02',
    id: 'cronogramas',
    title: 'Timing y Cronogramas',
    icon: Clock,
    desc: 'Plantillas minuto a minuto para que la boda fluya sin retrasos ni estrés logístico.',
    articles: 8,
  },
  {
    num: '03',
    id: 'proveedores',
    title: 'Criba de Proveedores',
    icon: CheckCircle2,
    desc: 'Qué preguntar antes de confirmar un músico, finca o DJ para asegurar resultado real.',
    articles: 15,
  },
  {
    num: '04',
    id: 'emocional',
    title: 'Repertorio y Emoción',
    icon: Heart,
    desc: 'Cómo elegir la música adecuada para ceremonia, cóctel, entrada y fiesta final.',
    articles: 9,
  },
] as const;

export default function GuiasNupcialesHub(): React.JSX.Element {
  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <section className="border-b border-white/10 bg-[#050609] py-16 sm:py-24">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <nav aria-label="Migas de pan" className="spector-mono mb-8 flex items-center gap-2 text-xs text-[#ADADAD]">
            <Link href="/" className="hover:text-[#F2F2F2] transition-colors">Inicio</Link>
            <span>/</span>
            <Link href="/bodas" className="hover:text-[#F2F2F2] transition-colors">Bodas</Link>
            <span>/</span>
            <span className="text-[#FFEEC8]">Guías</span>
          </nav>

          <p className="spector-mono mb-4 inline-flex items-center gap-2 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>01 / Guía práctica para parejas</span>
          </p>
          <h1 className="max-w-4xl text-[clamp(38px,5.6vw,76px)] font-semibold leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
            Organiza tu boda con método y cero dudas
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#ADADAD]">
            Manuales claros sobre tiempos, sonido, contratos y selección de proveedores para decidir con seguridad antes de firmar nada.
          </p>
        </div>
      </section>

      <section className="border-b border-black/10 bg-[#F9F9F9] py-20 text-[#262A2D]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {GUIDE_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <article
                  key={cat.id}
                  className="spector-card-hover flex h-full flex-col justify-between border border-black/12 bg-[#FFFFFF] p-6"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="spector-mono text-xs text-[#E5412D]">{cat.num} /</span>
                      <Icon className="h-5 w-5 text-[#E5412D]" aria-hidden="true" />
                    </div>
                    <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#050609]">{cat.title}</h2>
                    <p className="text-sm leading-relaxed text-[#262A2D]/75">{cat.desc}</p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-black/10 pt-4">
                    <span className="spector-mono text-[11px] uppercase text-[#262A2D]/60">
                      {cat.articles} guías
                    </span>
                    <ArrowRight className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-b border-white/10 bg-[#0D0F14] py-20 text-[#F2F2F2]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-8 px-5 sm:px-6 lg:flex-row lg:items-center lg:px-10">
          <div className="space-y-3 max-w-2xl">
            <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#FFEEC8]">
              Paso siguiente · Fianza {DEPOSITO_STRIPE_EUR} € deducible
            </p>
            <h2 className="text-3xl font-semibold tracking-[-0.03em]">
              ¿Lista la idea? Calcula tu presupuesto cerrado
            </h2>
            <p className="text-sm text-[#ADADAD]">
              Te acompañamos desde {CENTRALITA_EAR_OS} para coordinar música, espacio y proveedores en un solo documento.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/presupuesto?rol=boda"
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
            >
              Calcular presupuesto <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <BodasCopyPhoneButton variant="dark" />
          </div>
        </div>
      </section>
    </div>
  );
}
