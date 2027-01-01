import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, MessageCircle, Sparkles } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { getPublicEditorialShowcase } from '@/lib/editorial/spector-showcase-service';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { HomeAirbnbSearchSection } from '@/components/home/HomeAirbnbSearchSection';
import { SovereignThreeDoorsDistributor } from '@/components/home/SovereignThreeDoorsDistributor';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import { SpectorClientStory } from '@/components/spector/SpectorClientStory';
import { SpectorFooter } from '@/components/spector/SpectorFooter';
import { VarenoFocusCard } from '@/components/ui/VarenoFocusCard';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/',
    title: 'Eventos, DJ, Mariachis y Bodas en Vivo | Productora EAR',
    description:
      'Música en directo, fincas y producción de eventos con precio claro, reserva protegida en Stripe y presupuesto en 72 h. Centralita oficial: +34 693 693 048.',
  }),
  title: 'Eventos, DJ, Mariachis y Bodas en Vivo | Productora EAR',
  description:
    'Música en directo, fincas y producción de eventos con precio claro, reserva protegida en Stripe y presupuesto en 72 h. Centralita oficial: +34 693 693 048.',
  alternates: {
    canonical: 'https://www.productoraear.com/',
  },
};

export const dynamic = 'force-dynamic';

const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');

const FEATURED_VERTICALS: ReadonlyArray<{
  code: string;
  title: string;
  category: string;
  href: string;
  img: string;
  alt: string;
  summary: string;
}> = [
  {
    code: '01',
    title: 'Bodas y Fincas',
    category: 'Producción Integral',
    href: '/bodas',
    img: '/images/banana/finca_luxury_gala.jpg',
    alt: 'Finca de gala iluminada para boda',
    summary: 'Ceremonia, cóctel, banquete y fiesta coordinados bajo un único contrato.',
  },
  {
    code: '02',
    title: 'Música en Directo y Mariachis',
    category: 'Madrid y 52 Provincias',
    href: '/mariachis/madrid',
    img: '/images/banana/mariachi_gala_sunset.jpg',
    alt: 'Actuación de mariachi de gala al atardecer',
    summary: `Solista desde ${TARIFA_BASE_SOLISTA_EUR} € o formación completa con vestuario de gran gala.`,
  },
  {
    code: '03',
    title: 'Eventos Corporativos',
    category: 'Empresas y Galas',
    href: '/empresarios',
    img: '/images/banana/bose_sound_gala.jpg',
    alt: 'Equipo de sonido profesional preparado para evento corporativo',
    summary: 'Sonido calibrado, coordinación de escenario y facturación directa.',
  },
  {
    code: '04',
    title: 'Ayuntamientos y Viaje Musical por la Memoria',
    category: 'B2G y VIMUME (40 Hz)',
    href: '/vimume',
    img: '/images/banana/catering_minimal.jpg',
    alt: 'Producción cultural e institucional para ayuntamientos y residencias',
    summary: 'Programación cultural municipal y sesiones musicales de impacto social.',
  },
];

