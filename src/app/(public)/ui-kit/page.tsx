import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import type { Metadata } from 'next';
import { SovereignAppUiKitCollection } from '@/components/harvested/SovereignAppUiKitCollection';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/ui-kit",
    title: "Guía Visual de Interfaces en España | Productora EAR",
    description: "Guía Visual de Interfaces con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Guía Visual de Interfaces en España | Productora EAR",
  description: "Guía Visual de Interfaces con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/ui-kit",
  },
};

export default function AppUiKitPage() {
  return (
    <main>
      <SovereignAppUiKitCollection />
    </main>
  );
}

