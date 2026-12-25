'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ScrollytellingCashTunnel } from '@/components/home/ScrollytellingCashTunnel';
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
  void heroVideoSrc;

  return (
    <div className="bg-[#080807] text-[#FFFBF2]">
      {/* 01 · HERO EDITORIAL FULL-VIEWPORT (Lujo Silencioso · sin logos ajenos ni corte borroso) */}
      <section
        id="hero-principal"
        aria-label="Productora EAR · Escaparate Principal"
        className="relative -mt-8 min-h-[calc(100dvh-64px)] w-full overflow-hidden border-b border-white/10 bg-[#080807] flex items-center"
      >
        <div className="absolute inset-0">
          <img
            src="/images/banana/mariachi_gala_sunset.jpg"
            alt="Actuación de música en directo al atardecer en finca iluminada con velas"
            width={1920}
            height={1080}
            className="h-full w-full object-cover object-[68%_22%] sm:object-[62%_20%] opacity-70"
          />
        </div>
        {/* Degradado lateral editorial: protege el texto a la izquierda y deja respirar al artista a la derecha */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080807] via-[#080807]/80 to-[#080807]/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080807] via-transparent to-[#080807]/45"
        />

        <div className="relative z-10 mx-auto w-full max-w-[1440px] px-5 py-14 sm:px-10 lg:px-16">
          <div className="max-w-2xl space-y-7">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]/90">
              Madrid · Toda España · Tarifa cerrada por escrito
            </p>

            <h1 className="font-serif text-[clamp(42px,5.8vw,80px)] font-normal leading-[0.98] tracking-[-0.02em] text-[#FFFBF2]">
              Menos incertidumbre. Más{' '}
              <em className="italic text-[#FFEEC8]">historia</em> que contar.
            </h1>

            <p className="font-sans max-w-[46ch] text-base sm:text-lg font-normal leading-[1.6] text-[#D6D2C7]">
              Música en directo, sonido calibrado y red verificada de proveedores en las{' '}
              {studioNumbers.totalProvinces} provincias, con presupuesto claro desde el primer minuto.
            </p>

            <div className="flex flex-wrap items-center gap-5 pt-2">
              <Link
                href="/presupuesto"
                className="inline-flex items-center gap-2.5 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-7 py-3.5 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#080807] transition-colors hover:bg-[#FFFBF2]"
              >
                Calcular Presupuesto
                <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/proveedores"
                className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#FFFBF2] border-b border-white/30 pb-1 transition-colors hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
              >
                Ver catálogo
                <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 pt-6 font-mono text-[11px] text-[#C9C4B8] tabular-nums">
              <span>Solista desde 350 €</span>
              <span>·</span>
              <span>{studioNumbers.totalProviders.toLocaleString('es-ES')} fichas</span>
              <span>·</span>
              <span>Señal 100 % deducible</span>
              <span>·</span>
              <span>{studioNumbers.averageRating} reseñas</span>
            </div>
          </div>
        </div>
      </section>

      {/* 02 · TRES CAMINOS CLAROS (Retícula editorial con filetes 1px, cero tarjetas SaaS) */}
      <section
        id="caminos-ear"
        aria-label="Elige el camino para tu evento"
        className="mx-auto max-w-[1440px] px-5 py-20 sm:px-10 lg:px-16"
      >
        <div className="mb-12 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              Cómo te ayudamos
            </p>
            <h2 className="font-serif text-[clamp(30px,3.6vw,48px)] leading-[1.04] tracking-[-0.015em] text-[#FFFBF2]">
              Tres caminos directos, sin intermediarios
            </h2>
          </div>
          <Link
            href="/proveedores"
            className="font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] border-b border-[#FFEEC8]/50 pb-1 hover:text-[#FFFBF2] hover:border-[#FFFBF2] transition-colors"
          >
            Explorar directorio completo
          </Link>
        </div>

        <div className="grid gap-0 border-t border-white/10 md:grid-cols-3 md:divide-x md:divide-white/10">
          {THREE_PATHS.map((item) => (
            <Link
              key={item.code}
              href={item.href}
              className="group flex flex-col justify-between border-b border-white/10 py-8 md:border-b-0 md:px-8 first:md:pl-0 last:md:pr-0 transition-colors hover:bg-white/[0.02]"
            >
              <div className="space-y-4">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FFEEC8]">
                  {item.code}
                </span>
                <h3 className="font-serif text-3xl leading-[1.1] text-[#FFFBF2] group-hover:text-[#FFEEC8] transition-colors">
                  {item.title}
                </h3>
                <p className="font-sans text-sm leading-[1.6] text-[#C9C4B8]">{item.detail}</p>
              </div>
              <span className="mt-8 inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8]">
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
        className="border-t border-white/10 py-20"
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-10 lg:px-16">
          <div className="flex flex-col gap-6 rounded-[2px] border border-white/10 bg-[#11110F] p-8 sm:p-12 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-3 max-w-xl">
              <h2 className="font-serif text-3xl sm:text-4xl leading-[1.06] text-[#FFFBF2]">
                Asegura tu fecha con precio cerrado por escrito
              </h2>
              <p className="font-sans text-sm leading-[1.6] text-[#C9C4B8]">
                Contrato claro, sonido calibrado y coordinación directa con Edwin Agudelo y nuestro equipo.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/presupuesto"
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#FFEEC8] px-6 py-3.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] hover:bg-[#FFFBF2]"
              >
                Iniciar Presupuesto
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <a
                href="tel:+34693693048"
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/25 px-5 py-3.5 font-mono text-xs text-[#FFFBF2] hover:border-[#FFEEC8]"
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
