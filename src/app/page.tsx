import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { getPublicEditorialShowcase } from '@/lib/editorial/spector-showcase-service';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorHero } from '@/components/spector/SpectorHero';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import { SpectorClients3D } from '@/components/spector/SpectorClients3D';
import { SpectorProcess0123 } from '@/components/spector/SpectorProcess0123';
import { SpectorClientStory } from '@/components/spector/SpectorClientStory';
import { SpectorReveal } from '@/components/spector/SpectorReveal';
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
    summary: 'Solista desde 350 € o formación completa con vestuario de gran gala.',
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

  return (
    <div className="spector-root pt-16 sm:pt-20 lg:pt-24 relative w-full max-w-full overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      <SpectorNavbar activePath="/" />
      <SpectorHero variant="home" />

      <section
        className="w-full border-t border-black/10 bg-[#FFFFFF] py-20 text-[#050609] lg:py-28"
        data-spector-section="featured-projects"
      >
        <div className="mx-auto max-w-[1440px] px-6 lg:px-10 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-black/10 pb-8">
            <div>
              <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-[#E5412D] mb-3">
                Proyectos &amp; Verticales
              </p>
              <h2 className="font-sans text-[36px] sm:text-[56px] lg:text-[78px] font-semibold leading-[0.98] tracking-[-0.04em] uppercase text-[#050609]">
                SELECCIÓN EAR
              </h2>
            </div>
            <Link
              href="/proveedores"
              className="inline-flex items-center gap-2 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-4 py-2.5 font-mono text-[12px] uppercase tracking-[0.08em] text-[#050609] transition-colors hover:border-[#E5412D] hover:text-[#E5412D]"
            >
              Ver todo el catálogo <ArrowRight strokeWidth={1.5} className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {FEATURED_VERTICALS.map((item, idx) => (
              <SpectorReveal key={item.code} delayMs={idx * 50}>
                <VarenoFocusCard
                  href={item.href}
                  code={item.code}
                  category={item.category}
                  title={item.title}
                  summary={item.summary}
                  img={item.img}
                  alt={item.alt}
                  priority={idx < 6}
                />
              </SpectorReveal>
            ))}
          </div>
        </div>
      </section>

      <SpectorOdometer
        metrics={(() => {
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
              label: 'Protocolo de respuesta (< 2h)',
              value: 2,
              suffix: 'h',
            },
          ];
        })()}
      />

      <SpectorClients3D />

      <SpectorProcess0123 />

      <SpectorClientStory caseStudy={primaryStory} />

      <SpectorFooter sourceRoute="/" />
    </div>
  );
}
