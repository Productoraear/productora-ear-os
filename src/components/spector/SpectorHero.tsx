import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

interface SpectorHeroProps {
  variant: 'home' | 'about';
}

export function SpectorHero({ variant }: SpectorHeroProps): React.JSX.Element {
  if (variant === 'about') {
    return (
      <section className="relative w-full min-h-[540px] lg:h-[660px] bg-[#050609] text-[#F2F2F2] overflow-hidden flex items-center">
        <img
          src="/images/banana/finca_luxury_gala.jpg"
          alt="Producción editorial de Productora EAR en gala nocturna"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-50 grayscale"
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 w-1/2 bg-[#F94137]/45 mix-blend-multiply pointer-events-none"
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
                SOMOS <span className="text-[#F94137]">EAR</span>
              </h1>
            </div>

            <div className="lg:col-span-4 space-y-4 lg:border-l lg:border-[#F94137]/70 lg:pl-6">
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
        className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#050609]/80 via-[#050609]/35 to-[#050609] pointer-events-none"
      />

      <div className="relative z-10 mx-auto max-w-[1440px] w-full px-6 lg:px-10 pt-10 lg:pt-14 grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-6 space-y-3">
          <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137]">
            Productora Independiente · España
          </p>
          <p className="text-[22px] sm:text-[28px] font-medium leading-[1.15] tracking-[-0.04em] text-[#F2F2F2]">
            Agencia de Eventos &amp; Directo
          </p>
          <p className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#F2F2F2]/75">
            Hub Méntrida · Madrid · Cobertura en 52 provincias
          </p>
        </div>

        <div className="md:col-span-6 md:border-l md:border-[#F94137]/70 md:pl-6 flex flex-col justify-between gap-4">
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

      <div className="relative z-10 mx-auto max-w-[1440px] w-full px-6 lg:px-10 pb-10 lg:pb-12 pt-12">
        <h1 className="text-[34px] sm:text-[76px] lg:text-[120px] font-normal leading-[0.95] tracking-[-0.06em] text-[#F2F2F2] max-w-6xl">
          <span className="text-[#F94137]">EVENTOS QUE</span>{' '}
          NO PASAN DESAPERCIBIDOS
        </h1>

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link
            href="/presupuesto"
            className="inline-flex items-center gap-2.5 bg-[#F94137] hover:bg-[#e1372d] text-[#FFFFFF] px-6 py-3.5 text-[14px] font-medium tracking-[-0.01em] transition-colors"
          >
            <span>Calcular presupuesto</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/proveedores"
            className="inline-flex items-center gap-2.5 border border-white/25 bg-[#050609]/60 hover:border-[#F94137] text-[#F2F2F2] px-6 py-3.5 text-[14px] font-medium tracking-[-0.01em] transition-colors"
          >
            <span>Explorar proveedores</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
