import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import type { Metadata } from 'next';
import { JourneyPage } from '@/components/home/JourneyPage';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/gobiernos",
    title: "Producción para Ayuntamientos en España | Productora EAR",
    description: "Producción para Ayuntamientos con Productora EAR: producción técnica, artistas verificados, presupuestos cerrados y documentación para entidades públicas en.",
  }),
  title: "Producción para Ayuntamientos en España | Productora EAR",
  description: "Producción para Ayuntamientos con Productora EAR: producción técnica, artistas verificados, presupuestos cerrados y documentación para entidades públicas en.",
  alternates: {
    canonical: "https://www.productoraear.com/gobiernos",
  },
};

export default function GobiernosPage(): React.JSX.Element {
  return <JourneyPage door="gobiernos" />;
}
