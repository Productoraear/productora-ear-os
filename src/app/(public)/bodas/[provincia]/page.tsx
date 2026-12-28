import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import BodasProvinciaLanding from '@/components/bodas/BodasProvinciaLanding';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import { buildServiceBreadcrumbGraph, serializeJsonLd } from '@/lib/seo/jsonld-builder';

export const dynamic = 'force-static';

export function generateStaticParams(): Array<{ provincia: string }> {
  return Object.keys(PROVINCIAS_52_GRAPH).map((provincia) => ({ provincia }));
}

export async function generateMetadata(props: { params: Promise<{ provincia: string }> }): Promise<Metadata> {
  const { provincia } = await props.params;
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) notFound();
  const name = prov.name;
  const title = `Bodas en ${name}: música, sonido y fincas | Productora EAR`;
  const description = `Organiza tu boda en ${name}: DJ, música en directo, sonido profesional y fincas con presupuesto cerrado y reserva online. Pide disponibilidad.`;
  const url = `https://www.productoraear.com/bodas/${provincia}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'Productora EAR', locale: 'es_ES', type: 'website' },
  };
}

export default async function Page(props: { params: Promise<{ provincia: string }> }): Promise<React.JSX.Element> {
  const { provincia } = await props.params;
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) notFound();
  const canonicalUrl = `https://www.productoraear.com/bodas/${provincia}`;
  const geoGraph = buildServiceBreadcrumbGraph({
    breadcrumbs: [
      { name: 'Inicio', url: 'https://www.productoraear.com/' },
      { name: 'Bodas', url: 'https://www.productoraear.com/bodas' },
      { name: `Bodas en ${prov.name}`, url: canonicalUrl },
    ],
    serviceName: `Bodas y Producción en ${prov.name}`,
    serviceDescription: `Organiza tu boda en ${prov.name}: DJ, música en directo, sonido profesional y fincas con presupuesto cerrado y reserva online.`,
    canonicalUrl,
    areaServed: prov.name,
  });
  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(geoGraph) }}
      />
      <BodasProvinciaLanding provincia={provincia} />
      <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-6 lg:px-10">
        <BeliefLadderBand vertical="boda" locationLabel={prov.name} />
      </div>
    </div>
  );
}
