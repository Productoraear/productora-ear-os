import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import type { Metadata } from 'next';
import { JourneyPage } from '@/components/home/JourneyPage';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/profesionales",
    title: "Directorio de Profesionales en España | Productora EAR",
    description: "Directorio de Profesionales con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Directorio de Profesionales en España | Productora EAR",
  description: "Directorio de Profesionales con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/profesionales",
  },
};

export default function ProfesionalesPage(): React.JSX.Element {
  return <JourneyPage door="profesionales" />;
}
