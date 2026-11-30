import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ShieldCheck,
  MapPin,
  Award,
  Phone,
  CreditCard,
  ArrowRight,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Building2,
} from 'lucide-react';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { resolveEntityAsin } from '@/lib/entities/asin';
import {
  OTZARRETA_ENTITY,
  OTZARRETA_SEATING_PRESET,
  OTZARRETA_WEDDING_MENUS,
  OTZARRETA_WEDDING_MENUS_CLAIM,
  OTZARRETA_PHOTOS,
  formatOtzarretaMenuPrice,
} from '@/lib/constants/otzarreta-entity';
import {
  SOVEREIGN_DEMAND_CHANNEL,
  buildDemandWhatsappUrl,
  sanitizeSchemaContact,
  supplierContactWithheldNotice,
  supplierLineMask
} from '@/lib/providers/sovereign-lead-gate';
import { EzkertzaVenueLanding as EzkertzaVenueListing } from '@/components/otzarreta/EzkertzaVenueLanding';
import BentoMenuSection from '@/components/otzarreta/BentoMenuSection';
import { SovereignWhatsAppButton } from '@/components/shared/SovereignWhatsAppButton';
import {
  HorizonXGlow
} from '@/components/harvested';
import {
  resolveProviderCalendarHref,
  resolveProviderContractHref,
} from '@/lib/providers/provider-cta-engine';
import {
  OTZARRETA_HUB,
  OTZARRETA_MUNICIPALITIES
} from '@/lib/seo/otzarreta-dominance-engine';

/**
 * Sujeto canÃ³nico de los CTAs de esta alianza. Vive en el Data Lake de
 * proveedores como `restaurante-otzarreta` (particiÃ³n `catering.json`), por lo
 * que su calendario soberano es `/calendario/catering/restaurante-otzarreta`.
 */
const OTZARRETA_CTA_SOURCE = {
  slug: 'restaurante-otzarreta',
  category: 'catering',
} as const;

const OTZARRETA_MENU_RANGE_LABEL = `${OTZARRETA_WEDDING_MENUS[0]?.priceEur ?? 0} € a ${OTZARRETA_WEDDING_MENUS[OTZARRETA_WEDDING_MENUS.length - 1]?.priceEur ?? 0} €`;
const OTZARRETA_ASIN = resolveEntityAsin('finca', 'otzarreta');

export const metadata: Metadata = {
  title: 'Restaurante Ezkertza Berria · Bodas, Asador y Banquetes | EAR OS',
  description:
    `Banquetes nupciales exclusivos para hasta ${OTZARRETA_SEATING_PRESET.totalPax} comensales en caserío tradicional con jardines, carpa para ceremonias civiles y parrilla al carbón de encina y sarmiento de Eduardo Martínez. Parking privado cerrado de más de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas. ${OTZARRETA_WEDDING_MENUS_CLAIM}.`,
  alternates: {
    canonical: 'https://productoraear.com/otzarreta'
  },
  other: {
    'ear:asin': OTZARRETA_ASIN,
    'ear:entity-name': 'Restaurante Ezkertza Berria',
    'ear:category': 'Fincas',
  },
  openGraph: {
    title: 'Restaurante Ezkertza Berria | Bodas, Asador & Banquetes de Gala en Derio',
    description:
      `Caserío vasco con capacidad para ${OTZARRETA_SEATING_PRESET.totalPax} comensales, parking privado de más de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas, jardines y alta parrilla al carbón. ${OTZARRETA_WEDDING_MENUS_CLAIM}.`,
    url: 'https://productoraear.com/otzarreta',
    siteName: 'Productora EAR',
    locale: 'es_ES',
    type: 'website',
    images: [
      {
        url: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/Fachada-Principal-1.jpg',
        width: 1200,
        height: 630,
        alt: 'Restaurante Ezkertza Berria · Fachada Principal del Caserío en Derio'
      }
    ]
  }
};

