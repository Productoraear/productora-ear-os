import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, LayoutGrid, MessageCircle } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { getPublicEditorialShowcase } from '@/lib/editorial/spector-showcase-service';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import SeatingPlanner from '@/components/seating/SeatingPlanner';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import { SpectorClientStory } from '@/components/spector/SpectorClientStory';
import { VarenoFocusMedia } from '@/components/ui/VarenoFocusCard';
import { BodasPricingPacks } from '@/components/bodas/BodasPricingPacks';
import { BodasCopyPhoneButton } from '@/components/bodas/BodasCopyPhoneButton';

export const dynamic = 'force-dynamic';

const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');
const FMT_EUR = new Intl.NumberFormat('es-ES');

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/bodas',
    title: 'Música, Producción y Plano de Mesas para Bodas | Productora EAR',
    description: `Solista desde ${TARIFA_BASE_SOLISTA_EUR} € (${SOLISTA_KM_INCLUIDOS} km incluidos), mariachis de gala, sonido calibrado y organizador de mesas 2D/3D gratis en España.`,
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/bodas',
  },
};

const TOP_PROVINCES: ReadonlyArray<{ name: string; count: string; slug: string }> = [
  { name: 'Madrid', count: '419 espacios', slug: 'madrid' },
  { name: 'Barcelona', count: '524 espacios', slug: 'barcelona' },
  { name: 'Valencia', count: '235 espacios', slug: 'valencia' },
  { name: 'Sevilla', count: '237 espacios', slug: 'sevilla' },
  { name: 'Málaga', count: '290 espacios', slug: 'malaga' },
  { name: 'Toledo', count: '185 espacios', slug: 'toledo' },
  { name: 'Alicante', count: '289 espacios', slug: 'alicante' },
  { name: 'Cádiz', count: '227 espacios', slug: 'cadiz' },
];

