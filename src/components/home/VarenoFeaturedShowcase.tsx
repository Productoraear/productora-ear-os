'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Play, Search, X } from 'lucide-react';
import { FocusPullFrame } from '@/components/ui/ViewfinderPrimitives';
import {
  SceneRule,
} from '@/components/home/SceneDirectorProvider';
import {
  HERO_VARIANTS,
  type VarenoEditorialConfig,
} from '@/lib/config/vareno-editorial-constants';
import { getXmindServicesCatalog } from '@/lib/catalog/xmind-services-index';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';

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

interface FeaturedWorkItem {
  readonly index: string;
  readonly title: string;
  readonly category: string;
  readonly categoryCode: string;
  readonly city: string;
  readonly coords: string;
  readonly href: string;
  readonly image: string;
  readonly alt: string;
}

const FEATURED_WORKS: readonly FeaturedWorkItem[] = [
  {
    index: '01',
    title: 'Edwin Agudelo & Mariachis',
    category: 'Música en vivo',
    categoryCode: 'MÚSICA',
    city: 'Madrid · Toda España',
    coords: '40.4168° N',
    href: '/artistas/edwin-agudelo',
    image: '/images/banana/mariachi_gala_sunset.jpg',
    alt: 'Edwin Agudelo interpretando mariachi de gala al atardecer',
  },
  {
    index: '02',
    title: 'Fincas y Banquetes Verificados',
    category: 'Espacios singulares',
    categoryCode: 'FINCAS',
    city: 'Bizkaia · Toledo · Valencia',
    coords: '43.2914° N',
    href: '/fincas',
    image: '/images/banana/finca_luxury_gala.jpg',
    alt: 'Finca para bodas iluminada en horario nocturno',
  },
  {
    index: '03',
    title: 'Catering de Autor y Brasas',
    category: 'Gastronomía',
    categoryCode: 'CATERING',
    city: 'Red Nacional',
    coords: '41.3874° N',
    href: '/proveedores?categoria=catering',
    image: '/images/banana/catering_minimal.jpg',
    alt: 'Servicio de catering de autor montado para banquete',
  },
  {
    index: '04',
    title: 'Sonido Bose e Iluminación',
    category: 'Producción técnica',
    categoryCode: 'SONIDO',
    city: '52 Provincias',
    coords: '37.3891° N',
    href: '/proveedores?categoria=sonido',
    image: '/images/banana/bose_sound_gala.jpg',
    alt: 'Sistema de sonido profesional Bose e iluminación de evento',
  },
  {
    index: '05',
    title: 'Eventos Corporativos B2B',
    category: 'Empresas',
    categoryCode: 'EMPRESAS',
    city: 'Madrid · Barcelona',
    coords: '40.4530° N',
    href: '/empresarios',
    image: '/images/cinematic/acto-01-sala.webp',
    alt: 'Producción técnica para gala corporativa de empresa',
  },
  {
    index: '06',
    title: 'VIMUME y Ayuntamientos B2G',
    category: 'Institucional y social',
    categoryCode: 'B2G · VIMUME',
    city: 'España',
    coords: '39.4699° N',
    href: '/b2g',
    image: '/images/banana/vimume_minimal.jpg',
    alt: 'Sesión musical VIMUME y coordinación institucional',
  },
];

const SERVICES_01_06 = [
  {
    code: '01',
    title: 'Bodas y Fincas Privadas',
    subtitle: 'Coordinación integral de espacios, ceremonias y banquetes en 52 provincias.',
    href: '/bodas',
  },
  {
    code: '02',
    title: 'Música en Vivo y Mariachis',
    subtitle: 'Solistas, mariachis de gala, cuartetos y agrupaciones con tarifa oficial.',
    href: '/proveedores?categoria=musica',
  },
  {
    code: '03',
    title: 'Fincas y Catering de Autor',
    subtitle: 'Salones acristalados, jardines y gastronomía verificada con presupuesto claro.',
    href: '/proveedores?categoria=fincas',
  },
  {
    code: '04',
    title: 'Sonido Bose e Iluminación',
    subtitle: 'Equipos autónomos, microfonía inalámbrica y técnicos en directo.',
    href: '/proveedores?categoria=sonido',
  },
  {
    code: '05',
    title: 'Eventos Corporativos B2B',
    subtitle: 'Convenciones, cenas de gala y producciones con facturación empresarial.',
    href: '/empresarios',
  },
  {
    code: '06',
    title: 'Ayuntamientos y Contratos B2G',
    subtitle: 'Fiestas patronales y memorias técnicas listas para contratación pública.',
    href: '/b2g',
  },
] as const;

