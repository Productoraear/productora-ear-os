import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Car, Heart, Music, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { SpectorHero } from '@/components/spector/SpectorHero';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import { SpectorProcess0123 } from '@/components/spector/SpectorProcess0123';
import { SpectorClients3D } from '@/components/spector/SpectorClients3D';
import { SpectorReveal } from '@/components/spector/SpectorReveal';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import { ServiciosActProgressNav } from '@/components/servicios/ServiciosActProgressNav';
import { ServiciosCatalogPacks } from '@/components/servicios/ServiciosCatalogPacks';
import { ServiciosCopyPhoneButton } from '@/components/servicios/ServiciosCopyPhoneButton';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/servicios',
    title: 'Servicios de Producción para Eventos | Productora EAR',
    description:
      'Sonido profesional, música en directo, DJ, iluminación y transporte VIP para eventos con presupuesto cerrado y fianza de 100 € deducible en España.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/servicios',
  },
};

const QUICK_ROUTES: ReadonlyArray<{
  readonly num: string;
  readonly title: string;
  readonly body: string;
  readonly href: string;
  readonly icon: typeof Music;
}> = [
  {
    num: '01',
    title: 'Bodas y celebraciones',
    body: 'Packs cerrados de ceremonia, cóctel, banquete y fiesta con fianza deducible.',
    href: '/bodas',
    icon: Heart,
  },
  {
    num: '02',
    title: 'Mariachis de gala',
    body: 'Serenatas, entradas nupciales y repertorio en directo en las 52 provincias.',
    href: '/mariachis',
    icon: Music,
  },
  {
    num: '03',
    title: 'Transporte VIP y flota',
    body: 'Chófer privado, berlinas ejecutivas y traslados para eventos y galas.',
    href: '/servicios/transporte-vip',
    icon: Car,
  },
  {
    num: '04',
    title: 'Catálogo de proveedores',
    body: 'Explora fincas, fotógrafos, catering y profesionales verificados.',
    href: '/proveedores',
    icon: Users,
  },
];

const FEATURED_PROVINCES = [
  { slug: 'madrid', name: 'Madrid' },
  { slug: 'barcelona', name: 'Barcelona' },
  { slug: 'toledo', name: 'Toledo' },
  { slug: 'valencia', name: 'Valencia' },
  { slug: 'sevilla', name: 'Sevilla' },
  { slug: 'malaga', name: 'Málaga' },
  { slug: 'alicante', name: 'Alicante' },
  { slug: 'zaragoza', name: 'Zaragoza' },
] as const;

