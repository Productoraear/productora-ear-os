import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { Metadata } from 'next';
import FincasLandingClient from './FincasLandingClient';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/fincas-landing",
    title: "Espacios y Fincas en España en España | Productora EAR",
    description: "Espacios y Fincas en España con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Espacios y Fincas en España en España | Productora EAR",
  description: "Espacios y Fincas en España con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/fincas-landing",
  },
};

export default function Page() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Fincas de Bodas en Madrid y Toledo',
    description: 'Catálogo de fincas verificadas para bodas en la zona centro de España.',
    url: 'https://fincasparaboda.com/fincas-landing',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Fincas para Bodas en Madrid',
        url: 'https://fincasparaboda.com/fincas-bodas-madrid'
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Fincas para Bodas en Toledo',
        url: 'https://fincasparaboda.com/fincas-bodas-toledo'
      }
    ]
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FincasLandingClient />
    </>
  );
}
