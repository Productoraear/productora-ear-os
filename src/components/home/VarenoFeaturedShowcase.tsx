'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ScrollytellingCashTunnel } from '@/components/home/ScrollytellingCashTunnel';
import {
  HERO_VARIANTS,
  type VarenoEditorialConfig,
} from '@/lib/config/vareno-editorial-constants';

interface StudioNumbersProp {
  readonly totalProviders: number;
  readonly verifiedGeoCount: number;
  readonly totalProvinces: number;
  readonly averageRating: string;
}

interface VarenoFeaturedShowcaseProps {
  readonly config: VarenoEditorialConfig;
  readonly heroVideoSrc: string | null;
  readonly studioNumbers: StudioNumbersProp;
}

interface HomePathCard {
  readonly code: string;
  readonly title: string;
  readonly detail: string;
  readonly href: string;
  readonly cta: string;
}

const THREE_PATHS: readonly HomePathCard[] = [
  {
    code: '01 · PARTICULARES Y BODAS',
    title: 'Ceremonia, cóctel y fiesta en directo',
    detail:
      'Solistas, mariachis de gala y producción musical con tarifa cerrada por escrito, desplazamiento transparente y reserva con señal deducible.',
    href: '/bodas',
    cta: 'Ver opciones para bodas',
  },
  {
    code: '02 · FINCAS Y EMPRESAS',
    title: 'Sonido calibrado y coordinación integral',
    detail:
      'Equipo propio, microfonía profesional, planificación de espacios y red verificada de proveedores en toda España sin comisiones ocultas.',
    href: '/empresarios',
    cta: 'Ver soluciones para empresas',
  },
  {
    code: '03 · AYUNTAMIENTOS',
    title: 'Expedientes culturales listos para intervención',
    detail:
      'Contratación pública transparente, memoria técnica, factura electrónica FACe y espectáculos preparados para fiestas y programación municipal.',
    href: '/b2g',
    cta: 'Acceder al portal municipal',
  },
];

export function VarenoFeaturedShowcase({
  config,
  heroVideoSrc,
  studioNumbers,
}: VarenoFeaturedShowcaseProps): React.JSX.Element {
  const heroCopy = HERO_VARIANTS[config.heroVariant].es;

  return (
    <div className="bg-[#080807] text-[#FFFBF2]">
      {/* 01 · HERO PRINCIPAL (1 H1 · 1 CTA principal) */}
      <section
        id="hero-principal"
        aria-label="Productora EAR · Escaparate Principal"
        className="relative min-h-[min(calc(100dvh-156px),540px)] w-full overflow-hidden border-b border-white/10 bg-[#080807]"
      >
        <div className="absolute inset-0">
          <img
            src="/images/edwin-agudelo/edwin-agudelo-evento-corporativo-madrid-01.webp"
            alt="Producción musical y eventos de gala Productora EAR"
            width={1920}
            height={1080}
            className="h-full w-full object-cover object-center opacity-50"
          />
          {heroVideoSrc && (
            <video
              src={heroVideoSrc}
              autoPlay
              loop
              muted
              playsInline
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
            />
          )}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080807] via-[#080807]/55 to-[#080807]/75"
        />

        <div className="relative z-10 mx-auto flex min-h-[min(calc(100dvh-156px),540px)] max-w-[1440px] flex-col justify-between px-[20px] pt-6 pb-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
          <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.14em] text-[#FFEEC8]/85">
            <div className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#FFEEC8]" aria-hidden="true" />
              <span>Producción · Música en Vivo · {studioNumbers.totalProvinces} Provincias</span>
            </div>
            <span className="tabular-nums text-[#C9C4B8]">
              {studioNumbers.totalProviders.toLocaleString('es-ES')} proveedores · {studioNumbers.averageRating}
            </span>
          </div>

          <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-end">
            <h1 className="font-serif uppercase text-[34px] sm:text-[44px] lg:text-[50px] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
              {heroCopy.h1}
            </h1>

            <div className="space-y-5 lg:justify-self-end lg:max-w-md">
              <p className="text-base font-normal leading-relaxed text-[#C9C4B8] sm:text-lg">
                {heroCopy.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/presupuesto"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-6 py-3.5 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#080807] transition-colors hover:bg-[#FFFBF2]"
                >
                  Calcular Presupuesto
                  <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 02 · TRES CAMINOS CLAROS */}
      <section
        id="caminos-ear"
        aria-label="Elige el camino para tu evento"
        className="mx-auto max-w-[1440px] px-[20px] py-16 min-[810px]:px-[48px] min-[1200px]:px-[64px]"
      >
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              Cómo te ayudamos
            </p>
            <h2 className="mt-2 font-serif uppercase text-[clamp(26px,2.8vw,38px)] leading-[0.96] tracking-[-0.025em] text-[#FFFBF2]">
              Tres caminos directos, sin intermediarios
            </h2>
          </div>
          <Link
            href="/proveedores"
            className="font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] underline underline-offset-4 hover:text-[#FFFBF2]"
          >
            Explorar directorio completo
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {THREE_PATHS.map((item) => (
            <Link
              key={item.code}
              href={item.href}
              className="group flex flex-col justify-between border border-[#2B2A26] bg-[#11110F] p-6 transition-colors hover:border-[#FFEEC8]/60"
            >
              <div className="space-y-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FFEEC8]">
                  {item.code}
                </span>
                <h3 className="font-serif text-2xl leading-tight text-[#FFFBF2] group-hover:text-[#FFEEC8] transition-colors">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#C9C4B8]">{item.detail}</p>
              </div>
              <span className="mt-6 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8]">
                {item.cta}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 03 · 4 ACTOS DE PRODUCCIÓN */}
      {config.showParallaxJourney && <ScrollytellingCashTunnel />}

      {/* 04 · CIERRE Y CONTACTO DIRECTO */}
      <section
        id="cierre-cta"
        aria-label="Reserva y contacto directo"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px]">
          <div className="flex flex-col gap-6 border border-white/15 bg-[#11110F] p-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2 max-w-xl">
              <h2 className="font-serif text-3xl text-[#FFFBF2]">
                Asegura tu fecha con precio cerrado por escrito
              </h2>
              <p className="text-sm text-[#C9C4B8]">
                Contrato claro, sonido calibrado y coordinación directa con Edwin Agudelo y nuestro equipo.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/presupuesto"
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] hover:bg-[#FFFBF2]"
              >
                Iniciar Presupuesto
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <a
                href="tel:+34693693048"
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/30 px-5 py-3 font-mono text-xs text-[#FFFBF2] hover:border-[#FFEEC8]"
              >
                +34 693 693 048
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
