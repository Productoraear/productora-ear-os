import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  MapPin,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { MARIACHI_FAQS } from '@/lib/constants/mariachi-faqs';
import { SpectorAmbientCanvas } from '@/components/spector/SpectorAmbientCanvas';
import { SpectorClients3D } from '@/components/spector/SpectorClients3D';
import { SpectorMonoBadge } from '@/components/spector/SpectorMonoBadge';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import { SpectorProcess0123 } from '@/components/spector/SpectorProcess0123';
import { SpectorReveal } from '@/components/spector/SpectorReveal';
import { SpectorStickySplit } from '@/components/spector/SpectorStickySplit';
import { MariachiActProgressNav } from '@/components/mariachi/MariachiActProgressNav';
import { MariachiCopyPhoneButton } from '@/components/mariachi/MariachiCopyPhoneButton';
import MariachiPricingPacks from '@/components/mariachi/MariachiPricingPacks';
import { MariachiRepertoirePanel } from '@/components/mariachi/MariachiRepertoirePanel';
import MariachiReviews from '@/components/mariachi/MariachiReviews';
import MariachiFaqSection from '@/components/mariachi/MariachiFaqSection';
import MariachiLandingDirectory from '@/components/mariachi/MariachiLandingDirectory';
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

const GUARANTEE_CARDS: ReadonlyArray<{
  readonly code: string;
  readonly title: string;
  readonly body: string;
}> = [
  {
    code: '01 /',
    title: 'Precio claro antes de pagar',
    body: `Solista desde ${TARIFA_BASE_SOLISTA_EUR} € con cupón (${TARIFA_ESTANDAR_SOLISTA_EUR} € estándar) y ${SOLISTA_KM_INCLUIDOS} km incluidos. El desplazamiento adicional se calcula siempre antes de confirmar.`,
  },
  {
    code: '02 /',
    title: `Fianza de ${DEPOSITO_STRIPE_EUR} € 100 % deducible`,
    body: `Bloqueas tu fecha de forma segura en Stripe con ${DEPOSITO_STRIPE_EUR} € que se descuentan íntegramente del importe final el día del evento. Cero sobrecostes ocultos.`,
  },
  {
    code: '03 /',
    title: 'Factura oficial y Seguro RC',
    body: 'Contratación con respaldo jurídico, facturación legal en España y seguro de responsabilidad civil para fincas, restaurantes, empresas y ayuntamientos.',
  },
  {
    code: '04 /',
    title: 'Centralita humana en toda España',
    body: `Un equipo real coordina horarios, repertorio y accesos desde el primer mensaje hasta el último aplauso en el ${CENTRALITA_EAR_OS}.`,
  },
];

const PROCESS_STEPS = [
  {
    num: '01 /',
    title: 'Elige tu formato y fecha',
    body: 'Selecciona el pack que encaja con tu celebración o añádelo a tu evento como en una tienda online.',
  },
  {
    num: '02 /',
    title: 'Desglose exacto sin sorpresas',
    body: `Confirmamos provincia, duración y desplazamiento con ${SOLISTA_KM_INCLUIDOS} km incluidos antes de comprometer tu fecha.`,
  },
  {
    num: '03 /',
    title: `Bloqueo protegido (${DEPOSITO_STRIPE_EUR} €)`,
    body: `Tu fianza se paga en Stripe y se descuenta íntegramente del total. Recibes confirmación y repertorio al instante.`,
  },
  {
    num: '04 /',
    title: 'Llegada puntual y show en directo',
    body: 'Vestuario de gran gala, sonido calibrado al espacio y acompañamiento directo hasta el final del concierto.',
  },
] as const;

