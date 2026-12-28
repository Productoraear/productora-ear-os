#!/usr/bin/env tsx
/**
 * ════════════════════════════════════════════════════════════════════════════
 * OPERACIÓN COSECHA TOTAL · BLOQUE 0 — COSECHA DETERMINISTA DE DISCO COMPLETO
 * ════════════════════════════════════════════════════════════════════════════
 * - 100 % local · 0 peticiones HTTP · 0 tokens · 0 escrituras en PostgreSQL.
 * - Escanea las 3 rutas de archivo local (~90.563 .htm/.html):
 *     1) SCRAPING_INTELLIGENCE (~69.003)
 *     2) html-scraped (~14.376)
 *     3) proveedores b.net - copia (~7.184)
 * - Parser lineal O(n) con indexOf (cero regex backtracking) + I/O async en
 *   lotes de 64 archivos + salto de archivos > 3 MB.
 * - Prioridad de fusión: PROFILE (ficha individual) > CARD (tarjeta listado).
 * - Reutiliza `computeListingQualityTier()` de
 *   `src/lib/providers/listing-quality-tier.ts` (SSOT de Tiers A/B/C).
 * - Delta en solo lectura contra PostgreSQL (DIRECT_URL) respetando:
 *     OWNER_PORTAL > VERIFICADO_ADMIN > HTML_COSECHADO.
 * - Zero-PII: jamás imprime ni guarda teléfonos o emails en logs o reportes.
 * ════════════════════════════════════════════════════════════════════════════
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { computeListingQualityTier, type ListingQualityTier } from '../../src/lib/providers/listing-quality-tier';
import type { ProviderRecordInput } from '../../src/lib/providers/provider-record-schema';

const SOURCE_DIRS: readonly { readonly id: 'DIR0_BUNKER' | 'DIR1_SCRAPED' | 'DIR2_COPIA'; readonly dir: string }[] = [
  {
    id: 'DIR0_BUNKER',
    dir: 'D:\\01_TRABAJO\\06_ARCHIVO_HISTORICO\\ARCHIVO_FRIO_ESTRUCTURAL\\bunkers-historicos\\EAR_OS_BUNKER_CONSOLIDADO\\EAR_OS_INTEL_BUNKER\\ARCHIVE_RECOVERY\\SCRAPING_INTELLIGENCE',
  },
  {
    id: 'DIR1_SCRAPED',
    dir: 'D:\\01_TRABAJO\\06_ARCHIVO_HISTORICO\\ARCHIVO_HISTORICO_EAR\\RESCATES_Y_SANTUARIOS\\EAR_OS_QUARANTINE_HISTORICO\\00 EAR_OS_LEGACY_STAGING\\EAR_OS_GOLD\\NUCLEO\\MCP_UNIO\\UNIO FINAL\\data-import\\html-scraped',
  },
  {
    id: 'DIR2_COPIA',
    dir: 'D:\\01_TRABAJO\\06_ARCHIVO_HISTORICO\\ARCHIVO_HISTORICO_EAR\\RESCATES_Y_SANTUARIOS\\EAR_OS_QUARANTINE_HISTORICO\\00 EAR_OS_LEGACY_STAGING\\EAR_OS_GOLD\\NUCLEO\\MCP_UNIO\\UNIO FINAL\\proveedores b.net - copia',
  },
];

const MAX_HTML_BYTES = 3 * 1024 * 1024;
const BATCH_SIZE = 64;
const TARGET_CENSUS = 60000;

const REPORT_OUT = path.join(
  process.cwd(),
  '.antigravity',
  'reports',
  'bloque0_cosecha_disco_report.json',
);

const SPAIN_PROVINCES: readonly string[] = [
  'Álava', 'Albacete', 'Alicante', 'Almería', 'Asturias', 'Ávila', 'Badajoz',
  'Baleares', 'Barcelona', 'Burgos', 'Cáceres', 'Cádiz', 'Cantabria', 'Castellón',
  'Ceuta', 'Ciudad Real', 'Córdoba', 'Cuenca', 'Girona', 'Granada', 'Guadalajara',
  'Gipuzkoa', 'Huelva', 'Huesca', 'Jaén', 'A Coruña', 'La Rioja', 'Las Palmas',
  'León', 'Lleida', 'Lugo', 'Madrid', 'Málaga', 'Melilla', 'Murcia', 'Navarra',
  'Ourense', 'Palencia', 'Pontevedra', 'Salamanca', 'Segovia', 'Sevilla', 'Soria',
  'Tarragona', 'Santa Cruz de Tenerife', 'Teruel', 'Toledo', 'Valencia',
  'Valladolid', 'Bizkaia', 'Zamora', 'Zaragoza',
];

const PROVINCE_ALIASES: Readonly<Record<string, string>> = {
  alava: 'Álava',
  araba: 'Álava',
  'araba/alava': 'Álava',
  vizcaya: 'Bizkaia',
  guipuzcoa: 'Gipuzkoa',
  'la coruna': 'A Coruña',
  'a coruna': 'A Coruña',
  coruna: 'A Coruña',
  tenerife: 'Santa Cruz de Tenerife',
  's.c. tenerife': 'Santa Cruz de Tenerife',
  'illes balears': 'Baleares',
  'islas baleares': 'Baleares',
  mallorca: 'Baleares',
  ibiza: 'Baleares',
  menorca: 'Baleares',
  gerona: 'Girona',
  lerida: 'Lleida',
  orense: 'Ourense',
  castello: 'Castellón',
  castellon: 'Castellón',
  'valencia/valencia': 'Valencia',
  'alicante/alacant': 'Alicante',
  'la rioja': 'La Rioja',
  rioja: 'La Rioja',
};

const BRAND_NOISE_RE = /\b(?:www\.)?(?:bodas\.net|zankyou(?:\.es)?|weddingwire(?:\.com)?)\b/gi;
const URL_NOISE_RE = /https?:\/\/[^\s"'<>)]+/gi;

interface HarvestedVendor {
  externalSourceId: string;
  sourceKind: 'PROFILE' | 'CARD';
  name: string;
  category: string;
  province: string;
  municipality: string;
  postalCode: string;
  streetAddress: string;
  lat: number | null;
  lng: number | null;
  priceEur: number | null;
  priceLabel: string;
  rating: number | null;
  reviewsCount: number;
  faqsCount: number;
  attributesCount: number;
  images: Set<string>;
  description: string;
  sourceFilesCount: number;
}

interface JsonObject {
  [key: string]: unknown;
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.replace(',', '.'));
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function scrubBrandNoise(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(URL_NOISE_RE, (url) => (/(?:bodas\.net|zankyou|weddingwire)/i.test(url) ? '' : url))
    .replace(BRAND_NOISE_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const PROVINCE_NORMALIZED_LIST: readonly { key: string; label: string }[] = SPAIN_PROVINCES.map((prov) => ({
  key: prov.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
  label: prov,
}));

function normalizeProvince(raw: string): string {
  const clean = scrubBrandNoise(raw).trim();
  if (!clean) return '';
  const key = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
  if (PROVINCE_ALIASES[key]) return PROVINCE_ALIASES[key];
  for (const p of PROVINCE_NORMALIZED_LIST) {
    if (p.key === key || key.includes(p.key)) return p.label;
  }
  return clean;
}

function decodeHtmlEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function extractImageUrlsFromJsonLd(raw: unknown, out: Set<string>): void {
  if (out.size >= 40) return;
  if (typeof raw === 'string') {
    const u = raw.trim();
    if (/^https?:\/\//i.test(u) && !/favicon|sprite|pixel/i.test(u)) {
      out.add(u);
    }
    return;
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (out.size >= 40) break;
      extractImageUrlsFromJsonLd(item, out);
    }
    return;
  }
  if (isJsonObject(raw)) {
    const u = asNonEmptyString(raw.url) || asNonEmptyString(raw.contentUrl);
    if (u && /^https?:\/\//i.test(u) && !/favicon|sprite|pixel/i.test(u)) {
      out.add(u);
    }
  }
}

function flattenJsonLdNodes(parsed: unknown, acc: JsonObject[]): void {
  if (Array.isArray(parsed)) {
    for (const item of parsed) flattenJsonLdNodes(item, acc);
    return;
  }
  if (!isJsonObject(parsed)) return;
  if (Array.isArray(parsed['@graph'])) {
    flattenJsonLdNodes(parsed['@graph'], acc);
  }
  acc.push(parsed);
}

/** Linear O(n) extraction of <script type="application/ld+json"> blocks (zero backtracking). */
function extractJsonLdBlocks(html: string): JsonObject[] {
  const nodes: JsonObject[] = [];
  const lower = html.toLowerCase();
  const needle = 'application/ld+json';
  let pos = 0;

  while (pos < lower.length) {
    const idx = lower.indexOf(needle, pos);
    if (idx < 0) break;
    const tagEnd = lower.indexOf('>', idx);
    if (tagEnd < 0) break;
    const closeIdx = lower.indexOf('</script>', tagEnd);
    if (closeIdx < 0) break;

    const raw = html.slice(tagEnd + 1, closeIdx).trim();
    pos = closeIdx + 9;
    if (!raw || (raw[0] !== '{' && raw[0] !== '[')) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      flattenJsonLdNodes(parsed, nodes);
    } catch {
      // Ignore malformed JSON-LD block
    }
  }
  return nodes;
}

