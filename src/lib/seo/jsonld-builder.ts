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
