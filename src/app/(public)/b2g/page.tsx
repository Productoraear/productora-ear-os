import React from 'react';
import { Metadata } from 'next';
import B2GInstitutionalPortal from '@/components/b2g/B2GInstitutionalPortal';
import {
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  CENTRALITA_EAR_OS,
} from '@/lib/constants/ear-os-ssot';
import { SceneRule } from '@/components/home/SceneDirectorProvider';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';
import { SpectorReveal } from '@/components/spector/SpectorReveal';
import { SpectorStickySplit } from '@/components/spector/SpectorStickySplit';


import { B2GFaqJsonLd } from '@/components/seo/GeoStructuredData';
export const metadata: Metadata = {
  title: 'Portal B2G Ayuntamientos · Licitación Art. 118 | EAR OS',
  description: 'Portal B2G para Ayuntamientos y Diputaciones: contratos menores Art. 118 LCSP hasta 14.250 €, factura FACe DIR3, sonido homologado y memorias ODS 2030.',
  keywords: [
    'contrato menor ayuntamientos',
    'art 118 lcsp servicios',
    'facturae dir3 face toledo madrid',
    'sonido fiestas patronales 18w',
    'pantallas led p26 exterior ayuntamientos',
    'protocolo de estado audio aes256',
    'proyecto vimume sroi ayuntamientos',
    'licitacion menor cultura festejos'
  ],
  alternates: {
    canonical: 'https://www.productoraear.com/b2g',
  },
  openGraph: {
    title: 'Portal B2G & Contratación Menor Art. 118 LCSP | Productora EAR',
    description: 'Bypass administrativo para administraciones locales. Licitaciones menores blindadas en 14.250€ y facturación directa en FACe.',
    url: 'https://www.productoraear.com/b2g',
    siteName: 'Productora EAR — EAR OS',
    locale: 'es_ES',
    type: 'website',
  },
};

const b2gSchema = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'GovernmentService',
      name: 'Contratación Menor de Servicios Técnicos y Culturales (Art. 118 LCSP)',
      serviceType: 'Producción Técnica Audiovisual & Programas Sociosanitarios Municipales',
      provider: {
        '@type': 'Organization',
        name: 'Productora EAR Audiovisual S.L.',
        telephone: CENTRALITA_EAR_OS,
        email: 'direccion@productoraear.com',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Calle La Fuente 12',
          addressLocality: 'Méntrida',
          addressRegion: 'Toledo',
          postalCode: '45930',
          addressCountry: 'ES'
        }
      },
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Servicios Institucionales 360',
        itemListElement: [
          {
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: 'Fiestas Patronales & Macroconciertos Line Array sonido de gran formato calibrado',
              description: 'Sonorización, robótica de iluminación y boletín eléctrico temporal OCA.'
            },
            price: '6500.00',
            priceCurrency: 'EUR'
          },
          {
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: 'Pantallas LED P2.6 Outdoor (> 5.500 nits)',
              description: 'Murales modulares estancos IP65 con escalador 4K.'
            },
            price: '2800.00',
            priceCurrency: 'EUR'
          },
          {
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: 'Protocolo de Estado & Audio Encriptado Shure Axient AES-256',
              description: 'Microfonía blindada de seguridad y convoy ejecutivo de 14 plazas.'
            },
            price: '4800.00',
            priceCurrency: 'EUR'
          },
          {
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: 'Plan VIMUME Neuroacústica Senior en Residencias Municipales',
              description: 'Intervención de estimulación gamma 40Hz y memoria biográfica (ODS 3, 10, 11).'
            },
            price: '4200.00',
            priceCurrency: 'EUR'
          },
          {
            '@type': 'Offer',
            itemOffered: {
              '@type': 'Service',
              name: 'Tarifa Solista EAR OS — Producción Técnica Base',
              description: 'Servicio técnico profesional de producción audiovisual con tarifa oficial garantizada.'
            },
            price: TARIFA_BASE_SOLISTA_EUR.toFixed(2),
            priceCurrency: 'EUR'
          }
        ]
      }
    }
  ]
};

