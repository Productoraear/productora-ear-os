'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Globe, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/app/context/ThemeContext';
import {
  HERO_VARIANTS,
  type VarenoEditorialConfig,
} from '@/lib/config/vareno-editorial-constants';
import {
  FocusPullFrame,
  ViewfinderCursor,
} from '@/components/ui/ViewfinderPrimitives';

const PROVINCE_HERO_COORDS: Record<string, string> = {
  Madrid: '40.4168° N / 3.7038° W · Madrid — España',
  Bizkaia: '43.2630° N / 2.9350° W · Bizkaia — España',
  Barcelona: '41.3874° N / 2.1686° E · Barcelona — España',
  Sevilla: '37.3891° N / 5.9845° W · Sevilla — España',
  Valencia: '39.4699° N / 0.3763° W · Valencia — España',
};

const FEATURED_WORKS = [
  {
    index: '01',
    categoryCode: 'CAT-ART-01',
    year: '2026',
    city: 'Madrid · Toda España',
    coords: '40.4168° N / 3.7038° W',
    title: 'EDWIN AGUDELO',
    category: 'Tenor, Mariachi & Gala en Directo',
    href: '/artistas/edwin-agudelo',
    image:
      '/images/edwin-agudelo/edwin-agudelo-evento-corporativo-madrid-01.webp',
    alt: 'Edwin Agudelo en gala corporativa en Madrid',
  },
  {
    index: '02',
    categoryCode: 'CAT-ESP-02',
    year: '2026',
    city: 'Derio · Bizkaia',
    coords: '43.2981° N / 2.8856° W',
    title: 'RESTAURANTE EZKERTZA BERRIA',
    category: 'Asador & Finca para Bodas y Eventos',
    href: '/proveedores/restaurante-ezkertza-berria',
    image:
      '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-06.webp',
    alt: 'Restaurante Ezkertza Berria en Derio, Bizkaia',
  },
];

interface VarenoFeaturedShowcaseProps {
  heroVariant?: VarenoEditorialConfig['heroVariant'];
  monogramText?: string;
  heroVideoSrc?: string | null;
}

