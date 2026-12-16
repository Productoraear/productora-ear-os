'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Building2, Globe, Moon, Search, Sun } from 'lucide-react';
import { useTheme } from '@/app/context/ThemeContext';
import { getXmindServicesCatalog } from '@/lib/catalog/xmind-services-index';
import { ALL_SPANISH_PROVINCES } from '@/lib/constants/spain-regions-and-categories';
import {
  HARVESTED_TEXT_TESTIMONIALS,
  HERO_VARIANTS,
  HOME_SERVICES_01_06,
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
    categoryCode: 'MÚSICA · MARIACHIS',
    year: '2026',
    city: 'Música > Mariachis · Toda España',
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
    categoryCode: 'RESTAURANTE · BIZKAIA',
    year: '2026',
    city: 'Derio · Bizkaia',
    coords: '43.2981° N / 2.8856° W',
    title: 'RESTAURANTE EZKERTZA BERRIA',
    category: 'Asador & Finca en Bizkaia',
    href: '/proveedores/restaurante-ezkertza-berria',
    image:
      '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-06.webp',
    alt: 'Restaurante Ezkertza Berria en Derio, Bizkaia',
  },
];

interface StudioNumbersProps {
  totalProviders: number;
  verifiedGeoCount: number;
  totalProvinces: number;
  averageRating: string;
}

interface VarenoFeaturedShowcaseProps {
  config: VarenoEditorialConfig;
  heroVideoSrc?: string | null;
  studioNumbers?: StudioNumbersProps;
}

