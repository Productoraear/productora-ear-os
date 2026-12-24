import React from 'react';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { serializeJsonLd, type JsonLdObject } from '@/lib/seo/jsonld-builder';

/**
 * Datos estructurados LocalBusiness / ProfessionalService (Contact-Gate limpio:
 * únicamente Centralita oficial y tarifas canónicas del SSOT).
 */
interface LocalBusinessSchemaProps {
  city?: string;
  serviceName?: string;
  serviceDesc?: string;
  priceRange?: string;
  canonicalPath?: string;
  faqs?: readonly { readonly q: string; readonly a: string }[];
}

export const LocalBusinessSchema: React.FC<LocalBusinessSchemaProps> = ({
  city = 'España',
  serviceName = 'Producción de Eventos y Música en Directo',
  serviceDesc = 'Producción técnica, sonido profesional calibrado y contratación directa de artistas y proveedores verificados en toda España.',
  priceRange = `${TARIFA_BASE_SOLISTA_EUR} € - 3.500 €`,
  canonicalPath = '/bodas',
  faqs = [],
}) => {
  const currentCity = city || 'España';
  const baseUrl = 'https://www.productoraear.com';
  const canonicalUrl = `${baseUrl}/${canonicalPath.replace(/^\//, '')}`;

  const graph: JsonLdObject[] = [
    {
      '@type': ['LocalBusiness', 'ProfessionalService'],
      '@id': `${baseUrl}/#organization`,
      name: 'Productora EAR',
      alternateName: ['Productora EAR', 'Edwin Agudelo Producciones'],
      description: serviceDesc,
      url: baseUrl,
      logo: `${baseUrl}/favicon.svg`,
      telephone: CENTRALITA_EAR_OS,
      priceRange,
      paymentAccepted: ['Credit Card', 'Stripe', 'Bank Transfer', 'Bizum'],
      currenciesAccepted: 'EUR',
      areaServed: [
        {
          '@type': 'AdministrativeArea',
          name: currentCity,
        },
        {
          '@type': 'Country',
          name: 'Spain',
        },
      ],
      openingHoursSpecification: {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        opens: '08:00',
        closes: '23:00',
      },
    },
    {
      '@type': 'Service',
      '@id': `${canonicalUrl}#service`,
      name: `${serviceName} en ${currentCity}`,
      description: serviceDesc,
      provider: {
        '@type': 'Organization',
        name: 'Productora EAR',
        telephone: CENTRALITA_EAR_OS,
      },
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        priceCurrency: 'EUR',
        price: TARIFA_BASE_SOLISTA_EUR.toFixed(2),
        availability: 'https://schema.org/InStock',
        description: `Tarifa base oficial solista desde ${TARIFA_BASE_SOLISTA_EUR} € con fianza deducible de ${DEPOSITO_STRIPE_EUR} € en Stripe.`,
      },
    },
  ];

  if (faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.a,
        },
      })),
    });
  }

  const jsonLdSchema = {
    '@context': 'https://schema.org',
    '@graph': graph,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLdSchema) }}
    />
  );
};