export default async function BodasPage(): Promise<React.JSX.Element> {
  const showcase = await getPublicEditorialShowcase();
  const primaryStory = showcase.caseStudies[0] ?? null;
  const waHref = `https://wa.me/${WA_DIGITS}?text=${encodeURIComponent(
    'Hola Productora EAR, quiero consultar disponibilidad y presupuesto para mi boda.',
  )}`;

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      <main>
        {/* PANTALLA 1 · HERO COMPACTO + MENÚ BODAS CON PLANO DE MESAS GRATIS */}
        <section
          data-bodas-screen="1"
          className="border-b border-black/10 bg-[#FFFFFF] py-10 sm:py-14"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-5">
                <p className="spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                  Bodas y celebraciones · 52 provincias
                </p>
                <h1 className="text-[36px] sm:text-[52px] lg:text-[64px] font-semibold leading-[0.98] tracking-[-0.04em] text-[#050609]">
                  Bodas con <span className="text-[#E5412D]">música real</span> y mesas bajo control.
                </h1>
                <p className="text-base sm:text-lg leading-relaxed text-[#050609]/75 max-w-2xl">
                  Solista desde {TARIFA_BASE_SOLISTA_EUR} € ({SOLISTA_KM_INCLUIDOS} km incluidos), DJ, sonido calibrado y nuestro organizador de mesas 2D/3D gratis para probar sin registro.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href="#seating-gratis"
                    className="spector-mono inline-flex min-h-[46px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523]"
                  >
                    <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                    <span>Probar plano de mesas gratis</span>
                  </a>
                  <Link
                    href="/presupuesto?tipo=boda_gala&perfil=particular"
                    className="spector-mono inline-flex min-h-[46px] items-center gap-2 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-5 text-xs font-medium uppercase tracking-[0.06em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D]"
                  >
                    <span>Calcular presupuesto</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <BodasCopyPhoneButton variant="light" />
                </div>
              </div>

              <div className="lg:col-span-5">
                <VarenoFocusMedia
                  img="/images/banana/finca_luxury_gala.jpg"
                  alt="Celebración de boda en finca iluminada con Productora EAR"
                  width={960}
                  height={720}
                  priority
                  aspectClass="aspect-[4/3]"
                  badgeLabel="AF LOCK"
                />
              </div>
            </div>

            {/* Submenú de Bodas destacando el SeatingBoard gratis */}
            <nav
              aria-label="Accesos rápidos de bodas"
              className="flex flex-wrap items-center gap-2 border-t border-black/10 pt-5"
            >
              <a
                href="#seating-gratis"
                className="spector-mono rounded-[2px] border border-[#E5412D] bg-[#050609] px-3 py-1.5 text-[11px] uppercase tracking-[0.06em] text-[#FFEEC8]"
              >
                Plano de mesas 2D/3D (Gratis)
              </a>
              <Link
                href="/seating-planner"
                className="spector-mono rounded-[2px] border border-black/12 bg-[#F9F9F9] px-3 py-1.5 text-[11px] uppercase tracking-[0.06em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D]"
              >
                Pantalla completa
              </Link>
              <Link
                href="/mariachis"
                className="spector-mono rounded-[2px] border border-black/12 bg-[#F9F9F9] px-3 py-1.5 text-[11px] uppercase tracking-[0.06em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D]"
              >
                Mariachis
              </Link>
              <Link
                href="/bodas/dj"
                className="spector-mono rounded-[2px] border border-black/12 bg-[#F9F9F9] px-3 py-1.5 text-[11px] uppercase tracking-[0.06em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D]"
              >
                DJ y sonido
              </Link>
              <Link
                href="/bodas/guias"
                className="spector-mono rounded-[2px] border border-black/12 bg-[#F9F9F9] px-3 py-1.5 text-[11px] uppercase tracking-[0.06em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D]"
              >
                Guías de boda
              </Link>
            </nav>
          </div>
        </section>

        {/* PANTALLA 2 · SEATINGBOARD 2D/3D GRATIS + PACKS */}
        <section
          id="seating-gratis"
          data-bodas-screen="2"
          className="scroll-mt-24 border-b border-black/10 bg-[#F9F9F9] py-12 sm:py-16"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-12">
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="spector-mono text-[11px] uppercase tracking-[0.1em] text-[#E5412D]">
                    Herramienta libre · Sin registro para diseñar
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#050609]">
                    Organizador de mesas 2D / 3D (valorado en 190 €)
                  </h2>
                </div>
                <Link
                  href="/seating-planner"
                  className="spector-mono text-xs uppercase tracking-[0.06em] text-[#E5412D] hover:underline"
                >
                  Abrir en pantalla completa →
                </Link>
              </div>

              <div className="rounded-[2px] border border-black/12 bg-[#FFFFFF] p-3 sm:p-5 overflow-x-clip">
                <SeatingPlanner
                  initialPax={120}
                  initialVenueCapacity={180}
                  initialShape="round"
                  initialEventName="Nuestra Boda"
                  catalogValueEur="190,00"
                  depositEur={FMT_EUR.format(DEPOSITO_STRIPE_EUR)}
                  phoneE164={CENTRALITA_EAR_OS.replace(/\s+/g, '')}
                />
              </div>
            </div>

            <div className="space-y-5 border-t border-black/10 pt-8">
              <div>
                <p className="spector-mono text-[11px] uppercase tracking-[0.1em] text-[#E5412D]">
                  Packs cerrados
                </p>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#050609]">
                  Elige tu pack o suma pieza a pieza
                </h2>
              </div>
              <BodasPricingPacks />
            </div>
          </div>
        </section>

        {/* PANTALLA 3 · PRUEBA SOCIAL + PROVINCIAS + CIERRE */}
        <div data-bodas-screen="3" className="w-full">
          <SpectorOdometer
            metrics={showcase.metrics.map((m) => ({
              key: m.key,
              label: m.label,
              value: m.value,
              suffix: m.suffix,
            }))}
          />

          <SpectorClientStory caseStudy={primaryStory} />

          <section className="border-b border-black/10 bg-[#FFFFFF] py-12 sm:py-16">
            <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-10">
              <div className="space-y-4">
                <p className="spector-mono text-[11px] uppercase tracking-[0.1em] text-[#E5412D]">
                  Cobertura nacional
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {TOP_PROVINCES.map((prov) => (
                    <Link
                      key={prov.slug}
                      href={`/bodas/${prov.slug}`}
                      className="rounded-[2px] border border-black/12 bg-[#F9F9F9] p-4 flex flex-col gap-0.5 hover:border-[#E5412D] transition-colors"
                    >
                      <span className="text-base font-semibold text-[#050609]">{prov.name}</span>
                      <span className="spector-mono text-[11px] text-[#050609]/65">{prov.count}</span>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="rounded-[2px] border border-black/12 bg-[#F9F9F9] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-1.5">
                  <p className="spector-mono text-[11px] uppercase tracking-[0.1em] text-[#E5412D]">
                    Atención directa · {CENTRALITA_EAR_OS}
                  </p>
                  <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[#050609]">
                    Bloquea tu fecha con {DEPOSITO_STRIPE_EUR} € 100 % deducibles.
                  </h2>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href="/presupuesto?tipo=boda_gala&perfil=particular"
                    className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523]"
                  >
                    <span>Presupuesto ahora</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.06em] text-[#050609] hover:border-[#050609]"
                  >
                    <MessageCircle className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
