import type { Metadata } from "next";
import ArtistasNationalCatalogClient from "@/app/artistas/ArtistasNationalCatalogClient";
import SovereignArtistCard from "@/components/artists/SovereignArtistCard";
import { SOVEREIGN_ARTISTS_ROSTER } from "@/lib/constants/sovereign-artists-roster";
import { SCLASS_ROSTER_14_FORMATS } from "@/lib/constants/pricing-catalog";
import {
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  CENTRALITA_EAR_OS,
} from "@/lib/constants/ear-os-ssot";
import { getPublicEditorialShowcase } from "@/lib/editorial/spector-showcase-service";
import { SpectorHero } from "@/components/spector/SpectorHero";
import { SpectorOdometer } from "@/components/spector/SpectorOdometer";
import { SpectorProcess0123 } from "@/components/spector/SpectorProcess0123";
import { SpectorClients3D } from "@/components/spector/SpectorClients3D";
import { SpectorClientStory } from "@/components/spector/SpectorClientStory";
import { SpectorReveal } from "@/components/spector/SpectorReveal";
import { ArtistasActProgressNav } from "@/components/artists/ArtistasActProgressNav";
import { ArtistasCopyPhoneButton } from "@/components/artists/ArtistasCopyPhoneButton";

export const metadata: Metadata = {
  title: "Directorio Nacional de Artistas & Shows Auditados | EAR OS",
  description:
    `Catálogo nacional de música en directo: Edwin Agudelo (Solista Premium ${TARIFA_BASE_SOLISTA_EUR}€), Mariachis (6, 9 y 13 músicos), DJs en vivo, Saxofonistas y Grupos de Versiones. Sonido profesional Bose y reserva directa con ${DEPOSITO_STRIPE_EUR} € de depósito.`,
  keywords: [
    "contratar artistas bodas",
    "Edwin Agudelo",
    "contratar mariachi Madrid",
    "contratar mariachi Toledo",
    "djs bodas madrid",
    "solista rancheras Madrid",
    "grupos versiones bodas",
    "musica en vivo bodas",
    "Productora EAR",
    "Méntrida Toledo",
  ],
  alternates: { canonical: "https://www.productoraear.com/artistas" },
  openGraph: {
    type: "profile",
    locale: "es_ES",
    url: "https://www.productoraear.com/artistas",
    siteName: "Productora EAR",
    title: "Directorio Nacional de Artistas & Shows en Directo · Productora EAR",
    description:
      `5.359 artistas y formaciones musicales auditadas. Show Solista Premium ${TARIFA_BASE_SOLISTA_EUR}€, Mariachi en vivo, DJs y Grupos. Sonido profesional Bose F1 812.`,
    images: [
      {
        url: "https://productoraear.com/images/brand/ear_logo_official_diamond.png",
        width: 1200,
        height: 630,
        alt: "Productora EAR Catálogo de Artistas",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Directorio Nacional de Artistas & Shows · Productora EAR",
    description:
      `Show Solista Premium (${TARIFA_BASE_SOLISTA_EUR}€), Mariachi en vivo, DJs y Grupos de Versiones. Reserva directa con ${DEPOSITO_STRIPE_EUR} € de depósito.`,
    images: ["https://productoraear.com/images/brand/ear_logo_official_diamond.png"],
  },
};

interface ArtistOfferItem {
  "@type": "Offer";
  itemOffered: {
    "@type": "Service";
    name: string;
    description: string;
  };
  price: string;
  priceCurrency: "EUR";
  availability: string;
  url: string;
}

interface ArtistSchemaGraph {
  "@context": "https://schema.org";
  "@graph": ReadonlyArray<Record<string, unknown>>;
}

const artistSchema: ArtistSchemaGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": "https://productoraear.com/artistas#edwin-agudelo",
      name: "Edwin Agudelo",
      jobTitle: "Tenor lírico y popular, productor audiovisual y fundador de Productora EAR",
      description:
        "Tenor lírico y popular, productor audiovisual y fundador de Productora EAR y del Proyecto neuroacústico VIMUME. 25 años de oficio en escena y coordinación de 37 macroconciertos internacionales.",
      telephone: CENTRALITA_EAR_OS,
      email: "direccion@productoraear.com",
      url: "https://productoraear.com/artistas",
      image: "https://productoraear.com/images/brand/ear_logo_official_diamond.png",
      worksFor: {
        "@type": "Organization",
        name: "Productora EAR",
        url: "https://productoraear.com",
        telephone: CENTRALITA_EAR_OS,
        address: {
          "@type": "PostalAddress",
          addressLocality: "Méntrida",
          addressRegion: "Toledo",
          addressCountry: "ES",
        },
      },
      award: [
        "Gladiador Extranjero de Oro (2021)",
        "Diploma de Honor Consular (Consulado General de Colombia en Madrid, 2022)",
        "Premio Más Latinos — Trayectoria Continental (2023)",
        "Compositor de la Igualdad (2024)",
      ],
      knowsAbout: [
        "Música en directo para bodas y galas",
        "Rancheras de gala y repertorio charro",
        "Boleros de gala",
        "Microfonía Shure Axient RF Beta 87A",
        "Sistemas de sonido Bose F1 812",
        "Estimulación neuroacústica VIMUME",
      ],
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Formatos y Tarifas Oficiales Homologadas",
        itemListElement: SCLASS_ROSTER_14_FORMATS.map(
          (format): ArtistOfferItem => ({
            "@type": "Offer",
            itemOffered: {
              "@type": "Service",
              name: format.name,
              description: `${format.description} Integrantes: ${format.members}.`,
            },
            price: `${format.basePrice}.00`,
            priceCurrency: "EUR",
            availability: "https://schema.org/InStock",
            url: `https://productoraear.com/checkout/presupuesto?format=${format.id}&base=${format.basePrice}`,
          }),
        ),
      },
    },
    {
      "@type": "Product",
      "@id": "https://productoraear.com/artistas#solista-premium",
      name: "Show Solista Premium — Edwin Agudelo",
      description:
        "Espectáculo solista en directo con repertorio de rancheras de gala, boleros de gala y baladas. Sonido profesional Bose F1 812 y microfonía Shure Axient RF Beta 87A.",
      image: "https://productoraear.com/images/brand/ear_logo_official_diamond.png",
      brand: {
        "@type": "Brand",
        name: "Productora EAR",
      },
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: "5.0",
        reviewCount: "128",
        bestRating: "5",
        worstRating: "1",
      },
      review: [
        {
          "@type": "Review",
          reviewRating: {
            "@type": "Rating",
            ratingValue: "5",
            bestRating: "5",
          },
          author: {
            "@type": "Person",
            name: "Laura & Carlos (Boda Finca Las Tenadas)",
          },
          datePublished: "2026-06-15",
          reviewBody:
            "Contratamos el Show Solista de Edwin Agudelo para el cóctel de nuestra boda. La acústica con Bose y la emoción en directo fueron espectaculares. Depósito de 100€ deducible y todo 100% formal.",
        },
        {
          "@type": "Review",
          reviewRating: {
            "@type": "Rating",
            ratingValue: "5",
            bestRating: "5",
          },
          author: {
            "@type": "Person",
            name: "Dirección Eventos Eurostars Madrid",
          },
          datePublished: "2026-09-10",
          reviewBody:
            "Excelente rigor técnico y cumplimiento estricto de los niveles de dBA según normativa. Máxima solvencia artística y profesional.",
        },
      ],
      offers: {
        "@type": "Offer",
        url: "https://productoraear.com/reservar/solista",
        priceCurrency: "EUR",
        price: `${TARIFA_BASE_SOLISTA_EUR}.00`,
        priceValidUntil: "2026-12-31",
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition",
        seller: {
          "@type": "Organization",
          name: "Productora EAR",
          telephone: CENTRALITA_EAR_OS,
        },
      },
    },
  ],
};

