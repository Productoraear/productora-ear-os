import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BespokeTemplate } from '@/app/components/SClassScreens/BespokeTemplate';
import ChauffeurVipView from '@/features/chauffeur/ui/ChauffeurVipView';
import { PROVINCIAS } from '@/lib/constants/seo-data';
import { resolveGeoLocation } from '@/lib/seo/semantic-engine';

interface PageProps {
  params: Promise<{
    slug: string[];
  }>;
}

export const dynamicParams = true;
export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!slug || slug.length === 0) return {};

  const isDoorway = slug.length >= 3;
  const fullPath = slug.join('-').toLowerCase();
  const lastSeg = slug[slug.length - 1].toLowerCase();
  const isLastProv = PROVINCIAS.includes(lastSeg);
  const provinceSlug = isLastProv ? lastSeg : 'madrid';
  const serviceSlug = isLastProv ? slug.slice(0, slug.length - 1).join('-') : slug.join('-');

  const geo = resolveGeoLocation(provinceSlug);
  const cityName =
    geo?.cityName ||
    geo?.name ||
    (provinceSlug ? provinceSlug.charAt(0).toUpperCase() + provinceSlug.slice(1) : 'Madrid');

  if (/chofer|conductor|transfer|coche|transporte-vip/.test(fullPath)) {
    return {
      title: `Chófer VIP y Vehículos de Representación en ${cityName} | Productora EAR`,
      description: `Flota ejecutiva y vehículos con chófer para bodas, traslados y eventos corporativos en ${cityName} con presupuesto cerrado.`,
      alternates: {
        canonical: isDoorway
          ? `https://www.productoraear.com/servicios/${slug[0]}`
          : `https://www.productoraear.com/servicios/${slug.join('/')}`,
      },
      ...(isDoorway ? { robots: { index: false, follow: false, nocache: true } } : {}),
    };
  }

  return {
    title: `${serviceSlug.replace(/-/g, ' ').toUpperCase()} en ${cityName} | Productora EAR`,
    description: `Servicios profesionales de ${serviceSlug.replace(/-/g, ' ')} en ${cityName} con equipo propio y presupuesto cerrado.`,
    alternates: {
      canonical: isDoorway
        ? `https://www.productoraear.com/servicios/${slug[0]}`
        : `https://www.productoraear.com/servicios/${slug.join('/')}`,
    },
    ...(isDoorway ? { robots: { index: false, follow: false, nocache: true } } : {}),
  };
}

export default async function ServiciosCatchAllPage({ params }: PageProps): Promise<React.JSX.Element> {
  const { slug } = await params;
  if (!slug || slug.length === 0) notFound();

  const fullPath = slug.join('-').toLowerCase();
  const lastSeg = slug[slug.length - 1].toLowerCase();
  const isLastProv = PROVINCIAS.includes(lastSeg);
  const provinceSlug = isLastProv ? lastSeg : 'madrid';
  const serviceSlug = isLastProv ? slug.slice(0, slug.length - 1).join('-') : slug.join('-');

  const geo = resolveGeoLocation(provinceSlug);
  const cityName =
    geo?.cityName ||
    geo?.name ||
    (provinceSlug ? provinceSlug.charAt(0).toUpperCase() + provinceSlug.slice(1) : 'Madrid');

  if (/chofer|conductor|transfer|coche|transporte-vip/.test(fullPath)) {
    return (
      <main className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
        <ChauffeurVipView location={cityName} />
      </main>
    );
  }

  return (
    <main className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <BespokeTemplate
        title={`${serviceSlug.replace(/-/g, ' ')} en ${cityName}`}
        description={`Producción directa y contratación transparente de ${serviceSlug.replace(/-/g, ' ')} en ${cityName}.`}
        location={cityName}
        province={cityName}
        category={serviceSlug}
        serviceId={serviceSlug}
        isApex={true}
      />
    </main>
  );
}
