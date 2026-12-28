import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';
import BodasProvinciaLanding from '@/components/bodas/BodasProvinciaLanding';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import { buildServiceBreadcrumbGraph, serializeJsonLd } from '@/lib/seo/jsonld-builder';

export const dynamic = 'force-static';

const BODAS_SERVICIOS = ['dj', 'mariachi', 'sonido', 'fincas', 'catering'] as const;

export function generateStaticParams(): Array<{ provincia: string; servicio: string }> {
  return Object.keys(PROVINCIAS_52_GRAPH).flatMap((provincia) =>
    BODAS_SERVICIOS.map((servicio) => ({ provincia, servicio })),
  );
}

export async function generateMetadata(props: { params: Promise<{ provincia: string; servicio: string }> }): Promise<Metadata> {
  const { provincia, servicio } = await props.params;
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) notFound();
  const name = prov.name;
  const svc = servicio.replace(/-/g, ' ');
  const title = `${svc.charAt(0).toUpperCase() + svc.slice(1)} para bodas en ${name} | Productora EAR`;
  const description = `${svc.charAt(0).toUpperCase() + svc.slice(1)} para tu boda en ${name}: sonido, DJ, música en directo y fincas con presupuesto cerrado y reserva online. Pide disponibilidad.`;
  const url = `https://www.productoraear.com/bodas/${provincia}/${servicio}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'Productora EAR', locale: 'es_ES', type: 'website' },
  };
}

export default async function Page(props: { params: Promise<{ provincia: string; servicio: string }> }): Promise<React.JSX.Element> {
  const { provincia, servicio } = await props.params;
  const prov = PROVINCIAS_52_GRAPH[provincia];
  if (!prov) notFound();
  const svcClean = servicio.replace(/-/g, ' ');
  const svcLabel = svcClean.charAt(0).toUpperCase() + svcClean.slice(1);
  const canonicalUrl = `https://www.productoraear.com/bodas/${provincia}/${servicio}`;
  const geoGraph = buildServiceBreadcrumbGraph({
    breadcrumbs: [
      { name: 'Inicio', url: 'https://www.productoraear.com/' },
      { name: 'Bodas', url: 'https://www.productoraear.com/bodas' },
      { name: `Bodas en ${prov.name}`, url: `https://www.productoraear.com/bodas/${provincia}` },
      { name: svcLabel, url: canonicalUrl },
    ],
    serviceName: `${svcLabel} para bodas en ${prov.name}`,
    serviceDescription: `${svcLabel} para tu boda en ${prov.name}: sonido, DJ, música en directo y fincas con presupuesto cerrado y reserva online.`,
    canonicalUrl,
    areaServed: prov.name,
  });
  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(geoGraph) }}
      />
      <BodasProvinciaLanding provincia={provincia} servicio={servicio} />
      <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-6 lg:px-10">
        <BeliefLadderBand vertical="boda" locationLabel={prov.name} />
      </div>
    </div>
  );
}