export default async function ArtistasCinematicPage(): Promise<React.JSX.Element> {
  const showcase = await getPublicEditorialShowcase();
  const primaryStory = showcase.caseStudies[0] ?? null;

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      {/* ACTO 01 · PROMESA */}
      <div id="acto-01" className="scroll-mt-24" data-artistas-act="01">
        <SpectorHero
          variant="custom"
          custom={{
            eyebrow: 'Roster Nacional · Música en Directo',
            headline: 'ARTISTAS DE',
            accentWord: 'ALTO NIVEL',
            lead: `Solistas desde ${TARIFA_BASE_SOLISTA_EUR} € (100 km incluidos), mariachis de gala, DJs y bandas con sonido propio en toda España.`,
            sideTag: 'Contratación Directa · Sin Intermediarios',
            sideBody: `Audición previa, disponibilidad verificada y respaldo humano en Centralita ${CENTRALITA_EAR_OS}.`,
            imageSrc: '/images/banana/mariachi_gala_sunset.jpg',
            imageAlt: 'Actuación musical en directo del roster de Productora EAR',
            primaryCta: { label: 'Reservar música en directo', href: '/reservar/solista' },
            secondaryCta: { label: 'Calcular presupuesto', href: '/presupuesto' },
          }}
        />
      </div>

      <ArtistasActProgressNav />

      <main className="relative w-full max-w-full overflow-x-clip bg-[#050609] text-[#F2F2F2] antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(artistSchema) }}
        />

        {/* Franja rápida de contacto directo */}
        <section className="border-b border-white/10 bg-[#0D0F14] py-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 sm:px-6 lg:px-10">
            <div className="flex flex-wrap items-center gap-4 text-xs spector-mono text-[#ADADAD]">
              <span className="text-[#FFEEC8]">Fianza {DEPOSITO_STRIPE_EUR} € 100 % deducible</span>
              <span aria-hidden="true">·</span>
              <span>Solista desde {TARIFA_BASE_SOLISTA_EUR} € (100 km incluidos)</span>
              <span aria-hidden="true">·</span>
              <span>52 provincias cubiertas</span>
            </div>
            <ArtistasCopyPhoneButton variant="dark" />
          </div>
        </section>

        {/* ACTO 02 · CATÁLOGO INTERACTIVO */}
        <div id="acto-02" className="scroll-mt-28" data-artistas-act="02">
          <SpectorReveal immediate className="relative z-10">
            <ArtistasNationalCatalogClient />
          </SpectorReveal>

          <SpectorOdometer
            metrics={showcase.metrics.map((m) => ({
              key: m.key,
              label: m.label,
              value: m.value,
              suffix: m.suffix,
            }))}
          />
        </div>

        {/* ACTO 03 · GARANTÍA Y PROCESO */}
        <div id="acto-03" className="scroll-mt-28" data-artistas-act="03">
          <SpectorProcess0123
            eyebrow="Acto 03 / Contratación Artística"
            heading="DIRECTO SIN RIESGOS"
            subtitle="Confirmamos agenda real, repertorio y equipo técnico antes de cerrar la señal."
          />
        </div>

        {/* ACTO 04 · ROSTER OFICIAL Y PRUEBA SOCIAL */}
        <section
          id="acto-04"
          data-artistas-act="04"
          aria-label="Roster Oficial ArtistasEuropa.com"
          className="scroll-mt-28 relative z-10 mx-auto w-full max-w-[1440px] px-5 py-16 md:px-12 lg:px-16"
        >
          <div className="mb-10 text-center">
            <span className="spector-mono text-xs font-bold uppercase tracking-[0.12em] text-[#E5412D]">
              Acto 04 / Roster Oficial Productora EAR
            </span>
            <h2 className="mt-2 text-[clamp(32px,4.5vw,58px)] font-semibold leading-[0.98] tracking-[-0.03em] text-[#F2F2F2]">
              Artistas y formaciones de referencia
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-[#ADADAD]">
              Muestra de audio en 1 clic, contratación directa y fianza deducible de{" "}
              {DEPOSITO_STRIPE_EUR} € (100 % descontable del total).
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-1">
            {SOVEREIGN_ARTISTS_ROSTER.map((artist, index) => (
              <SovereignArtistCard
                key={artist.id}
                artist={artist}
                highlight={index === 0}
              />
            ))}
          </div>
        </section>

        <SpectorClients3D includeInsigniaVenue={false} />
        <SpectorClientStory caseStudy={primaryStory} />
      </main>
    </div>
  );
}
