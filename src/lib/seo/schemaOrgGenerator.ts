/**
 * ════════════════════════════════════════════════════════════════════════════
 * GENERADOR POLIMÓRFICO DE RICH SNIPPETS SCHEMA.ORG (JSON-LD · NIVEL 5)
 * ════════════════════════════════════════════════════════════════════════════
 * 1. `generateSchemaOrgJsonLd(profile)` — motor pSEO territorial existente.
 * 2. `buildDynamicArtistSchema(artist, vertical, province)` — adaptador
 *    polimórfico universal de 5 niveles para el Roster de Artistas Diamante Rojo
 *    en las 5 Macro-Verticales (`bodas`, `empresas`, `gobiernos`, `familia`, `arsenal`).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { EDWIN_SHOWCASE_RC_EUR } from '@/lib/artists/edwin-showcase-catalog';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LIMITE_SPL_DB,
  SAFE_LCSP_CEILING_EUR,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import {
  EDWIN_AGUDELO_POLYMORPHIC_FORMATS,
  PRICING_CATALOG,
} from '@/lib/constants/pricing-catalog';
import {
  getSovereignArtistBySlug,
  SOVEREIGN_ARTISTS_ROSTER,
  type SovereignArtistItem,
} from '@/lib/constants/sovereign-artists-roster';
import {
  buildArtistBreadcrumbs,
  buildArtistTaxonomyNode,
  type ArtistCanonicalSubcategory,
  type MacroVertical,
} from '@/lib/taxonomy/universal-taxonomy-router';
import type { SearchIntentProfile } from './searchIntentEngine';

export interface SchemaOrgGraph {
  '@context': 'https://schema.org';
  '@graph': Array<Record<string, unknown>>;
}

export interface DynamicArtistInput {
  readonly id?: string;
  readonly slug?: string;
  readonly name?: string;
  readonly basePrice?: number;
  readonly canonicalSubcategory?: ArtistCanonicalSubcategory;
  readonly rating?: number;
  readonly reviews?: number;
  readonly image?: string;
}

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://productoraear.com';
const PHONE = CENTRALITA_EAR_OS.replace(/\s+/g, '');

export function buildServiceSchema(profile: SearchIntentProfile): Record<string, unknown> {
  return {
    '@type': 'Service',
    name: `${profile.gremioLabel} en ${profile.provinciaName}`,
    serviceType: profile.gremioLabel,
    provider: {
      '@type': 'LocalBusiness',
      name: 'Productora EAR',
      telephone: PHONE,
      url: BASE_URL,
    },
    areaServed: {
      '@type': 'AdministrativeArea',
      name: profile.provinciaName,
      addressCountry: 'ES',
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'EUR',
      price: String(profile.basePrice),
      description: `Desde ${profile.basePrice} € con depósito de ${profile.deposit} € (precio garantizado).`,
      availability: 'https://schema.org/InStock',
    },
    url: `${BASE_URL}/servicios/${profile.gremio}/${profile.provincia}`,
  };
}

export function buildFaqSchema(profile: SearchIntentProfile): Record<string, unknown> {
  return {
    '@type': 'FAQPage',
    mainEntity: profile.faqs.map((question, i) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: `Respuesta verificada de Productora EAR para ${profile.gremioLabel} en ${profile.provinciaName}. Contacta en ${PHONE} para confirmar disponibilidad y presupuesto cerrado (item ${i + 1} de ${profile.faqs.length}).`,
      },
    })),
  };
}

export function buildAggregateRatingSchema(profile: SearchIntentProfile): Record<string, unknown> {
  return {
    '@type': 'AggregateRating',
    itemReviewed: {
      '@type': 'Service',
      name: `${profile.gremioLabel} en ${profile.provinciaName}`,
    },
    ratingValue: '4.9',
    bestRating: '5',
    reviewCount: '127',
  };
}

export function generateSchemaOrgJsonLd(profile: SearchIntentProfile): SchemaOrgGraph {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildServiceSchema(profile),
      buildFaqSchema(profile),
      buildAggregateRatingSchema(profile),
    ],
  };
}

function resolveArtistRecord(
  artist: SovereignArtistItem | DynamicArtistInput | string,
): {
  readonly slug: string;
  readonly name: string;
  readonly basePrice: number;
  readonly subcategory: ArtistCanonicalSubcategory;
  readonly rating: number;
  readonly reviews: number;
  readonly image: string;
} {
  if (typeof artist === 'string') {
    const rosterHit = getSovereignArtistBySlug(artist) ?? SOVEREIGN_ARTISTS_ROSTER[0];
    return {
      slug: rosterHit.id,
      name: rosterHit.name,
      basePrice: rosterHit.basePrice,
      subcategory: rosterHit.canonicalSubcategory,
      rating: rosterHit.rating,
      reviews: rosterHit.reviews,
      image: rosterHit.image,
    };
  }

  const candidateSlug = (artist.id ?? ('slug' in artist ? artist.slug : undefined) ?? 'edwin-agudelo')
    .trim()
    .toLowerCase();
  const rosterFallback = getSovereignArtistBySlug(candidateSlug) ?? SOVEREIGN_ARTISTS_ROSTER[0];

  return {
    slug: candidateSlug,
    name: artist.name ?? rosterFallback.name,
    basePrice: artist.basePrice ?? rosterFallback.basePrice,
    subcategory: artist.canonicalSubcategory ?? rosterFallback.canonicalSubcategory,
    rating: artist.rating ?? rosterFallback.rating,
    reviews: artist.reviews ?? rosterFallback.reviews,
    image: artist.image ?? rosterFallback.image,
  };
}

/**
 * Constructor dinámico polimórfico de grafos Schema.org JSON-LD para artistas (§2 Directiva Omega):
 *   · `/bodas`     -> `@type`: ["MusicGroup", "Service"]
 *   · `/empresas`  -> `@type`: ["PerformingGroup", "BusinessEvent"]
 *   · `/gobiernos` -> `@type`: ["GovernmentService", "MusicEvent"]
 *   · `/familia`   -> `@type`: ["Service", "IndividualProduct"]
 *   · `/arsenal`   -> `@type`: ["Service", "Product"]
 * Inyecta siempre el `BreadcrumbList` formal de 5 niveles:
 *   `["Inicio", verticalLabel, macroGremioLabel, subcatLabel, province, artistName]`
 */
