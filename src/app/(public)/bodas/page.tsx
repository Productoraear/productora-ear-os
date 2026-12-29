import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { getPublicEditorialShowcase } from '@/lib/editorial/spector-showcase-service';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import { SpectorHero } from '@/components/spector/SpectorHero';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import { SpectorProcess0123 } from '@/components/spector/SpectorProcess0123';
import { SpectorClients3D } from '@/components/spector/SpectorClients3D';
import { SpectorClientStory } from '@/components/spector/SpectorClientStory';
import { SpectorReveal } from '@/components/spector/SpectorReveal';
import { SpectorSectionHeader } from '@/components/spector/SpectorSectionHeader';
import { BodasActProgressNav } from '@/components/bodas/BodasActProgressNav';
import { BodasPricingPacks } from '@/components/bodas/BodasPricingPacks';
import { BodasCopyPhoneButton } from '@/components/bodas/BodasCopyPhoneButton';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/bodas',
    title: 'Música y Producción de Bodas en España | Productora EAR',
    description: `Solista desde ${TARIFA_BASE_SOLISTA_EUR} € (${SOLISTA_KM_INCLUIDOS} km incluidos), mariachis de gala, sonido calibrado y fincas verificadas con presupuesto cerrado en las 52 provincias.`,
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/bodas',
  },
};

