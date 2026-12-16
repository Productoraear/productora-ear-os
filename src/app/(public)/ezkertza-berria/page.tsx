import React from 'react';
import type { Metadata } from 'next';
import {
  ShieldCheck,
  MapPin,
  Phone,
  CreditCard,
} from 'lucide-react';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { resolveEntityAsin } from '@/lib/entities/asin';
import {
  EZKERTZA_BERRIA_ENTITY,
  EZKERTZA_BERRIA_SEATING_PRESET,
  EZKERTZA_BERRIA_WEDDING_MENUS_CLAIM,
} from '@/lib/constants/ezkertza-berria-entity';
/**
 * T3 · F-12: las fotografías siguen en el catálogo histórico del adaptador
 * (se migrarán con el resto de activos visuales en T4).
 */
import { EZKERTZA_BERRIA_PHOTOS } from '@/lib/constants/otzarreta-entity';
import {
  buildDemandWhatsappUrl,
  sanitizeSchemaContact,
  supplierLineMask,
} from '@/lib/providers/sovereign-lead-gate';
import BentoMenuSection from '@/components/ezkertza-berria/BentoMenuSection';
import EzkertzaSeatingWowSection from '@/components/ezkertza-berria/EzkertzaSeatingWowSection';
import { EzkertzaCtaTelemetryLink } from '@/components/ezkertza-berria/EzkertzaCtaTelemetryLink';
import { SovereignWhatsAppButton } from '@/components/shared/SovereignWhatsAppButton';
import { HorizonXGlow } from '@/components/harvested';
import { getVarenoEditorialConfig } from '@/lib/config/vareno-editorial-config';
import {
  resolveProviderCalendarHref,
  resolveProviderContractHref,
} from '@/lib/providers/provider-cta-engine';
import {
  buildDynamicBreadcrumbs,
  buildUniversalTaxonomyNode,
  inferVerticalFromPathOrQuery,
  projectPolymorphicProvider,
} from '@/lib/taxonomy/universal-taxonomy-router';

/**
 * Sujeto canónico de los CTAs de Restaurante Ezkertza Berria en Derio (Bizkaia).
 * Calendario soberano: `/calendario/catering/restaurante-ezkertza-berria`.
 */
const EZKERTZA_CTA_SOURCE = {
  slug: 'restaurante-ezkertza-berria',
  category: 'catering',
} as const;

const EZKERTZA_ASIN = resolveEntityAsin('finca', 'restaurante-ezkertza-berria');

export const metadata: Metadata = {
  title: 'Restaurante Ezkertza Berria · Bodas, Asador y Banquetes | EAR OS',
  description:
    `Banquetes nupciales exclusivos para hasta ${EZKERTZA_BERRIA_SEATING_PRESET.totalPax} comensales en caserío tradicional en Santo Domingo Hiribidea, 13 (Derio, Bizkaia) con jardines, carpa para ceremonias civiles y parrilla al carbón de encina y sarmiento de Eduardo Martínez. Parking privado cerrado de más de ${EZKERTZA_BERRIA_SEATING_PRESET.parkingSpaces} plazas. ${EZKERTZA_BERRIA_WEDDING_MENUS_CLAIM}.`,
  alternates: {
    canonical: 'https://productoraear.com/ezkertza-berria',
  },
  other: {
    'ear:asin': EZKERTZA_ASIN,
    'ear:entity-name': 'Restaurante Ezkertza Berria',
    'ear:category': 'Fincas',
  },
  openGraph: {
    title: 'Restaurante Ezkertza Berria | Bodas, Asador & Banquetes de Gala en Derio',
    description:
      `Caserío vasco en Santo Domingo Hiribidea, 13 (Derio, Bizkaia) con capacidad para ${EZKERTZA_BERRIA_SEATING_PRESET.totalPax} comensales, parking privado de más de ${EZKERTZA_BERRIA_SEATING_PRESET.parkingSpaces} plazas, jardines y alta parrilla al carbón. ${EZKERTZA_BERRIA_WEDDING_MENUS_CLAIM}.`,
    url: 'https://productoraear.com/ezkertza-berria',
    siteName: 'Productora EAR',
    locale: 'es_ES',
    type: 'website',
    images: [
      {
        url: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/Fachada-Principal-1.jpg',
        width: 1200,
        height: 630,
        alt: 'Restaurante Ezkertza Berria · Fachada Principal del Caserío en Derio',
      },
    ],
  },
};

