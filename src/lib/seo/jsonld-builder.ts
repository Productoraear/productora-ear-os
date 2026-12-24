import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS · RFC-004 BLOQUE 1 — SERIALIZADOR SEGURO DE JSON-LD
 * ════════════════════════════════════════════════════════════════════════════
 * - Escapa `<` a `\u003c` para impedir breakout de `<script>`.
 * - Elimina recursivamente propiedades `undefined` / `null`.
 * - No fabrica ratings, reseñas ni precios ausentes.
 * ════════════════════════════════════════════════════════════════════════════
 */

export type JsonLdPrimitive = string | number | boolean | null | undefined;
export type JsonLdValue = JsonLdPrimitive | JsonLdObject | JsonLdValue[];
export interface JsonLdObject {
  [key: string]: JsonLdValue;
}

function pruneNullish(value: JsonLdValue): JsonLdValue | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (Array.isArray(value)) {
    const cleaned: JsonLdValue[] = [];
    for (const item of value) {
      const pruned = pruneNullish(item);
      if (pruned !== undefined) {
        cleaned.push(pruned);
      }
    }
    return cleaned;
  }
  if (typeof value === 'object') {
    const out: JsonLdObject = {};
    for (const [k, v] of Object.entries(value)) {
      const pruned = pruneNullish(v);
      if (pruned !== undefined) {
        out[k] = pruned;
      }
    }
    return out;
  }
  return value;
}

export function serializeJsonLd(data: JsonLdObject): string {
  const cleaned = pruneNullish(data);
  const payload = cleaned !== undefined ? cleaned : {};
  return JSON.stringify(payload).replace(/</g, '\\u003c');
}

export interface BreadcrumbEntry {
  name: string;
  url: string;
}

export function buildBreadcrumbJsonLd(items: readonly BreadcrumbEntry[]): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export interface ServiceBreadcrumbGraphInput {
  readonly breadcrumbs: readonly BreadcrumbEntry[];
  readonly serviceName: string;
  readonly serviceDescription: string;
  readonly canonicalUrl: string;
  readonly areaServed: string;
  readonly minPriceEur?: number;
  readonly priceCurrency?: 'EUR';
}

/**
 * Construye un `@graph` limpio con exactamente 2 nodos únicos (`BreadcrumbList` + `Service`)
 * leyendo precios y centralita desde el SSOT en solo lectura. Cero reseñas inventadas.
 */
export function buildServiceBreadcrumbGraph(input: ServiceBreadcrumbGraphInput): JsonLdObject {
  const priceEur =
    typeof input.minPriceEur === 'number' && Number.isFinite(input.minPriceEur) && input.minPriceEur > 0
      ? input.minPriceEur
      : TARIFA_BASE_SOLISTA_EUR;
  const currency = input.priceCurrency ?? 'EUR';

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: input.breadcrumbs.map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: item.name,
          item: item.url,
        })),
      },
      {
        '@type': 'Service',
        '@id': `${input.canonicalUrl}#service`,
        name: input.serviceName,
        description: input.serviceDescription,
        url: input.canonicalUrl,
        areaServed: {
          '@type': 'AdministrativeArea',
          name: input.areaServed,
        },
        provider: {
          '@type': 'Organization',
          name: 'Productora EAR',
          telephone: CENTRALITA_EAR_OS,
        },
        offers: {
          '@type': 'Offer',
          url: input.canonicalUrl,
          priceCurrency: currency,
          price: priceEur.toFixed(2),
          availability: 'https://schema.org/InStock',
          description: `Tarifa desde ${priceEur} € con fianza deducible de ${DEPOSITO_STRIPE_EUR} € en Stripe.`,
        },
      },
    ],
  };
}