export default async function Home(): Promise<React.JSX.Element> {
  const showcase = await getPublicEditorialShowcase();
  const primaryStory = showcase.caseStudies[0] ?? null;

  const metrics = (() => {
    const byKey = new Map(showcase.metrics.map((m) => [m.key, m]));
    const providers = byKey.get('active_providers') ?? showcase.metrics[0];
    const provinces = byKey.get('covered_provinces') ?? showcase.metrics[1];
    const years = byKey.get('years_operating') ?? showcase.metrics[3];
    return [
      {
        key: 'active_providers',
        label: 'Proveedores verificados',
        value: providers?.value ?? 0,
        suffix: providers?.suffix ?? '+',
      },
      {
        key: 'covered_provinces',
        label: 'Provincias cubiertas',
        value: provinces?.value ?? 52,
        suffix: provinces?.suffix ?? '',
      },
      {
        key: 'years_operating',
        label: 'Años en escenario',
        value: years?.value ?? 10,
        suffix: years?.suffix ?? '+',
      },
      {
        key: 'response_sla',
        label: 'Respuesta en centralita',
        value: 2,
        suffix: 'h',
      },
    ];
  })();

  const waHref = `https://wa.me/${WA_DIGITS}?text=${encodeURIComponent(
    'Hola Productora EAR, quiero consultar disponibilidad y presupuesto para mi evento.',
  )}`;

  return (
    <div className="spector-root pt-16 sm:pt-20 lg:pt-24 relative w-full max-w-full overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      {/* PANTALLA 1 · HERO COMPACTO + BUSCADOR INTELIGENTE */}
      <section
        data-home-screen="1"
        className="w-full border-b border-black/10 bg-[#FFFFFF] py-8 sm:py-10 lg:py-12"
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <p className="spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                Productora EAR · 52 provincias · Desde {TARIFA_BASE_SOLISTA_EUR} €
              </p>
              <h1 className="text-[34px] sm:text-[48px] lg:text-[60px] font-semibold leading-[0.98] tracking-[-0.04em] uppercase text-[#050609]">
                EVENTOS QUE{' '}
                <span className="text-[#E5412D]">NO PASAN DESAPERCIBIDOS</span>
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-[#050609]/75 max-w-2xl">
                Bodas, mariachis, sonido profesional, iluminación y programación municipal con precio claro ({SOLISTA_KM_INCLUIDOS} km incluidos) y fianza de {DEPOSITO_STRIPE_EUR} € deducible.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/presupuesto"
                  className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#FFFFFF] transition-colors hover:bg-[#c83523]"
                >
                  <span>Calcular presupuesto</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/servicios"
                  className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.08em] text-[#050609] transition-colors hover:border-[#E5412D] hover:text-[#E5412D]"
                >
                  <span>Ver packs y kits</span>
                </Link>
                <a
                  href={`tel:${CENTRALITA_EAR_OS.replace(/\s+/g, '')}`}
                  className="spector-mono inline-flex min-h-[44px] items-center gap-1.5 px-2 text-xs text-[#050609]/75 hover:text-[#E5412D] transition-colors"
                >
                  <span>{CENTRALITA_EAR_OS}</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <VarenoFocusCard
                href="/bodas"
                code="01"
                category="Producción en Vivo"
                title="Ceremonia, Directo & Fiesta"
                summary="Un solo contrato. Puntualidad y sonido calibrado."
                img="/images/banana/finca_minimalist.jpg"
                alt="Gala nocturna organizada por Productora EAR"
                priority
              />
            </div>
          </div>

          {/* Buscador Inteligente con paso de contexto a /presupuesto o /b2g */}
          <div className="border-t border-black/10 pt-6">
            <HomeAirbnbSearchSection />
          </div>
        </div>
      </section>

      {/* PANTALLA 2 · 3 PUERTAS + 4 VERTICALES CANÓNICAS */}
      <section
        data-home-screen="2"
        className="w-full border-b border-black/10 bg-[#F9F9F9] py-12 sm:py-16 lg:py-20"
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                Elige tu acceso
              </p>
              <h2 className="text-[28px] sm:text-[40px] font-semibold leading-[1.04] tracking-[-0.03em] text-[#050609]">
                Tres puertas claras, sin rodeos
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/arsenal/luces-navidad"
                className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] border border-[#E5412D]/40 bg-[#FFFFFF] px-3.5 py-2 text-[11px] uppercase tracking-[0.06em] text-[#E5412D] hover:bg-[#E5412D] hover:text-white transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>652 luces de Navidad</span>
              </Link>
              <Link
                href="/proveedores"
                className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3.5 py-2 text-[11px] uppercase tracking-[0.06em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D] transition-colors"
              >
                <span>Ver todo el catálogo</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <SovereignThreeDoorsDistributor />

          <section
            aria-label="Selección EAR de 4 verticales principales"
            data-spector-section="featured-projects"
            className="space-y-5 pt-2"
          >
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <h3 className="spector-mono text-xs uppercase tracking-[0.1em] text-[#050609]/70">
                Selección EAR · 4 verticales principales
              </h3>
              <Link
                href="/servicios"
                className="spector-mono text-[11px] uppercase tracking-[0.06em] text-[#E5412D] hover:underline"
              >
                Ver servicios y kits →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {FEATURED_VERTICALS.map((item, idx) => (
                <VarenoFocusCard
                  key={item.code}
                  href={item.href}
                  code={item.code}
                  category={item.category}
                  title={item.title}
                  summary={item.summary}
                  img={item.img}
                  alt={item.alt}
                  priority={idx < 4}
                />
              ))}
            </div>
          </section>
        </div>
      </section>

      {/* PANTALLA 3 · PRUEBA SOCIAL VERIFICABLE + CIERRE DIRECTO */}
      <div data-home-screen="3" className="w-full">
        <SpectorOdometer metrics={metrics} />

        <SpectorClientStory caseStudy={primaryStory} />

        <section className="w-full border-b border-black/10 bg-[#FFFFFF] py-12 sm:py-16">
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 rounded-[2px] border border-black/12 bg-[#F9F9F9] p-6 sm:p-8">
              <div className="space-y-2 max-w-2xl">
                <p className="spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                  Atención directa · Sin compromiso
                </p>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#050609]">
                  ¿Tienes fecha? Te cerramos propuesta hoy.
                </h2>
                <p className="text-sm text-[#050609]/75">
                  Navega, compara y arma tu evento libremente. Solo te pediremos tus datos al reservar o guardar tu presupuesto.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  href="/presupuesto"
                  className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#FFFFFF] transition-colors hover:bg-[#c83523]"
                >
                  <span>Presupuesto ahora</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-5 py-3 text-xs font-medium uppercase tracking-[0.08em] text-[#050609] transition-colors hover:border-[#050609]"
                >
                  <MessageCircle className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                  <span>WhatsApp {CENTRALITA_EAR_OS}</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>

      <SpectorFooter sourceRoute="/" />
    </div>
  );
}
