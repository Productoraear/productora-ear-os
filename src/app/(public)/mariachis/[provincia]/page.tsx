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
import { buildServiceBreadcrumbGraph, serializeJsonLd } from '@/lib/seo/jsonld-builder';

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
      <main className="spector-root min-h-screen bg-[#FFFFFF] text-[#050609] pt-28 pb-24 px-5 sm:px-8">
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <div className="mx-auto max-w-5xl space-y-14">
          <header className="space-y-5 border-b border-black/10 pb-10">
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono uppercase tracking-[0.2em] text-[#E5412D]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{landing.navLabel} · Productora EAR</span>
            </div>
            <h1 className="font-sans font-semibold text-4xl sm:text-5xl text-[#050609] leading-tight tracking-[-0.04em]">
              {landing.h1}
            </h1>
            <p className="max-w-3xl text-base sm:text-lg text-[#52565E] leading-relaxed">
              {landing.heroSubheadline}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href={prefillHref}
                className="inline-flex items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-3 text-xs font-mono font-semibold uppercase tracking-wider text-[#FFFFFF] transition-colors hover:bg-[#c83422]"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                {landing.finalCta}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/artistas/edwin-agudelo"
                className="inline-flex items-center gap-2 rounded-[2px] border border-black/20 bg-[#F9F9F9] px-5 py-3 text-xs font-mono uppercase tracking-wider text-[#050609] transition-colors hover:border-[#E5412D]"
              >
                Ver ficha de Edwin Agudelo
              </Link>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[2px] border border-black/20 bg-[#FFFFFF] px-5 py-3 text-xs font-mono text-[#050609] transition-colors hover:border-[#E5412D] hover:text-[#E5412D]"
              >
                <Phone className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                Centralita {CENTRALITA_EAR_OS}
              </a>
            </div>
          </header>

          <section className="grid gap-6 md:grid-cols-2">
            <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-6 space-y-4">
              <h2 className="font-sans font-semibold text-2xl text-[#050609] tracking-[-0.02em]">
                Qué resolvemos en tu evento
              </h2>
              <p className="text-sm text-[#52565E] leading-relaxed">
                {landing.dreamOutcome}
              </p>
              <ul className="space-y-2 pt-2 text-sm text-[#050609]">
                {landing.outcomes.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[#E5412D] mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-none border border-[#E5412D]/40 bg-[#FFFFFF] p-6 space-y-4">
              <span className="font-mono text-[11px] uppercase tracking-widest text-[#E5412D]">
                Formación recomendada
              </span>
              <h2 className="font-sans font-semibold text-2xl text-[#050609] tracking-[-0.02em]">
                {format.name}
              </h2>
              <p className="text-sm text-[#52565E]">{format.description}</p>
              <p className="font-mono text-2xl font-semibold text-[#050609] tabular-nums">
                Desde {format.basePrice} € · Reserva con {DEPOSITO_STRIPE_EUR} € deducibles
              </p>
              <div className="pt-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#52565E] mb-2">
                  Repertorio sugerido para {landing.navLabel}
                </p>
                <div className="flex flex-wrap gap-2">
                  {repertoire.map((song) => (
                    <span
                      key={song}
                      className="inline-flex items-center gap-1.5 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-3 py-1 text-xs text-[#050609]"
                    >
                      <Music className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
                      {song}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-5">
            <h2 className="font-sans font-semibold text-2xl sm:text-3xl text-[#050609] tracking-[-0.03em]">
              Cómo se coordina paso a paso
            </h2>
            <div className="grid gap-4 md:grid-cols-3">
              {landing.processSteps.map((step, idx) => (
                <div
                  key={step.title}
                  className="rounded-none border border-black/10 bg-[#F9F9F9] p-5 space-y-2"
                >
                  <span className="font-mono text-xs text-[#E5412D]">
                    0{idx + 1}
                  </span>
                  <h3 className="font-semibold text-base text-[#050609]">
                    {step.title}
                  </h3>
                  <p className="text-xs text-[#52565E] leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {relevantFaqs.length > 0 && (
            <section className="space-y-4 border-t border-black/10 pt-10">
              <h2 className="font-sans font-semibold text-2xl text-[#050609] tracking-[-0.02em]">
                Preguntas frecuentes
              </h2>
              <div className="space-y-3">
                {relevantFaqs.map((faq) => (
                  <details
                    key={faq.question}
                    className="rounded-none border border-black/10 bg-[#F9F9F9] p-4"
                  >
                    <summary className="cursor-pointer font-medium text-sm text-[#050609]">
                      {faq.question}
                    </summary>
                    <p className="mt-2 text-xs text-[#52565E] leading-relaxed">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          )}

          <nav
            aria-label="Otras ocasiones de mariachi"
            className="border-t border-black/10 pt-8 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-xs uppercase tracking-widest text-[#E5412D]">
                Explorar todas las ocasiones y enlaces directos
              </h2>
              <div className="flex flex-wrap gap-3 text-xs font-mono">
                <Link href="/mariachis" className="text-[#050609] hover:text-[#E5412D] underline">
                  Centralita de Mariachis
                </Link>
                <Link href="/artistas/edwin-agudelo" className="text-[#050609] hover:text-[#E5412D] underline">
                  Edwin Agudelo
                </Link>
                <Link href="/reservar/solista" className="text-[#050609] hover:text-[#E5412D] underline">
                  Reservar Solista
                </Link>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {MARIACHI_LANDINGS.filter((item) => item.slug !== landing.slug).map((item) => (
                <Link
                  key={item.slug}
                  href={`/mariachis/${item.slug}`}
                  className="rounded-[2px] border border-black/15 bg-[#F9F9F9] px-3 py-1.5 text-xs text-[#52565E] transition-colors hover:border-[#E5412D] hover:text-[#050609]"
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
  const provinceCanonicalUrl = `${BASE_URL}/mariachis/${decoded}`;
  const provinceJsonLd = buildServiceBreadcrumbGraph({
    breadcrumbs: [
      { name: 'Inicio', url: `${BASE_URL}/` },
      { name: 'Mariachis', url: `${BASE_URL}/mariachis` },
      { name: `Mariachis en ${provinceName}`, url: provinceCanonicalUrl },
    ],
    serviceName: `Contratación de Mariachis en ${provinceName}`,
    serviceDescription: `Contratación de mariachi profesional en ${provinceName} con Edwin Agudelo y formaciones oficiales. Tarifa desde ${TARIFA_BASE_SOLISTA_EUR} € y depósito deducible.`,
    canonicalUrl: provinceCanonicalUrl,
    areaServed: provinceName,
  });

  return (
    <main className="spector-root min-h-screen bg-[#FFFFFF] text-[#050609] pt-28 pb-24 px-5 sm:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(provinceJsonLd) }}
      />
      <div className="mx-auto max-w-5xl space-y-10">
        <header className="space-y-4 border-b border-black/10 pb-8">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#E5412D]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Cobertura Nacional · {provinceName}</span>
          </div>
          <h1 className="font-sans font-semibold text-[clamp(38px,5.2vw,70px)] leading-[1.02] tracking-[-0.04em] text-[#050609]">
            Mariachis en <em className="italic text-[#E5412D]">{provinceName}</em> con contratación directa
          </h1>
          <p className="font-sans max-w-2xl text-base sm:text-lg text-[#52565E] leading-[1.6]">
            Reserva solista o formación completa en {provinceName} desde {TARIFA_BASE_SOLISTA_EUR} €
            con depósito de {DEPOSITO_STRIPE_EUR} € deducible, vestuario de gran gala y sonido propio calibrado.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={`/presupuesto?artista=edwin-agudelo&vertical=mariachi&provincia=${encodeURIComponent(provinceName)}&province=${encodeURIComponent(provinceName)}&entitySlug=${encodeURIComponent(decoded)}`}
              className="inline-flex items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-3 text-xs font-mono font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#c83422] transition-colors"
            >
              Calcular presupuesto en {provinceName}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/artistas/edwin-agudelo"
              className="inline-flex items-center gap-2 rounded-[2px] border border-black/20 bg-[#F9F9F9] px-5 py-3 text-xs font-mono uppercase tracking-wider text-[#050609] hover:border-[#E5412D] transition-colors"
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
              step="mariachi_province_hero"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-[2px] border border-black/20 bg-[#FFFFFF] px-5 py-3 text-xs font-mono text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D] transition-colors"
            >
              Centralita {CENTRALITA_EAR_OS}
            </MariachiCtaLink>
          </div>
        </header>

        <LocalConversionInsightsBlock stats={localStats} />

        <BeliefLadderBand vertical="mariachi" locationLabel={provinceName} />

        <section className="space-y-4">
          <h2 className="font-sans font-semibold text-2xl text-[#050609] tracking-[-0.02em]">
            Ocasiones disponibles en {provinceName}
          </h2>
          <div className="flex flex-wrap gap-2">
            {MARIACHI_LANDINGS.map((item) => (
              <Link
                key={item.slug}
                href={`/mariachis/${item.slug}`}
                className="rounded-[2px] border border-black/15 bg-[#F9F9F9] px-3 py-1.5 text-xs text-[#52565E] transition-colors hover:border-[#E5412D] hover:text-[#050609]"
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