export default async function EzkertzaBerriaFlagshipPage({
  searchParams,
}: {
  searchParams: Promise<{ malla?: string | string[]; vertical?: string | string[] }>;
}): Promise<React.JSX.Element> {
  const sp = await searchParams;
  const editorialConfig = getVarenoEditorialConfig();
  const activeVertical = inferVerticalFromPathOrQuery('/ezkertza-berria', sp.vertical);
  const taxonomyNode = buildUniversalTaxonomyNode({
    vertical: activeVertical,
    trojanCategory: 'RESTAURANTE_BODA',
    province: 'Bizkaia',
    municipality: 'Derio',
    providerSlug: 'restaurante-ezkertza-berria',
    providerName: 'Restaurante Ezkertza Berria',
    customStorefrontPath: '/ezkertza-berria',
  });
  const polymorphicSchema = projectPolymorphicProvider({
    vertical: activeVertical,
    trojanCategory: 'RESTAURANTE_BODA',
    providerSlug: 'restaurante-ezkertza-berria',
    providerName: 'Restaurante Ezkertza Berria',
    province: 'Bizkaia',
    municipality: 'Derio',
    overridePath: '/ezkertza-berria',
  });
  const dynamicBreadcrumbs = buildDynamicBreadcrumbs(
    activeVertical,
    taxonomyNode.level2Gremio.label,
    taxonomyNode.level3Subcategory.label,
    'Bizkaia',
    'Restaurante Ezkertza Berria',
    { customProviderPath: '/ezkertza-berria' },
  );

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': [...polymorphicSchema.schemaTypes],
        '@id': 'https://productoraear.com/ezkertza-berria#venue',
        name: 'Restaurante Ezkertza Berria',
        alternateName: 'Caserío Jatetxea Ezkertza Berria',
        description: polymorphicSchema.description,
        url: polymorphicSchema.canonicalUrl,
        servesCuisine: ['Basque', 'Parrilla', 'Traditional Spanish', 'Seafood', 'Asador'],
        priceRange: '€€€',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Santo Domingo Hiribidea, 13',
          addressLocality: 'Derio',
          addressRegion: 'Bizkaia',
          postalCode: '48160',
          addressCountry: 'ES',
        },
        geo: {
          '@type': 'GeoCoordinates',
          latitude: 43.2928,
          longitude: -2.8833,
        },
        maximumAttendeeCapacity: EZKERTZA_BERRIA_SEATING_PRESET.totalPax,
        smokingAllowed: false,
        amenityFeature: [
          { '@type': 'LocationFeatureSpecification', name: 'Jardines para Ceremonia Civil con Carpa', value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Parrilla al Carbón de Encina', value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Salones Climatizados e Insonorizados', value: true },
          { '@type': 'LocationFeatureSpecification', name: `Parking Privado Gratuito más de ${EZKERTZA_BERRIA_SEATING_PRESET.parkingSpaces} Plazas`, value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Parque Infantil con Columpios Homologados', value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Accesibilidad Total PMR con Ascensor', value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Sonorización Bose F1 Homologada', value: true },
        ],
      },
      {
        '@type': dynamicBreadcrumbs['@type'],
        itemListElement: dynamicBreadcrumbs.itemListElement,
      },
    ],
  };

  const whatsappConciergeUrl = buildDemandWhatsappUrl({
    entityName: 'Restaurante Ezkertza Berria (Santo Domingo Hiribidea, 13 · Derio, Bizkaia)',
    intent: 'disponibilidad',
    detail: 'boda o banquete en Restaurante Ezkertza Berria',
    asin: EZKERTZA_ASIN,
  });

  const calendarBlockHref = resolveProviderCalendarHref(EZKERTZA_CTA_SOURCE, { intent: 'bloquear' });
  const calendarVisitHref = resolveProviderCalendarHref(EZKERTZA_CTA_SOURCE, { intent: 'ver' });
  const contractHref = resolveProviderContractHref(EZKERTZA_CTA_SOURCE);

  return (
    <main
      id="ficha-ezkertza-derio"
      data-ear-asin={EZKERTZA_ASIN}
      data-ear-entity-name="Restaurante Ezkertza Berria"
      data-ear-category="Fincas"
      className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#030305] px-0 pt-24 pb-32 text-white selection:bg-[#ecb613] selection:text-black sm:pt-28 sm:pb-16"
    >
      {/* Script Estructurado JSON-LD (saneado: cero líneas de proveedor) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            sanitizeSchemaContact(jsonLd, 'Derio (Bizkaia)')
          ).replace(/</g, '\\u003c'),
        }}
      />

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* 1. HERO EDITORIAL · FOTOGRAFÍA A SANGRE + TITULAR DISPLAY      */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <section className="relative mx-auto mt-2 w-full max-w-[1520px] px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-panel border border-white/[0.08] bg-[#0A0A0E] shadow-elevation-3">
          <img
            src={EZKERTZA_BERRIA_PHOTOS.hero}
            alt="Fachada y jardines del caserío Restaurante Ezkertza Berria en Derio (Bizkaia)"
            className="h-[clamp(380px,58svh,600px)] w-full object-cover"
            fetchPriority="high"
            decoding="async"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#030305] via-[#030305]/70 to-[#030305]/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.16] mix-blend-overlay"
            style={{
              backgroundImage:
                'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27140%27 height=%27140%27%3E%3Cfilter id=%27n%27%3E%3CfeTurbulence type=%27fractalNoise%27 baseFrequency=%270.85%27 numOctaves=%273%27/%3E%3C/filter%3E%3Crect width=%27140%27 height=%27140%27 filter=%27url(%23n)%27 opacity=%270.5%27/%3E%3C/svg%3E")',
            }}
          />

          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-10 lg:p-14">
            <div className="max-w-3xl min-w-0 space-y-4 sm:space-y-6">
              <div className="hallmark-badge max-w-full text-[#ecb613]">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>01 · EL ESPACIO · CASERÍO EN DERIO (BIZKAIA)</span>
              </div>
              <h1 className="font-syne text-[clamp(1.6rem,8.2vw,4.25rem)] font-black leading-[1.06] tracking-display-tight text-[#F4F1EA] [overflow-wrap:break-word] [min-width:0]">
                Restaurante Ezkertza Berria
                <span className="mt-1 block text-[clamp(0.9375rem,4vw,1.375rem)] font-medium leading-snug tracking-normal text-[#C9C4B8]">
                  Caserío y Asador Tradicional Vasco · Santo Domingo Hiribidea, 13 (Derio, Bizkaia)
                </span>
              </h1>

              <p className="max-w-[60ch] text-sm leading-relaxed text-[#D6D2C7] sm:text-base">
                Parrilla de carbón de encina y sarmiento, {EZKERTZA_BERRIA_SEATING_PRESET.interiorSalon.label.toLowerCase()} para{' '}
                {EZKERTZA_BERRIA_SEATING_PRESET.interiorSalon.standardRange} y hasta {EZKERTZA_BERRIA_SEATING_PRESET.totalPax}{' '}
                comensales en {EZKERTZA_BERRIA_SEATING_PRESET.exteriorGarden.label.toLowerCase()}, bajo la dirección de Eduardo Martínez.
              </p>

              <ul className="flex flex-wrap gap-2">
                {[
                  'Parrilla de carbón y sarmiento',
                  'Jardín y salón acristalado',
                  `Párking privado más de ${EZKERTZA_BERRIA_SEATING_PRESET.parkingSpaces} plazas`,
                ].map((pill) => (
                  <li key={pill} className="hallmark-badge max-w-full text-left">
                    {pill}
                  </li>
                ))}
              </ul>

              <div className="flex w-full flex-col items-stretch gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <EzkertzaCtaTelemetryLink
                  href={calendarBlockHref}
                  intent="ezkertza_berria_bloquear_fecha"
                  channel="whatsapp"
                  trackAttr="deposit-lock"
                  className="hallmark-btn-primary min-h-[48px] w-full px-4 text-center text-[0.8125rem] leading-tight sm:w-auto sm:px-6 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecb613] active:scale-[0.985] motion-reduce:active:scale-100"
                >
                  Asegurar fecha, fianza deducible {DEPOSITO_STRIPE_EUR} €
                </EzkertzaCtaTelemetryLink>
                <EzkertzaCtaTelemetryLink
                  href={calendarVisitHref}
                  intent="ezkertza_berria_visita_tecnica"
                  channel="whatsapp"
                  trackAttr="visit-request"
                  className="hallmark-btn-secondary min-h-[48px] w-full px-4 text-center text-[0.8125rem] leading-tight sm:w-auto sm:px-6 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 active:bg-white/[0.1] motion-reduce:transition-none"
                >
                  Reservar visita técnica
                </EzkertzaCtaTelemetryLink>
              </div>
            </div>
          </div>
        </div>

        {/* Datos de la casa */}
        <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 border-y border-white/[0.08] py-5 min-[400px]:grid-cols-2 sm:grid-cols-4">
          {[
            { term: 'Aforo', detail: `${EZKERTZA_BERRIA_SEATING_PRESET.totalPax} comensales máx.` },
            { term: 'Párking', detail: `más de ${EZKERTZA_BERRIA_SEATING_PRESET.parkingSpaces} plazas cerradas` },
            { term: 'Menús de boda', detail: `${EZKERTZA_BERRIA_WEDDING_MENUS_CLAIM} (otros eventos según formato)` },
            { term: 'Alojamiento', detail: 'Sin habitaciones propias · Asistencia en hoteles cercanos' },
          ].map((fact) => (
            <div key={fact.term} className="min-w-0">
              <dt className="text-xs text-[#8E8A80]">{fact.term}</dt>
              <dd className="mt-1 text-sm font-semibold text-[#F4F1EA] [overflow-wrap:anywhere]">{fact.detail}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 rounded-xl border border-white/10 bg-[#0A0A0E] px-4 py-3 text-xs leading-relaxed text-[#D6D2C7]">
          <strong className="text-[#FFEEC8]">Alojamiento y tarifa de menús:</strong> El caserío <strong>no dispone de habitaciones de hotel</strong>; nuestro equipo gestiona recomendaciones y acuerdos con alojamientos cercanos en Derio y Bilbao. Los menús de <strong>145 € a 185 € + IVA</strong> corresponden a bodas; para eventos de empresa u otras celebraciones se ofrece carta específica según ficha.
        </div>

        <p className="mt-3 max-w-[75ch] text-xs leading-relaxed text-[#8E8A80]">
          Línea directa de la casa {supplierLineMask(EZKERTZA_BERRIA_ENTITY.primaryPhone)} (verificada): se
          facilita al confirmar la visita técnica. Conserjería central: {CENTRALITA_EAR_OS}.
        </p>
      </section>

      {/* 02 · RECORRIDO Y AMBIENTE */}
      <section className="mx-auto mt-14 w-full max-w-[1520px] px-4 sm:px-6 lg:px-8">
        <div className="border-t border-white/10 pt-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
            02 · Recorrido y Vídeo
          </p>
          <h2 className="mt-2 font-serif text-2xl text-[#FFFBF2] sm:text-3xl">
            Jardines privados, carpa civil y parrilla de encina en el Txorierri
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-[#BDBAB3]">
            A diez minutos de Bilbao, con acceso directo por corredor del Txorierri y párking cerrado para más de {EZKERTZA_BERRIA_SEATING_PRESET.parkingSpaces} vehículos.
          </p>
        </div>
      </section>

      {/* 03 · MENÚS Y AFOROS */}
      <div className="mx-auto mt-8 w-full max-w-[1520px] px-4 sm:px-6 lg:px-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
          03 · Menús y Aforos
        </p>
      </div>
      <BentoMenuSection blockHref={calendarBlockHref} contractHref={contractHref} />

      <EzkertzaSeatingWowSection />

      {/* 04 · GALERÍA DEL CASERÍO */}
      <section className="mx-auto mt-14 w-full max-w-[1520px] px-4 sm:px-6 lg:px-8">
        <div className="border-t border-white/10 pt-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
            04 · Galería
          </p>
          <h2 className="mt-2 font-serif text-2xl text-[#FFFBF2] sm:text-3xl">
            Espacios preparados para ceremonias y banquetes
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { src: EZKERTZA_BERRIA_PHOTOS.hero, alt: 'Fachada principal del caserío Ezkertza Berria en Derio' },
              { src: EZKERTZA_BERRIA_PHOTOS.diningHall, alt: 'Salón acristalado para banquetes en Ezkertza Berria' },
              { src: EZKERTZA_BERRIA_PHOTOS.patioGala, alt: 'Jardines y terraza chillout para ceremonias civiles en Derio' },
            ].map((photo, idx) => (
              <div key={idx} className="overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0E]">
                <img src={photo.src} alt={photo.alt} width={800} height={533} className="h-56 w-full object-cover" loading="lazy" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 05 · VISITA TÉCNICA Y RESERVA */}
      <section className="mx-auto my-20 w-full max-w-5xl px-4 sm:px-6 lg:px-8">
        <p className="mb-4 text-center font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
          05 · Visita Técnica y Reserva
        </p>
        <HorizonXGlow
          glowColor="gold"
          intensity="high"
          bordered={false}
          className="border border-amber-500/30 shadow-2xl shadow-amber-950/30"
        >
          <div className="space-y-6 p-5 text-center sm:p-12">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#ecb613]/30 bg-[#ecb613]/10 text-[#ecb613]">
              <ShieldCheck className="w-8 h-8" />
            </div>

            <h2 className="text-2xl font-extrabold text-white [overflow-wrap:break-word] sm:text-4xl">
              Bloquea Tu Fecha con {DEPOSITO_STRIPE_EUR} € Deducibles
            </h2>

            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-gray-300 sm:text-base">
              Sin cuotas abusivas ni riesgos. El depósito de garantía de <strong>{DEPOSITO_STRIPE_EUR} €</strong> sella la
              exclusividad de la fecha en el calendario oficial de Eduardo Martínez (Restaurante Ezkertza Berria · Derio) y se descuenta al 100% de la liquidación final
              del banquete.
            </p>

            <div className="flex w-full flex-col items-stretch justify-center gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <EzkertzaCtaTelemetryLink
                href={calendarBlockHref}
                intent="ezkertza_berria_bloquear_fecha_footer"
                channel="whatsapp"
                trackAttr="deposit-lock"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-5 py-4 text-center text-sm font-extrabold text-black shadow-lg shadow-[#ecb613]/20 transition-all hover:bg-[#ffe066] sm:w-auto sm:px-8"
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                Bloquear Fecha en Exclusiva ({DEPOSITO_STRIPE_EUR} €)
              </EzkertzaCtaTelemetryLink>

              <SovereignWhatsAppButton
                url={whatsappConciergeUrl}
                providerName="Restaurante Ezkertza Berria"
                category="Finca y Banquetes"
                asin={EZKERTZA_ASIN}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-4 text-center text-sm font-bold text-black shadow-lg transition-all hover:brightness-110 sm:w-auto sm:px-6"
              >
                <Phone className="w-4 h-4 shrink-0" />
                Hablar con Conserjería VIP
              </SovereignWhatsAppButton>
            </div>

            <div className="pt-4 text-xs text-gray-500 font-mono">
              Contrato respaldado por el Art. 1255 del Código Civil · Garantía Directa · Productora EAR
            </div>
          </div>
        </HorizonXGlow>

        {editorialConfig.showCompatibleProvinceServices && (
          <div className="mt-10 rounded-2xl border border-white/10 bg-[#0A0A0E] p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ecb613]">
                  Servicios compatibles en Bizkaia
                </p>
                <h3 className="mt-1 font-serif text-xl text-[#FFFBF2]">
                  Completa tu evento en Derio con música y producción verificada
                </h3>
              </div>
              <a
                href="/presupuesto?provincia=Bizkaia"
                className="inline-flex items-center justify-center rounded-[2px] border border-[#ecb613]/50 bg-[#ecb613]/10 px-4 py-2 text-xs font-semibold text-[#FFEEC8] transition hover:bg-[#ecb613]/20"
              >
                Combinar servicios en Bizkaia
              </a>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