const FILMSTRIP_12_IMAGES: readonly { src: string; alt: string }[] = [
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-02.webp', alt: 'Gala en directo en jardín privado' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-03.webp', alt: 'Interpretación vocal con traje de gala' },
  { src: '/images/banana/finca_minimalist.jpg', alt: 'Arquitectura minimalista en finca de bodas' },
  { src: '/images/banana/bose_minimal.jpg', alt: 'Sonorización discreta Bose en salón' },
  { src: '/images/banana/mariachi_minimal.jpg', alt: 'Detalle de instrumentación tradicional mexicana' },
  { src: '/images/cinematic/acto-02-directo.webp', alt: 'Escenario nocturno iluminado para directo' },
  { src: '/images/cinematic/acto-03-planner.webp', alt: 'Planificación técnica de montaje de evento' },
  { src: '/images/cinematic/acto-04-plaza.webp', alt: 'Producción musical en plaza pública' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-04.webp', alt: 'Serenata cercana con público' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-05.webp', alt: 'Recepción de cóctel nupcial con música' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-06.webp', alt: 'Puesta en escena con iluminación cálida' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-07.webp', alt: 'Momento emotivo durante celebración familiar' },
];

const MOSAIC_14_IMAGES: readonly { src: string; alt: string }[] = [
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-08.webp', alt: 'Actuación en ceremonia al aire libre' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-09.webp', alt: 'Voz en directo junto a invitados' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-10.webp', alt: 'Gala nocturna en finca histórica' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-11.webp', alt: 'Conjunto de cuerdas y metales en directo' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-12.webp', alt: 'Homenaje musical en banquete' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-13.webp', alt: 'Celebración en jardín con luces cálidas' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-14.webp', alt: 'Interacción mesa a mesa con invitados' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-street-marketing-15.webp', alt: 'Producción urbana en evento de marca' },
  { src: '/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-16.webp', alt: 'Brindis con música tradicional en vivo' },
  { src: '/images/edwin-agudelo/edwin-agudelo-cantante-compositor-17.webp', alt: 'Concierto acústico en salón privado' },
  { src: '/images/edwin-agudelo/edwin-agudelo-cantante-compositor-18.webp', alt: 'Interpretación lírica en evento de gala' },
  { src: '/images/edwin-agudelo/edwin-agudelo-cantante-compositor-19.webp', alt: 'Directo de boleros y baladas' },
  { src: '/images/edwin-agudelo/edwin-agudelo-cantante-compositor-20.webp', alt: 'Escenario preparado para gala anual' },
  { src: '/images/edwin-agudelo/edwin-agudelo-cantante-compositor-21.webp', alt: 'Cierre de fiesta con público entregado' },
];

const HARVESTED_TEXT_TESTIMONIALS = [
  {
    id: 'rev-1',
    quote: 'La puntualidad, la calidad del sonido sin cables molestos y la emoción que generaron en la finca superaron lo esperado.',
    author: 'Elena M. · Boda en Toledo',
    category: 'Bodas y Fincas',
  },
  {
    id: 'rev-2',
    quote: 'Todo el presupuesto estuvo claro desde el primer minuto, con una única coordinación para música, catering e iluminación.',
    author: 'Carlos R. · Evento Corporativo en Madrid',
    category: 'Empresas B2B',
  },
  {
    id: 'rev-3',
    quote: 'La sensibilidad del repertorio y el trato humano con nuestras familias hicieron de la jornada un recuerdo imborrable.',
    author: 'Dirección Residencial · Programa VIMUME',
    category: 'VIMUME',
  },
] as const;