export function VarenoFeaturedShowcase({
  heroVariant = 'A',
  monogramText = 'EAR',
  heroVideoSrc = null,
}: VarenoFeaturedShowcaseProps): React.JSX.Element {
  const { theme, toggleTheme } = useTheme();
  const [lang, setLang] = useState<'es' | 'en'>('es');
  const [selectedProvince, setSelectedProvince] = useState<string>('Madrid');

  const copy = HERO_VARIANTS[heroVariant][lang];
  const isLight = theme === 'light';

  return (
    <div
      className={
        isLight
          ? 'bg-[#FFFBF2] text-[#080807] transition-colors duration-300'
          : 'bg-[#030305] text-[#F4F1EA] transition-colors duration-300'
      }
    >
      <ViewfinderCursor />

      {/* HERO FULL-BLEED ESTILO VARENO (SOLO 2 CTAs · SIN BARRA HUD COMPITIENDO) */}
      <section
        id="hero-principal"
        aria-label="Productora EAR · Escaparate Principal"
        className="relative min-h-[82svh] w-full overflow-hidden border-b border-white/10 bg-[#080807]"
      >
        {heroVideoSrc ? (
          <video
            src={heroVideoSrc}
            autoPlay
            loop
            muted
            playsInline
            aria-label="Producción audiovisual y eventos en directo Productora EAR"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
        ) : (
          <img
            src="/images/edwin-agudelo/edwin-agudelo-evento-corporativo-madrid-01.webp"
            alt="Producción musical y eventos de gala Productora EAR"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#030305] via-[#030305]/55 to-[#030305]/70"
        />

        <div className="relative z-10 mx-auto flex min-h-[82svh] max-w-[1920px] flex-col justify-between px-6 py-6 sm:px-10 sm:py-10">
          {/* Línea editorial superior: Marca paraguas + Selector ES/EN + Tema + Coordenadas dinámicas */}
          <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]/85">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-7 items-center justify-center rounded-[2px] border border-[#ecb613]/60 px-2 font-mono text-[10px] font-semibold text-[#ecb613]">
                {monogramText}
              </span>
              <span className="text-[#F4F1EA]">PRODUCTORA EAR</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Seleccionar provincia de referencia"
                value={selectedProvince}
                onChange={(e) => setSelectedProvince(e.target.value)}
                className="rounded-[2px] border border-white/15 bg-[#080807]/75 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#FFEEC8] [color-scheme:dark] focus:border-[#ecb613] focus:outline-none"
              >
                {Object.keys(PROVINCE_HERO_COORDS).map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>

              <span className="hidden text-[#BDBAB3] md:inline tabular-nums">
                {PROVINCE_HERO_COORDS[selectedProvince]}
              </span>

              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'es' ? 'en' : 'es'))}
                aria-label="Cambiar idioma ES / EN"
                className="inline-flex items-center gap-1 rounded-[2px] border border-white/15 bg-[#080807]/75 px-2.5 py-1 text-[10px] text-[#F4F1EA] transition-colors hover:border-[#ecb613] hover:text-[#ecb613]"
              >
                <Globe strokeWidth={1.5} className="h-3 w-3" />
                {lang.toUpperCase()}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isLight ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
                className="inline-flex items-center gap-1 rounded-[2px] border border-white/15 bg-[#080807]/75 px-2 py-1 text-[10px] text-[#F4F1EA] transition-colors hover:border-[#ecb613] hover:text-[#ecb613]"
              >
                {isLight ? (
                  <Moon strokeWidth={1.5} className="h-3 w-3" />
                ) : (
                  <Sun strokeWidth={1.5} className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>

          {/* Titular Monumental (Variante A/B) + 2 CTAs */}
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-end">
            <h1 className="font-serif text-4xl leading-[0.98] tracking-tight text-[#F4F1EA] sm:text-6xl lg:text-7xl">
              {copy.h1}
            </h1>

            <div className="space-y-5 lg:justify-self-end lg:max-w-md">
              <p className="text-sm leading-relaxed text-[#BDBAB3] sm:text-base">
                {copy.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/proveedores"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#080807] transition-colors hover:bg-[#ecb613] hover:border-[#ecb613]"
                >
                  {lang === 'es' ? 'Explorar catálogo' : 'Explore catalog'}
                  <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/presupuesto"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[#F4F1EA]/35 bg-[#080807]/60 px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#F4F1EA] transition-colors hover:border-[#ecb613] hover:text-[#ecb613]"
                >
                  {lang === 'es' ? 'Calcular presupuesto' : 'Build budget'}
                  <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURED WORK · #01 EDWIN AGUDELO / #02 EZKERTZA BERRIA */}
      <section
        id="seleccion-destacada"
        aria-label="Selección destacada"
        className="mx-auto max-w-[1920px] px-6 py-16 sm:px-10"
      >
        <div
          className={`mb-8 flex flex-wrap items-end justify-between gap-4 border-b pb-5 ${
            isLight ? 'border-black/10' : 'border-white/10'
          }`}
        >
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
              01 · {lang === 'es' ? 'Selección Destacada' : 'Featured Selection'}
            </p>
            <h2
              className={`mt-1 font-serif text-3xl sm:text-4xl ${
                isLight ? 'text-[#080807]' : 'text-[#F4F1EA]'
              }`}
            >
              {lang === 'es' ? (
                <>
                  Escenarios y artistas{' '}
                  <span className="italic text-[#ecb613]">verificados</span>
                </>
              ) : (
                <>
                  Verified venues &amp;{' '}
                  <span className="italic text-[#ecb613]">artists</span>
                </>
              )}
            </h2>
          </div>
          <Link
            href="/proveedores"
            className={`inline-flex items-center gap-2 rounded-[2px] border px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] transition-colors hover:border-[#ecb613] hover:text-[#ecb613] ${
              isLight
                ? 'border-black/25 text-[#080807]'
                : 'border-[#F4F1EA]/30 text-[#F4F1EA]'
            }`}
          >
            {lang === 'es' ? 'Ver todo el directorio' : 'View full directory'}
            <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-7 md:grid-cols-2">
          {FEATURED_WORKS.map((item) => (
            <Link key={item.index} href={item.href} className="group block">
              <FocusPullFrame
                className="aspect-[16/10] w-full rounded-[2px] border border-white/10"
                categoryCode={item.categoryCode}
              >
                <img
                  src={item.image}
                  alt={item.alt}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-x-4 top-3.5 z-10 flex items-center justify-between font-mono text-[11px] text-[#F4F1EA]/80">
                  <span>{item.index}</span>
                  <span>{item.year}</span>
                </div>
                <div className="pointer-events-none absolute inset-x-4 bottom-3.5 z-10 flex items-center justify-between font-mono text-[11px] text-[#FFEEC8] tabular-nums">
                  <span>{item.city}</span>
                  <span>{item.coords}</span>
                </div>
              </FocusPullFrame>

              <div className="mt-3 flex items-baseline justify-between gap-4">
                <h3
                  className={`font-serif text-2xl transition-colors group-hover:text-[#ecb613] ${
                    isLight ? 'text-[#080807]' : 'text-[#F4F1EA]'
                  }`}
                >
                  {item.title}
                </h3>
                <span className="font-mono text-xs text-[#8E8A80]">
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
