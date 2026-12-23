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
    title: "Eventos, DJ, Mariachis y Bodas | Productora EAR",
    description: "Precio claro desde el primer minuto: solista desde 350 € (100 km incluidos, 0,50 €/km adicional), fianza 100 € en Stripe y presupuesto 72 h. Tel: +34 693 693 048.",
  }),
  title: "Eventos, DJ, Mariachis y Bodas | Productora EAR",
  description: "Precio claro desde el primer minuto: solista desde 350 € (100 km incluidos, 0,50 €/km adicional), fianza 100 € en Stripe y presupuesto 72 h. Tel: +34 693 693 048.",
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
      <div className="mx-auto max-w-[1440px] px-5 md:px-12 lg:px-16 pb-4">
        <div className="border-y border-[#2B2A26] bg-[#11110F] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#BDBAB3]">
          <span>
            Precio claro desde el primer minuto: solista desde <strong className="text-[#FFEEC8]">350 €</strong> (100 km incluidos, 0,50 €/km adicional) · sin pedir diez presupuestos.
          </span>
          <span>
            Reserva protegida: fianza <strong className="text-[#FFFBF2]">100 €</strong> en Stripe (50 % en actuaciones directas de Edwin Agudelo) · enlace compartible <strong className="text-[#FFFBF2]">72 h</strong> · Centralita <strong className="text-[#FFEEC8]">+34 693 693 048</strong>
          </span>
        </div>
      </div>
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