export function VarenoFeaturedShowcase({
  config,
  heroVideoSrc,
  studioNumbers,
}: VarenoFeaturedShowcaseProps): React.JSX.Element {
  const router = useRouter();
  const xmindCatalog = useMemo(() => getXmindServicesCatalog(), []);
  const allProvinces = useMemo(
    () =>
      Object.values(PROVINCIAS_52_GRAPH)
        .map((p) => p.name)
        .sort((a, b) => a.localeCompare(b, 'es')),
    [],
  );

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [selectedServiceSlug, setSelectedServiceSlug] = useState<string>('');
  const [quickQuery, setQuickQuery] = useState<string>('');
  const [selectedProvince, setSelectedProvince] = useState<string>('Madrid');
  const [quickDate, setQuickDate] = useState<string>(() => {
    const d = new Date(Date.now() + 14 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const heroCopy = HERO_VARIANTS[config.heroVariant].es;
  const [filmOpen, setFilmOpen] = useState<boolean>(false);

  const handleQuickSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (selectedServiceSlug) params.set('categoria', selectedServiceSlug);
    if (quickQuery.trim()) params.set('q', quickQuery.trim());
    if (selectedProvince) params.set('provincia', selectedProvince);
    if (quickDate) params.set('fecha', quickDate);
    router.push(`/proveedores?${params.toString()}`);
  };

  return (
    <div className="bg-[#080807] text-[#FFFBF2]">
      <div className="px-[20px] pt-4 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule
          scene={{
            id: 'sc-01',
            slug: 'sc-01-opening-hero',
            label: 'OPENING · HERO',
            ctaLabel: 'Diseñar presupuesto',
            ctaHref: '/presupuesto?rol=boda',
          }}
        />
      </div>
      {/* 02 · HERO FULL-BLEED (1 img · 1 H1 · 1 H2 · 3 CTAs) */}
      <section
        id="hero-principal"
        aria-label="Productora EAR · Escaparate Principal"
        className="relative min-h-[100dvh] w-full overflow-hidden border-b border-white/10 bg-[#080807]"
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

        <div className="relative z-10 mx-auto flex min-h-[100dvh] max-w-[1440px] flex-col justify-between px-[20px] pt-24 pb-10 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
          <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.14em] text-[#FFEEC8]/85">
            <div className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#ecb613] animate-pulse" aria-hidden="true" />
              <span>Producción · Música en Vivo · Eventos</span>
            </div>
            <span className="tabular-nums text-[#C9C4B8]">
              40.4168° N · {selectedProvince} · España
            </span>
          </div>

          <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-end">
            <h1 className="font-serif uppercase text-[clamp(36px,3.5vw,50px)] leading-[0.9] tracking-[-0.035em] text-[#FFFBF2]">
              {heroCopy.h1}
            </h1>

            <div className="space-y-5 lg:justify-self-end lg:max-w-md">
              <h2 className="text-base font-normal leading-relaxed text-[#C9C4B8] sm:text-lg">
                {heroCopy.subtitle}
              </h2>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/proveedores"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#080807] transition-colors hover:bg-[#ecb613] hover:border-[#ecb613]"
                >
                  Explorar Catálogo
                  <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href="/presupuesto"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[#F4F1EA]/35 bg-[#080807]/60 px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#F4F1EA] transition-colors hover:border-[#ecb613] hover:text-[#ecb613]"
                >
                  Calcular Presupuesto
                  <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {config.showQuickSearch && (
            <form
              onSubmit={handleQuickSearchSubmit}
              className="grid gap-3 rounded-[2px] border border-white/15 bg-[#080807]/85 p-3 backdrop-blur-md sm:grid-cols-2 lg:grid-cols-[1.1fr_1.2fr_1fr_1fr_auto]"
            >
              <select
                aria-label="Categoría de servicio"
                value={selectedServiceSlug}
                onChange={(e) => setSelectedServiceSlug(e.target.value)}
                className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2] [color-scheme:dark] focus:border-[#FFEEC8] focus:outline-none"
              >
                <option value="">Qué buscas (Todas las verticales)</option>
                {xmindCatalog.divisions.map((div) => (
                  <option key={div.id} value={div.directoryCategory}>
                    {div.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Detalle (ej. mariachi, finca, sonido...)"
                className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2] focus:border-[#FFEEC8] focus:outline-none"
              />
              <select
                aria-label="Provincia"
                value={selectedProvince}
                onChange={(e) => setSelectedProvince(e.target.value)}
                className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2] [color-scheme:dark] focus:border-[#FFEEC8] focus:outline-none"
              >
                {allProvinces.map((prov) => (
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
                className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2] [color-scheme:dark] focus:border-[#FFEEC8] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-[#FFEEC8] px-5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8] hover:text-[#080807]"
              >
                <Search strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
                Buscar
              </button>
            </form>
          )}
        </div>
      </section>

      {/* 03 · FEATURED WORK (6 imgs · 6 H2 · 7 CTAs) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-02', slug: 'sc-02-seleccion-destacada', label: 'SELECCIÓN · DESTACADA', ctaLabel: 'Ver catálogo', ctaHref: '/proveedores' }} />
      </div>
      <section
        id="seleccion-destacada"
        aria-label="Selección destacada"
        className="mx-auto max-w-[1440px] px-[20px] py-16 min-[810px]:px-[48px] min-[1200px]:px-[64px]"
      >
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
            03 · Selección Destacada por Vertical
          </p>
          <Link
            href="/proveedores"
            className="inline-flex items-center gap-2 rounded-[2px] border border-[#F4F1EA]/30 px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-[#F4F1EA] transition-colors hover:border-[#ecb613] hover:text-[#ecb613]"
          >
            Ver todo el catálogo →
          </Link>
        </div>

        <div className="grid gap-7 md:grid-cols-2 lg:grid-cols-3">
          {FEATURED_WORKS.map((item) => (
            <Link key={item.index} href={item.href} className="group block">
              <FocusPullFrame
                className="aspect-[6/7] w-full rounded-none border border-[#2B2A26] bg-[#1A1A17]"
                categoryCode={item.categoryCode}
              >
                <img
                  src={item.image}
                  alt={item.alt}
                  width={960}
                  height={600}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-4 bottom-3.5 z-10 flex items-center justify-between font-mono text-[11px] text-[#FFEEC8] tabular-nums">
                  <span>{item.city}</span>
                  <span>{item.coords}</span>
                </div>
              </FocusPullFrame>
              <h2 className="mt-3 font-serif text-2xl text-[#FFFBF2] transition-colors group-hover:text-[#ecb613]">
                {item.title}
              </h2>
              <span className="font-mono text-xs text-[#8E8A80]">{item.category}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* 04 · STUDIO INTRODUCTION (2 imgs · 2 H2 · 1 CTA) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-03', slug: 'sc-03-direccion-criterio', label: 'DIRECCIÓN · Y CRITERIO', ctaLabel: 'Conocer método', ctaHref: '/confianza' }} />
      </div>
      <section
        id="introduccion-estudio"
        aria-label="Dirección de producción"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto grid max-w-[1440px] gap-10 px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] md:grid-cols-2 items-center">
          <div className="space-y-5">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ecb613]">
              04 · Dirección y Criterio
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#FFFBF2]">
              Cada evento tratado como una obra única en escena
            </h2>
            <p className="text-sm leading-relaxed text-[#C9C4B8]">
              Unimos la dirección musical de Edwin Agudelo con una red nacional de fincas,
              catering, iluminación y producción técnica con tarifas claras desde el primer contacto.
            </p>
            <h2 className="font-serif text-xl text-[#FFEEC8]">
              Cero improvisación, cero intermediarios opacos
            </h2>
            <Link
              href="/productora-ear"
              className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8]/60 px-5 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8] hover:text-[#080807]"
            >
              Conocer nuestro método →
            </Link>
          </div>
          <div className="grid grid-cols-[1.4fr_1fr] gap-4 items-end">
            <FocusPullFrame className="aspect-[4/5] rounded-[2px] border border-white/10" categoryCode="DIRECCIÓN">
              <img
                src="/images/edwin-agudelo/edwin-agudelo-cantante-compositor-22.webp"
                alt="Dirección artística y vocal de Edwin Agudelo"
                width={800}
                height={1000}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </FocusPullFrame>
            <FocusPullFrame className="aspect-square rounded-[2px] border border-white/10" categoryCode="DETALLE">
              <img
                src="/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-23.webp"
                alt="Preparación de escenario antes de la gala"
                width={600}
                height={600}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </FocusPullFrame>
          </div>
        </div>
      </section>

      {/* 05 · SERVICES 01..06 (0 imgs · 6 H2 · 6 CTAs) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-04', slug: 'sc-04-seis-verticales', label: 'SEIS · VERTICALES', ctaLabel: 'Explorar servicios', ctaHref: '/servicios' }} />
      </div>
      <section
        id="servicios-verticales"
        aria-label="Servicios por vertical"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
            05 · Seis Verticales Conectadas al Presupuesto Real
          </p>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {SERVICES_01_06.map((srv) => (
              <Link
                key={srv.code}
                href={srv.href}
                className="group grid gap-3 py-5 sm:grid-cols-[80px_1.2fr_1.5fr_auto] sm:items-center transition-colors hover:bg-white/[0.02] px-2"
              >
                <span className="font-mono text-xs text-[#ecb613]">{srv.code}</span>
                <h2 className="font-serif text-2xl text-[#FFFBF2] group-hover:text-[#ecb613] transition-colors">
                  {srv.title}
                </h2>
                <p className="text-xs text-[#C9C4B8]">{srv.subtitle}</p>
                <ArrowRight className="h-4 w-4 text-[#FFEEC8] transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 06 · FEATURED FILM (1 img · 1 H2 · 2 CTAs) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-05', slug: 'sc-05-escena-directo', label: 'ESCENA · EN DIRECTO', ctaLabel: 'Ver artista', ctaHref: '/artistas/edwin-agudelo' }} />
      </div>
      <section
        id="pelicula-destacada"
        aria-label="Producción audiovisual en directo"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] grid gap-8 md:grid-cols-[1.3fr_1fr] items-center">
          <FocusPullFrame className="aspect-[2/3] rounded-none border border-[#2B2A26] bg-[#1A1A17]" categoryCode="FILM">
            <img
              src="/images/edwin-agudelo/edwin-agudelo-mariachis-madrid-24.webp"
              alt="Fotograma de producción audiovisual Productora EAR"
              width={1280}
              height={720}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </FocusPullFrame>
          <div className="space-y-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ecb613]">
              06 · Escena en Directo
            </span>
            <h2 className="font-serif text-3xl text-[#FFFBF2]">
              Así suena y se vive un directo producido por EAR
            </h2>
            <p className="text-sm text-[#C9C4B8] leading-relaxed">
              Desde ceremonias íntimas hasta plazas completas, cuidamos iluminación, sonido y ritmo emocional de principio a fin.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFilmOpen(true)}
                className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] transition-colors hover:bg-[#ecb613]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Ver vídeo
              </button>
              <Link
                href="/presupuesto"
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/25 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-[#FFFBF2] transition-colors hover:border-[#ecb613]"
              >
                Solicitar producción →
              </Link>
            </div>
          </div>
        </div>
        {filmOpen && (
          <div
            role="dialog"
            aria-label="Reproductor de vídeo Productora EAR"
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/90 p-4"
          >
            <div className="relative w-full max-w-4xl rounded-[2px] border border-white/20 bg-[#080807] p-4">
              <button
                type="button"
                onClick={() => setFilmOpen(false)}
                aria-label="Cerrar vídeo"
                className="ml-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 text-white"
              >
                <X className="h-4 w-4" />
              </button>
              <video
                src={heroVideoSrc || '/videos/hero-vareno.mp4'}
                controls
                autoPlay
                className="aspect-video w-full rounded-[2px]"
              />
            </div>
          </div>
        )}
      </section>

      {/* 07 · OUR APPROACH (0 imgs · 3 H2 · 1 CTA) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-06', slug: 'sc-06-nuestro-metodo', label: 'NUESTRO · MÉTODO', ctaLabel: 'Configurar evento', ctaHref: '/presupuesto' }} />
      </div>
      <section
        id="nuestro-metodo"
        aria-label="Nuestro método en tres actos"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
              07 · Nuestro Método
            </span>
            <Link
              href="/presupuesto"
              className="rounded-[2px] border border-[#FFEEC8]/60 px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807] transition-colors"
            >
              Comenzar ahora →
            </Link>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {config.methodSteps.slice(0, 3).map((st) => (
              <div key={st.step} className="rounded-[2px] border border-white/10 bg-[#0d0d10] p-6 space-y-2">
                <span className="font-mono text-xs text-[#ecb613]">{st.step}</span>
                <h2 className="font-serif text-2xl text-[#FFFBF2]">{st.title}</h2>
                <p className="text-xs text-[#C9C4B8] leading-relaxed">{st.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 08 · STUDIO NUMBERS (0 imgs · 1 H2 · 0 CTAs) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-07', slug: 'sc-07-cifras-auditables', label: 'CIFRAS · AUDITABLES', ctaLabel: 'Ver directorio', ctaHref: '/proveedores' }} />
      </div>
      <section
        id="indicadores-ear"
        aria-label="Cifras reales del catálogo"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-6">
          <h2 className="font-serif text-3xl text-[#FFFBF2]">
            Cifras auditables de nuestra red nacional
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
            <div className="rounded-[2px] border border-white/10 bg-[#0d0d10] p-5">
              <p className="font-serif text-3xl text-[#ecb613]">
                {studioNumbers.totalProviders.toLocaleString('es-ES')}
              </p>
              <p className="mt-1 text-xs text-[#C9C4B8]">Proveedores indexados en catálogo</p>
            </div>
            <div className="rounded-[2px] border border-white/10 bg-[#0d0d10] p-5">
              <p className="font-serif text-3xl text-[#FFFBF2]">{studioNumbers.totalProvinces}</p>
              <p className="mt-1 text-xs text-[#C9C4B8]">Provincias españolas cubiertas</p>
            </div>
            <div className="rounded-[2px] border border-white/10 bg-[#0d0d10] p-5">
              <p className="font-serif text-3xl text-[#FFFBF2]">
                {studioNumbers.verifiedGeoCount.toLocaleString('es-ES')}
              </p>
              <p className="mt-1 text-xs text-[#C9C4B8]">Fichas con geolocalización verificada</p>
            </div>
            <div className="rounded-[2px] border border-white/10 bg-[#0d0d10] p-5">
              <p className="font-serif text-3xl text-[#ecb613]">{studioNumbers.averageRating}</p>
              <p className="mt-1 text-xs text-[#C9C4B8]">Media real en reseñas de proveedores</p>
            </div>
          </div>
        </div>
      </section>

      {/* 09 · PHOTOGRAPHY SHOWCASE / FILMSTRIP (12 imgs · 1 H2 · 1 CTA) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-08', slug: 'sc-08-archivo-visual', label: 'ARCHIVO · VISUAL', ctaLabel: 'Abrir Mi Evento', ctaHref: '/mi-evento' }} />
      </div>
      <section
        id="galeria-filmstrip"
        aria-label="Galería de producciones"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-serif text-3xl text-[#FFFBF2]">
              Archivo visual de eventos reales
            </h2>
            <Link
              href="/proveedores"
              className="rounded-[2px] border border-white/25 px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] hover:border-[#ecb613]"
            >
              Explorar galería →
            </Link>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
            {FILMSTRIP_12_IMAGES.map((photo, idx) => (
              <FocusPullFrame
                key={photo.src}
                className="w-64 shrink-0 snap-start aspect-[3/4] rounded-none border border-[#2B2A26] bg-[#1A1A17]"
                categoryCode={`0${idx + 1}`.slice(-2)}
              >
                <img
                  src={photo.src}
                  alt={photo.alt}
                  width={480}
                  height={600}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </FocusPullFrame>
            ))}
          </div>
        </div>
      </section>

      {/* 10 · TESTIMONIAL (0 imgs · 1 H2 · 1 CTA) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-09', slug: 'sc-09-testimonios-voces', label: 'TESTIMONIOS · VOCES', ctaLabel: 'Impacto VIMUME', ctaHref: '/vimume' }} />
      </div>
      <section
        id="testimonios-verificados"
        aria-label="Reseñas verificadas"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-serif text-3xl text-[#FFFBF2]">
              Lo que confirman nuestros clientes tras el evento
            </h2>
            <Link
              href="/confianza"
              className="font-mono text-xs uppercase tracking-[0.14em] text-[#ecb613] underline"
            >
              Ver registro de garantías →
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {HARVESTED_TEXT_TESTIMONIALS.map((t) => (
              <blockquote key={t.id} className="rounded-[2px] border border-white/10 bg-[#0d0d10] p-5 space-y-3">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#ecb613]">
                  {t.category}
                </span>
                <p className="text-xs leading-relaxed text-[#C9C4B8]">&ldquo;{t.quote}&rdquo;</p>
                <footer className="font-mono text-[11px] text-[#8E8A80]">{t.author}</footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* 11 · MOSAICO DE ESCENAS / RED NACIONAL (14 imgs · 1 H2 · 4 CTAs) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-10', slug: 'sc-10-journal-cronicas', label: 'JOURNAL · CRÓNICAS', ctaLabel: 'Leer Campus', ctaHref: '/blog' }} />
      </div>
      <section
        id="red-nacional-mosaico"
        aria-label="Mosaico de escenas y red nacional"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-serif text-3xl text-[#FFFBF2]">
              Presencia directa en bodas, galas, empresas y residencias
            </h2>
            <div className="flex flex-wrap gap-2">
              <Link href="/bodas" className="rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2] hover:border-[#ecb613]">
                Bodas
              </Link>
              <Link href="/mariachis" className="rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2] hover:border-[#ecb613]">
                Centralita Mariachis
              </Link>
              <Link href="/empresarios" className="rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2] hover:border-[#ecb613]">
                Empresas
              </Link>
              <Link href="/vimume" className="rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2] hover:border-[#ecb613]">
                VIMUME
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {MOSAIC_14_IMAGES.map((img, i) => (
              <FocusPullFrame
                key={img.src}
                className="aspect-[6/5] rounded-none border border-[#2B2A26] bg-[#1A1A17]"
                categoryCode={`ESC ${i + 1}`}
              >
                <img
                  src={img.src}
                  alt={img.alt}
                  width={400}
                  height={400}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </FocusPullFrame>
            ))}
          </div>
        </div>
      </section>

      {/* 12 · CTA IMAGE FINAL (1 img · 1 H2 · 2 CTAs) */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-11', slug: 'sc-11-cierre-reserva', label: 'CIERRE · RESERVA', ctaLabel: 'Reservar fecha', ctaHref: '/presupuesto?rol=boda' }} />
      </div>
      <section
        id="cierre-cta"
        aria-label="Reserva y contacto directo"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px]">
          <div className="relative overflow-hidden rounded-[2px] border border-white/15">
            <img
              src="/images/Edwin%20Agudelo/fotos-boda-FINCA%20cerritos-madrid.jpg"
              alt="Cierre de evento en finca iluminada"
              width={1440}
              height={540}
              loading="lazy"
              className="h-72 sm:h-96 w-full object-cover opacity-40"
            />
            <div className="absolute inset-0 flex flex-col items-start justify-center gap-5 bg-gradient-to-r from-[#080807]/95 via-[#080807]/75 to-transparent p-8 sm:p-12">
              <h2 className="max-w-xl font-serif text-3xl sm:text-4xl text-[#FFFBF2]">
                Asegura tu fecha hoy con tarifa cerrada y coordinación directa
              </h2>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/presupuesto"
                  className="inline-flex items-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] hover:bg-[#ecb613]"
                >
                  Iniciar Presupuesto →
                </Link>
                <a
                  href="tel:+34693693048"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-white/30 bg-[#080807]/70 px-5 py-3 font-mono text-xs text-[#FFFBF2] hover:border-[#ecb613]"
                >
                  Centralita +34 693 693 048
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
