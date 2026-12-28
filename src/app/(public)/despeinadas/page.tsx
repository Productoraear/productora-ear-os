import React from 'react';
import type { Metadata } from 'next';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { serializeJsonLd } from '@/lib/seo/jsonld-builder';
import DespeinadasExperience from '@/components/despeinadas/DespeinadasExperience';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    title: 'Despeinadas Estilistas en Méntrida | Productora EAR',
    description:
      'Peluquería unisex, mechas Balayage y Babylights, colorimetría avanzada y estética integral en Méntrida (Toledo). Cita previa y diagnóstico personalizado.',
    path: '/despeinadas',
  }),
  title: 'Despeinadas Estilistas en Méntrida | Productora EAR',
  description:
    'Peluquería unisex, mechas Balayage y Babylights, colorimetría avanzada y estética integral en Méntrida (Toledo). Cita previa y diagnóstico personalizado.',
  alternates: {
    canonical: 'https://www.productoraear.com/despeinadas',
  },
};

const BEAUTY_SALON_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'BeautySalon',
  name: 'Despeinadas Estilistas',
  description:
    'Peluquería unisex, mechas Balayage y Babylights, colorimetría avanzada y estética integral en Méntrida (Toledo). Cita previa y diagnóstico personalizado.',
  url: 'https://www.productoraear.com/despeinadas',
  telephone: CENTRALITA_EAR_OS,
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Av. Félix Arranz, 12-13',
    addressLocality: 'Méntrida',
    addressRegion: 'Toledo',
    postalCode: '45930',
    addressCountry: 'ES',
  },
  aggregateRating: {
    '@type': 'AggregateRating',
    ratingValue: 4.5,
    reviewCount: 116,
  },
  openingHoursSpecification: [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Wednesday', 'Thursday', 'Friday'],
      opens: '09:00',
      closes: '20:30',
    },
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: 'Saturday',
      opens: '09:00',
      closes: '14:00',
    },
  ],
};

export default function DespeinadasPage(): React.JSX.Element {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(BEAUTY_SALON_JSON_LD) }}
      />
      <DespeinadasExperience />
    </>
  );
}