export function VarenoFeaturedShowcase({
  config,
  heroVideoSrc = null,
  studioNumbers = {
    totalProviders: 12987,
    verifiedGeoCount: 12987,
    totalProvinces: 52,
    averageRating: '4.7 / 5',
  },
}: VarenoFeaturedShowcaseProps): React.JSX.Element {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [lang, setLang] = useState<'es' | 'en'>('es');
  const [selectedProvince, setSelectedProvince] = useState<string>('Madrid');
  const [selectedServiceSlug, setSelectedServiceSlug] = useState<string>('');
  const [quickQuery, setQuickQuery] = useState<string>('');
  const [quickDate, setQuickDate] = useState<string>('');
  const xmindCatalog = getXmindServicesCatalog();
  const todayIso = new Date().toISOString().slice(0, 10);

  const copy = HERO_VARIANTS[config.heroVariant][lang];
  const isLight = theme === 'light';

  const handleQuickSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (quickQuery.trim()) params.set('q', quickQuery.trim());
    if (selectedServiceSlug) params.set('categoria', selectedServiceSlug);
    if (selectedProvince) params.set('provincia', selectedProvince);
    if (quickDate && quickDate >= todayIso) params.set('fecha', quickDate);
    router.push(`/proveedores?${params.toString()}`);
  };

  return (
    <div
      className={
        isLight
          ? 'bg-[#FFFBF2] text-[#080807] transition-colors duration-300'
          : 'bg-[#080807] text-[#FFFBF2] transition-colors duration-300'
      }
    >
      <ViewfinderCursor />

      {/* HERO FULL-BLEED ESTILO VARENO (SOLO 2 CTAs · COORDENADAS SOLO SOBRE LA ESCENA) */}
      <section
        id="hero-principal"
        aria-label="Productora EAR · Escaparate Principal"
        className="relative min-h-[82svh] w-full overflow-hidden border-b border-white/10 bg-[#080807]"
      >
        <div
          data-viewfinder-media="true"
          data-viewfinder-label="PRODUCTORA EAR · ESCENA PRINCIPAL"
          className="absolute inset-0"
        >
          {config.showFeaturedFilm && heroVideoSrc ? (
            <video
              src={heroVideoSrc}
              autoPlay
              loop
              muted
              playsInline
              aria-label="Producción audiovisual y eventos en directo Productora EAR"
              className="h-full w-full object-cover object-center opacity-55"
            />
          ) : (
            <img
              src="/images/edwin-agudelo/edwin-agudelo-evento-corporativo-madrid-01.webp"
              alt="Producción musical y eventos de gala Productora EAR"
              width={1920}
              height={1080}
              className="h-full w-full object-cover object-center opacity-55"
            />
          )}
          <span className="pointer-events-none absolute bottom-3 left-[20px] z-20 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFEEC8]/80 min-[810px]:left-[48px] min-[1200px]:left-[64px] tabular-nums">
            {PROVINCE_HERO_COORDS[selectedProvince] ?? 'Madrid · España'}
          </span>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080807] via-[#080807]/55 to-[#080807]/70"
        />

        <div className="relative z-10 mx-auto flex min-h-[82svh] max-w-[1440px] flex-col justify-between px-[20px] py-6 min-[810px]:px-[48px] min-[1200px]:px-[64px] sm:py-10">
          {/* Línea editorial superior: Marca paraguas + Selector ES/EN + Tema (SIN coordenadas en header) */}
          <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFEEC8]/85">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-7 items-center justify-center rounded-[2px] border border-[#FFEEC8]/60 px-2 font-mono text-[10px] font-semibold text-[#FFEEC8]">
                {config.monogramText}
              </span>
              <span className="text-[#FFFBF2]">PRODUCTORA EAR</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Seleccionar provincia de referencia"
                value={selectedProvince}
                onChange={(e) => setSelectedProvince(e.target.value)}
                className="rounded-[2px] border border-white/15 bg-[#080807]/75 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFEEC8] [color-scheme:dark] focus:border-[#FFEEC8] focus:outline-none"
              >
                {Object.keys(PROVINCE_HERO_COORDS).map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>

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

      {/* BUSCADOR RÁPIDO EN HOME CON CATÁLOGO XMIND + 52 PROVINCIAS + FECHA */}
      {config.showQuickSearch ? (
        <section
          aria-label="Buscador rápido de proveedores y servicios"
          className={`border-b py-6 ${isLight ? 'border-black/10 bg-[#F7F2E7]' : 'border-white/10 bg-[#080807]'}`}
        >
          <form
            onSubmit={handleQuickSearchSubmit}
            className="mx-auto grid max-w-[1440px] gap-3 px-[20px] min-[810px]:px-[48px] min-[1200px]:grid-cols-[1.2fr_1.2fr_1fr_1fr_auto] min-[1200px]:px-[64px] sm:grid-cols-2"
          >
            <select
              aria-label="Categoría y subcategoría de servicio"
              value={selectedServiceSlug}
              onChange={(e) => setSelectedServiceSlug(e.target.value)}
              className={`rounded-[2px] border px-3.5 py-2.5 text-xs focus:border-[#FFEEC8] focus:outline-none ${
                isLight
                  ? 'border-black/15 bg-white text-[#080807]'
                  : 'border-white/15 bg-[#080807] text-[#FFFBF2] [color-scheme:dark]'
              }`}
            >
              <option value="">Todas las categorías y servicios</option>
              {xmindCatalog.divisions.map((div) => (
                <optgroup key={div.id} label={div.label}>
                  <option value={div.directoryCategory}>
                    Todo {div.label}
                  </option>
                  {div.items.map((item) => (
                    <option key={item.slug} value={div.directoryCategory}>
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <input
              type="text"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Qué buscas (ej. finca, mariachi, line array...)"
              className={`rounded-[2px] border px-3.5 py-2.5 text-xs focus:border-[#FFEEC8] focus:outline-none ${
                isLight
                  ? 'border-black/15 bg-white text-[#080807]'
                  : 'border-white/15 bg-[#080807] text-[#FFFBF2]'
              }`}
            />
            <select
              aria-label="Provincia (52 provincias)"
              value={selectedProvince}
              onChange={(e) => setSelectedProvince(e.target.value)}
              className={`rounded-[2px] border px-3.5 py-2.5 text-xs focus:border-[#FFEEC8] focus:outline-none ${
                isLight
                  ? 'border-black/15 bg-white text-[#080807]'
                  : 'border-white/15 bg-[#080807] text-[#FFFBF2] [color-scheme:dark]'
              }`}
            >
              {ALL_SPANISH_PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
            <input
              type="date"
              min={todayIso}
              aria-label="Fecha del evento"
              value={quickDate}
              onChange={(e) => setQuickDate(e.target.value)}
              className={`rounded-[2px] border px-3.5 py-2.5 text-xs focus:border-[#FFEEC8] focus:outline-none ${
                isLight
                  ? 'border-black/15 bg-white text-[#080807]'
                  : 'border-white/15 bg-[#080807] text-[#FFFBF2] [color-scheme:dark]'
              }`}
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-transparent px-5 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8] hover:text-[#080807]"
            >
              <Search strokeWidth={1.5} className="h-3.5 w-3.5" />
              Buscar →
            </button>
          </form>
        </section>
      ) : null}

      {/* FEATURED WORK · FRONTERA LIMPIA POR CATEGORÍA Y PROVINCIA */}
      <section
        id="seleccion-destacada"
        aria-label="Selección destacada"
        className="mx-auto max-w-[1440px] px-[20px] py-16 min-[810px]:px-[48px] min-[1200px]:px-[64px]"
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

      {/* SERVICIOS 01..06 + ACCESOS VERTICALES B2G / B2B / VIMUME */}
      <section
        aria-label="Servicios por categoría"
        className={`border-t py-14 ${isLight ? 'border-black/10' : 'border-white/10'}`}
      >
        <div className="mx-auto max-w-6xl px-6 sm:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
                02 · Servicios del Catálogo
              </p>
              <h2 className="mt-1 font-serif text-3xl sm:text-4xl">
                Cada gremio conectado al presupuesto real
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/ayuntamientos"
                className="rounded-[2px] border border-white/15 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider hover:border-[#ecb613] hover:text-[#ecb613] transition-colors"
              >
                Ayuntamientos (B2G)
              </Link>
              <Link
                href="/empresarios"
                className="rounded-[2px] border border-white/15 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider hover:border-[#ecb613] hover:text-[#ecb613] transition-colors"
              >
                Empresas (B2B)
              </Link>
              <Link
                href="/vimume"
                className="rounded-[2px] border border-white/15 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider hover:border-[#ecb613] hover:text-[#ecb613] transition-colors"
              >
                VIMUME
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {HOME_SERVICES_01_06.map((srv) => (
              <Link
                key={srv.code}
                href={srv.href}
                className={`group rounded-[2px] border p-5 transition-colors hover:border-[#ecb613]/60 ${
                  isLight ? 'border-black/10 bg-white' : 'border-white/10 bg-[#08080C]'
                }`}
              >
                <span className="font-mono text-[11px] text-[#ecb613]">{srv.code}</span>
                <h3 className="mt-1.5 font-serif text-xl group-hover:text-[#ecb613] transition-colors">
                  {srv.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#8E8A80]">
                  {srv.subtitle}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* NUESTRO MÉTODO (3 PASOS EDITABLES DESDE ADMIN CEO) */}
      <section
        aria-label="Nuestro Método"
        className={`border-t py-14 ${isLight ? 'border-black/10' : 'border-white/10'}`}
      >
        <div className="mx-auto max-w-6xl px-6 sm:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
                03 · Nuestro Método
              </p>
              <h2 className="mt-1 font-serif text-3xl sm:text-4xl">
                Tres pasos hacia un evento sin fricción
              </h2>
            </div>
            <Link
              href="/portal/proveedor"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#ecb613] hover:underline"
            >
              <Building2 strokeWidth={1.5} className="h-3.5 w-3.5" />
              Acceso empresas / Reclamar perfil
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {config.methodSteps.map((st) => (
              <div
                key={st.step}
                className={`rounded-[2px] border p-5 space-y-2 ${
                  isLight ? 'border-black/10 bg-white' : 'border-white/10 bg-[#08080C]'
                }`}
              >
                <span className="font-mono text-xs text-[#ecb613]">{st.step}</span>
                <h3 className="font-serif text-xl">{st.title}</h3>
                <p className="text-xs leading-relaxed text-[#8E8A80]">{st.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* STUDIO NUMBERS (CIFRAS REALES AUDITABLES DEL CATÁLOGO) + TESTIMONIOS SIN FOTOS */}
      <section
        aria-label="Studio Numbers y Testimonios"
        className={`border-t py-14 ${isLight ? 'border-black/10' : 'border-white/10'}`}
      >
        <div className="mx-auto max-w-6xl px-6 sm:px-8 space-y-10">
          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
                04 · Cifras reales del catálogo
              </p>
              <span className="text-[11px] text-[#8E8A80]">
                Promedios reales calculados sobre las fichas cosechadas del catálogo
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
              <div className={`rounded-[2px] border p-4 ${isLight ? 'border-black/10 bg-white' : 'border-white/10 bg-[#08080C]'}`}>
                <p className="font-serif text-3xl text-[#ecb613]">
                  {studioNumbers.totalProviders.toLocaleString('es-ES')}
                </p>
                <p className="mt-1 text-xs text-[#8E8A80]">Proveedores indexados en catálogo</p>
              </div>
              <div className={`rounded-[2px] border p-4 ${isLight ? 'border-black/10 bg-white' : 'border-white/10 bg-[#08080C]'}`}>
                <p className="font-serif text-3xl">{studioNumbers.totalProvinces}</p>
                <p className="mt-1 text-xs text-[#8E8A80]">Provincias españolas cubiertas</p>
              </div>
              <div className={`rounded-[2px] border p-4 ${isLight ? 'border-black/10 bg-white' : 'border-white/10 bg-[#08080C]'}`}>
                <p className="font-serif text-3xl">
                  {studioNumbers.verifiedGeoCount.toLocaleString('es-ES')}
                </p>
                <p className="mt-1 text-xs text-[#8E8A80]">Fichas con geolocalización verificada</p>
              </div>
              <div className={`rounded-[2px] border p-4 ${isLight ? 'border-black/10 bg-white' : 'border-white/10 bg-[#08080C]'}`}>
                <p className="font-serif text-3xl text-[#ecb613]">
                  {studioNumbers.averageRating}
                </p>
                <p className="mt-1 text-xs text-[#8E8A80]">Media real en reseñas de proveedores</p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {HARVESTED_TEXT_TESTIMONIALS.map((t) => (
              <blockquote
                key={t.id}
                className={`rounded-[2px] border p-5 space-y-3 ${
                  isLight ? 'border-black/10 bg-white' : 'border-white/10 bg-[#08080C]'
                }`}
              >
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#ecb613]">
                  {t.category}
                </span>
                <p className="text-xs leading-relaxed text-[#BDBAB3]">
                  &ldquo;{t.quote}&rdquo;
                </p>
                <footer className="font-mono text-[11px] text-[#8E8A80]">
                  {t.author}
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
