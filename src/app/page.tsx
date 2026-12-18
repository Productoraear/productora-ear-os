import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { VarenoFeaturedShowcase } from '@/components/home/VarenoFeaturedShowcase';
import { SceneDirectorProvider } from '@/components/home/SceneDirectorProvider';
import { ScrollTelemetryRuler } from '@/components/ui/ViewfinderPrimitives';
import { getVarenoEditorialConfig } from '@/lib/config/vareno-editorial-config';
import {
  PROVIDERS_GRAND_TOTAL,
  PROVIDERS_WITH_VERIFIED_GEO,
} from '@/lib/constants/providers-manifest';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';

export const metadata: Metadata = {
  title: 'Productora EAR · Bodas, Eventos y Música en 52 Provincias',
  description:
    'Plataforma de contratación directa en 52 provincias de España: fincas verificadas, música en directo con Edwin Agudelo y producción técnica integral con fianza protegida.',
  alternates: {
    canonical: 'https://www.productoraear.com',
    languages: {
      'es-ES': 'https://www.productoraear.com',
      en: 'https://www.productoraear.com/en',
      'x-default': 'https://www.productoraear.com',
    },
  },
  openGraph: {
    title: 'Productora EAR · Bodas, Eventos y Música en 52 Provincias',
    description:
      'Gastronomía y fincas verificadas en toda España, música en directo (Edwin Agudelo) y sonido profesional con presupuesto cerrado.',
    url: 'https://www.productoraear.com',
    siteName: 'Productora EAR',
    locale: 'es_ES',
    type: 'website',
  },
};

export const revalidate = 300;

export default async function Home(): Promise<React.JSX.Element> {
  const varenoConfig = getVarenoEditorialConfig();
  const totalProvinces = Object.keys(PROVINCIAS_52_GRAPH).length;
  const heroVideoExists = fs.existsSync(
    path.join(process.cwd(), 'public', 'videos', 'hero-vareno.mp4'),
  );

  return (
    <SceneDirectorProvider>
      <main className="pt-24 relative w-full max-w-full overflow-x-clip bg-[#080807] font-sans text-[#FFFBF2] selection:bg-[#ecb613] selection:text-[#080807]">
        <ScrollTelemetryRuler
          sectionIds={[
            'hero-principal',
            'seleccion-destacada',
            'introduccion-estudio',
            'servicios-verticales',
            'cierre-cta',
          ]}
        />
        <VarenoFeaturedShowcase
          config={varenoConfig}
          heroVideoSrc={heroVideoExists ? '/videos/hero-vareno.mp4' : null}
          studioNumbers={{
            totalProviders: PROVIDERS_GRAND_TOTAL,
            verifiedGeoCount: PROVIDERS_WITH_VERIFIED_GEO,
            totalProvinces,
            averageRating: '4.7 / 5',
          }}
        />
      </main>
    </SceneDirectorProvider>
  );
}