export default async function OtzarretaFlagshipPage({
  searchParams,
}: {
  searchParams: Promise<{ malla?: string | string[] }>;
}): Promise<React.JSX.Element> {
  const sp = await searchParams;
  const mallaDemo = sp.malla === '1';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['Restaurant', 'EventVenue'],
        '@id': 'https://productoraear.com/otzarreta#venue',
        name: 'Restaurante Ezkertza Berria',
        alternateName: 'Caserío Jatetxea Ezkertza Berria',
        description:
          `Caserío tradicional vasco para banquetes de boda y eventos corporativos para hasta ${OTZARRETA_SEATING_PRESET.totalPax} comensales con parrilla al carbón de Eduardo Martínez.`,
        url: 'https://productoraear.com/otzarreta',
        servesCuisine: ['Basque', 'Parrilla', 'Traditional Spanish', 'Seafood', 'Asador'],
        priceRange: '€€€',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Santo Domingo Hiribidea, 13',
          addressLocality: 'Derio',
          addressRegion: 'Bizkaia',
          postalCode: '48160',
          addressCountry: 'ES'
        },
        geo: {
          '@type': 'GeoCoordinates',
          latitude: 43.2928,
          longitude: -2.8833
        },
        maximumAttendeeCapacity: OTZARRETA_SEATING_PRESET.totalPax,
        smokingAllowed: false,
        amenityFeature: [
          { '@type': 'LocationFeatureSpecification', name: 'Jardines para Ceremonia Civil con Carpa', value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Parrilla al Carbón de Encina', value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Salones Climatizados e Insonorizados', value: true },
          { '@type': 'LocationFeatureSpecification', name: `Parking Privado Gratuito más de ${OTZARRETA_SEATING_PRESET.parkingSpaces} Plazas`, value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Parque Infantil con Columpios Homologados', value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Accesibilidad Total PMR con Ascensor', value: true },
          { '@type': 'LocationFeatureSpecification', name: 'Sonorización Bose F1 Homologada (Ley 37/2003)', value: true }
        ]
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Bizkaia',
            item: 'https://productoraear.com/otzarreta',
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Restaurante Ezkertza Berria',
            item: 'https://productoraear.com/otzarreta',
          },
        ]
      }
    ]
  };

  const whatsappConciergeUrl = buildDemandWhatsappUrl({
    entityName: 'Restaurante Ezkertza Berria',
    intent: 'disponibilidad',
    detail: 'boda o banquete',
    asin: OTZARRETA_ASIN,
  });

  // ── CTAs POR ENTIDAD (W48) ────────────────────────────────────────────────
  // El «Bloquear Fecha» de esta alianza deja de aterrizar en la agenda de
  // Edwin Agudelo: se resuelve contra el calendario real del proveedor
  // (`restaurante-otzarreta`, gremio catering del Data Lake) y el depósito
  // deducible se formaliza en el expediente contractual con importes del SSOT.
  const calendarBlockHref = resolveProviderCalendarHref(OTZARRETA_CTA_SOURCE, { intent: 'bloquear' });
  const calendarVisitHref = resolveProviderCalendarHref(OTZARRETA_CTA_SOURCE, { intent: 'ver' });
  const contractHref = resolveProviderContractHref(OTZARRETA_CTA_SOURCE);
  // ZERO-OVERFLOW (360–412 px): el lienzo nace cerrado en horizontal y con
  // holgura inferior para el SovereignMobileHUD, que mide ≈77 px + safe-area y
  // se ancla al borde inferior. `pb-32` (8rem) garantiza que jamás tape precios,
  // botones de fianza ni la línea de términos del pie.
  return (
    <main
      data-ear-asin={OTZARRETA_ASIN}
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
          ).replace(/</g, '\\u003c')
        }}
      />

      {/* â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â” */}
      {/* 1. HERO EDITORIAL · FOTOGRAFÍA A SANGRE + TITULAR DISPLAY      */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <section className="relative mx-auto mt-2 w-full max-w-[1520px] px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-panel border border-white/[0.08] bg-[#0A0A0E] shadow-elevation-3">

          {/* Fotografía a sangre. `fetchPriority` alto porque es el LCP. */}
          <img
            src={OTZARRETA_PHOTOS.hero}
            alt="Fachada y jardines del caserío Restaurante Ezkertza Berria en Derio (Bizkaia)"
            className="h-[clamp(380px,58svh,600px)] w-full object-cover"
            fetchPriority="high"
            decoding="async"
          />
          {/* Velo inferior hacia el negro Aura Onyx: legibilidad sin lavar la foto. */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#030305] via-[#030305]/70 to-[#030305]/10"
          />
          {/* Grano mineral: superficie con textura, jamás un orbe borroso. */}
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
                <span>ACTO I · LA LLEGADA AL CASERÍO EN DERIO (BIZKAIA)</span>
              </div>
              <h1 className="font-syne text-[clamp(1.6rem,8.2vw,4.25rem)] font-black leading-[1.06] tracking-display-tight text-[#F4F1EA] [overflow-wrap:break-word] [min-width:0]">
                Restaurante Ezkertza Berria
                <span className="mt-1 block text-[clamp(0.9375rem,4vw,1.375rem)] font-medium leading-snug tracking-normal text-[#C9C4B8]">
                  Caserío y Asador Tradicional Vasco · Santo Domingo Hiribidea, 13 (Derio, Bizkaia)
                </span>
              </h1>

              <p className="max-w-[60ch] text-sm leading-relaxed text-[#D6D2C7] sm:text-base">
                Parrilla de carbón de encina y sarmiento, {OTZARRETA_SEATING_PRESET.interiorSalon.label.toLowerCase()} para{' '}
                {OTZARRETA_SEATING_PRESET.interiorSalon.standardRange} y hasta {OTZARRETA_SEATING_PRESET.totalPax}{' '}
                comensales en {OTZARRETA_SEATING_PRESET.exteriorGarden.label.toLowerCase()}, bajo la dirección de Eduardo Martínez.
              </p>

              {/* Tres insignias de gala: filo de 1 px semitransparente sobre
                  cristal, sentence case, sin iconos ni versalitas (Floor 9). */}
              <ul className="flex flex-wrap gap-2">
                {[
                  'Parrilla de carbón y sarmiento',
                  'Jardín y salón acristalado',
                  `Párking privado más de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas`,
                ].map((pill) => (
                  <li key={pill} className="hallmark-badge max-w-full text-left">
                    {pill}
                  </li>
                ))}
              </ul>

              {/* Botones transaccionales: full-width táctil en móvil (48 px),
                  fila compacta a partir de sm. */}
              <div className="flex w-full flex-col items-stretch gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <a
                  href={calendarBlockHref}
                  className="hallmark-btn-primary min-h-[48px] w-full px-4 text-center text-[0.8125rem] leading-tight sm:w-auto sm:px-6 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecb613] active:scale-[0.985] motion-reduce:active:scale-100"
                >
                  Asegurar fecha, fianza deducible {DEPOSITO_STRIPE_EUR} €
                </a>
                <a
                  href={calendarVisitHref}
                  className="hallmark-btn-secondary min-h-[48px] w-full px-4 text-center text-[0.8125rem] leading-tight sm:w-auto sm:px-6 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 active:bg-white/[0.1] motion-reduce:transition-none"
                >
                  Reservar visita técnica
                </a>
              </div>
            </div>
          </div>

        </div>

        {/* Datos de la casa: una sola línea de hechos verificables. */}
        <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 border-y border-white/[0.08] py-5 min-[400px]:grid-cols-2 sm:grid-cols-4">
          {[
            { term: 'Aforo', detail: `${OTZARRETA_SEATING_PRESET.totalPax} comensales máx.` },
            { term: 'Párking', detail: `más de ${OTZARRETA_SEATING_PRESET.parkingSpaces} plazas cerradas` },
            { term: 'Menús', detail: OTZARRETA_WEDDING_MENUS_CLAIM },
            { term: 'Conserjería', detail: CENTRALITA_EAR_OS },
          ].map((fact) => (
            <div key={fact.term} className="min-w-0">
              <dt className="text-xs text-[#8E8A80]">{fact.term}</dt>
              <dd className="mt-1 text-sm font-semibold text-[#F4F1EA] [overflow-wrap:anywhere]">{fact.detail}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-3 max-w-[75ch] text-xs leading-relaxed text-[#8E8A80]">
          Línea directa de la casa {supplierLineMask(OTZARRETA_ENTITY.primaryPhone)} (verificada): se
          facilita al confirmar la visita técnica.
        </p>
      </section>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* 2. CARTA DE MENÚS · REJILLA BENTO S-CLASS */}
      <BentoMenuSection blockHref={calendarBlockHref} contractHref={contractHref} />

      {/* 9. GARANTÃA MUTUA: EL DEPÃ“SITO STRIPE DE 100 â‚¬         */}
      {/* â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â” */}
      <section className="mx-auto my-20 w-full max-w-5xl px-4 sm:px-6 lg:px-8">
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
            <a
              href={calendarBlockHref}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-5 py-4 text-center text-sm font-extrabold text-black shadow-lg shadow-[#ecb613]/20 transition-all hover:bg-[#ffe066] sm:w-auto sm:px-8"
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              Bloquear Fecha en Exclusiva ({DEPOSITO_STRIPE_EUR} €)
            </a>

            <SovereignWhatsAppButton
              url={whatsappConciergeUrl}
              providerName="Restaurante Ezkertza Berria"
              category="Finca y Banquetes"
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 py-4 text-center text-sm font-bold text-black shadow-lg transition-all hover:brightness-110 sm:w-auto sm:px-6"
            >
              <Phone className="w-4 h-4 shrink-0" />
              Hablar con Conserjería VIP
            </SovereignWhatsAppButton>
          </div>

            <div className="pt-4 text-xs text-gray-500 font-mono">
              Contrato respaldado por el Art. 1255 del Código Civil · Split Soberano 80/10/10 · Productora EAR
            </div>
          </div>
        </HorizonXGlow>
      </section>

      {/* â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â” */}
      {/* 10. DATOS DE CONTACTO & FICHA TÃ‰CNICA                  */}
      {/* â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â” */}
      <footer className="mx-auto w-full max-w-7xl border-t border-white/10 px-4 pt-10 text-xs text-gray-400 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="min-w-0">
            <div className="font-bold text-white text-sm mb-1">Restaurante Ezkertza Berria</div>
            <p>{OTZARRETA_ENTITY.affiliatedVenues[0].address}</p>
            <p className="mt-2 leading-relaxed text-gray-500">
              {supplierContactWithheldNotice('Restaurante Ezkertza Berria')}
            </p>
          </div>

          <div className="min-w-0">
            <div className="font-bold text-white text-sm mb-1">Centralita Soberana Productora EAR</div>
            <p>Atención y Conserjería de Bodas: {CENTRALITA_EAR_OS}</p>
            <p className="mt-1">Párking privado cerrado más de {OTZARRETA_SEATING_PRESET.parkingSpaces} plazas</p>
            <p className="mt-1">Dirección Gastronómica: Eduardo Martínez</p>
            <p>Parrilla al carbón de encina y cocina de cazuela</p>
          </div>

          <div className="min-w-0 text-left md:text-right">
            <div className="font-bold text-white text-sm mb-1">Restaurante Ezkertza Berria · Derio</div>
            <p>Bizkaia / Txorierri · Asador & Finca de Banquetes</p>
            <p className="mt-1">{OTZARRETA_WEDDING_MENUS_CLAIM}</p>
            <p>© {new Date().getFullYear()} Restaurante Ezkertza Berria & Productora EAR</p>
          </div>
        </div>
      </footer>
    
      {/* ── DOCK FLOTANTE PERMANENTE DE WHATSAPP (CONSERJERÍA ACTIVA) ─── */}
      <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3">
        <a
          href={whatsappConciergeUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Contactar por WhatsApp con la Conserjería de Ezkertza Berria"
          className="group relative flex items-center gap-3 rounded-full border border-emerald-400/40 bg-[#0A0A0E]/95 px-4 py-3 shadow-[0_10px_35px_rgba(0,0,0,0.8),0_0_20px_rgba(37,211,102,0.3)] backdrop-blur-md transition-all hover:scale-105 hover:border-emerald-400 active:scale-95"
        >
          <span className="relative flex h-3.5 w-3.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-emerald-500" />
          </span>
          <div className="flex flex-col text-left">
            <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
              Atención Inmediata
            </span>
            <span className="text-xs font-semibold text-white group-hover:text-emerald-300">
              WhatsApp · Eduardo Martínez
            </span>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#25D366] text-black">
            <Phone className="h-4 w-4 fill-black" />
          </div>
        </a>
      </div>
    </main>
  );
}