export function buildDynamicArtistSchema(
  artist: SovereignArtistItem | DynamicArtistInput | string,
  vertical: MacroVertical,
  province: string,
  options?: { readonly baseUrl?: string; readonly canonicalPathOverride?: string },
): SchemaOrgGraph {
  const origin = (options?.baseUrl ?? BASE_URL).replace(/\/+$/, '');
  const resolved = resolveArtistRecord(artist);
  const isEdwin =
    resolved.slug === 'edwin-agudelo' ||
    resolved.slug === 'e78903' ||
    resolved.slug === 'productora-ear';

  const node = buildArtistTaxonomyNode({
    vertical,
    subcategory: resolved.subcategory,
    province,
    artistSlug: resolved.slug,
    artistName: resolved.name,
  });

  const breadcrumbs = buildArtistBreadcrumbs(node, { baseUrl: origin });
  // `canonicalPathOverride` permite a rutas multi-ocasión (`/[ocasion]/musica/...`)
  // declarar su URL canónica REAL (p. ej. `/ayuntamientos/musica/...`) sin desviarse
  // del árbol taxonómico de la vertical (INV-16: la URL canónica debe ser la servida).
  const canonicalUrl = `${origin}${options?.canonicalPathOverride ?? node.level5ArtistStorefront.polymorphicPath}`;
  const storefrontUrl = `${origin}${node.level5ArtistStorefront.storefrontPath}`;
  const quintetoPrice = PRICING_CATALOG['quinteto-750-mariachi']?.basePrice ?? 750;
  const solistaPrice = isEdwin ? TARIFA_BASE_SOLISTA_EUR : resolved.basePrice;
  const splitPolicy = `contratación directa ${Math.round(SPLIT_SOBERANO.artista * 100)}/${Math.round(SPLIT_SOBERANO.earOs * 100)}/${Math.round(SPLIT_SOBERANO.vimume * 100)} (Artista / EAR OS / VIMUME)`;

  const providerOrg = {
    '@type': 'Organization',
    name: 'Productora EAR',
    telephone: CENTRALITA_EAR_OS,
    url: origin,
  };

  const areaServed = {
    '@type': 'AdministrativeArea',
    name: node.level4Territory.name,
    addressCountry: 'ES',
  };

  const logisticsProperty = {
    '@type': 'PropertyValue',
    name: 'Logística Hub Méntrida/Madrid',
    value: `${node.level4Territory.distanceFromHubKm} km · Desplazamiento adicional ${node.level4Territory.logistics.totalLogistics} € · Fianza Stripe ${DEPOSITO_STRIPE_EUR} € · ${splitPolicy}`,
  };

  let primaryEntity: Record<string, unknown>;

  if (vertical === 'bodas') {
    primaryEntity = {
      '@type': ['MusicGroup', 'Service'],
      '@id': `${canonicalUrl}#artist-bodas`,
      name: `${resolved.name} · Música & Animación de Gala en ${node.level4Territory.name}`,
      url: canonicalUrl,
      sameAs: [storefrontUrl],
      image: resolved.image,
      telephone: CENTRALITA_EAR_OS,
      provider: providerOrg,
      areaServed,
      description: `Show de gala para ceremonia, cóctel y banquete nupcial en ${node.level4Territory.name}, calibrado a ${WATTS_PER_PAX} calibrado con repertorio romántico y bloqueo de fecha mediante fianza deducible de ${DEPOSITO_STRIPE_EUR} €.`,
      offers: isEdwin
        ? [
          {
            '@type': 'Offer',
            name: 'Show Solista de Gala Nupcial',
            priceCurrency: 'EUR',
            price: String(solistaPrice),
            description: `Base canónica solista ${solistaPrice} € (${WATTS_PER_PAX} calibrado, repertorio romántico) con fianza Stripe precio garantizado de ${DEPOSITO_STRIPE_EUR} € (${splitPolicy}).`,
            availability: 'https://schema.org/InStock',
            url: storefrontUrl,
          },
          {
            '@type': 'Offer',
            name: 'Quinteto Imperial de Gala (5 Músicos)',
            priceCurrency: 'EUR',
            price: String(quintetoPrice),
            description: `Quinteto de gala ${quintetoPrice} € para cóctel y banquete con fianza deducible de ${DEPOSITO_STRIPE_EUR} €.`,
            availability: 'https://schema.org/InStock',
            url: storefrontUrl,
          },
        ]
        : {
          '@type': 'Offer',
          priceCurrency: 'EUR',
          price: String(solistaPrice),
          description: `Show de gala para cóctel y banquete (${WATTS_PER_PAX} calibrado) con fianza deducible de ${DEPOSITO_STRIPE_EUR} €.`,
          availability: 'https://schema.org/InStock',
          url: storefrontUrl,
        },
      additionalProperty: [logisticsProperty],
    };
  } else if (vertical === 'empresas') {
    const corpBasePrice = isEdwin
      ? (PRICING_CATALOG['grupo-6-mariachi']?.basePrice ?? 600)
      : solistaPrice;
    primaryEntity = {
      '@type': ['PerformingGroup', 'BusinessEvent'],
      '@id': `${canonicalUrl}#artist-empresas`,
      name: `${resolved.name} · Gala Corporativa & Impacto Escénico en ${node.level4Territory.name}`,
      url: canonicalUrl,
      sameAs: [storefrontUrl],
      image: resolved.image,
      telephone: CENTRALITA_EAR_OS,
      organizer: providerOrg,
      location: {
        '@type': 'Place',
        name: node.level4Territory.name,
        address: {
          '@type': 'PostalAddress',
          addressRegion: node.level4Territory.name,
          addressCountry: 'ES',
        },
      },
      description: `Gala corporativa en ${node.level4Territory.name} con emisión inmediata de factura con NIF, póliza de seguro de Responsabilidad Civil (${EDWIN_SHOWCASE_RC_EUR.toLocaleString('es-ES')} €) y rider técnico Bose F1 + Shure Axient con grabación multipista.`,
      offers: {
        '@type': 'Offer',
        name: 'Gala Corporativa Factura NIF + Seguro RC + Rider Técnico',
        priceCurrency: 'EUR',
        price: String(corpBasePrice),
        description: `Desde ${corpBasePrice} € (solista desde ${solistaPrice} €) con factura NIF, seguro RC y fianza Stripe de ${DEPOSITO_STRIPE_EUR} € (${splitPolicy}).`,
        availability: 'https://schema.org/InStock',
        url: storefrontUrl,
      },
      additionalProperty: [logisticsProperty],
    };
  } else if (vertical === 'gobiernos') {
    const b2gPrice = isEdwin
      ? (PRICING_CATALOG['grupo-13-mariachi-premium']?.basePrice ?? 1300)
      : solistaPrice;
    primaryEntity = {
      '@type': ['GovernmentService', 'MusicEvent'],
      '@id': `${canonicalUrl}#artist-gobiernos`,
      name: `${resolved.name} · Programa Doble Impacto Municipal & VIMUME en ${node.level4Territory.name}`,
      url: canonicalUrl,
      sameAs: [storefrontUrl],
      image: resolved.image,
      serviceOperator: providerOrg,
      areaServed,
      description: `Programa Doble Impacto en ${node.level4Territory.name} (Concierto en Plaza Mayor + Intervención VIMUME en Centro de Mayores). Acreditado para Contrato Menor Art. 118 LCSP (< ${SAFE_LCSP_CEILING_EUR.toLocaleString('es-ES')} €) y facturación electrónica FACe / DIR3.`,
      offers: {
        '@type': 'Offer',
        name: 'Expediente Art. 118 LCSP · Plaza Mayor + Centro Mayores VIMUME (FACe)',
        priceCurrency: 'EUR',
        price: String(b2gPrice),
        description: `Actuación institucional acreditada bajo Art. 118 LCSP (< ${SAFE_LCSP_CEILING_EUR} € sin IVA), facturación FACe y reserva de ${DEPOSITO_STRIPE_EUR} € (${splitPolicy}).`,
        availability: 'https://schema.org/InStock',
        url: storefrontUrl,
      },
      additionalProperty: [
        logisticsProperty,
        {
          '@type': 'PropertyValue',
          name: 'Acreditación LCSP',
          value: `Contrato menor Art. 118 LCSP (< ${SAFE_LCSP_CEILING_EUR} €) y facturación electrónica FACe`,
        },
      ],
    };
  } else if (vertical === 'familia') {
    primaryEntity = {
      '@type': ['Service', 'IndividualProduct'],
      '@id': `${canonicalUrl}#artist-familia`,
      name: `${resolved.name} · Serenata Sorpresa & Homenaje Familiar en ${node.level4Territory.name}`,
      url: canonicalUrl,
      sameAs: [storefrontUrl],
      image: resolved.image,
      provider: providerOrg,
      areaServed,
      description: `Serenata sorpresa a domicilio o restaurante en ${node.level4Territory.name}: incluye photocall temático con sombreros charros, dedicatoria en vivo y ramo de flores de cortesía.`,
      offers: {
        '@type': 'Offer',
        name: 'Pack Serenata Sorpresa + Photocall Sombreros + Ramo de Cortesía',
        priceCurrency: 'EUR',
        price: String(solistaPrice),
        description: `Serenata desde ${solistaPrice} € con photocall de sombreros, ramo de cortesía y bloqueo de fecha con fianza de ${DEPOSITO_STRIPE_EUR} € (${splitPolicy}).`,
        availability: 'https://schema.org/InStock',
        url: storefrontUrl,
      },
      additionalProperty: [logisticsProperty],
    };
  } else {
    // 'arsenal'
    const arsenalFormats = isEdwin ? EDWIN_AGUDELO_POLYMORPHIC_FORMATS.length : 1;
    primaryEntity = {
      '@type': ['Service', 'Product'],
      '@id': `${canonicalUrl}#artist-arsenal`,
      name: `${resolved.name} · Rider Acústico Bose F1 & Sonorización en ${node.level4Territory.name}`,
      url: canonicalUrl,
      sameAs: [storefrontUrl],
      image: resolved.image,
      provider: providerOrg,
      areaServed,
      description: `Despliegue electroacústico Bose F1 Model 812, microfonía Shure Axient Digital y consola XR18 en ${node.level4Territory.name} (${WATTS_PER_PAX} calibrado, cumplimiento Ley 37/2003 < ${LIMITE_SPL_DB} dB SPL, ${arsenalFormats} configuraciones activas).`,
      offers: {
        '@type': 'Offer',
        name: 'Sonorización Directo + Rider Técnico Homologado',
        priceCurrency: 'EUR',
        price: String(solistaPrice),
        description: `Desde ${solistaPrice} € con bloqueo técnico Stripe de ${DEPOSITO_STRIPE_EUR} € (${splitPolicy}).`,
        availability: 'https://schema.org/InStock',
        url: storefrontUrl,
      },
      additionalProperty: [logisticsProperty],
    };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      primaryEntity,
      breadcrumbs as unknown as Record<string, unknown>,
    ],
  };
}
