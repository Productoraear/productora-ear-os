import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { permanentRedirect } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Music,
  Phone,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { MARIACHI_FAQS } from '@/lib/constants/mariachi-faqs';
import { MARIACHI_SEMANTIC_MATRIX } from '@/lib/constants/mariachi-seo';
import {
  MARIACHI_FORMAT_BY_ID,
  type MariachiFormat,
} from '@/lib/mariachi/mariachi-formats';
import {
  MARIACHI_LANDINGS,
  MARIACHI_LANDING_BY_SLUG,
} from '@/lib/mariachi/mariachiLandingCatalog';
import { getLocalConversionStats } from '@/lib/seo/local-conversion-stats';
import LocalConversionInsightsBlock from '@/components/seo/LocalConversionInsightsBlock';
import BeliefLadderBand from '@/components/conversion/BeliefLadderBand';
import MariachiCtaLink from '@/components/mariachis/MariachiCtaLink';

const BASE_URL =
  process.env.NEXT_PUBLIC_BASE_URL || 'https://www.productoraear.com';

const LEGACY_REDIRECTS: Readonly<Record<string, string>> = {
  'cumpleaños': '/mariachis/cumpleanos',
  'cumplea%C3%B1os': '/mariachis/cumpleanos',
  'quinceañera': '/mariachis/quinceanera',
  'quincea%C3%B1era': '/mariachis/quinceanera',
};

function formatProvinceTitle(rawSlug: string): string {
  return decodeURIComponent(rawSlug)
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ provincia: string }>;
}): Promise<Metadata> {
  const { provincia: rawSlug } = await params;
  const decoded = decodeURIComponent(rawSlug);
  const landing = MARIACHI_LANDING_BY_SLUG.get(decoded);

  if (landing) {
    return {
      title: landing.metaTitle,
      description: landing.metaDescription,
      alternates: { canonical: `${BASE_URL}/mariachis/${landing.slug}` },
      openGraph: {
        title: landing.metaTitle,
        description: landing.metaDescription,
        url: `${BASE_URL}/mariachis/${landing.slug}`,
        siteName: 'Productora EAR',
        locale: 'es_ES',
        type: 'website',
      },
    };
  }

  const placeLabel = formatProvinceTitle(decoded);
  const seoKeywords = MARIACHI_SEMANTIC_MATRIX.slice(0, 10).map(
    (node) => `${node.entity} en ${placeLabel}`,
  );
  return {
    title: `Mariachis en ${placeLabel} | Contratación Directa | Productora EAR`,
    description: `Contratación de mariachi profesional en ${placeLabel} con Edwin Agudelo y formaciones oficiales. Tarifa desde ${TARIFA_BASE_SOLISTA_EUR} € y depósito de ${DEPOSITO_STRIPE_EUR} € deducible.`,
    keywords: seoKeywords,
    alternates: { canonical: `${BASE_URL}/mariachis/${decoded}` },
  };
}

