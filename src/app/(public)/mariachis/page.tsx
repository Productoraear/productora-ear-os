import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, MapPin, MessageCircle } from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { MARIACHI_FAQS } from '@/lib/constants/mariachi-faqs';
import { SpectorMonoBadge } from '@/components/spector/SpectorMonoBadge';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import { VarenoFocusMedia } from '@/components/ui/VarenoFocusCard';
import { MariachiCopyPhoneButton } from '@/components/mariachi/MariachiCopyPhoneButton';
import { MariachiUberTinderHub } from '@/components/mariachi/MariachiUberTinderHub';
import MariachiPricingPacks from '@/components/mariachi/MariachiPricingPacks';
import MariachiReviews from '@/components/mariachi/MariachiReviews';
import MariachiFaqSection from '@/components/mariachi/MariachiFaqSection';
import MariachiCtaLink from '@/components/mariachis/MariachiCtaLink';

const CANONICAL_URL = 'https://www.productoraear.com/mariachis';
const WA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: '/mariachis',
    title: 'Mariachis en Vivo en España · Gala | Productora EAR',
    description:
      'Mariachis y solista en directo desde 350 € con 100 km incluidos y reserva protegida en Stripe. Coordinación oficial en España: +34 693 693 048.',
  }),
  title: 'Mariachis en Vivo en España · Gala | Productora EAR',
  description:
    'Mariachis y solista en directo desde 350 € con 100 km incluidos y reserva protegida en Stripe. Coordinación oficial en España: +34 693 693 048.',
  alternates: {
    canonical: CANONICAL_URL,
  },
};

