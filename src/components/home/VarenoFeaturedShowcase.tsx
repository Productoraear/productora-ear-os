'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ScrollytellingCashTunnel } from '@/components/home/ScrollytellingCashTunnel';
import { VarenoFocusMedia } from '@/components/ui/VarenoFocusCard';
import { type VarenoEditorialConfig } from '@/lib/config/vareno-editorial-constants';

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
    code: '01 · Particulares y Bodas',
    title: 'Ceremonia, cóctel y fiesta en directo',
    detail:
      'Solistas, mariachis de gala y producción musical con tarifa cerrada por escrito, desplazamiento transparente y reserva con señal deducible.',
    href: '/bodas',
    cta: 'Ver opciones para bodas',
  },
  {
    code: '02 · Fincas y Empresas',
    title: 'Sonido calibrado y coordinación integral',
    detail:
      'Equipo propio, microfonía profesional, planificación de espacios y red verificada de proveedores en toda España sin comisiones ocultas.',
    href: '/empresarios',
    cta: 'Ver soluciones para empresas',
  },
  {
    code: '03 · Ayuntamientos',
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
  return (
    <div className="bg-[#FFFFFF] text-[#050609]">
      {/* 01 · HERO LUMINOSO SPECTOR (90%) + PIEZA VISUAL VARENO FOCUS PULL (10%) */}
      <section
        id="hero-principal"
        aria-label="Productora EAR · Escaparate Principal"
        className="w-full border-b border-black/10 bg-[#FFFFFF] py-14 sm:py-20"
      >
        <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-10 px-5 sm:px-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-16">
          <div className="space-y-6">
            <p className="inline-block rounded-[2px] border border-[#E5412D]/25 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
              Madrid · Toda España · Tarifa cerrada por escrito
            </p>

            <h1 className="font-sans text-[clamp(38px,5.2vw,68px)] font-semibold uppercase leading-[0.98] tracking-[-0.04em] text-[#050609]">
              Menos incertidumbre. Más{' '}
              <span className="text-[#E5412D]">historia</span> que contar.
            </h1>

            <p className="max-w-[46ch] font-sans text-base sm:text-lg leading-[1.6] text-[#52565E]">
              Música en directo, sonido calibrado y coordinación integral en las{' '}
              {studioNumbers.totalProvinces} provincias, con presupuesto claro desde el primer minuto.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/presupuesto"
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3.5 font-mono text-xs uppercase tracking-[0.12em] text-[#FFFFFF] transition-colors hover:bg-[#c93624]"
              >
                Calcular Presupuesto
                <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/proveedores"
                className="inline-flex items-center gap-2 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-5 py-3.5 font-mono text-xs uppercase tracking-[0.1em] text-[#050609] transition-colors hover:border-[#050609]"
              >
                Ver catálogo
                <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-black/10 pt-5 font-mono text-[11px] text-[#52565E] tabular-nums">
              <span>Solista desde 350 €</span>
              <span>·</span>
              <span>{studioNumbers.totalProviders.toLocaleString('es-ES')} referencias</span>
              <span>·</span>
              <span>Señal 100 % deducible</span>
              <span>·</span>
              <span>{studioNumbers.averageRating} reseñas</span>
            </div>
          </div>

          <VarenoFocusMedia
            img="/images/banana/mariachi_gala_sunset.jpg"
            videoSrc={heroVideoSrc ?? undefined}
            poster="/images/banana/mariachi_gala_sunset.jpg"
            alt="Actuación de música en directo al atardecer en finca iluminada con velas"
            width={1200}
            height={800}
            priority
            aspectClass="aspect-[4/3]"
            className="border border-black/10"
          />
        </div>
      </section>

      {/* 02 · TRES CAMINOS CLAROS */}
      <section
        id="caminos-ear"
        aria-label="Elige el camino para tu evento"
        className="w-full bg-[#F9F9F9] py-20"
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-10 lg:px-16">
          <div className="mb-12 flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-6">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
                Cómo te ayudamos
              </p>
              <h2 className="font-sans text-[clamp(28px,3.4vw,44px)] font-semibold uppercase leading-[1.04] tracking-[-0.03em] text-[#050609]">
                Tres caminos directos, sin intermediarios
              </h2>
            </div>
            <Link
              href="/proveedores"
              className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-4 py-2 font-mono text-xs uppercase tracking-[0.08em] text-[#050609] transition-colors hover:border-[#E5412D] hover:text-[#E5412D]"
            >
              Explorar catálogo completo
            </Link>
          </div>

          <div className="grid gap-0 border border-black/10 bg-[#FFFFFF] md:grid-cols-3 md:divide-x md:divide-black/10">
            {THREE_PATHS.map((item) => (
              <Link
                key={item.code}
                href={item.href}
                className="group flex flex-col justify-between border-b border-black/10 p-8 md:border-b-0 transition-colors hover:bg-[#F9F9F9]"
              >
                <div className="space-y-3">
                  <span className="inline-block rounded-[2px] border border-[#E5412D]/25 bg-[#F9F9F9] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#E5412D]">
                    {item.code}
                  </span>
                  <h3 className="font-sans text-2xl font-semibold leading-[1.15] tracking-[-0.025em] text-[#050609] group-hover:text-[#E5412D] transition-colors">
                    {item.title}
                  </h3>
                  <p className="font-sans text-sm leading-[1.6] text-[#52565E]">{item.detail}</p>
                </div>
                <span className="mt-8 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.1em] text-[#050609] group-hover:text-[#E5412D]">
                  {item.cta}
                  <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 03 · 4 ACTOS DE PRODUCCIÓN */}
      {config.showParallaxJourney && <ScrollytellingCashTunnel />}

      {/* 04 · CIERRE Y CONTACTO DIRECTO */}
      <section
        id="cierre-cta"
        aria-label="Reserva y contacto directo"
        className="border-t border-black/10 bg-[#FFFFFF] py-20"
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-10 lg:px-16">
          <div className="flex flex-col gap-6 rounded-none border border-black/10 bg-[#F9F9F9] p-8 sm:p-12 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl space-y-3">
              <h2 className="font-sans text-3xl sm:text-4xl font-semibold uppercase leading-[1.06] tracking-[-0.03em] text-[#050609]">
                Asegura tu fecha con precio cerrado por escrito
              </h2>
              <p className="font-sans text-sm leading-[1.6] text-[#52565E]">
                Contrato claro, sonido calibrado y coordinación directa con Edwin Agudelo y nuestro equipo.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/presupuesto"
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3.5 font-mono text-xs uppercase tracking-[0.1em] text-[#FFFFFF] hover:bg-[#c93624]"
              >
                Iniciar Presupuesto
                <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <a
                href="tel:+34693693048"
                className="inline-flex items-center gap-2 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-5 py-3.5 font-mono text-xs text-[#050609] hover:border-[#050609]"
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