export default function MariachisPage(): React.JSX.Element {
  const jsonLdData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${CANONICAL_URL}/#website`,
        url: CANONICAL_URL,
        name: 'Mariachis en España — Productora EAR',
        publisher: { '@id': 'https://www.productoraear.com/#organization' },
      },
      {
        '@type': 'MusicGroup',
        '@id': `${CANONICAL_URL}/#mariachi-gala-edwin-agudelo`,
        name: 'Mariachi de Gala Edwin Agudelo',
        genre: ['Mariachi', 'Ranchera', 'Bolero Ranchero', 'Música Tradicional Mexicana'],
        url: CANONICAL_URL,
        description:
          'Agrupación y solista tenor de música mexicana tradicional y contemporánea de gala para bodas, serenatas y festivales.',
        founder: { '@type': 'Person', name: 'Edwin Agudelo' },
      },
      {
        '@type': 'LocalBusiness',
        '@id': 'https://www.productoraear.com/#organization',
        name: 'Productora EAR',
        url: 'https://www.productoraear.com',
        telephone: `+${WA_DIGITS}`,
        priceRange: '€€',
        address: {
          '@type': 'PostalAddress',
          addressCountry: 'ES',
          addressRegion: 'Toledo / Madrid',
        },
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
    <div className="spector-root pt-14 sm:pt-16 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdData) }}
      />

      <MariachiActProgressNav />

      <main>
        {/* ACTO 01 · HERO DE PROMESA CLARA */}
        <section
          id="acto-01"
          className="relative scroll-mt-28 overflow-hidden border-b border-white/10 bg-[#050609]"
          data-mariachi-act="01"
        >
          <SpectorAmbientCanvas />

          <div className="relative z-10 mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-12 px-5 py-16 sm:px-6 lg:grid-cols-12 lg:px-10 lg:py-24">
            <div className="lg:col-span-7 space-y-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <SpectorMonoBadge variant="accent">Acto 01 / Centralita de Artistas</SpectorMonoBadge>
                <span className="spector-mono inline-flex items-center gap-1.5 rounded-[2px] border border-white/15 bg-white/5 px-3 py-1 text-[11px] uppercase tracking-[0.06em] text-[#FFEEC8]">
                  <MapPin className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
                  52 provincias · España
                </span>
              </div>

              <h1
                className="font-semibold tracking-[-0.045em] leading-[1.0] text-white"
                style={{ fontSize: 'clamp(40px, 5.8vw, 80px)' }}
              >
                Mariachis en vivo que convierten tu evento en un recuerdo{' '}
                <span className="text-[#E5412D]">inolvidable.</span>
              </h1>

              <p className="max-w-2xl text-[17px] leading-[1.6] text-[#ADADAD] sm:text-[18px]">
                La centralita de artistas que funciona como un escaparate directo: elige formato, añádelo a tu evento o bloquea tu fecha con{' '}
                <strong className="text-white">{DEPOSITO_STRIPE_EUR} € deducibles</strong> y respaldo real en el{' '}
                <strong className="text-[#FFEEC8]">{CENTRALITA_EAR_OS}</strong>.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/presupuesto?artista=edwin-agudelo"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-6 text-[14px] font-semibold text-white transition-colors duration-[280ms] hover:bg-[#c93523]"
                >
                  <span>Calcular presupuesto cerrado</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <a
                  href="#acto-02"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] border border-white/20 bg-[#0D0F14] px-6 text-[14px] font-medium text-[#F2F2F2] transition-colors duration-[280ms] hover:border-[#E5412D] hover:text-[#E5412D]"
                >
                  Ver los 4 packs
                </a>

                <MariachiCopyPhoneButton variant="dark" />
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-white/10 pt-6 sm:grid-cols-3">
                <div>
                  <p className="spector-mono text-[22px] text-[#FFEEC8]">Desde {TARIFA_BASE_SOLISTA_EUR} €</p>
                  <p className="text-[12px] text-[#ADADAD]">Solista ({SOLISTA_KM_INCLUIDOS} km incluidos)</p>
                </div>
                <div>
                  <p className="spector-mono text-[22px] text-white">{DEPOSITO_STRIPE_EUR} €</p>
                  <p className="text-[12px] text-[#ADADAD]">Fianza 100 % deducible</p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <MariachiCtaLink
                    href={`https://wa.me/${WA_DIGITS}?text=${encodeURIComponent('Hola Productora EAR, deseo consultar disponibilidad de mariachis.')}`}
                    channel="whatsapp"
                    intent="mariachi_hero_wa"
                    surface="inline"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="spector-mono inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.06em] text-[#FFEEC8] hover:text-[#E5412D] transition-colors"
                  >
                    <MessageCircle className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                    <span>WhatsApp directo</span>
                  </MariachiCtaLink>
                  <p className="text-[12px] text-[#ADADAD]">Respuesta humana rápida</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <figure className="relative overflow-hidden border border-white/15 bg-[#0D0F14]">
                <img
                  src="/images/banana/mariachi_gala_sunset.jpg"
                  alt="Mariachi de gala en directo al atardecer con Productora EAR"
                  width={960}
                  height={1120}
                  className="aspect-[4/5] w-full rounded-none object-cover object-center"
                />
                <figcaption
                  className="absolute inset-x-0 bottom-0 border-t border-white/15 bg-[#050609]/85 px-5 py-4"
                  style={{ backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
                >
                  <p className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#E5412D]">
                    Dirección Musical · Edwin Agudelo
                  </p>
                  <p className="mt-1 text-[14px] text-[#F2F2F2]">
                    Vestuario de gran gala, sonido calibrado y repertorio a medida para bodas, serenatas y escenarios.
                  </p>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* ACTO 02 · AUTOSEGMENTACIÓN + ESCALERA TÁCTICA DE 4 PACKS */}
        <section
          id="acto-02"
          className="scroll-mt-28 w-full border-b border-black/10 bg-[#FFFFFF] py-20 text-[#262A2D] lg:py-28"
          data-mariachi-act="02"
        >
          <div className="mx-auto max-w-[1440px] space-y-12 px-5 sm:px-6 lg:px-10">
            <SpectorReveal variant="sweep">
              <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                <div className="space-y-3">
                  <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D]">
                    Acto 02 / Escalera de Formatos &amp; Carrito Directo
                  </p>
                  <h2 className="text-[36px] sm:text-[56px] lg:text-[76px] font-normal leading-[0.98] tracking-[-0.05em] text-[#050609]">
                    Elige tu formato en un clic
                  </h2>
                </div>
                <p className="max-w-md text-[16px] leading-[1.55] text-[#262A2D]/75">
                  Añade el formato a tu evento para combinarlo con DJ, finca o sonido, o bloquea tu fecha directamente con {DEPOSITO_STRIPE_EUR} € deducibles.
                </p>
              </div>
            </SpectorReveal>

            <MariachiPricingPacks />
          </div>
        </section>

        {/* ACTO 03 · REDUCCIÓN TOTAL DE RIESGO + ODÓMETRO + PROCESO */}
        <section
          id="acto-03"
          className="scroll-mt-28 w-full border-b border-white/10 bg-[#050609] py-20 text-[#F2F2F2] lg:py-28"
          data-mariachi-act="03"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-6 lg:px-10">
            <SpectorStickySplit
              mainClassName="lg:col-span-7"
              asideClassName="lg:col-span-5"
              asideFirstOnMobile
              aside={
                <div className="spector-sticky-panel space-y-5 p-7">
                  <SpectorMonoBadge variant="accent">Acto 03 / Cero Riesgo</SpectorMonoBadge>
                  <h2 className="text-[32px] sm:text-[44px] font-semibold leading-[1.04] tracking-[-0.04em] text-white">
                    Todo claro por escrito antes de mover un solo músico.
                  </h2>
                  <p className="text-[16px] leading-[1.6] text-[#ADADAD]">
                    Sin comisiones sorpresa, sin teléfonos perdidos y sin improvisaciones el día de tu celebración.
                  </p>
                  <div className="space-y-2.5 border-t border-white/10 pt-5 text-[14px] text-[#F2F2F2]/90">
                    <p className="flex items-center gap-2.5">
                      <ShieldCheck className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                      <span>Pago protegido en Stripe</span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <CreditCard className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                      <span>Fianza de {DEPOSITO_STRIPE_EUR} € deducible al 100 %</span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <FileCheck2 className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                      <span>Factura legal y seguro RC</span>
                    </p>
                  </div>
                  <div className="pt-2">
                    <MariachiCopyPhoneButton variant="dark" className="w-full" />
                  </div>
                </div>
              }
              main={
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {GUARANTEE_CARDS.map((card, idx) => (
                    <SpectorReveal key={card.code} variant="sweep" delayMs={idx * 60}>
                      <article className="spector-card-hover h-full rounded-[2px] border border-white/12 bg-[#0D0F14] p-6 space-y-3">
                        <span className="spector-mono text-[12px] text-[#E5412D]">{card.code}</span>
                        <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-white">
                          {card.title}
                        </h3>
                        <p className="text-[15px] leading-[1.6] text-[#ADADAD]">{card.body}</p>
                        <div className="pt-2 inline-flex items-center gap-1.5 spector-mono text-[11px] uppercase tracking-[0.06em] text-[#FFEEC8]">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
                          <span>Incluido en contrato</span>
                        </div>
                      </article>
                    </SpectorReveal>
                  ))}
                </div>
              }
            />
          </div>
        </section>

        <SpectorOdometer
          metrics={[
            { key: 'provinces', label: 'Provincias con cobertura', value: 52, suffix: '' },
            { key: 'solo_floor', label: 'Solista con cupón desde', value: TARIFA_BASE_SOLISTA_EUR, suffix: '€' },
            { key: 'free_km', label: 'Kilómetros incluidos', value: SOLISTA_KM_INCLUIDOS, suffix: 'km' },
            { key: 'deposit', label: 'Fianza deducible Stripe', value: DEPOSITO_STRIPE_EUR, suffix: '€' },
          ]}
        />

        <SpectorProcess0123
          eyebrow="Cómo reservamos"
          heading="EN 4 PASOS"
          subtitle="Desde la consulta inicial hasta el último aplauso, cada detalle queda cerrado y coordinado."
          steps={PROCESS_STEPS}
        />

        {/* ACTO 04 · PRUEBA SOCIAL, CARRUSEL 3D, REPERTORIO Y FAQS */}
        <div id="acto-04" className="scroll-mt-28" data-mariachi-act="04">
          <SpectorClients3D includeInsigniaVenue={false} />

          <section className="w-full border-b border-black/10 bg-[#F9F9F9] py-20 text-[#262A2D] lg:py-24">
            <div className="mx-auto max-w-[1440px] space-y-20 px-5 sm:px-6 lg:px-10">
              <MariachiReviews />
              <MariachiRepertoirePanel />
              <MariachiFaqSection />
              <MariachiLandingDirectory />
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