export default async function MariachiOccasionOrProvincePage({
  params,
}: {
  params: Promise<{ provincia: string }>;
}): Promise<React.JSX.Element> {
  const { provincia: rawSlug } = await params;
  const decoded = decodeURIComponent(rawSlug);

  const redirectTarget = LEGACY_REDIRECTS[rawSlug] ?? LEGACY_REDIRECTS[decoded];
  if (redirectTarget) {
    permanentRedirect(redirectTarget);
  }

  const landing = MARIACHI_LANDING_BY_SLUG.get(decoded);
  const cleanDigits = CENTRALITA_EAR_OS.replace(/\D/g, '');
  const waHref = `https://wa.me/${cleanDigits}`;

  if (landing) {
    const format: MariachiFormat =
      MARIACHI_FORMAT_BY_ID[landing.recommendedFormatId] ??
      MARIACHI_FORMAT_BY_ID.solista;
    const prefillHref = `/presupuesto?artista=edwin-agudelo&formato=${encodeURIComponent(format.id)}`;
    const relevantFaqs = landing.faqIndexes
      .map((idx) => MARIACHI_FAQS[idx])
      .filter((item): item is (typeof MARIACHI_FAQS)[number] => Boolean(item));
    const repertoire = landing.repertoireSuggested ?? [
      'Las Mañanitas',
      'Si Nos Dejan',
      'El Rey',
      'Cielito Lindo',
    ];

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'MusicGroup',
          name: 'Edwin Agudelo & Mariachi Productora EAR',
          url: `${BASE_URL}/artistas/edwin-agudelo`,
          genre: ['Mariachi', 'Bolero', 'Música Mexicana'],
        },
        {
          '@type': 'Service',
          name: landing.h1,
          description: landing.metaDescription,
          url: `${BASE_URL}/mariachis/${landing.slug}`,
          provider: {
            '@type': 'Organization',
            name: 'Productora EAR',
            telephone: `+${cleanDigits}`,
          },
          offers: {
            '@type': 'Offer',
            priceCurrency: 'EUR',
            price: format.basePrice.toFixed(2),
            availability: 'https://schema.org/InStock',
          },
        },
        {
          '@type': 'FAQPage',
          mainEntity: relevantFaqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        },
      ],
    };

    return (
      <main className="min-h-screen bg-[#080807] text-[#F4F1EA] pt-28 pb-24 px-5 sm:px-8">
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <div className="mx-auto max-w-5xl space-y-14">
          <header className="space-y-5 border-b border-white/10 pb-10">
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono uppercase tracking-[0.2em] text-[#FFEEC8]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{landing.navLabel} · Productora EAR</span>
            </div>
            <h1 className="font-serif text-4xl sm:text-5xl text-[#FFFBF2] leading-tight">
              {landing.h1}
            </h1>
            <p className="max-w-3xl text-base sm:text-lg text-[#C9C4B8] leading-relaxed">
              {landing.heroSubheadline}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href={prefillHref}
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider text-[#080807] transition-colors hover:bg-[#FFEEC8]"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                {landing.finalCta}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/artistas/edwin-agudelo"
                className="inline-flex items-center gap-2 rounded-[2px] border border-white/20 px-5 py-3 text-xs font-mono uppercase tracking-wider text-[#F4F1EA] transition-colors hover:border-[#FFEEC8]"
              >
                Ver ficha de Edwin Agudelo
              </Link>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[2px] border border-emerald-500/40 bg-emerald-500/10 px-5 py-3 text-xs font-mono text-emerald-300 transition-colors hover:bg-emerald-500/20"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Centralita {CENTRALITA_EAR_OS}
              </a>
            </div>
          </header>

          <section className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-[#0d0d10] p-6 space-y-4">
              <h2 className="font-serif text-2xl text-[#FFFBF2]">
                Qué resolvemos en tu evento
              </h2>
              <p className="text-sm text-[#C9C4B8] leading-relaxed">
                {landing.dreamOutcome}
              </p>
              <ul className="space-y-2 pt-2 text-sm text-[#F4F1EA]">
                {landing.outcomes.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[#FFEEC8]/25 bg-[#0d0d10] p-6 space-y-4">
              <span className="font-mono text-[11px] uppercase tracking-widest text-[#FFEEC8]">
                Formación recomendada
              </span>
              <h2 className="font-serif text-2xl text-[#FFFBF2]">
                {format.name}
              </h2>
              <p className="text-sm text-[#C9C4B8]">{format.description}</p>
              <p className="font-mono text-2xl font-bold text-[#FFEEC8] tabular-nums">
                Desde {format.basePrice} € · Reserva con {DEPOSITO_STRIPE_EUR} € deducibles
              </p>
              <div className="pt-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#C9C4B8] mb-2">
                  Repertorio sugerido para {landing.navLabel}
                </p>
                <div className="flex flex-wrap gap-2">
                  {repertoire.map((song) => (
                    <span
                      key={song}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-[#F4F1EA]"
                    >
                      <Music className="h-3 w-3 text-[#FFEEC8]" aria-hidden="true" />
                      {song}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-5">
            <h2 className="font-serif text-2xl sm:text-3xl text-[#FFFBF2]">
              Cómo se coordina paso a paso
            </h2>
            <div className="grid gap-4 md:grid-cols-3">
              {landing.processSteps.map((step, idx) => (
                <div
                  key={step.title}
                  className="rounded-2xl border border-white/10 bg-[#0d0d10] p-5 space-y-2"
                >
                  <span className="font-mono text-xs text-[#FFEEC8]">
                    0{idx + 1}
                  </span>
                  <h3 className="font-semibold text-base text-white">
                    {step.title}
                  </h3>
                  <p className="text-xs text-[#C9C4B8] leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {relevantFaqs.length > 0 && (
            <section className="space-y-4 border-t border-white/10 pt-10">
              <h2 className="font-serif text-2xl text-[#FFFBF2]">
                Preguntas frecuentes
              </h2>
              <div className="space-y-3">
                {relevantFaqs.map((faq) => (
                  <details
                    key={faq.question}
                    className="rounded-xl border border-white/10 bg-[#0d0d10] p-4"
                  >
                    <summary className="cursor-pointer font-medium text-sm text-[#FFFBF2]">
                      {faq.question}
                    </summary>
                    <p className="mt-2 text-xs text-[#C9C4B8] leading-relaxed">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          )}

          <nav
            aria-label="Otras ocasiones de mariachi"
            className="border-t border-white/10 pt-8 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-xs uppercase tracking-widest text-[#FFEEC8]">
                Explorar todas las ocasiones y enlaces directos
              </h2>
              <div className="flex flex-wrap gap-3 text-xs font-mono">
                <Link href="/mariachis" className="text-[#FFEEC8] underline">
                  Centralita de Mariachis
                </Link>
                <Link href="/artistas/edwin-agudelo" className="text-[#FFEEC8] underline">
                  Edwin Agudelo
                </Link>
                <Link href="/reservar/solista" className="text-[#FFEEC8] underline">
                  Reservar Solista
                </Link>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {MARIACHI_LANDINGS.filter((item) => item.slug !== landing.slug).map((item) => (
                <Link
                  key={item.slug}
                  href={`/mariachis/${item.slug}`}
                  className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-[#C9C4B8] transition-colors hover:border-[#FFEEC8] hover:text-white"
                >
                  {item.navLabel}
                </Link>
              ))}
            </div>
          </nav>
        </div>
      </main>
    );
  }

  const provinceName = formatProvinceTitle(decoded);
  const localStats = await getLocalConversionStats({
    province: provinceName,
    category: 'Música',
    categoryLabel: 'Mariachis y Música en Directo',
  });
  const provinceJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'MusicGroup',
        name: `Mariachi Productora EAR en ${provinceName}`,
        url: `${BASE_URL}/artistas/edwin-agudelo`,
        areaServed: provinceName,
      },
      {
        '@type': 'Service',
        name: `Contratación de Mariachis en ${provinceName}`,
        url: `${BASE_URL}/mariachis/${decoded}`,
        provider: {
          '@type': 'Organization',
          name: 'Productora EAR',
          telephone: `+${cleanDigits}`,
        },
        ...(localStats.canEmitAggregateRating && localStats.averageRating !== null
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: localStats.averageRating.toFixed(1),
                reviewCount: localStats.reviewCount,
              },
            }
          : {}),
        offers: {
          '@type': 'Offer',
          priceCurrency: 'EUR',
          price: TARIFA_BASE_SOLISTA_EUR.toFixed(2),
          availability: 'https://schema.org/InStock',
        },
      },
    ],
  };

  return (
    <main className="min-h-screen bg-[#080807] text-[#F4F1EA] pt-28 pb-24 px-5 sm:px-8">
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(provinceJsonLd) }}
      />
      <div className="mx-auto max-w-5xl space-y-10">
        <header className="space-y-4 border-b border-white/10 pb-8">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#FFEEC8]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Cobertura Nacional · {provinceName}</span>
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#FFFBF2]">
            Mariachis en {provinceName} con Contratación Directa
          </h1>
          <p className="max-w-2xl text-base text-[#C9C4B8] leading-relaxed">
            Reserva solista o formación completa en {provinceName} desde {TARIFA_BASE_SOLISTA_EUR} €
            con depósito de {DEPOSITO_STRIPE_EUR} € deducible, vestuario de gran gala y sonido propio calibrado.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={`/presupuesto?artista=edwin-agudelo&vertical=mariachi&provincia=${encodeURIComponent(provinceName)}&province=${encodeURIComponent(provinceName)}&entitySlug=${encodeURIComponent(decoded)}`}
              className="inline-flex items-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider text-[#080807]"
            >
              Calcular presupuesto en {provinceName}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/artistas/edwin-agudelo"
              className="inline-flex items-center gap-2 rounded-[2px] border border-white/20 px-5 py-3 text-xs font-mono uppercase tracking-wider text-[#F4F1EA]"
            >
              Ver Edwin Agudelo
            </Link>
            <MariachiCtaLink
              href={waHref}
              channel="whatsapp"
              intent="mariachi_province_wa"
              surface="inline"
              origin={`/mariachis/${decoded}`}
              province={provinceName}
              vertical="mariachi"
              entitySlug={decoded}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-[2px] border border-emerald-500/40 bg-emerald-500/10 px-5 py-3 text-xs font-mono text-emerald-300"
            >
              Centralita {CENTRALITA_EAR_OS}
            </MariachiCtaLink>
          </div>
        </header>

        <LocalConversionInsightsBlock stats={localStats} />

        <BeliefLadderBand vertical="mariachi" locationLabel={provinceName} />

        <section className="space-y-4">
          <h2 className="font-serif text-2xl text-[#FFFBF2]">
            Ocasiones disponibles en {provinceName}
          </h2>
          <div className="flex flex-wrap gap-2">
            {MARIACHI_LANDINGS.map((item) => (
              <Link
                key={item.slug}
                href={`/mariachis/${item.slug}`}
                className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-[#C9C4B8] transition-colors hover:border-[#FFEEC8] hover:text-white"
              >
                {item.navLabel}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