export default function B2GPage() {
  return (
    <div className="spector-root pt-24 min-h-screen w-full max-w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <SpectorNavbar activePath="/b2g" />
      <main
        data-theme="tide"
        className="w-full max-w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]"
      >
        <B2GFaqJsonLd />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(b2gSchema) }}
        />
        <B2GInstitutionalPortal />

        <section id="tarifas-face" className="mx-auto w-full max-w-[1440px] px-5 py-16 md:px-10 space-y-6">
          <SceneRule
            scene={{
              id: 'b2g-02',
              slug: 'b2g-02-tarifas-face',
              label: 'TARIFAS · DIR3 / FACE',
              ctaLabel: 'Solicitar expediente',
              ctaHref: '/presupuesto',
            }}
          />
          <SpectorStickySplit
            main={
              <SpectorReveal>
                <div className="border border-white/15 bg-[#050609] p-8 sm:p-10 space-y-6">
                  <div>
                    <p className="spector-mono text-xs uppercase tracking-[0.14em] text-[#F94137]">
                      Tarifa Oficial Garantizada
                    </p>
                    <h2 className="mt-3 text-[32px] sm:text-[48px] font-normal uppercase leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
                      Contratación directa desde {TARIFA_BASE_SOLISTA_EUR} €
                    </h2>
                    <p className="mt-4 max-w-2xl text-sm sm:text-base text-[#ADADAD]">
                      Reserva blindada con depósito de {DEPOSITO_STRIPE_EUR} € vía Stripe.
                      Facturación electrónica FACe con códigos DIR3 y memorias ODS 2030 incluidas.
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="spector-table">
                      <thead>
                        <tr>
                          <th>Partida institucional</th>
                          <th>Importe base</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>Contratación artística directa</td>
                          <td>{TARIFA_BASE_SOLISTA_EUR},00 €</td>
                        </tr>
                        <tr>
                          <td>Pantallas LED exterior</td>
                          <td>2.800,00 €</td>
                        </tr>
                        <tr>
                          <td>Producción fiestas patronales</td>
                          <td>6.500,00 €</td>
                        </tr>
                        <tr>
                          <td>Techo preventivo contrato menor</td>
                          <td>14.250,00 €</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="pt-2 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                    <a
                      href="/reservar/solista"
                      className="spector-mono inline-flex items-center justify-center bg-[#F94137] px-6 py-3 text-xs uppercase tracking-[0.1em] text-white transition-colors hover:bg-[#e1372d]"
                    >
                      Reservar Tarifa Directa — {TARIFA_BASE_SOLISTA_EUR} €
                    </a>
                    <a
                      href="/alquiler"
                      className="spector-mono inline-flex items-center justify-center border border-white/20 px-6 py-3 text-xs uppercase tracking-[0.1em] text-[#F2F2F2] transition-colors hover:border-[#F94137]"
                    >
                      Ver Packs de Inventario
                    </a>
                    <a
                      href={`https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="spector-mono inline-flex items-center justify-center border border-white/20 px-6 py-3 text-xs uppercase tracking-[0.1em] text-[#F2F2F2] transition-colors hover:border-[#F94137]"
                    >
                      WhatsApp Directo {CENTRALITA_EAR_OS}
                    </a>
                  </div>
                </div>
              </SpectorReveal>
            }
            aside={
              <nav aria-label="Índice institucional" className="spector-sticky-panel p-5 space-y-3">
                <p className="spector-mono text-xs uppercase tracking-[0.12em] text-[#F94137]">
                  Índice del Expediente
                </p>
                <ul className="space-y-2 spector-mono text-xs text-[#ADADAD]">
                  <li>
                    <a href="#tarifas-face" className="hover:text-[#F2F2F2] transition-colors">
                      01 / Tarifas DIR3 y FACe
                    </a>
                  </li>
                  <li>
                    <a href="/presupuesto" className="hover:text-[#F2F2F2] transition-colors">
                      02 / Solicitar expediente
                    </a>
                  </li>
                  <li>
                    <a href="/ayuntamientos" className="hover:text-[#F2F2F2] transition-colors">
                      03 / Ventanilla municipal
                    </a>
                  </li>
                  <li>
                    <a href="/vimume" className="hover:text-[#F2F2F2] transition-colors">
                      04 / Impacto social VIMUME
                    </a>
                  </li>
                </ul>
              </nav>
            }
          />
        </section>
      </main>
      <SpectorFooter sourceRoute="/b2g" />
    </div>
  );
}
