'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  FocusPullFrame,
  ViewfinderCursor,
} from '@/components/ui/ViewfinderPrimitives';

const FEATURED_WORKS = [
  {
    index: '01',
    year: '2026',
    city: 'Madrid · Toda España',
    title: 'EDWIN AGUDELO',
    category: 'Tenor, Mariachi & Gala en Directo',
    href: '/artistas/edwin-agudelo',
    image:
      '/images/edwin-agudelo/edwin-agudelo-evento-corporativo-madrid-01.webp',
    alt: 'Edwin Agudelo en gala corporativa en Madrid',
  },
  {
    index: '02',
    year: '2026',
    city: 'Derio · Bizkaia',
    title: 'RESTAURANTE EZKERTZA BERRIA',
    category: 'Asador & Finca para Bodas y Eventos',
    href: '/proveedores/restaurante-ezkertza-berria',
    image:
      '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-06.webp',
    alt: 'Restaurante Ezkertza Berria en Derio, Bizkaia',
  },
];

export function VarenoFeaturedShowcase(): React.JSX.Element {
  return (
    <div className="bg-[#030305] text-[#FFFBF2]">
      <ViewfinderCursor />

      {/* HERO FULL-BLEED ESTILO VARENO (SOLO 2 CTAs) */}
      <section
        aria-label="Productora EAR · Escaparate Principal"
        className="relative min-h-[78vh] w-full overflow-hidden border-b border-white/10 bg-[#080807]"
      >
        <img
          src="/images/edwin-agudelo/edwin-agudelo-evento-corporativo-madrid-01.webp"
          alt="Producción musical y eventos de gala Productora EAR"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#030305] via-[#030305]/55 to-[#030305]/70"
        />

        <div className="relative z-10 mx-auto flex min-h-[78vh] max-w-[1920px] flex-col justify-between px-6 py-10 sm:px-10">
          {/* HUD Superior */}
          <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]/80">
            <span className="inline-flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ecb613]" />
              Producción Audiovisual / Música en Directo / Eventos
            </span>
            <span className="text-right text-[#BDBAB3]">
              40.4168° N / 3.7038° W · Madrid — España
            </span>
          </div>

          {/* Titular Monumental + 2 CTAs */}
          <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
            <h1 className="font-serif text-4xl leading-[0.98] tracking-tight text-[#FFFBF2] sm:text-6xl lg:text-7xl">
              Creamos eventos que{' '}
              <span className="italic text-[#FFEEC8]">permanecen contigo.</span>
            </h1>

            <div className="space-y-6 lg:justify-self-end lg:max-w-md">
              <p className="text-sm leading-relaxed text-[#BDBAB3] sm:text-base">
                Productora EAR reúne artistas exclusivos, fincas singulares y
                equipos técnicos verificados en toda España con presupuesto
                transparente al instante.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/proveedores"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#080807] transition-colors hover:bg-[#ecb613] hover:border-[#ecb613]"
                >
                  Explorar catálogo
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/presupuesto"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFFBF2]/35 bg-[#080807]/60 px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#FFFBF2] transition-colors hover:border-[#ecb613] hover:text-[#ecb613]"
                >
                  Calcular presupuesto
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURED WORK · #01 EDWIN AGUDELO / #02 EZKERTZA BERRIA */}
      <section
        aria-label="Selección destacada"
        className="mx-auto max-w-[1920px] px-6 py-16 sm:px-10"
      >
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
              01 · Selección Destacada
            </p>
            <h2 className="mt-1 font-serif text-3xl text-[#FFFBF2] sm:text-4xl">
              Escenarios y artistas{' '}
              <span className="italic text-[#FFEEC8]">verificados</span>
            </h2>
          </div>
          <Link
            href="/proveedores"
            className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFFBF2]/30 px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-[#FFFBF2] transition-colors hover:border-[#ecb613] hover:text-[#ecb613]"
          >
            Ver todo el directorio
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-7 md:grid-cols-2">
          {FEATURED_WORKS.map((item) => (
            <Link key={item.index} href={item.href} className="group block">
              <FocusPullFrame
                className="aspect-[16/10] w-full rounded-[2px] border border-white/10"
                label={`AF Lock · ${item.index}`}
              >
                <img
                  src={item.image}
                  alt={item.alt}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-x-4 top-3.5 z-10 flex items-center justify-between font-mono text-[11px] text-[#FFFBF2]/80">
                  <span>{item.index}</span>
                  <span>{item.year}</span>
                </div>
                <div className="pointer-events-none absolute inset-x-4 bottom-3.5 z-10 flex items-center justify-between font-mono text-[11px] text-[#FFEEC8]">
                  <span>{item.city}</span>
                  <span className="uppercase tracking-wider">Focus Lock</span>
                </div>
              </FocusPullFrame>

              <div className="mt-3 flex items-baseline justify-between gap-4">
                <h3 className="font-serif text-2xl text-[#FFFBF2] transition-colors group-hover:text-[#ecb613]">
                  {item.title}
                </h3>
                <span className="font-mono text-xs text-[#BDBAB3]">
                  {item.category}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