const WEDDING_SERVICES: ReadonlyArray<{
  num: string;
  title: string;
  body: string;
  href: string;
  cta: string;
}> = [
  {
    num: '01',
    title: 'Música en directo y mariachi',
    body: `Solista desde ${TARIFA_BASE_SOLISTA_EUR} € o mariachi de gala para ceremonia, cóctel y sorpresa.`,
    href: '/mariachis',
    cta: 'Ver música',
  },
  {
    num: '02',
    title: 'Fincas y catering de autor',
    body: 'Espacios verificados con cocina propia y menús cerrados sin sorpresas.',
    href: '/proveedores?categoria=catering',
    cta: 'Ver catering',
  },
  {
    num: '03',
    title: 'Fotografía y vídeo',
    body: 'Equipos con estilo editorial para documentar cada momento de la jornada.',
    href: '/proveedores?categoria=fotografia',
    cta: 'Ver fotógrafos',
  },
  {
    num: '04',
    title: 'DJ y sonido profesional',
    body: 'Montaje calibrado, microfonía limpia e iluminación pensada para cada espacio.',
    href: '/bodas/dj',
    cta: 'Ver DJs de boda',
  },
  {
    num: '05',
    title: 'Coordinación integral',
    body: 'Dirección de tiempos, proveedores y logística para disfrutar sin imprevistos.',
    href: '/proveedores?categoria=wedding-planner',
    cta: 'Ver coordinación',
  },
  {
    num: '06',
    title: 'Plano de mesas online',
    body: 'Organiza invitados y distribuciones en vista 2D/3D y modo enfoque por mesa.',
    href: '/bodas/herramientas/mesas',
    cta: 'Abrir mesas',
  },
  {
    num: '07',
    title: 'Guías prácticas de boda',
    body: 'Consejos de horarios, música en directo, logística de finca y control de presupuesto.',
    href: '/bodas/guias',
    cta: 'Leer guías',
  },
];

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

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      {/* ACTO 01 · PROMESA, PRUEBA Y ACCIÓN */}
      <div id="acto-01" className="scroll-mt-24" data-bodas-act="01">
        <SpectorHero
          variant="custom"
          custom={{
            eyebrow: 'Bodas y celebraciones · 52 provincias',
            headline: 'BODAS CON',
            accentWord: 'DIRECTO REAL',
            lead: `Música en directo desde ${TARIFA_BASE_SOLISTA_EUR} € (${SOLISTA_KM_INCLUIDOS} km incluidos), fincas verificadas, fotografía y sonido profesional con presupuesto cerrado por escrito.`,
            sideTag: 'Atención Directa · 52 Provincias',
            sideBody: `Sin subastas ni comisiones ocultas. Fianza de ${DEPOSITO_STRIPE_EUR} € deducible y respuesta directa desde Centralita ${CENTRALITA_EAR_OS}.`,
            imageSrc: '/images/banana/finca_luxury_gala.jpg',
            imageAlt: 'Celebración de boda en finca iluminada con Productora EAR',
            primaryCta: { label: 'Calcular presupuesto de boda', href: '/presupuesto?rol=boda' },
            secondaryCta: { label: 'Explorar proveedores', href: '/proveedores' },
          }}
        />
      </div>

      <BodasActProgressNav />

      <main className="w-full">
        {/* Franja rápida de contacto directo */}
        <section className="border-b border-white/10 bg-[#0D0F14] py-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 sm:px-6 lg:px-10">
            <div className="flex flex-wrap items-center gap-4 text-xs spector-mono text-[#ADADAD]">
              <span className="text-[#FFEEC8]">Fianza {DEPOSITO_STRIPE_EUR} € 100 % deducible</span>
              <span aria-hidden="true">·</span>
              <span>Solista desde {TARIFA_BASE_SOLISTA_EUR} € ({SOLISTA_KM_INCLUIDOS} km incluidos)</span>
              <span aria-hidden="true">·</span>
              <span>Cobertura en 52 provincias</span>
            </div>
            <BodasCopyPhoneButton variant="dark" />
          </div>
        </section>

        {/* ACTO 02 · PACKS HORMOZI + DISCIPLINAS */}
        <section
          id="acto-02"
          data-bodas-act="02"
          className="scroll-mt-28 border-b border-black/10 bg-[#F9F9F9] py-20 text-[#262A2D] lg:py-24"
        >
          <div className="mx-auto max-w-[1440px] space-y-12 px-5 sm:px-6 lg:px-10">
            <SpectorReveal>
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#E5412D]">
                    Acto 02 / Escalera de valor
                  </p>
                  <h2 className="mt-2 text-[clamp(32px,4.5vw,58px)] font-semibold leading-[0.98] tracking-[-0.03em] text-[#050609]">
                    Elige tu pack o suma pieza a pieza
                  </h2>
                </div>
                <p className="max-w-md text-sm text-[#262A2D]/75">
                  Precios transparentes calculados sobre tarifas oficiales. Añade servicios a tu evento y confirma en un solo presupuesto cerrado.
                </p>
              </div>
            </SpectorReveal>

            <BodasPricingPacks />
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 py-20 space-y-12">
          <SpectorReveal>
            <SpectorSectionHeader
              eyebrow="Servicios para Boda"
              title="TODO EN UN EVENTO"
              subtitle="Elige por packs coordinados o añade proveedores pieza a pieza a tu carrito con señal deducible."
            />
          </SpectorReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {WEDDING_SERVICES.map((svc, idx) => (
              <SpectorReveal key={svc.num} delayMs={idx * 45}>
                <article className="spector-card-hover h-full border border-white/15 bg-[#0D0F14] p-6 flex flex-col justify-between gap-6">
                  <div className="space-y-3">
                    <span className="spector-mono text-xs text-[#E5412D]">{svc.num} /</span>
                    <h3 className="text-[22px] font-medium tracking-[-0.03em] text-[#F2F2F2]">
                      {svc.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#ADADAD]">{svc.body}</p>
                  </div>
                  <Link
                    href={svc.href}
                    className="spector-mono inline-flex items-center gap-2 text-xs uppercase tracking-[0.08em] text-[#F2F2F2] hover:text-[#E5412D] transition-colors"
                  >
                    <span>{svc.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </article>
              </SpectorReveal>
            ))}
          </div>
        </section>

        {/* ACTO 03 · GARANTÍA Y PROCESO */}
        <div id="acto-03" className="scroll-mt-28" data-bodas-act="03">
          <SpectorOdometer
            metrics={showcase.metrics.map((m) => ({
              key: m.key,
              label: m.label,
              value: m.value,
              suffix: m.suffix,
            }))}
          />

          <SpectorProcess0123
            eyebrow="Acto 03 / Cómo organizamos tu boda"
            heading="DE LA IDEA AL DIRECTO"
            subtitle="Cuatro pasos sin fricciones para asegurar espacio, música y tiempos por escrito."
            steps={[
              {
                num: '01 /',
                title: 'Definimos tu fecha y estilo',
                body: 'Provincia, número de invitados y momentos clave (ceremonia, cóctel, banquete o fiesta).',
              },
              {
                num: '02 /',
                title: 'Comparamos opciones reales',
                body: 'Seleccionas proveedores compatibles o un pack coordinado con tarifas transparentes.',
              },
              {
                num: '03 /',
                title: 'Confirmación en menos de 2 horas',
                body: `Activamos verificación rápida con los proveedores y fianza de ${DEPOSITO_STRIPE_EUR} € 100 % deducible.`,
              },
              {
                num: '04 /',
                title: 'Producción puntual el día B',
                body: `Equipo coordinado desde nuestra Centralita (${CENTRALITA_EAR_OS}) hasta el cierre.`,
              },
            ]}
          />

          <section className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 py-16">
            <SpectorReveal>
              <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D] mb-5">
                Cobertura por Provincia
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {TOP_PROVINCES.map((prov) => (
                  <Link
                    key={prov.slug}
                    href={`/bodas/${prov.slug}`}
                    className="spector-card-hover border border-white/15 bg-[#0D0F14] p-4 flex flex-col gap-1 hover:border-[#E5412D] transition-colors"
                  >
                    <span className="text-lg font-medium text-[#F2F2F2]">{prov.name}</span>
                    <span className="spector-mono text-xs text-[#ADADAD]">{prov.count}</span>
                  </Link>
                ))}
              </div>
            </SpectorReveal>
          </section>
        </div>

        {/* ACTO 04 · PRUEBA SOCIAL Y CONVERSIÓN */}
        <div id="acto-04" className="scroll-mt-28" data-bodas-act="04">
          <SpectorClients3D includeInsigniaVenue={false} />
          <SpectorClientStory caseStudy={primaryStory} />
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 py-12">
            <BeliefLadderBand vertical="boda" />
          </div>
        </div>
      </main>
    </div>
  );
}
