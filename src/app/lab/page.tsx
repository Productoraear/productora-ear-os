import React from 'react';
import type { Metadata } from 'next';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { SpectorLabIndexView } from '@/components/spector/SpectorLabIndexView';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/lab',
    title: 'The Lab | Guías de Eventos y Producción | Productora EAR',
    description:
      'Principios, guías de sonido y criterios reales de producción para bodas, celebraciones y eventos en directo en toda España.',
  }),
  alternates: {
    canonical: 'https://www.productoraear.com/lab',
  },
};

export default function LabPage(): React.JSX.Element {
  return <SpectorLabIndexView />;
}
