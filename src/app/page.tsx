import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import { VarenoFeaturedShowcase } from '@/components/home/VarenoFeaturedShowcase';
import { getVarenoEditorialConfig } from '@/lib/config/vareno-editorial-config';
import {
  PROVIDERS_GRAND_TOTAL,
  PROVIDERS_WITH_VERIFIED_GEO,
} from '@/lib/constants/providers-manifest';
import { PROVINCIAS_52_GRAPH } from '@/lib/constants/seo-data-hydrated';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/",
    title: "Eventos y Música en Directo en España | Productora EAR",
    description: "Eventos y Música en Directo con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Eventos y Música en Directo en España | Productora EAR",
  description: "Eventos y Música en Directo con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/",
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
    <div className="pt-24 relative w-full max-w-full overflow-x-clip bg-[#080807] font-sans text-[#FFFBF2] selection:bg-[#FFEEC8] selection:text-[#080807]">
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
    </div>
  );
}