export default function ServiciosPage(): React.JSX.Element {
  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      {/* ACTO 01 · PROMESA */}
      <div id="acto-01" className="scroll-mt-24" data-servicios-act="01">
        <SpectorHero
          variant="custom"
          custom={{
            eyebrow: 'Servicios y producción · 52 provincias',
            headline: 'SERVICIOS DE',
            accentWord: 'PRODUCCIÓN REAL',
            lead: `Sonido profesional, música en directo desde ${TARIFA_BASE_SOLISTA_EUR} € (${SOLISTA_KM_INCLUIDOS} km incluidos), DJ, iluminación y transporte VIP con presupuesto cerrado por escrito.`,
            sideTag: 'Sin intermediarios · Presupuesto cerrado',
            sideBody: `Añade los servicios que necesitas a tu evento y confirma con fianza de ${DEPOSITO_STRIPE_EUR} € deducible desde Centralita ${CENTRALITA_EAR_OS}.`,
            imageSrc: '/images/banana/finca_luxury_gala.jpg',
            imageAlt: 'Producción técnica y música en directo con Productora EAR',
            primaryCta: { label: 'Calcular presupuesto', href: '/presupuesto' },
            secondaryCta: { label: 'Ver proveedores', href: '/proveedores' },
          }}
        />
      </div>

      <ServiciosActProgressNav />

      <main className="w-full">
        {/* ACTO 02 · CONFIGURADOR Y PACKS HORMOZI */}
        <section
          id="acto-02"
          data-servicios-act="02"
          className="scroll-mt-28 border-b border-black/10 bg-[#F9F9F9] py-20 text-[#262A2D] lg:py-24"
        >
          <div className="mx-auto max-w-[1440px] space-y-12 px-5 sm:px-6 lg:px-10">
            <SpectorReveal>
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#E5412D]">
                    Acto 02 / Configura tu evento
                  </p>
                  <h2 className="mt-2 text-[clamp(32px,4.5vw,58px)] font-semibold leading-[0.98] tracking-[-0.03em] text-[#050609]">
                    Elige ambiente, aforo y servicios
                  </h2>
                </div>
                <p className="max-w-md text-sm text-[#262A2D]/75">
                  Suma cada servicio a tu carrito o solicita un presupuesto a medida con confirmación directa.
                </p>
              </div>
            </SpectorReveal>

            <ServiciosCatalogPacks />
          </div>
        </section>

        <SpectorOdometer
          metrics={[
            { key: 'provinces', label: 'Provincias cubiertas', value: 52, suffix: '' },
            { key: 'base_rate', label: 'Solista desde', value: TARIFA_BASE_SOLISTA_EUR, suffix: '€' },
            { key: 'free_km', label: 'Kilómetros incluidos', value: SOLISTA_KM_INCLUIDOS, suffix: 'km' },
            { key: 'deposit', label: 'Fianza deducible', value: DEPOSITO_STRIPE_EUR, suffix: '€' },
          ]}
        />

        {/* ACTO 03 · GARANTÍA Y ACCESOS DIRECTOS */}
        <div id="acto-03" className="scroll-mt-28" data-servicios-act="03">
          <SpectorProcess0123
            eyebrow="Acto 03 / Garantía de ejecución"
            heading="CERRADO POR ESCRITO"
            subtitle="Cuatro pasos para pasar de idea a producción ejecutada sin imprevistos."
            steps={[
              {
                num: '01 /',
                title: 'Cuéntanos fecha, lugar y aforo',
                body: 'Definimos cobertura sonora, tiempos clave y formato musical idóneo.',
              },
              {
                num: '02 /',
                title: 'Presupuesto cerrado y claro',
                body: 'Ves cada concepto separado antes de aceptar, sin recargos escondidos.',
              },
              {
                num: '03 /',
                title: `Fianza ${DEPOSITO_STRIPE_EUR} € deducible`,
                body: 'Bloquea tu fecha y equipo con contrato escrito y relevo garantizado.',
              },
              {
                num: '04 /',
                title: 'Ejecución puntual en sitio',
                body: `Seguimiento directo desde nuestra Centralita (${CENTRALITA_EAR_OS}).`,
              },
            ]}
          />

          <section className="border-b border-white/10 bg-[#0D0F14] py-20 text-[#F2F2F2]">
            <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-10">
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#E5412D]">
                    Especialidades conectadas
                  </p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">
                    Verticales y servicios clave
                  </h2>
                </div>
                <ServiciosCopyPhoneButton variant="dark" />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {QUICK_ROUTES.map((r) => {
                  const Icon = r.icon;
                  return (
                    <Link
                      key={r.num}
                      href={r.href}
                      className="spector-card-hover group flex h-full flex-col justify-between border border-white/12 bg-[#050609] p-6 hover:border-[#E5412D] transition-colors"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="spector-mono text-xs text-[#E5412D]">{r.num} /</span>
                          <Icon className="h-5 w-5 text-[#FFEEC8]" aria-hidden="true" />
                        </div>
                        <h3 className="text-xl font-semibold group-hover:text-[#E5412D] transition-colors">
                          {r.title}
                        </h3>
                        <p className="text-sm text-[#ADADAD]">{r.body}</p>
                      </div>
                      <span className="spector-mono mt-6 inline-flex items-center gap-1.5 text-xs uppercase text-[#F2F2F2]">
                        Abrir <ArrowRight className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                      </span>
                    </Link>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 border border-white/10 bg-[#050609] p-5 text-xs text-[#ADADAD]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#FFEEC8]" aria-hidden="true" />
                <span className="spector-mono">
                  Reclama tu ficha si ofreces servicios para eventos en España:
                </span>
                <Link
                  href="/reclamar-perfil"
                  className="spector-mono inline-flex items-center gap-1 text-[#E5412D] hover:text-[#FFEEC8] transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Alta gratuita de proveedor</span>
                </Link>
              </div>
            </div>
          </section>
        </div>

        {/* ACTO 04 · COBERTURA Y PRUEBA SOCIAL */}
        <div id="acto-04" className="scroll-mt-28" data-servicios-act="04">
          <SpectorClients3D includeInsigniaVenue={false} />

          <section className="border-b border-black/10 bg-[#FFFFFF] py-20 text-[#262A2D]">
            <div className="mx-auto max-w-[1440px] space-y-10 px-5 sm:px-6 lg:px-10">
              <div className="space-y-2">
                <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#E5412D]">
                  Acto 04 / Cobertura nacional
                </p>
                <h2 className="text-3xl font-semibold tracking-[-0.03em] text-[#050609]">
                  Producción de sonido e iluminación por provincia
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {FEATURED_PROVINCES.map((p) => (
                  <Link
                    key={p.slug}
                    href={`/servicios/sonido-iluminacion/${p.slug}`}
                    className="spector-card-hover flex items-center justify-between border border-black/12 bg-[#F9F9F9] p-4 hover:border-[#E5412D] transition-colors"
                  >
                    <span className="font-medium text-[#050609]">{p.name}</span>
                    <ArrowRight className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          </section>

          <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-6 lg:px-10">
            <BeliefLadderBand vertical="corporativo" />
          </div>
        </div>
      </main>
    </div>
  );
}
