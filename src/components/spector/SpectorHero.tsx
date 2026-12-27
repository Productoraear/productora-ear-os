import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SpectorAmbientCanvas } from '@/components/spector/SpectorAmbientCanvas';

export interface SpectorHeroCustomConfig {
  readonly eyebrow: string;
  readonly headline: string;
  readonly accentWord: string;
  readonly lead: string;
  readonly sideTag: string;
  readonly sideBody: string;
  readonly imageSrc: string;
  readonly imageAlt: string;
  readonly primaryCta?: { readonly label: string; readonly href: string };
  readonly secondaryCta?: { readonly label: string; readonly href: string };
}

interface SpectorHeroProps {
  variant?: 'home' | 'about' | 'custom';
  custom?: SpectorHeroCustomConfig;
}

export function SpectorHero({ variant = 'home', custom }: SpectorHeroProps): React.JSX.Element {
  if (variant === 'custom' && custom) {
    return (
      <section className="relative w-full min-h-[540px] lg:h-[650px] bg-[#050609] text-[#F2F2F2] overflow-hidden flex items-center">
        <img
          src={custom.imageSrc}
          alt={custom.imageAlt}
          width={1440}
          height={650}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <SpectorAmbientCanvas />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#050609] via-[#050609]/55 to-[#050609]/40 pointer-events-none"
        />
        <div className="relative z-10 mx-auto max-w-[1440px] w-full px-6 lg:px-10 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-8 space-y-5">
              <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D]">
                {custom.eyebrow}
              </p>
              <h1 className="text-[40px] sm:text-[68px] lg:text-[108px] font-normal leading-[0.96] tracking-[-0.06em] text-[#F2F2F2]">
                {custom.headline}{' '}
                <span className="text-[#E5412D]">{custom.accentWord}</span>
              </h1>
              <p className="text-[18px] leading-[1.35] tracking-[-0.02em] text-[#F2F2F2]/85 max-w-2xl">
                {custom.lead}
              </p>
              {(custom.primaryCta || custom.secondaryCta) && (
                <div className="pt-2 flex flex-wrap gap-3">
                  {custom.primaryCta && (
                    <Link
                      href={custom.primaryCta.href}
                      className="inline-flex items-center gap-2 rounded-[2px] bg-[#E5412D] hover:bg-[#c93523] text-[#FFFFFF] px-6 py-3.5 text-[14px] font-medium transition-colors"
                    >
                      <span>{custom.primaryCta.label}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                  {custom.secondaryCta && (
                    <Link
                      href={custom.secondaryCta.href}
                      className="inline-flex items-center gap-2 rounded-[2px] border border-white/25 bg-[#050609]/65 hover:border-[#E5412D] text-[#F2F2F2] px-6 py-3.5 text-[14px] font-medium transition-colors"
                    >
                      <span>{custom.secondaryCta.label}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                </div>
              )}
            </div>
            <div className="lg:col-span-4 space-y-3 lg:border-l lg:border-[#E5412D]/70 lg:pl-6">
              <p className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#F2F2F2]/75">
                {custom.sideTag}
              </p>
              <p className="text-[16px] leading-[1.35] tracking-[-0.02em] text-[#F2F2F2]/90">
                {custom.sideBody}
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (variant === 'about') {
    return (
      <section className="relative w-full min-h-[540px] lg:h-[660px] bg-[#050609] text-[#F2F2F2] overflow-hidden flex items-center">
        <img
          src="/images/banana/finca_luxury_gala.jpg"
          alt="Producción editorial de Productora EAR en gala nocturna"
          width={1440}
          height={660}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-50 grayscale"
        />
        <SpectorAmbientCanvas />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 w-1/2 bg-[#E5412D]/45 mix-blend-multiply pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#050609] via-[#050609]/45 to-[#050609]/30 pointer-events-none"
        />

        <div className="relative z-10 mx-auto max-w-[1440px] w-full px-6 lg:px-10 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-8 space-y-5">
              <p className="text-[18px] leading-[1.2] tracking-[-0.03em] text-[#F2F2F2]/90 max-w-md">
                Damos forma a la experiencia. Después construimos la producción entera a su alrededor.
              </p>
              <h1 className="text-[44px] sm:text-[72px] lg:text-[120px] font-normal leading-[1.0] tracking-[-0.06em] text-[#F2F2F2]">
                SOMOS <span className="text-[#E5412D]">EAR</span>
              </h1>
            </div>

            <div className="lg:col-span-4 space-y-4 lg:border-l lg:border-[#E5412D]/70 lg:pl-6">
              <p className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#F2F2F2]/80">
                Hub Méntrida · Madrid · 52 Provincias
              </p>
              <p className="text-[18px] leading-[1.25] tracking-[-0.04em] text-[#F2F2F2]">
                Productora independiente de música en directo, sonido profesional y red verificada de eventos en toda España.
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="relative w-full min-h-[600px] lg:min-h-[680px] bg-[#050609] text-[#F2F2F2] overflow-hidden flex flex-col justify-between">
      <img
        src="/images/banana/mariachi_gala_sunset.jpg"
        alt="Actuación en directo de gala al atardecer con Productora EAR"
        width={1440}
        height={680}
        className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
      />
      <SpectorAmbientCanvas />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#050609]/80 via-[#050609]/35 to-[#050609] pointer-events-none"
      />

      <div className="relative z-10 mx-auto max-w-[1440px] w-full px-6 lg:px-10 pt-10 lg:pt-14 grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-6 space-y-3">
          <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D]">
            Productora Independiente · España
          </p>
          <p className="text-[22px] sm:text-[28px] font-medium leading-[1.15] tracking-[-0.04em] text-[#F2F2F2]">
            Agencia de Eventos &amp; Directo
          </p>
          <p className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#F2F2F2]/75">
            Hub Méntrida · Madrid · Cobertura en 52 provincias
          </p>
        </div>

        <div className="md:col-span-6 md:border-l md:border-[#E5412D]/70 md:pl-6 flex flex-col justify-between gap-4">
          <ul className="space-y-1 text-[18px] leading-[1.2] tracking-[-0.04em] text-[#F2F2F2]">
            <li>Música en Directo</li>
            <li>Sonido Profesional</li>
            <li>Fincas y Bodas</li>
            <li>Ayuntamientos y Empresas</li>
          </ul>
          <p className="spector-mono text-[12px] text-[#F2F2F2]/75">
            Solista desde 350 € · 100 km incluidos · Centralita +34 693 693 048
          </p>
        </div>
      </div>

      <div className="relative z-10 mx-auto max-w-[1440px] w-full px-6 lg:px-10 pb-24 sm:pb-10 lg:pb-12 pt-10 sm:pt-12">
        <h1 className="text-[34px] sm:text-[76px] lg:text-[120px] font-normal leading-[0.95] tracking-[-0.06em] text-[#F2F2F2] max-w-6xl">
          <span className="text-[#E5412D]">EVENTOS QUE</span>{' '}
          NO PASAN DESAPERCIBIDOS
        </h1>
        <p className="mt-5 max-w-2xl text-[18px] leading-[1.4] tracking-[-0.02em] text-[#F2F2F2]/85">
          Música en directo, fincas y producción técnica coordinados sin intermediarios en toda España.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link
            href="/presupuesto"
            className="inline-flex items-center gap-2.5 rounded-[2px] bg-[#E5412D] hover:bg-[#c93523] text-[#FFFFFF] px-6 py-3.5 text-[14px] font-medium tracking-[-0.01em] transition-colors"
          >
            <span>Calcular presupuesto</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/proveedores"
            className="inline-flex items-center gap-2.5 rounded-[2px] border border-white/25 bg-[#050609]/60 hover:border-[#E5412D] text-[#F2F2F2] px-6 py-3.5 text-[14px] font-medium tracking-[-0.01em] transition-colors"
          >
            <span>Explorar proveedores</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
