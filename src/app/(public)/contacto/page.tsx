import React from 'react';
import type { Metadata } from 'next';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { SpectorContactView } from '@/components/spector/SpectorContactView';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/contacto',
    title: 'Contacto | Productora EAR',
    description:
      'Contacta con la Centralita de Productora EAR (+34 693 693 048) para consultar disponibilidad real y presupuesto cerrado por escrito en toda España.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/contacto',
  },
};

export default function ContactoPage(): React.JSX.Element {
  return (
    <div className="pt-24">
      <SpectorContactView />
    </div>
  );
}
