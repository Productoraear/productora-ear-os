import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import BodasProvinciaLanding from '@/components/bodas/BodasProvinciaLanding';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import { buildServiceBreadcrumbGraph, serializeJsonLd } from '@/lib/seo/jsonld-builder';

export const dynamic = 'force-dynamic';

interface BodasMunicipioPageProps {
  params: Promise<{ provincia: string; servicio: string; municipio: string }>;
}

function formatSlugLabel(slug: string): string {
  return slug
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export async function generateMetadata({ params }: BodasMunicipioPageProps): Promise<Metadata> {
  const { provincia, servicio, municipio } = await params;
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) notFound();
  const svcLabel = formatSlugLabel(servicio);
  const munLabel = formatSlugLabel(municipio);
  const canonical = `https://www.productoraear.com/bodas/${provincia}/${servicio}/${municipio}`;

  return {
    title: `${svcLabel} en ${munLabel} (${prov.name}) | Productora EAR`,
    description: `${svcLabel} para tu boda en ${munLabel}, ${prov.name}: música en directo, sonido calibrado y fincas verificadas con presupuesto cerrado.`,
    alternates: { canonical },
  };
}

export default async function BodasMunicipioPage({
  params,
}: BodasMunicipioPageProps): Promise<React.JSX.Element> {
  const { provincia, servicio, municipio } = await params;
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) notFound();

  const svcLabel = formatSlugLabel(servicio);
  const munLabel = formatSlugLabel(municipio);
  const canonicalUrl = `https://www.productoraear.com/bodas/${provincia}/${servicio}/${municipio}`;
  const geoGraph = buildServiceBreadcrumbGraph({
    breadcrumbs: [
      { name: 'Inicio', url: 'https://www.productoraear.com/' },
      { name: 'Bodas', url: 'https://www.productoraear.com/bodas' },
      { name: prov.name, url: `https://www.productoraear.com/bodas/${provincia}` },
      { name: `${svcLabel} en ${munLabel}`, url: canonicalUrl },
    ],
    serviceName: `${svcLabel} para bodas en ${munLabel}`,
    serviceDescription: `Producción y música en directo para bodas en ${munLabel} (${prov.name}) con presupuesto cerrado.`,
    canonicalUrl,
    areaServed: `${munLabel}, ${prov.name}`,
  });

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(geoGraph) }}
      />
      <BodasProvinciaLanding provincia={provincia} servicio={servicio} municipio={munLabel} />
      <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-6 lg:px-10">
        <BeliefLadderBand vertical="boda" locationLabel={`${munLabel} (${prov.name})`} />
      </div>
    </div>
  );
}