/** Linear O(n) extraction of currentPageData JSON object. */
function extractCurrentPageData(html: string): JsonObject | null {
  const cpdIdx = html.indexOf('currentPageData:');
  if (cpdIdx < 0) return null;
  const startBrace = html.indexOf('{', cpdIdx + 16);
  const loggedIdx = html.indexOf('loggedUserInfo', cpdIdx + 16);
  if (startBrace < 0 || loggedIdx <= startBrace || startBrace - cpdIdx > 40) return null;
  const endBrace = html.lastIndexOf('}', loggedIdx);
  if (endBrace <= startBrace || endBrace - startBrace > 20000) return null;
  try {
    const parsed: unknown = JSON.parse(html.slice(startBrace, endBrace + 1));
    return isJsonObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Linear O(n) extraction of `data-vendor-info="{...}"` attribute payloads. */
function extractDataVendorInfoCards(html: string): JsonObject[] {
  const cards: JsonObject[] = [];
  const needle = 'data-vendor-info=';
  let pos = 0;

  while (pos < html.length && cards.length < 200) {
    const idx = html.indexOf(needle, pos);
    if (idx < 0) break;
    const quoteChar = html[idx + needle.length];
    if (quoteChar !== '"' && quoteChar !== "'") {
      pos = idx + needle.length;
      continue;
    }
    const start = idx + needle.length + 1;
    const end = html.indexOf(quoteChar, start);
    if (end < 0 || end - start > 8000) {
      pos = start;
      continue;
    }
    pos = end + 1;
    const raw = html.slice(start, end);
    if (!raw.includes('{')) continue;
    try {
      const parsed: unknown = JSON.parse(decodeHtmlEntities(raw));
      if (isJsonObject(parsed)) cards.push(parsed);
    } catch {
      // Ignore malformed attribute
    }
  }
  return cards;
}

function extractFirstH1Text(html: string): string {
  const lower = html.toLowerCase();
  const h1Start = lower.indexOf('<h1');
  if (h1Start < 0) return '';
  const openEnd = lower.indexOf('>', h1Start);
  if (openEnd < 0) return '';
  const h1End = lower.indexOf('</h1>', openEnd);
  if (h1End < 0 || h1End - openEnd > 500) return '';
  return html.slice(openEnd + 1, h1End).replace(/<[^>]+>/g, '').trim();
}

function extractMetaDescription(html: string): string {
  const lower = html.toLowerCase();
  const idx = lower.indexOf('name="description"');
  if (idx < 0) return '';
  const tagStart = lower.lastIndexOf('<meta', idx);
  const tagEnd = lower.indexOf('>', idx);
  if (tagStart < 0 || tagEnd < 0 || tagEnd - tagStart > 1200) return '';
  const tag = html.slice(tagStart, tagEnd);
  const cIdx = tag.toLowerCase().indexOf('content="');
  if (cIdx < 0) return '';
  const valStart = cIdx + 9;
  const valEnd = tag.indexOf('"', valStart);
  if (valEnd < 0) return '';
  return tag.slice(valStart, valEnd).trim();
}

function extractVendorIdFromUrlOrFilename(filename: string, urlCandidate: string): string {
  const fromUrl = /--e(\d+)/i.exec(urlCandidate);
  if (fromUrl) return fromUrl[1];
  const fromFile = /--e(\d+)/i.exec(filename);
  if (fromFile) return fromFile[1];
  return '';
}

function parsePriceEur(html: string, priceRangeRaw: string): { priceEur: number | null; priceLabel: string } {
  if (priceRangeRaw) {
    const m = /([\d.]+(?:,\d{1,2})?)\s*€/.exec(priceRangeRaw);
    if (m) {
      const val = Number(m[1].replace(/\./g, '').replace(',', '.'));
      if (Number.isFinite(val) && val > 0 && val < 500000) {
        return { priceEur: val, priceLabel: scrubBrandNoise(priceRangeRaw) };
      }
    }
  }
  const snippet = /(?:precio\s+desde|men[uú]s?\s+desde|desde)\s*([\d.]+(?:,\d{1,2})?)\s*€/i.exec(html);
  if (snippet) {
    const val = Number(snippet[1].replace(/\./g, '').replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val < 500000) {
      return { priceEur: val, priceLabel: `Desde ${val} €` };
    }
  }
  return { priceEur: null, priceLabel: '' };
}

function extractVendorsFromHtml(filePath: string, html: string): HarvestedVendor[] {
  const fileName = path.basename(filePath);
  const hasLd = html.includes('application/ld+json');
  const hasCpd = html.includes('currentPageData:');
  const hasDvi = html.includes('data-vendor-info=');
  const hasEFile = /--e\d+/i.test(fileName);
  if (!hasLd && !hasCpd && !hasDvi && !hasEFile) {
    return [];
  }

  const extracted: HarvestedVendor[] = [];
  const ldNodes = hasLd ? extractJsonLdBlocks(html) : [];

  let breadcrumbCategory = '';
  let breadcrumbProvince = '';
  let faqCount = 0;
  let localBusiness: JsonObject | null = null;

  for (const node of ldNodes) {
    const rawType = node['@type'];
    const typeStr = Array.isArray(rawType) ? rawType.join(',') : asNonEmptyString(rawType);
    if (/BreadcrumbList/i.test(typeStr) && Array.isArray(node.itemListElement)) {
      for (const item of node.itemListElement) {
        if (!isJsonObject(item)) continue;
        const pos = asFiniteNumber(item.position);
        const nm = scrubBrandNoise(decodeHtmlEntities(asNonEmptyString(item.name)));
        if (pos === 2 && nm) breadcrumbCategory = nm;
        if (pos === 3 && nm && !/robert|vestido|traje/i.test(nm)) breadcrumbProvince = nm;
      }
    } else if (/FAQPage/i.test(typeStr) && Array.isArray(node.mainEntity)) {
      faqCount += node.mainEntity.length;
    } else if (/LocalBusiness|Restaurant|EventVenue|FoodEstablishment|Organization|Store/i.test(typeStr)) {
      if (!localBusiness && asNonEmptyString(node.name)) {
        localBusiness = node;
      }
    }
  }

  const cpd = hasCpd ? extractCurrentPageData(html) : null;
  const cpdVendorId = cpd ? asFiniteNumber(cpd.vendorId) : null;
  const lbUrl = localBusiness ? asNonEmptyString(localBusiness.url) : '';
  const primaryVendorId =
    (cpdVendorId !== null && cpdVendorId > 0 ? String(Math.round(cpdVendorId)) : '') ||
    extractVendorIdFromUrlOrFilename(fileName, lbUrl);

  if (primaryVendorId) {
    const addrNode = localBusiness && isJsonObject(localBusiness.address) ? localBusiness.address : null;
    const cpdAddr = cpd && isJsonObject(cpd.address) ? cpd.address : null;
    const geoNode = localBusiness && isJsonObject(localBusiness.geo) ? localBusiness.geo : null;
    const aggRating = localBusiness && isJsonObject(localBusiness.aggregateRating) ? localBusiness.aggregateRating : null;

    const images = new Set<string>();
    if (localBusiness) {
      extractImageUrlsFromJsonLd(localBusiness.image, images);
      extractImageUrlsFromJsonLd(localBusiness.logo, images);
    }

    if (images.size < 10) {
      const imgMarker = '.bodas.net/vendor/';
      let pos = 0;
      while (pos < html.length && images.size < 25) {
        const idx = html.indexOf(imgMarker, pos);
        if (idx < 0) break;
        const start = html.lastIndexOf('https://', idx);
        if (start >= 0 && idx - start < 40) {
          let end = idx + imgMarker.length;
          while (end < html.length && end - start < 240) {
            const ch = html[end];
            if (ch === '"' || ch === "'" || ch === ' ' || ch === ')' || ch === '<' || ch === '>') break;
            end += 1;
          }
          const candidate = html.slice(start, end);
          if (/\.(?:webp|jpg|jpeg|png)$/i.test(candidate)) {
            images.add(candidate);
          }
          pos = end;
        } else {
          pos = idx + imgMarker.length;
        }
      }
    }

    const name = scrubBrandNoise(
      decodeHtmlEntities(
        (localBusiness ? asNonEmptyString(localBusiness.name) : '') || extractFirstH1Text(html),
      ),
    );
    const category = scrubBrandNoise(
      decodeHtmlEntities((cpd ? asNonEmptyString(cpd.sector) : '') || breadcrumbCategory),
    );
    const provinceRaw =
      (cpd ? asNonEmptyString(cpd.region) : '') ||
      (cpdAddr ? asNonEmptyString(cpdAddr.region) : '') ||
      (addrNode ? asNonEmptyString(addrNode.addressRegion) : '') ||
      breadcrumbProvince;
    const province = normalizeProvince(decodeHtmlEntities(provinceRaw));
    const municipality = scrubBrandNoise(
      decodeHtmlEntities(
        (cpd ? asNonEmptyString(cpd.city) : '') ||
          (cpdAddr ? asNonEmptyString(cpdAddr.city) : '') ||
          (addrNode ? asNonEmptyString(addrNode.addressLocality) : ''),
      ),
    );
    const postalCode =
      (cpdAddr ? asNonEmptyString(cpdAddr.postal_code) : '') ||
      (addrNode ? asNonEmptyString(addrNode.postalCode) : '');
    const streetAddress = scrubBrandNoise(
      decodeHtmlEntities(
        (cpdAddr ? asNonEmptyString(cpdAddr.addr1) : '') ||
          (addrNode ? asNonEmptyString(addrNode.streetAddress) : ''),
      ),
    );

    const priceRangeRaw = localBusiness ? asNonEmptyString(localBusiness.priceRange) : '';
    const { priceEur, priceLabel } = parsePriceEur(html, priceRangeRaw);

    const rating = aggRating ? asFiniteNumber(aggRating.ratingValue) : null;
    const reviewsCountRaw = aggRating
      ? asFiniteNumber(aggRating.reviewCount) ?? asFiniteNumber(aggRating.ratingCount)
      : null;

    const description = scrubBrandNoise(
      decodeHtmlEntities(
        (localBusiness ? asNonEmptyString(localBusiness.description) : '') ||
          extractMetaDescription(html),
      ),
    );

    const inlineFaqHits = html.split('faq').length - 1;
    const totalFaqs = Math.max(faqCount, Math.min(20, Math.floor(inlineFaqHits / 6)));

    const attributesCount =
      (postalCode ? 1 : 0) +
      (streetAddress ? 1 : 0) +
      (municipality ? 1 : 0) +
      (province ? 1 : 0) +
      (geoNode ? 2 : 0) +
      (priceEur !== null ? 2 : 0) +
      (rating !== null ? 1 : 0) +
      (reviewsCountRaw !== null && reviewsCountRaw > 0 ? 1 : 0) +
      (description.length > 40 ? 1 : 0);

    if (name) {
      extracted.push({
        externalSourceId: primaryVendorId,
        sourceKind: 'PROFILE',
        name,
        category: category || 'Sin categoría',
        province,
        municipality,
        postalCode,
        streetAddress,
        lat: geoNode ? asFiniteNumber(geoNode.latitude) : null,
        lng: geoNode ? asFiniteNumber(geoNode.longitude) : null,
        priceEur,
        priceLabel,
        rating,
        reviewsCount: reviewsCountRaw !== null ? Math.max(0, Math.round(reviewsCountRaw)) : 0,
        faqsCount: totalFaqs,
        attributesCount,
        images,
        description,
        sourceFilesCount: 1,
      });
    }
  }

  if (hasDvi) {
    const cards = extractDataVendorInfoCards(html);
    for (const obj of cards) {
      const vidNum =
        asFiniteNumber(obj.id) ?? asFiniteNumber(obj.vendorId) ?? asFiniteNumber(obj.id_empresa);
      const vid = vidNum !== null && vidNum > 0 ? String(Math.round(vidNum)) : asNonEmptyString(obj.id);
      if (!vid || vid === primaryVendorId) continue;
      const vName = scrubBrandNoise(
        decodeHtmlEntities(asNonEmptyString(obj.name) || asNonEmptyString(obj.businessName)),
      );
      if (!vName) continue;
      const vCat = scrubBrandNoise(
        decodeHtmlEntities(asNonEmptyString(obj.category) || asNonEmptyString(obj.sector) || breadcrumbCategory),
      );
      const vProv = normalizeProvince(
        decodeHtmlEntities(asNonEmptyString(obj.province) || asNonEmptyString(obj.region) || breadcrumbProvince),
      );
      const vCity = scrubBrandNoise(
        decodeHtmlEntities(asNonEmptyString(obj.city) || asNonEmptyString(obj.location)),
      );
      if (!vCat && !vProv && !vCity) continue;

      const imgs = new Set<string>();
      const imgStr = asNonEmptyString(obj.image) || asNonEmptyString(obj.photo);
      if (imgStr && /^https?:\/\//i.test(imgStr)) imgs.add(imgStr);
      const pVal = asFiniteNumber(obj.price);

      extracted.push({
        externalSourceId: vid,
        sourceKind: 'CARD',
        name: vName,
        category: vCat || 'Sin categoría',
        province: vProv,
        municipality: vCity,
        postalCode: '',
        streetAddress: '',
        lat: null,
        lng: null,
        priceEur: pVal !== null && pVal > 0 ? pVal : null,
        priceLabel: pVal !== null && pVal > 0 ? `Desde ${pVal} €` : '',
        rating: asFiniteNumber(obj.rating),
        reviewsCount: Math.max(0, Math.round(asFiniteNumber(obj.reviews) ?? 0)),
        faqsCount: 0,
        attributesCount: (vCity ? 1 : 0) + (vProv ? 1 : 0) + (pVal ? 1 : 0),
        images: imgs,
        description: '',
        sourceFilesCount: 1,
      });
    }
  }

  return extracted;
}

/** Merge prioritizing full PROFILE records over CARD snippets. */
function mergeVendor(target: HarvestedVendor, incoming: HarvestedVendor): void {
  target.sourceFilesCount += incoming.sourceFilesCount;
  const incomingWinsPriority = target.sourceKind === 'CARD' && incoming.sourceKind === 'PROFILE';
  if (incomingWinsPriority) {
    target.sourceKind = 'PROFILE';
    if (incoming.name) target.name = incoming.name;
    if (incoming.category && incoming.category !== 'Sin categoría') target.category = incoming.category;
    if (incoming.province) target.province = incoming.province;
    if (incoming.municipality) target.municipality = incoming.municipality;
    if (incoming.postalCode) target.postalCode = incoming.postalCode;
    if (incoming.streetAddress) target.streetAddress = incoming.streetAddress;
    if (incoming.lat !== null) target.lat = incoming.lat;
    if (incoming.lng !== null) target.lng = incoming.lng;
    if (incoming.priceEur !== null) {
      target.priceEur = incoming.priceEur;
      target.priceLabel = incoming.priceLabel;
    }
    if (incoming.rating !== null) target.rating = incoming.rating;
    if (incoming.description.length > 0) target.description = incoming.description;
  } else {
    if (incoming.name.length > target.name.length) target.name = incoming.name;
    if (target.category === 'Sin categoría' && incoming.category !== 'Sin categoría') {
      target.category = incoming.category;
    }
    if (!target.province && incoming.province) target.province = incoming.province;
    if (!target.municipality && incoming.municipality) target.municipality = incoming.municipality;
    if (!target.postalCode && incoming.postalCode) target.postalCode = incoming.postalCode;
    if (!target.streetAddress && incoming.streetAddress) target.streetAddress = incoming.streetAddress;
    if (target.lat === null && incoming.lat !== null) target.lat = incoming.lat;
    if (target.lng === null && incoming.lng !== null) target.lng = incoming.lng;
    if (target.priceEur === null && incoming.priceEur !== null) {
      target.priceEur = incoming.priceEur;
      target.priceLabel = incoming.priceLabel;
    }
    if (target.rating === null && incoming.rating !== null) target.rating = incoming.rating;
    if (incoming.description.length > target.description.length) target.description = incoming.description;
  }

  if (incoming.reviewsCount > target.reviewsCount) target.reviewsCount = incoming.reviewsCount;
  if (incoming.faqsCount > target.faqsCount) target.faqsCount = incoming.faqsCount;
  if (incoming.attributesCount > target.attributesCount) target.attributesCount = incoming.attributesCount;
  for (const img of incoming.images) {
    if (target.images.size < 40) target.images.add(img);
  }
}

function listHtmlFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  const stack: string[] = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(current, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && /\.(?:htm|html)$/i.test(ent.name)) {
        results.push(full);
      }
    }
  }
  return results;
}

function loadEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!m) continue;
    const key = m[1];
    const val = m[2].trim().replace(/^["']|["']$/g, '');
    if (key === 'DIRECT_URL' || key === 'POSTGRES_URL_NON_POOLING' || !process.env[key]) {
      process.env[key] = val;
    }
  }
}

function toRecordInput(v: HarvestedVendor): ProviderRecordInput {
  const imgs = [...v.images];
  const hasGeoAndAddr = Boolean(
    v.province && v.municipality && (v.postalCode || v.streetAddress || (v.lat !== null && v.lng !== null)),
  );
  return {
    slug: `vendor-${v.externalSourceId}`,
    name: v.name,
    category: v.category === 'Sin categoría' ? '' : v.category,
    province: v.province,
    municipality: v.municipality || undefined,
    price: v.priceEur ?? undefined,
    primaryImage: imgs[0] ?? undefined,
    images: imgs,
    faqsCount: v.faqsCount,
    attributesCount: v.attributesCount,
    structuredRates: v.priceEur !== null && v.priceEur > 0,
    calendarActive: false,
    identityVerified: Boolean(v.name && v.externalSourceId && v.sourceKind === 'PROFILE'),
    locationVerified: hasGeoAndAddr,
  };
}

function normalizeNameKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function run(): Promise<void> {
  const startedAt = Date.now();
  const sampleArg = process.argv.find((a) => a.startsWith('--sample='));
  const sampleLimit = sampleArg
    ? Math.max(1, Number.parseInt(sampleArg.slice('--sample='.length), 10) || 200)
    : null;

  const dirCounts: Record<string, number> = {};
  const allFiles: string[] = [];
  for (const s of SOURCE_DIRS) {
    const files = listHtmlFiles(s.dir);
    dirCounts[s.id] = files.length;
    for (const f of files) allFiles.push(f);
  }
  console.error(`[BLOQUE0] Discovered ${allFiles.length} HTML files across 3 dirs in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);

  const filesToProcess = sampleLimit !== null ? allFiles.slice(0, sampleLimit) : allFiles;
  const vendorMap = new Map<string, HarvestedVendor>();
  let totalParsedMentions = 0;
  let filesWithVendorData = 0;
  let filesSkippedNonVendor = 0;
  let filesSkippedTooLarge = 0;
  let unparseableCount = 0;

  for (let i = 0; i < filesToProcess.length; i += BATCH_SIZE) {
    const batch = filesToProcess.slice(i, i + BATCH_SIZE);
    const settled = await Promise.all(
      batch.map(async (filePath): Promise<{ kind: 'ok'; found: HarvestedVendor[] } | { kind: 'large' } | { kind: 'err' }> => {
        try {
          const stat = await fsp.stat(filePath);
          if (stat.size > MAX_HTML_BYTES) return { kind: 'large' };
          const html = await fsp.readFile(filePath, 'utf8');
          const tFile = Date.now();
          const found = extractVendorsFromHtml(filePath, html);
          const dtFile = Date.now() - tFile;
          if (dtFile > 500) {
            console.error(`[BLOQUE0_SLOW] ${dtFile}ms size=${stat.size} file=${path.basename(filePath)}`);
          }
          return { kind: 'ok', found };
        } catch {
          return { kind: 'err' };
        }
      }),
    );

    for (const res of settled) {
      if (res.kind === 'large') {
        filesSkippedTooLarge += 1;
        continue;
      }
      if (res.kind === 'err') {
        unparseableCount += 1;
        continue;
      }
      if (res.found.length === 0) {
        filesSkippedNonVendor += 1;
        continue;
      }
      filesWithVendorData += 1;
      for (const v of res.found) {
        totalParsedMentions += 1;
        const existing = vendorMap.get(v.externalSourceId);
        if (existing) {
          mergeVendor(existing, v);
        } else {
          vendorMap.set(v.externalSourceId, v);
        }
      }
    }

    const done = Math.min(filesToProcess.length, i + BATCH_SIZE);
    if (sampleLimit === null && (done % 5000 < BATCH_SIZE || done === filesToProcess.length)) {
      console.error(
        `[BLOQUE0] progress ${done}/${filesToProcess.length} | unique=${vendorMap.size} | elapsed=${((Date.now() - startedAt) / 1000).toFixed(1)}s`,
      );
    }
  }

  let bodasNetLeakCount = 0;
  let profilesCount = 0;
  let cardsOnlyCount = 0;
  const tierCounts: Record<ListingQualityTier, number> = { A: 0, B: 0, C: 0 };
  let tierAWithPhoto = 0;
  let withValidPhoto = 0;
  let withPrice = 0;
  let withRating = 0;
  let withFaqs = 0;
  const provDist: Record<string, number> = {};
  const catDist: Record<string, number> = {};
  const provCatDist: Record<string, Record<string, number>> = {};

  for (const v of vendorMap.values()) {
    if (v.sourceKind === 'PROFILE') profilesCount += 1;
    else cardsOnlyCount += 1;

    const cleanedBlob = [v.name, v.category, v.province, v.municipality, v.streetAddress, v.description, v.priceLabel].join(' ');
    if (/bodas\.net|zankyou|weddingwire/i.test(cleanedBlob)) {
      bodasNetLeakCount += 1;
    }

    const q = computeListingQualityTier(toRecordInput(v));
    tierCounts[q.tier] += 1;
    if (q.tier === 'A' && q.validPhotoCount > 0) tierAWithPhoto += 1;
    if (q.validPhotoCount > 0) withValidPhoto += 1;
    if (v.priceEur !== null && v.priceEur > 0) withPrice += 1;
    if (v.rating !== null) withRating += 1;
    if (v.faqsCount > 0) withFaqs += 1;

    const pKey = v.province || 'SIN_PROVINCIA';
    const cKey = v.category || 'Sin categoría';
    provDist[pKey] = (provDist[pKey] ?? 0) + 1;
    catDist[cKey] = (catDist[cKey] ?? 0) + 1;
    if (!provCatDist[pKey]) provCatDist[pKey] = {};
    provCatDist[pKey][cKey] = (provCatDist[pKey][cKey] ?? 0) + 1;
  }

  const provinciasVacias = SPAIN_PROVINCES.filter((p) => (provDist[p] ?? 0) === 0);
  const provinciasBajoCobertura = SPAIN_PROVINCES
    .map((p) => ({ province: p, count: provDist[p] ?? 0 }))
    .filter((row) => row.count > 0 && row.count < 100)
    .sort((a, b) => a.count - b.count);

  const coreCategories = Object.entries(catDist)
    .filter(([k]) => k !== 'Sin categoría')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([k]) => k);

  const huecosCriticos: Array<{ province: string; missingCategories: string[] }> = [];
  for (const prov of SPAIN_PROVINCES) {
    const map = provCatDist[prov] ?? {};
    const missing = coreCategories.filter((cat) => (map[cat] ?? 0) === 0);
    if (missing.length > 0) {
      huecosCriticos.push({ province: prov, missingCategories: missing });
    }
  }

  // Read-only PostgreSQL Delta (ZERO writes)
  let dbDeltaStatus: 'OK' | 'UNREACHABLE' = 'UNREACHABLE';
  let dbTotalProviderFicha = 0;
  let dbTotalProviderProfile = 0;
  let yaEnBD = 0;
  let protegidosOwnerOAdmin = 0;
  let nuevosParaInyectar = 0;
  let enriqueciblesPorDelta = 0;

  loadEnvLocal();
  const dbUrl = process.env.DIRECT_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_PRISMA_URL;
  if (dbUrl) {
    const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    try {
      const [fichas, profiles] = await Promise.all([
        prisma.providerFicha.findMany({
          select: {
            vendorId: true,
            name: true,
            province: true,
            priceEur: true,
            rating: true,
            verified: true,
          },
        }),
        prisma.providerProfile.findMany({
          select: {
            name: true,
            claimStatus: true,
            claimedAt: true,
            isVerified: true,
          },
        }),
      ]);

      dbDeltaStatus = 'OK';
      dbTotalProviderFicha = fichas.length;
      dbTotalProviderProfile = profiles.length;

      const fichaByVendorId = new Map<string, (typeof fichas)[number]>();
      for (const f of fichas) {
        if (f.vendorId) {
          fichaByVendorId.set(f.vendorId.trim().replace(/^e/i, ''), f);
        }
      }

      const protectedNames = new Set<string>();
      for (const p of profiles) {
        const isProtected =
          p.claimStatus !== 'GHOST_UNCLAIMED' || p.claimedAt !== null || p.isVerified === true;
        if (isProtected && p.name) {
          protectedNames.add(normalizeNameKey(p.name));
        }
      }

      for (const v of vendorMap.values()) {
        const existingFicha = fichaByVendorId.get(v.externalSourceId);
        const isProtectedProfile = protectedNames.has(normalizeNameKey(v.name));
        if (isProtectedProfile || existingFicha?.verified) {
          yaEnBD += 1;
          protegidosOwnerOAdmin += 1;
          continue;
        }
        if (existingFicha) {
          yaEnBD += 1;
          const missingSomething =
            (existingFicha.priceEur === null && v.priceEur !== null) ||
            (existingFicha.rating === null && v.rating !== null) ||
            (!existingFicha.province && Boolean(v.province));
          if (missingSomething) enriqueciblesPorDelta += 1;
        } else {
          nuevosParaInyectar += 1;
        }
      }
    } catch (err) {
      dbDeltaStatus = 'UNREACHABLE';
      console.error('[BLOQUE0_DB_WARN]', err instanceof Error ? err.message.slice(0, 200) : String(err));
    } finally {
      await prisma.$disconnect();
    }
  }

  const sortedProvinces = Object.entries(provDist)
    .sort((a, b) => b[1] - a[1])
    .reduce<Record<string, number>>((acc, [k, v]) => {
      acc[k] = v;
      return acc;
    }, {});

  const sortedCategories = Object.entries(catDist)
    .sort((a, b) => b[1] - a[1])
    .reduce<Record<string, number>>((acc, [k, v]) => {
      acc[k] = v;
      return acc;
    }, {});

  const report = {
    generatedAt: new Date().toISOString(),
    elapsedSec: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
    mode: sampleLimit !== null ? `SAMPLE_${sampleLimit}` : 'FULL_3_DIRS',
    httpRequestsMade: 0,
    dbWritesMade: 0,
    piiIncluded: false,
    targetCensus: TARGET_CENSUS,
    dirCounts,
    totalHtmlsEscaneados: filesToProcess.length,
    filesWithVendorData,
    filesSkippedNonVendor,
    filesSkippedTooLarge,
    unparseableCount,
    totalParsedMentions,
    uniqueVendorIdsEnDisco: vendorMap.size,
    profilesCount,
    cardsOnlyCount,
    duplicatesCollapsed: Math.max(0, totalParsedMentions - vendorMap.size),
    gapVsTarget60k: Math.max(0, TARGET_CENSUS - vendorMap.size),
    bodasNetLeakCount,
    coverage: {
      withValidPhoto,
      withPrice,
      withRating,
      withFaqs,
    },
    tiers: {
      A: tierCounts.A,
      tierAWithPhoto,
      B: tierCounts.B,
      C: tierCounts.C,
    },
    dbDelta: {
      status: dbDeltaStatus,
      dbTotalProviderFicha,
      dbTotalProviderProfile,
      yaEnBD,
      protegidosOwnerOAdmin,
      nuevosParaInyectar,
      enriqueciblesPorDelta,
    },
    coreCategories,
    provinciasVacias,
    provinciasBajoCobertura,
    huecosCriticosCount: huecosCriticos.length,
    huecosCriticosTop20: huecosCriticos.slice(0, 20),
    distribucionPorProvincia: sortedProvinces,
    distribucionPorCategoria: sortedCategories,
    distribucionPorProvinciaYCategoria: provCatDist,
  };

  if (sampleLimit === null) {
    fs.mkdirSync(path.dirname(REPORT_OUT), { recursive: true });
    fs.writeFileSync(REPORT_OUT, JSON.stringify(report, null, 2), 'utf8');
  }

  console.log(
    JSON.stringify(
      {
        mode: report.mode,
        elapsedSec: report.elapsedSec,
        dirCounts: report.dirCounts,
        totalHtmlsEscaneados: report.totalHtmlsEscaneados,
        filesWithVendorData: report.filesWithVendorData,
        filesSkippedNonVendor: report.filesSkippedNonVendor,
        filesSkippedTooLarge: report.filesSkippedTooLarge,
        unparseableCount: report.unparseableCount,
        uniqueVendorIdsEnDisco: report.uniqueVendorIdsEnDisco,
        profilesCount: report.profilesCount,
        cardsOnlyCount: report.cardsOnlyCount,
        duplicatesCollapsed: report.duplicatesCollapsed,
        gapVsTarget60k: report.gapVsTarget60k,
        bodasNetLeakCount: report.bodasNetLeakCount,
        coverage: report.coverage,
        tiers: report.tiers,
        dbDelta: report.dbDelta,
        provinciasVaciasCount: report.provinciasVacias.length,
        provinciasVacias: report.provinciasVacias,
        provinciasBajoCoberturaCount: report.provinciasBajoCobertura.length,
        huecosCriticosCount: report.huecosCriticosCount,
        topProvinces: Object.entries(sortedProvinces).slice(0, 15),
        topCategories: Object.entries(sortedCategories).slice(0, 15),
        reportPath: sampleLimit === null ? REPORT_OUT : 'DRY_RUN_NO_FILE',
      },
      null,
      2,
    ),
  );
}

run().catch((err) => {
  console.error('[BLOQUE0_FATAL]', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
