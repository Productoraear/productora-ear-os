'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Play, Search, X } from 'lucide-react';
import { FocusPullFrame } from '@/components/ui/ViewfinderPrimitives';
import {
  SceneRule,
} from '@/components/home/SceneDirectorProvider';
import {
  ALL_SECTOR_ITEMS,
  CORE_SEARCH_CATEGORIES,
  OPEN_COMMAND_PALETTE_EVENT,
  normalizeSearchText,
} from '@/components/search/PublicCommandPalette';
import {
  HERO_VARIANTS,
  type VarenoEditorialConfig,
} from '@/lib/config/vareno-editorial-constants';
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
  const [popoverOpen, setPopoverOpen] = useState<boolean>(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [selectedProvince, setSelectedProvince] = useState<string>('Madrid');
  const [quickDate, setQuickDate] = useState<string>(() => {
    const d = new Date(Date.now() + 14 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const heroCopy = HERO_VARIANTS[config.heroVariant].es;
  const [filmOpen, setFilmOpen] = useState<boolean>(false);

  const filteredQuickCategories = useMemo(() => {
    const q = normalizeSearchText(quickQuery);
    if (!q) return CORE_SEARCH_CATEGORIES;
    return CORE_SEARCH_CATEGORIES.filter((cat) =>
      normalizeSearchText(`${cat.label} ${cat.subtitle}`).includes(q),
    );
  }, [quickQuery]);

  const filteredQuickSectors = useMemo(() => {
    const q = normalizeSearchText(quickQuery);
    if (!q) return ALL_SECTOR_ITEMS;
    return ALL_SECTOR_ITEMS.filter((item) =>
      normalizeSearchText(`${item.label} ${item.subtitle} ${item.subsector ?? ''}`).includes(q),
    );
  }, [quickQuery]);

  useEffect(() => {
    if (!popoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        e.target instanceof Node &&
        !searchBoxRef.current.contains(e.target)
      ) {
        setPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [popoverOpen]);

  useEffect(() => {
    if (!filmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilmOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [filmOpen]);

  const handleQuickSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPopoverOpen(false);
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

        <div className="relative z-10 mx-auto flex min-h-[min(calc(100dvh-156px),540px)] max-w-[1440px] flex-col justify-between px-[20px] pt-5 pb-6 sm:pt-7 sm:pb-7 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
          <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.14em] text-[#FFEEC8]/85">
            <div className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#FFEEC8] animate-pulse" aria-hidden="true" />
              <span>Producción · Música en Vivo · Eventos</span>
            </div>
            <span className="tabular-nums text-[#C9C4B8]">
              40.4168° N · {selectedProvince} · España
            </span>
          </div>

          <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-end">
            <h1 className="font-serif uppercase text-[34px] sm:text-[44px] lg:text-[50px] leading-[0.9] tracking-[-0.035em] text-[#FFFBF2]">
              {heroCopy.h1}
            </h1>

            <div className="space-y-5 lg:justify-self-end lg:max-w-md">
              <h2 className="text-base font-normal leading-relaxed text-[#C9C4B8] sm:text-lg">
                {heroCopy.subtitle}
              </h2>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/proveedores"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#080807] transition-colors hover:bg-[#FFEEC8] hover:border-[#FFEEC8]"
                >
                  Explorar Catálogo
                  <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href="/presupuesto"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[#F4F1EA]/35 bg-[#080807]/60 px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#F4F1EA] transition-colors hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
                >
                  Calcular Presupuesto
                  <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {config.showQuickSearch && (
            <div className="flex items-center justify-between border-t border-white/10 pt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-[#BDBAB3]">
              <span>Escena 01 · Apertura</span>
              <a
                href="#concierge-radar"
                className="text-[#FFEEC8] transition-colors hover:text-[#FFEEC8]"
              >
                Ir al radar de disponibilidad ↓
              </a>
            </div>
          )}
        </div>
      </section>

      {/* 02 · CONCIERGE & RADAR DE DISPONIBILIDAD */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule
          scene={{
            id: 'sc-02',
            slug: 'sc-02-concierge-radar',
            label: 'CONCIERGE · RADAR',
            ctaLabel: 'Abrir catálogo',
            ctaHref: '/proveedores',
          }}
        />
      </div>
      <section
        id="concierge-radar"
        aria-label="Buscador rápido y radar de disponibilidad"
        className="mx-auto max-w-[1440px] px-[20px] py-12 min-[810px]:px-[48px] min-[1200px]:px-[64px]"
      >
        <div className="border border-[#2B2A26] bg-[#11110F] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2B2A26] pb-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
                02 · Concierge &amp; Radar de Disponibilidad
              </p>
              <h2 className="mt-2 font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
                Consulta cobertura real por provincia y fecha
              </h2>
            </div>
            <Link
              href="/presupuesto"
              className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8]/40 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8] hover:text-[#080807]"
            >
              Asistente guiado →
            </Link>
          </div>
          {config.showQuickSearch && (
            <form
              onSubmit={handleQuickSearchSubmit}
              className="grid gap-3 rounded-none border border-[#4A473F] bg-[#080807] p-3 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_auto]"
            >
              <div ref={searchBoxRef} className="relative">
                <div className="flex items-center gap-2 rounded-[2px] border border-[#4A473F] bg-[#151512] px-3 py-2 focus-within:border-[#FFEEC8] focus-within:ring-1 focus-within:ring-[#FFEEC8]">
                  <Search strokeWidth={1.5} className="h-3.5 w-3.5 shrink-0 text-[#FFEEC8]" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Buscar servicio, artista o categoría"
                    aria-expanded={popoverOpen}
                    aria-controls="home-search-categories-popover"
                    value={quickQuery}
                    onFocus={() => setPopoverOpen(true)}
                    onClick={() => setPopoverOpen(true)}
                    onChange={(e) => {
                      setQuickQuery(e.target.value);
                      setSelectedServiceSlug('');
                      setPopoverOpen(true);
                    }}
                    placeholder="Detalle (ej. mariachi, finca, sonido...)"
                    className="w-full bg-transparent text-xs text-[#FFFBF2] placeholder:text-[#A39F96] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT))}
                    aria-label="Abrir buscador inteligente Ctrl+K"
                    className="hidden sm:inline-block shrink-0 rounded-[2px] border border-[#4A473F] bg-[#080807] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[#FFEEC8] transition-colors hover:border-[#FFEEC8]"
                  >
                    Ctrl+K / ⌘K
                  </button>
                </div>

                {popoverOpen && (
                  <div
                    id="home-search-categories-popover"
                    role="listbox"
                    aria-label="Macro-verticales y sectores del catálogo"
                    className="absolute left-0 right-0 top-full z-40 mt-1.5 rounded-[2px] border border-[#4A473F] bg-[#11110F] shadow-2xl"
                  >
                    <div className="flex items-center justify-between border-b border-[#2B2A26] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#A6A299]">
                      <span>6 Macro-verticales y todos los sectores</span>
                      <span className="tabular-nums text-[#FFEEC8]">
                        {filteredQuickCategories.length + filteredQuickSectors.length}
                      </span>
                    </div>
                    <div className="max-h-[340px] overflow-y-auto">
                      {filteredQuickCategories.length > 0 && (
                        <div className="grid grid-cols-1 gap-1 border-b border-[#2B2A26] p-2 sm:grid-cols-2">
                          {filteredQuickCategories.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                setPopoverOpen(false);
                                const params = new URLSearchParams();
                                if (cat.vertical) params.set('vertical', cat.vertical);
                                if (cat.subsector) params.set('subsector', cat.subsector);
                                if (selectedProvince) params.set('provincia', selectedProvince);
                                if (quickDate) params.set('fecha', quickDate);
                                router.push(`/proveedores?${params.toString()}`);
                              }}
                              className="flex items-center justify-between gap-2 rounded-[2px] border border-[#2B2A26] bg-[#151512] px-2.5 py-2 text-left transition-colors hover:border-[#FFEEC8]/60 hover:bg-[#1A1A17]"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-[#FFFBF2]">{cat.label}</p>
                                <p className="truncate text-[10px] text-[#A6A299]">{cat.subtitle}</p>
                              </div>
                              <ArrowRight className="h-3 w-3 shrink-0 text-[#FFEEC8]" aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      )}

                      {filteredQuickSectors.length > 0 && (
                        <div className="p-2.5">
                          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#A6A299]">
                            Sectores y subcategorías ({filteredQuickSectors.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {filteredQuickSectors.map((sector) => (
                              <button
                                key={sector.id}
                                type="button"
                                onClick={() => {
                                  setPopoverOpen(false);
                                  const params = new URLSearchParams();
                                  if (sector.vertical) params.set('vertical', sector.vertical);
                                  if (sector.subsector) params.set('subsector', sector.subsector);
                                  if (selectedProvince) params.set('provincia', selectedProvince);
                                  if (quickDate) params.set('fecha', quickDate);
                                  router.push(`/proveedores?${params.toString()}`);
                                }}
                                className="rounded-[2px] border border-[#4A473F] bg-[#080807] px-2.5 py-1 text-[11px] text-[#D6D3CC] transition-colors hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
                              >
                                {sector.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {filteredQuickCategories.length === 0 && filteredQuickSectors.length === 0 && (
                        <div className="px-3 py-4 text-xs text-[#A6A299]">
                          Sin sector exacto para &ldquo;{quickQuery.trim()}&rdquo;. Pulsa <span className="font-mono text-[#FFEEC8]">Buscar</span> para filtrar todo el catálogo.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <select
                aria-label="Provincia"
                value={selectedProvince}
                onChange={(e) => setSelectedProvince(e.target.value)}
                className="rounded-[2px] border border-[#4A473F] bg-[#151512] px-3 py-2 text-xs text-[#FFFBF2] [color-scheme:dark] focus-visible:border-[#FFEEC8] focus-visible:ring-1 focus-visible:ring-[#FFEEC8] focus-visible:outline-none"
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
                className="rounded-[2px] border border-[#4A473F] bg-[#151512] px-3 py-2 text-xs text-[#FFFBF2] [color-scheme:dark] focus-visible:border-[#FFEEC8] focus-visible:ring-1 focus-visible:ring-[#FFEEC8] focus-visible:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#080807] transition-colors hover:bg-[#FFEEC8] hover:border-[#FFEEC8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]"
              >
                <Search strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
                Buscar
              </button>
            </form>
          )}
        </div>
      </section>

      {/* 03 · FEATURED WORK */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-03', slug: 'sc-03-featured-roster', label: 'FEATURED · ROSTER', ctaLabel: 'Ver catálogo', ctaHref: '/proveedores' }} />
      </div>
      <section
        id="seleccion-destacada"
        aria-label="Selección destacada"
        className="mx-auto max-w-[1440px] px-[20px] py-16 min-[810px]:px-[48px] min-[1200px]:px-[64px]"
      >
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
            03 · Selección Destacada por Vertical
          </p>
          <Link
            href="/proveedores"
            className="inline-flex items-center gap-2 rounded-[2px] border border-[#F4F1EA]/30 px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-[#F4F1EA] transition-colors hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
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
                  loading="eager"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-4 bottom-3.5 z-10 flex items-center justify-between font-mono text-[11px] text-[#FFEEC8] tabular-nums">
                  <span>{item.city}</span>
                  <span>{item.coords}</span>
                </div>
              </FocusPullFrame>
              <h2 className="mt-3 font-serif text-2xl text-[#FFFBF2] transition-colors group-hover:text-[#FFEEC8]">
                {item.title}
              </h2>
              <span className="font-mono text-xs text-[#A6A299]">{item.category}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* 04 · STUDIO INTRODUCTION */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-04', slug: 'sc-04-manifiesto-estudio', label: 'MANIFIESTO · ESTUDIO', ctaLabel: 'Conocer método', ctaHref: '/confianza' }} />
      </div>
      <section
        id="introduccion-estudio"
        aria-label="Dirección de producción"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto grid max-w-[1440px] gap-10 px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] md:grid-cols-2 items-center">
          <div className="space-y-5">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              04 · Dirección y Criterio
            </span>
            <h2 className="font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
              Cada evento tratado como una obra única en escena
            </h2>
            <p className="text-sm leading-relaxed text-[#C9C4B8]">
              Unimos la dirección musical de Edwin Agudelo con una red nacional de fincas,
              catering, iluminación y producción técnica con tarifas claras desde el primer contacto.
            </p>
            <h3 className="font-serif uppercase text-[30px] leading-[1] tracking-[-0.025em] text-[#FFEEC8]">
              Cero improvisación, cero intermediarios opacos
            </h3>
            <Link
              href="/productora-ear"
              className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8]/60 px-5 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8] hover:text-[#080807]"
            >
              Conocer nuestro método →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-[1.4fr_1fr] gap-4 items-end">
            <FocusPullFrame className="aspect-[4/5] rounded-none border border-[#2B2A26] bg-[#1A1A17]" categoryCode="DIRECCIÓN">
              <img
                src="/images/edwin-agudelo/edwin-agudelo-cantante-compositor-22.webp"
                alt="Dirección artística y vocal de Edwin Agudelo"
                width={800}
                height={1000}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </FocusPullFrame>
            <FocusPullFrame className="aspect-square rounded-none border border-[#2B2A26] bg-[#1A1A17]" categoryCode="DETALLE">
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

      {/* 05 · SERVICES 01..06 */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-05', slug: 'sc-05-servicios-verticales', label: 'SERVICIOS · VERTICALES', ctaLabel: 'Explorar servicios', ctaHref: '/servicios' }} />
      </div>
      <section
        id="servicios-verticales"
        aria-label="Servicios por vertical"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
            05 · Seis Verticales Conectadas al Presupuesto Real
          </p>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {SERVICES_01_06.map((srv) => (
              <Link
                key={srv.code}
                href={srv.href}
                className="group grid gap-3 py-5 sm:grid-cols-[80px_1.2fr_1.5fr_auto] sm:items-center transition-colors hover:bg-white/[0.02] px-2"
              >
                <span className="font-mono text-xs text-[#FFEEC8]">{srv.code}</span>
                <h2 className="font-serif uppercase text-[clamp(24px,2.2vw,32px)] leading-[0.96] tracking-[-0.025em] text-[#FFFBF2] group-hover:text-[#FFEEC8] transition-colors">
                  {srv.title}
                </h2>
                <p className="text-xs text-[#D6D3CC]">{srv.subtitle}</p>
                <ArrowRight className="h-4 w-4 text-[#FFEEC8] transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 06 · FEATURED FILM */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-06', slug: 'sc-06-film-showreel', label: 'FILM · SHOWREEL', ctaLabel: 'Ver artista', ctaHref: '/artistas/edwin-agudelo' }} />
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
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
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
                className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] transition-colors hover:bg-[#FFEEC8]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Ver vídeo
              </button>
              <Link
                href="/presupuesto"
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/25 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-[#FFFBF2] transition-colors hover:border-[#FFEEC8]"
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

      {/* 07 · OUR APPROACH */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-07', slug: 'sc-07-metodo-3-pasos', label: 'MÉTODO · 3 PASOS', ctaLabel: 'Configurar evento', ctaHref: '/presupuesto' }} />
      </div>
      <section
        id="nuestro-metodo"
        aria-label="Nuestro método en tres actos"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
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
              <div key={st.step} className="rounded-none border border-[#2B2A26] bg-[#11110F] p-6 space-y-2">
                <span className="font-mono text-xs text-[#FFEEC8]">{st.step}</span>
                <h2 className="font-serif uppercase text-[30px] leading-[1] tracking-[-0.025em] text-[#FFFBF2]">{st.title}</h2>
                <p className="text-xs text-[#C9C4B8] leading-relaxed">{st.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 08 · STUDIO NUMBERS */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-08', slug: 'sc-08-metricas-campo', label: 'MÉTRICAS · CAMPO', ctaLabel: 'Ver directorio', ctaHref: '/proveedores' }} />
      </div>
      <section
        id="indicadores-ear"
        aria-label="Cifras reales del catálogo"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-6">
          <h2 className="font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
            Cifras auditables de nuestra red nacional
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
            <div className="rounded-none border border-[#2B2A26] bg-[#11110F] p-5">
              <p className="font-serif text-3xl text-[#FFEEC8]">
                {studioNumbers.totalProviders.toLocaleString('es-ES')}
              </p>
              <p className="mt-1 text-xs text-[#C9C4B8]">Proveedores indexados en catálogo</p>
            </div>
            <div className="rounded-none border border-[#2B2A26] bg-[#11110F] p-5">
              <p className="font-serif text-3xl text-[#FFFBF2]">{studioNumbers.totalProvinces}</p>
              <p className="mt-1 text-xs text-[#C9C4B8]">Provincias españolas cubiertas</p>
            </div>
            <div className="rounded-none border border-[#2B2A26] bg-[#11110F] p-5">
              <p className="font-serif text-3xl text-[#FFFBF2]">
                {studioNumbers.verifiedGeoCount.toLocaleString('es-ES')}
              </p>
              <p className="mt-1 text-xs text-[#C9C4B8]">Fichas con geolocalización verificada</p>
            </div>
            <div className="rounded-none border border-[#2B2A26] bg-[#11110F] p-5">
              <p className="font-serif text-3xl text-[#FFEEC8]">{studioNumbers.averageRating}</p>
              <p className="mt-1 text-xs text-[#C9C4B8]">Media real en reseñas de proveedores</p>
            </div>
          </div>
        </div>
      </section>

      {/* 09 · SEATING PLANNER */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-09', slug: 'sc-09-seating-planner', label: 'SEATING · PLANNER', ctaLabel: 'Diseñar mesas', ctaHref: '/seating-planner' }} />
      </div>
      <section
        id="seating-planner-home"
        aria-label="Planificador de mesas e invitados"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] grid gap-8 md:grid-cols-[1.2fr_1fr] items-center">
          <div className="space-y-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              09 · Seating Planner Profesional
            </span>
            <h2 className="font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
              Mesas de 2 a 12 comensales y control de alérgenos en vivo
            </h2>
            <p className="text-sm leading-relaxed text-[#C9C4B8]">
              Organiza el plano de sala antes del montaje, registra alergias e intolerancias de tus invitados
              y exporta la hoja operativa directamente a tu presupuesto.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border border-[#2B2A26] bg-[#11110F] p-6">
            <div className="space-y-1 font-mono text-xs text-[#BDBAB3]">
              <p className="text-[#FFFBF2]">EXPORTACIÓN A4 Y SVG</p>
              <p>9 ALÉRGENOS + VISOR DE SALA</p>
            </div>
            <Link
              href="/seating-planner"
              className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] transition-colors hover:bg-[#FFEEC8]"
            >
              Abrir Seating Planner →
            </Link>
          </div>
        </div>
      </section>

      {/* 10 · ARQUITECTURA SONORA */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-10', slug: 'sc-10-arquitectura-sonora', label: 'ARQUITECTURA · SONORA', ctaLabel: 'Ver producción AV', ctaHref: '/servicios' }} />
      </div>
      <section
        id="arquitectura-sonora"
        aria-label="Ingeniería de sonido e iluminación"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              10 · Arquitectura Sonora e Iluminación
            </span>
            <h2 className="font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
              Sonido cristalino calibrado para fincas y recintos exigentes
            </h2>
            <p className="text-sm leading-relaxed text-[#C9C4B8]">
              Sistemas Bose L1 Pro, microfonía Shure y técnicos de sala presentes durante todo el servicio,
              ajustando la cobertura acústica para garantizar nitidez sin saturar las conversaciones de mesa.
            </p>
          </div>
          <div className="flex flex-col justify-between border border-[#2B2A26] bg-[#11110F] p-6 space-y-4">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#BDBAB3]">
              DESGLOSE EN 4 PARTIDAS CLARAS · SIN SOBRECOSTES
            </p>
            <Link
              href="/servicios"
              className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-[#FFEEC8]/60 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8] hover:text-[#080807]"
            >
              Configurar equipo técnico →
            </Link>
          </div>
        </div>
      </section>

      {/* 11 · ALIANZAS VENUES */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-11', slug: 'sc-11-alianzas-venues', label: 'ALIANZAS · VENUES', ctaLabel: 'Explorar espacios', ctaHref: '/proveedores?categoria=Espacios' }} />
      </div>
      <section
        id="alianzas-venues"
        aria-label="Fincas, masías y espacios verificados"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              11 · Alianzas con Fincas y Salones
            </span>
            <h2 className="font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
              Espacios singulares en las 52 provincias con aforo real verificado
            </h2>
            <p className="text-sm text-[#C9C4B8]">
              Consulta disponibilidad, accesos de carga, horarios de música en vivo y planos en escuela, teatro, cóctel o banquete.
            </p>
          </div>
          <Link
            href="/proveedores?categoria=Espacios"
            className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] transition-colors hover:bg-[#FFEEC8]"
          >
            Ver fincas y espacios →
          </Link>
        </div>
      </section>

      {/* 12 · FILMSTRIP DIRECTO */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-12', slug: 'sc-12-filmstrip-directo', label: 'FILMSTRIP · DIRECTO', ctaLabel: 'Abrir Mi Evento', ctaHref: '/mi-evento' }} />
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
              className="rounded-[2px] border border-white/25 px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] hover:border-[#FFEEC8]"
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
                  loading="eager"
                  className="h-full w-full object-cover"
                />
              </FocusPullFrame>
            ))}
          </div>
        </div>
      </section>

      {/* 13 · VIMUME IMPACTO SOCIAL */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-13', slug: 'sc-13-vimume-impacto', label: 'VIMUME · IMPACTO', ctaLabel: 'Programa VIMUME', ctaHref: '/vimume' }} />
      </div>
      <section
        id="vimume-impacto"
        aria-label="Programa social de música en vivo en residencias"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] grid gap-6 md:grid-cols-[1.3fr_1fr] items-center">
          <div className="space-y-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              13 · Programa Social VIMUME
            </span>
            <h2 className="font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
              Música en vivo para el bienestar de nuestros mayores
            </h2>
            <p className="text-sm text-[#C9C4B8] leading-relaxed">
              Cada actuación financia conciertos participativos e informes de bienestar en residencias de mayores
              y centros sanitarios de España con seguimiento verificado.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border border-[#2B2A26] bg-[#11110F] p-6">
            <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#BDBAB3]">
              RESIDENCIAS Y AYUNTAMIENTOS
            </span>
            <Link
              href="/vimume"
              className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8]/60 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807] transition-colors"
            >
              Explorar VIMUME →
            </Link>
          </div>
        </div>
      </section>

      {/* 14 · B2G INSTITUCIONES */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-14', slug: 'sc-14-b2g-instituciones', label: 'B2G · INSTITUCIONES', ctaLabel: 'Portal LCSP / B2G', ctaHref: '/b2g' }} />
      </div>
      <section
        id="b2g-instituciones"
        aria-label="Contratación pública y ayuntamientos"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
              14 · Contratación Pública B2G
            </span>
            <h2 className="font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
              Expedientes listos para ayuntamientos y facturación FACe
            </h2>
            <p className="text-sm text-[#C9C4B8]">
              Contratos menores (Art. 118 LCSP), memoria justificativa, códigos CPV culturales,
              validación DIR3 y facturación electrónica lista para intervención municipal.
            </p>
          </div>
          <Link
            href="/b2g"
            className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] transition-colors hover:bg-[#FFEEC8]"
          >
            Preparar expediente B2G →
          </Link>
        </div>
      </section>

      {/* 15 · TESTIMONIAL */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-15', slug: 'sc-15-testimonial-voces', label: 'TESTIMONIAL · VOCES', ctaLabel: 'Ver garantías', ctaHref: '/confianza' }} />
      </div>
      <section
        id="testimonios-verificados"
        aria-label="Reseñas verificadas"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
              Lo que confirman nuestros clientes tras el evento
            </h2>
            <Link
              href="/confianza"
              className="font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] underline"
            >
              Ver registro de garantías →
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {HARVESTED_TEXT_TESTIMONIALS.map((t) => (
              <blockquote key={t.id} className="rounded-none border border-[#2B2A26] bg-[#11110F] p-5 space-y-3">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#FFEEC8]">
                  {t.category}
                </span>
                <p className="text-xs leading-relaxed text-[#D6D3CC]">&ldquo;{t.quote}&rdquo;</p>
                <footer className="font-mono text-[11px] text-[#A6A299]">{t.author}</footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* 16 · JOURNAL / CRÓNICAS EDITORIALES */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-16', slug: 'sc-16-journal-cronicas', label: 'JOURNAL · CRÓNICAS', ctaLabel: 'Leer Campus', ctaHref: '/blog' }} />
      </div>
      <section
        id="journal-cronicas"
        aria-label="Campus y crónicas de producción"
        className="border-t border-white/10 py-14"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px] space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-serif uppercase text-[clamp(28px,2.8vw,40px)] leading-[0.94] tracking-[-0.03em] text-[#FFFBF2]">
              Guías técnicas y crónicas del Campus EAR
            </h2>
            <Link
              href="/blog"
              className="rounded-[2px] border border-[#FFEEC8]/60 px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807] transition-colors"
            >
              Visitar Journal / Blog →
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { href: '/blog', title: 'Guías de producción y contratación segura', tag: 'CAMPUS' },
              { href: '/bodas', title: 'Música en vivo y protocolo para ceremonias', tag: 'BODAS' },
              { href: '/mariachis', title: 'Centralita de mariachis en toda España', tag: 'CENTRALITA' },
              { href: '/empresarios', title: 'Eventos corporativos y convenciones MICE', tag: 'EMPRESAS' },
            ].map((post) => (
              <Link
                key={post.href}
                href={post.href}
                className="group block border border-[#2B2A26] bg-[#11110F] p-5 transition-colors hover:border-[#FFEEC8]/60"
              >
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FFEEC8]">
                  {post.tag}
                </span>
                <h3 className="mt-2 font-serif uppercase text-[24px] leading-[1.05] text-[#FFFBF2] group-hover:text-[#FFEEC8]">
                  {post.title}
                </h3>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 17 · GALERÍA EN VIVO / MOSAICO */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-17', slug: 'sc-17-galeria-en-vivo', label: 'GALERÍA · EN VIVO', ctaLabel: 'Ver Edwin Agudelo', ctaHref: '/artistas/edwin-agudelo' }} />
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
              <Link href="/bodas" className="rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2] hover:border-[#FFEEC8]">
                Bodas
              </Link>
              <Link href="/mariachis" className="rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2] hover:border-[#FFEEC8]">
                Centralita Mariachis
              </Link>
              <Link href="/empresarios" className="rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2] hover:border-[#FFEEC8]">
                Empresas
              </Link>
              <Link href="/vimume" className="rounded-[2px] border border-white/20 px-3 py-1.5 font-mono text-[11px] text-[#FFFBF2] hover:border-[#FFEEC8]">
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
                  loading="eager"
                  className="h-full w-full object-cover"
                />
              </FocusPullFrame>
            ))}
          </div>
        </div>
      </section>

      {/* 18 · CTA IMAGE FINAL */}
      <div className="px-[20px] pt-8 min-[810px]:px-[48px] min-[1200px]:px-[64px]">
        <SceneRule scene={{ id: 'sc-18', slug: 'sc-18-cierre-reserva', label: 'CIERRE · RESERVA', ctaLabel: 'Reservar fecha', ctaHref: '/presupuesto?rol=boda' }} />
      </div>
      <section
        id="cierre-cta"
        aria-label="Reserva y contacto directo"
        className="border-t border-white/10 py-16"
      >
        <div className="mx-auto max-w-[1440px] px-[20px] min-[810px]:px-[48px] min-[1200px]:px-[64px]">
          <div className="relative flex min-h-[340px] sm:min-h-[384px] items-center overflow-hidden rounded-none border border-white/15">
            <img
              src="/images/Edwin%20Agudelo/fotos-boda-FINCA%20cerritos-madrid.jpg"
              alt="Cierre de evento en finca iluminada"
              width={1440}
              height={540}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-40"
            />
            <div className="relative z-10 flex flex-col items-start justify-center gap-5 bg-gradient-to-r from-[#080807]/95 via-[#080807]/75 to-transparent p-6 sm:p-12">
              <h2 className="max-w-xl font-serif text-3xl sm:text-4xl text-[#FFFBF2]">
                Asegura tu fecha hoy con tarifa cerrada y coordinación directa
              </h2>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/presupuesto"
                  className="inline-flex items-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080807] hover:bg-[#FFEEC8]"
                >
                  Iniciar Presupuesto →
                </Link>
                <a
                  href="tel:+34693693048"
                  className="inline-flex items-center gap-2 rounded-[2px] border border-white/30 bg-[#080807]/70 px-5 py-3 font-mono text-xs text-[#FFFBF2] hover:border-[#FFEEC8]"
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