export default function MariachisPage(): React.JSX.Element {
  const jsonLdData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${CANONICAL_URL}/#website`,
        url: CANONICAL_URL,
        name: 'Mariachis en España — Productora EAR',
      },
      {
        '@type': 'MusicGroup',
        '@id': `${CANONICAL_URL}/#mariachi-gala-edwin-agudelo`,
        name: 'Mariachi de Gala Edwin Agudelo',
        genre: ['Mariachi', 'Ranchera', 'Bolero Ranchero'],
        url: CANONICAL_URL,
        founder: { '@type': 'Person', name: 'Edwin Agudelo' },
      },
      {
        '@type': 'FAQPage',
        '@id': `${CANONICAL_URL}/#faq`,
        mainEntity: MARIACHI_FAQS.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: { '@type': 'Answer', text: faq.answer },
        })),
      },
    ],
  };

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdData) }}
      />

      <main>
        {/* PANTALLA 1 · HERO + SELECTOR RÁPIDO */}
        <section
          id="acto-01"
          data-mariachi-screen="1"
          className="border-b border-black/10 bg-[#FFFFFF] py-10 sm:py-14"
        >
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-10 px-5 sm:px-6 lg:grid-cols-12 lg:px-10">
            <div className="lg:col-span-7 space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <SpectorMonoBadge variant="accent">Mariachis de gala · En directo</SpectorMonoBadge>
                <span className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] border border-black/12 bg-[#F9F9F9] px-3 py-1 text-[11px] uppercase tracking-[0.06em] text-[#050609]">
                  <MapPin className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
                  52 provincias · España
                </span>
              </div>

              <h1 className="text-[36px] sm:text-[52px] lg:text-[64px] font-semibold tracking-[-0.04em] leading-[0.98] text-[#050609]">
                Mariachis en vivo que convierten tu evento en un recuerdo{' '}
                <span className="text-[#E5412D]">inolvidable.</span>
              </h1>

              <p className="max-w-2xl text-base sm:text-lg leading-relaxed text-[#050609]/75">
                Solista desde <strong className="font-semibold text-[#050609]">{TARIFA_BASE_SOLISTA_EUR} €</strong> ({SOLISTA_KM_INCLUIDOS} km incluidos) o formación completa con vestuario de gran gala y fianza deducible de{' '}
                <strong className="font-semibold text-[#050609]">{DEPOSITO_STRIPE_EUR} €</strong>.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/presupuesto?artista=edwin-agudelo"
                  className="spector-mono inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-5 text-xs font-semibold uppercase tracking-[0.08em] text-[#FFFFFF] transition-colors hover:bg-[#c93523]"
                >
                  <span>Calcular presupuesto cerrado</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href="#consola-uber-tinder"
                  className="spector-mono inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[2px] border border-black/15 bg-[#F9F9F9] px-5 text-xs font-medium uppercase tracking-[0.06em] text-[#050609] transition-colors hover:border-[#E5412D] hover:text-[#E5412D]"
                >
                  Cotizador Uber &amp; Tinder
                </a>
                <MariachiCopyPhoneButton variant="light" />
              </div>

              <div className="flex flex-wrap items-center gap-5 border-t border-black/10 pt-5 text-xs">
                <div>
                  <span className="spector-mono block text-lg font-semibold text-[#050609]">Desde {TARIFA_BASE_SOLISTA_EUR} €</span>
                  <span className="text-[#050609]/65">{SOLISTA_KM_INCLUIDOS} km incluidos</span>
                </div>
                <div>
                  <span className="spector-mono block text-lg font-semibold text-[#050609]">{DEPOSITO_STRIPE_EUR} €</span>
                  <span className="text-[#050609]/65">Fianza 100 % deducible</span>
                </div>
                <MariachiCtaLink
                  href={`https://wa.me/${WA_DIGITS}?text=${encodeURIComponent('Hola Productora EAR, deseo consultar disponibilidad de mariachis.')}`}
                  channel="whatsapp"
                  intent="mariachi_hero_wa"
                  surface="inline"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="spector-mono inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.06em] text-[#E5412D] hover:underline"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>WhatsApp directo</span>
                </MariachiCtaLink>
              </div>
            </div>

            <div className="lg:col-span-5">
              <figure className="rounded-none border border-black/10 bg-[#F9F9F9]">
                <VarenoFocusMedia
                  img="/images/banana/mariachi_gala_sunset.jpg"
                  alt="Mariachi de gala en directo al atardecer con Productora EAR"
                  width={960}
                  height={720}
                  priority
                  aspectClass="aspect-[4/3]"
                  badgeLabel="AF LOCK"
                />
              </figure>
            </div>
          </div>
        </section>

        {/* PANTALLA 2 · CONSOLA UBER & TINDER + 4 PACKS */}
        <section
          id="consola-uber-tinder"
          data-mariachi-screen="2"
          className="scroll-mt-24 border-b border-black/10 bg-[#F9F9F9] py-12 sm:py-16"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-12">
            <MariachiUberTinderHub />

            <div className="space-y-6 pt-4 border-t border-black/10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="spector-mono text-[11px] uppercase tracking-[0.1em] text-[#E5412D]">
                    Tarifas claras
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#050609]">
                    Los 4 formatos oficiales
                  </h2>
                </div>
                <Link
                  href="/reservar/solista"
                  className="spector-mono text-xs uppercase tracking-[0.06em] text-[#E5412D] hover:underline"
                >
                  Reservar solista directo →
                </Link>
              </div>
              <MariachiPricingPacks />
            </div>
          </div>
        </section>

        {/* PANTALLA 3 · PRUEBA SOCIAL + FAQS + CIERRE DIRECTO */}
        <div data-mariachi-screen="3" className="w-full">
          <SpectorOdometer
            metrics={[
              { key: 'provinces', label: 'Provincias con cobertura', value: 52, suffix: '' },
              { key: 'solo_floor', label: 'Solista desde', value: TARIFA_BASE_SOLISTA_EUR, suffix: '€' },
              { key: 'free_km', label: 'Kilómetros incluidos', value: SOLISTA_KM_INCLUIDOS, suffix: 'km' },
              { key: 'deposit', label: 'Fianza deducible', value: DEPOSITO_STRIPE_EUR, suffix: '€' },
            ]}
          />

          <section className="border-b border-black/10 bg-[#FFFFFF] py-12 sm:py-16">
            <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10 space-y-12">
              <MariachiReviews />
              <MariachiFaqSection />

              <div className="rounded-[2px] border border-black/12 bg-[#F9F9F9] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-1.5">
                  <p className="spector-mono text-[11px] uppercase tracking-[0.1em] text-[#E5412D]">
                    Cierre directo · {CENTRALITA_EAR_OS}
                  </p>
                  <h2 className="text-2xl font-semibold tracking-[-0.03em] text-[#050609]">
                    ¿Fecha confirmada? Asegura tu mariachi hoy.
                  </h2>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href="/presupuesto?artista=edwin-agudelo"
                    className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523]"
                  >
                    <span>Presupuesto ahora</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <MariachiCtaLink
                    href={`https://wa.me/${WA_DIGITS}?text=${encodeURIComponent('Hola Productora EAR, quiero bloquear fecha para mariachis.')}`}
                    channel="whatsapp"
                    intent="mariachi_close_wa"
                    surface="inline"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.06em] text-[#050609] hover:border-[#050609]"
                  >
                    <MessageCircle className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </MariachiCtaLink>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
