import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { buildServiceBreadcrumbGraph, serializeJsonLd } from '@/lib/seo/jsonld-builder';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import { ServiciosCopyPhoneButton } from '@/components/servicios/ServiciosCopyPhoneButton';

export const dynamic = 'force-dynamic';

interface ServicioProvinciaPageProps {
  params: Promise<{ servicio: string; provincia: string }>;
}

function formatServiceLabel(slug: string): string {
  return slug
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function fmt(n: number): string {
  return new Intl.NumberFormat('es-ES').format(n);
}

export async function generateMetadata({
  params,
}: ServicioProvinciaPageProps): Promise<Metadata> {
  const { servicio, provincia } = await params;
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) notFound();
  const svcLabel = formatServiceLabel(servicio);
  const canonical = `https://www.productoraear.com/servicios/${servicio}/${provincia}`;

  return {
    title: `${svcLabel} en ${prov.name} | Productora EAR`,
    description: `${svcLabel} para eventos en ${prov.name}: equipo propio, presupuesto cerrado y fianza de ${DEPOSITO_STRIPE_EUR} € deducible. Solicita disponibilidad hoy.`,
    alternates: { canonical },
  };
}

export default async function ServicioProvinciaPage({
  params,
}: ServicioProvinciaPageProps): Promise<React.JSX.Element> {
  const { servicio, provincia } = await params;
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) notFound();

  const svcLabel = formatServiceLabel(servicio);
  const canonicalUrl = `https://www.productoraear.com/servicios/${servicio}/${provincia}`;
  const geoGraph = buildServiceBreadcrumbGraph({
    breadcrumbs: [
      { name: 'Inicio', url: 'https://www.productoraear.com/' },
      { name: 'Servicios', url: 'https://www.productoraear.com/servicios' },
      { name: `${svcLabel} en ${prov.name}`, url: canonicalUrl },
    ],
    serviceName: `${svcLabel} en ${prov.name}`,
    serviceDescription: `Servicio profesional de ${svcLabel} en ${prov.name} con presupuesto cerrado y atención directa.`,
    canonicalUrl,
    areaServed: prov.name,
  });

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(geoGraph) }}
      />

      {/* Acto 01 · Hero */}
      <section className="border-b border-white/10 bg-[#050609] py-16 sm:py-24">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <nav aria-label="Migas de pan" className="spector-mono mb-8 flex flex-wrap items-center gap-2 text-xs text-[#ADADAD]">
            <Link href="/" className="hover:text-[#F2F2F2] transition-colors">Inicio</Link>
            <span>/</span>
            <Link href="/servicios" className="hover:text-[#F2F2F2] transition-colors">Servicios</Link>
            <span>/</span>
            <span className="text-[#FFEEC8]">{svcLabel} en {prov.name}</span>
          </nav>

          <p className="spector-mono mb-4 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            01 / Cobertura {prov.community}
          </p>
          <h1 className="max-w-4xl text-[clamp(38px,5.6vw,78px)] font-semibold leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
            {svcLabel} en {prov.name}
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#ADADAD]">
            Producción técnica y música en directo para bodas, empresas y celebraciones en {prov.name}.
            Solista desde <strong className="text-[#FFEEC8]">{fmt(TARIFA_BASE_SOLISTA_EUR)} €</strong> ({SOLISTA_KM_INCLUIDOS} km incluidos)
            y fianza de {fmt(DEPOSITO_STRIPE_EUR)} € deducible.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link
              href={`/presupuesto?provincia=${encodeURIComponent(prov.name)}&servicio=${encodeURIComponent(servicio)}`}
              className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] transition-colors"
            >
              <span>Pedir presupuesto</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={`/proveedores?provincia=${encodeURIComponent(prov.name)}`}
              className="spector-mono inline-flex min-h-[44px] items-center rounded-[2px] border border-white/20 px-6 py-3 text-xs uppercase tracking-[0.08em] text-[#F2F2F2] hover:border-[#FFEEC8] hover:text-[#FFEEC8] transition-colors"
            >
              Ver proveedores
            </Link>
            <ServiciosCopyPhoneButton variant="dark" />
          </div>
        </div>
      </section>

      {/* Acto 02 · Tarifas claras */}
      <section className="border-b border-black/10 bg-[#FFFFFF] py-16 text-[#262A2D]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
          <p className="spector-mono mb-3 text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            02 / Tarifas transparentes
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="border border-black/12 bg-[#F9F9F9] p-6">
              <p className="spector-mono text-[11px] uppercase text-[#262A2D]/60">Solista directo</p>
              <p className="spector-mono mt-2 text-2xl font-bold text-[#050609] tabular-nums">
                {fmt(TARIFA_BASE_SOLISTA_EUR)} €
              </p>
              <p className="mt-1 text-xs text-[#262A2D]/70">{SOLISTA_KM_INCLUIDOS} km incluidos</p>
            </div>
            <div className="border border-black/12 bg-[#F9F9F9] p-6">
              <p className="spector-mono text-[11px] uppercase text-[#262A2D]/60">Desplazamiento base</p>
              <p className="spector-mono mt-2 text-2xl font-bold text-[#050609] tabular-nums">
                {fmt(prov.deliveryCostBase)} €
              </p>
              <p className="mt-1 text-xs text-[#262A2D]/70">Hasta {prov.capital} ({fmt(prov.distanceFromHubKm)} km)</p>
            </div>
            <div className="border border-[#E5412D] bg-[#050609] p-6 text-[#F2F2F2]">
              <p className="spector-mono text-[11px] uppercase text-[#FFEEC8]">Fianza de reserva</p>
              <p className="spector-mono mt-2 text-2xl font-bold tabular-nums">
                {fmt(DEPOSITO_STRIPE_EUR)} €
              </p>
              <p className="mt-1 text-xs text-[#ADADAD]">100 % deducible</p>
            </div>
          </div>
        </div>
      </section>

      {/* Acto 03 · Garantía */}
      <section className="border-b border-white/10 bg-[#0D0F14] py-16">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-6">
          <p className="spector-mono text-xs uppercase tracking-[0.1em] text-[#E5412D]">
            03 / Qué incluye cada contratación
          </p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              'Presupuesto cerrado por escrito antes de confirmar',
              'Montaje, prueba previa y coordinación con el espacio',
              `Relevo garantizado y soporte humano en ${CENTRALITA_EAR_OS}`,
            ].map((item) => (
              <div key={item} className="flex items-start gap-3 border border-white/12 bg-[#050609] p-5 text-sm text-[#E4E4E4]">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#FFEEC8]" aria-hidden="true" />
                <span>{item}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs text-[#ADADAD]">
            <ShieldCheck className="h-4 w-4 text-[#FFEEC8]" aria-hidden="true" />
            <span className="spector-mono">Sin comisiones ocultas · Atención directa en {prov.name}</span>
          </div>
        </div>
      </section>

      {/* Acto 04 · Escalera de confianza */}
      <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-6 lg:px-10">
        <BeliefLadderBand vertical="corporativo" locationLabel={prov.name} />
      </div>
    </div>
  );
}
