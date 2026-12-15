import { EdwinSinglePageNivel5 } from '@/components/artists/EdwinSinglePageNivel5';
import React from 'react';
import { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import {
  ArtistShowcaseConfigSchema,
  DEFAULT_EDWIN_SHOWCASE_CONFIG,
  type ArtistShowcaseConfig,
} from '@/lib/schemas/artist-showcase-config';
import { EDWIN_SHOWCASE_VERTICALS } from '@/lib/artists/edwin-showcase-catalog';
import {
  CENTRALITA_EAR_OS,
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
} from '@/lib/constants/ear-os-ssot';

export const metadata: Metadata = {
  title: 'Edwin Agudelo · Cantante y Mariachi de Gala | EAR OS',
  description: `Cantante y compositor arropado por la figura del mariachi. Disponibilidad mundial 24/7 con exclusividad absoluta en la fecha. Tarifa solista ${TARIFA_BASE_SOLISTA_EUR} €. Sonorización Bose F1 sonido profesional Bose F1.`,
};

const WHATSAPP_URL = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}`;
const REPERTORIO_TEMAS = 400;
const TRAYECTORIA_ANIOS = 25;
const PRICE_LOCK_HORAS = 72;

const ARTIST_CANONICAL_URL = 'https://productoraear.com/artistas/edwin-agudelo';
const ARTIST_BOOKING_URL = 'https://productoraear.com/reservar/solista';
const ARTIST_IMAGE_URL = 'https://productoraear.com/media/edwin-hero.jpg';
const ARTIST_EMAIL = 'productoraear@gmail.com';

interface JsonLdOffer {
  '@type': 'Offer';
  url: string;
  price: string;
  priceCurrency: 'EUR';
  priceValidUntil: string;
  availability: string;
  itemOffered: {
    '@type': 'Service';
    name: string;
  };
}

interface JsonLdPerson {
  '@type': ['Person', 'MusicArtist'];
  '@id': string;
  name: string;
  alternateName: string;
  jobTitle: string;
  description: string;
  url: string;
  telephone: string;
  email: string;
  image: string;
  sameAs: string[];
  offers: JsonLdOffer;
}

interface JsonLdQuestion {
  '@type': 'Question';
  name: string;
  acceptedAnswer: {
    '@type': 'Answer';
    text: string;
  };
}

interface JsonLdFaq {
  '@type': 'FAQPage';
  '@id': string;
  mainEntity: JsonLdQuestion[];
}

interface JsonLdListItem {
  '@type': 'ListItem';
  position: number;
  item: {
    '@type': 'Service';
    name: string;
    url: string;
    provider: {
      '@type': 'Person';
      name: string;
      '@id': string;
    };
  };
}

interface JsonLdItemList {
  '@type': 'ItemList';
  '@id': string;
  name: string;
  numberOfItems: number;
  itemListElement: JsonLdListItem[];
}

interface JsonLdGraph {
  '@context': 'https://schema.org';
  '@graph': [JsonLdPerson, JsonLdFaq, JsonLdItemList];
}

async function loadShowcaseConfig(slug: string): Promise<ArtistShowcaseConfig> {
  try {
    const profile = await prisma.artistProfile.findUnique({
      where: { slug },
      select: {
        careerProfile: {
          select: { careerNotes: true },
        },
      },
    });
    const raw = profile?.careerProfile?.careerNotes;
    if (!raw) return DEFAULT_EDWIN_SHOWCASE_CONFIG;
    const decoded = JSON.parse(raw) as { showcaseConfig?: unknown };
    const parsed = ArtistShowcaseConfigSchema.safeParse(decoded?.showcaseConfig);
    return parsed.success ? parsed.data : DEFAULT_EDWIN_SHOWCASE_CONFIG;
  } catch {
    return DEFAULT_EDWIN_SHOWCASE_CONFIG;
  }
}

export default async function EdwinAgudeloPage(): Promise<React.JSX.Element> {
  const showcaseConfig = await loadShowcaseConfig('edwin-agudelo');
  const jsonLd: JsonLdGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['Person', 'MusicArtist'],
        '@id': `${ARTIST_CANONICAL_URL}#artist`,
        name: 'Edwin Agudelo',
        alternateName: 'Edwin Agudelo Tenor',
        jobTitle: 'Tenor Lírico, Compositor y Mariachi Solista',
        description:
          'Tenor con 25 años de trayectoria escénica. Especialista en serenatas de mariachi de gran gala, boleros, baladas y repertorio clásico para bodas y galas en España y Europa.',
        url: ARTIST_CANONICAL_URL,
        telephone: CENTRALITA_EAR_OS,
        email: ARTIST_EMAIL,
        image: ARTIST_IMAGE_URL,
        sameAs: [
          'https://www.youtube.com/@EdwinAgudeloTenor',
          'https://www.instagram.com/edwinagudelotenor',
          WHATSAPP_URL,
        ],
        offers: {
          '@type': 'Offer',
          url: ARTIST_BOOKING_URL,
          price: TARIFA_BASE_SOLISTA_EUR.toFixed(2),
          priceCurrency: 'EUR',
          priceValidUntil: '2026-12-31',
          availability: 'https://schema.org/InStock',
          itemOffered: {
            '@type': 'Service',
            name: 'Actuación Solista Premium Edwin Agudelo con Sonido Bose F1',
          },
        },
      },
      {
        '@type': 'FAQPage',
        '@id': `${ARTIST_CANONICAL_URL}#faq`,
        mainEntity: [
          {
            '@type': 'Question',
            name: '¿Cuánto cobra Edwin Agudelo por cantar en una boda o cóctel?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: `La tarifa base oficial de Edwin Agudelo como solista lírico es de ${TARIFA_BASE_SOLISTA_EUR} € e incluye sistema de sonido profesional Bose F1 Model 812 (1.000 W), microfonía inalámbrica Shure Axient Digital y repertorio a medida.`,
            },
          },
          {
            '@type': 'Question',
            name: '¿Qué repertorio interpreta Edwin Agudelo en sus actuaciones?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Su repertorio abarca más de ${REPERTORIO_TEMAS} temas: serenatas mexicanas tradicionales de mariachi (El Rey, Si Nos Dejan, Volver Volver), boleros de oro, baladas románticas, arias líricas y crossover pop internacional.`,
            },
          },
          {
            '@type': 'Question',
            name: '¿Cómo reservar la fecha con exclusividad 24/7?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: `La reserva se formaliza con un depósito de ${DEPOSITO_STRIPE_EUR} € a través de la pasarela pasarela segura Stripe de Productora EAR, garantizando la exclusividad total de la fecha y el bloqueo inmutable de la tarifa por ${PRICE_LOCK_HORAS} horas.`,
            },
          },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${ARTIST_CANONICAL_URL}#escaparate`,
        name: 'Escaparate de servicios de Edwin Agudelo',
        numberOfItems: EDWIN_SHOWCASE_VERTICALS.length,
        itemListElement: EDWIN_SHOWCASE_VERTICALS.map(
          (vertical, index): JsonLdListItem => ({
            '@type': 'ListItem',
            position: index + 1,
            item: {
              '@type': 'Service',
              name: vertical.title,
              url: `https://productoraear.com${vertical.href}`,
              provider: {
                '@type': 'Person',
                name: 'Edwin Agudelo',
                '@id': `${ARTIST_CANONICAL_URL}#artist`,
              },
            },
          }),
        ),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <main className="min-h-screen w-full overflow-x-hidden bg-[#030305] text-[#F4F1EA] pt-24 pb-24 font-sans selection:bg-[#ecb613] selection:text-black">
        <h1 className="sr-only">Edwin Agudelo · Tenor, Cantante y Mariachi de Gala</h1>
        <EdwinSinglePageNivel5 initialConfig={showcaseConfig} />
      </main>
    </>
  );
}


