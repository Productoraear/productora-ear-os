#!/usr/bin/env tsx
/**
 * ════════════════════════════════════════════════════════════════════════════
 * OPERACIÓN COSECHA TOTAL · BLOQUE 2 — LAVADO SEMÁNTICO + TIER A/B/C + UPSERT
 * ════════════════════════════════════════════════════════════════════════════
 * - 0 peticiones HTTP · 0 tokens · Zero-PII en logs y reportes.
 * - Precedencia inmutable: OWNER_PORTAL > VERIFICADO_ADMIN > HTML_COSECHADO.
 * - Contact-Gate estricto: `phone: null`, `verified: false` en toda ficha
 *   cosechada; el contacto público deriva a Centralita (+34 693 693 048).
 * - Deduplicación privada: `externalSourceId` solo en columna `vendorId`;
 *   nunca expuesto en `slug`.
 * - Valida cada fila con Zod `.strict()` y clasifica con
 *   `computeListingQualityTier()` de `src/lib/providers/listing-quality-tier.ts`.
 * - Tier A & B -> `providerFicha.createMany({ skipDuplicates: true })`.
 * - Tier C -> descartado (no entra en PostgreSQL).
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/ingestion/bloque2_wash_and_upsert.ts --dry-run
 *   node ./node_modules/tsx/dist/cli.mjs scripts/ingestion/bloque2_wash_and_upsert.ts --apply --use-cache
 * ════════════════════════════════════════════════════════════════════════════
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { computeListingQualityTier, type ListingQualityTier } from '../../src/lib/providers/listing-quality-tier';
import { isProviderBlacklisted } from '../../src/lib/providers/visibility';
import type { ProviderRecordInput } from '../../src/lib/providers/provider-record-schema';

const DIR_BUNKER =
  'D:\\01_TRABAJO\\06_ARCHIVO_HISTORICO\\ARCHIVO_FRIO_ESTRUCTURAL\\bunkers-historicos\\EAR_OS_BUNKER_CONSOLIDADO\\EAR_OS_INTEL_BUNKER\\ARCHIVE_RECOVERY\\SCRAPING_INTELLIGENCE';
const DIR_1_SCRAPED =
  'D:\\01_TRABAJO\\06_ARCHIVO_HISTORICO\\ARCHIVO_HISTORICO_EAR\\RESCATES_Y_SANTUARIOS\\EAR_OS_QUARANTINE_HISTORICO\\00 EAR_OS_LEGACY_STAGING\\EAR_OS_GOLD\\NUCLEO\\MCP_UNIO\\UNIO FINAL\\data-import\\html-scraped';
const DIR_2_COPIA =
  'D:\\01_TRABAJO\\06_ARCHIVO_HISTORICO\\ARCHIVO_HISTORICO_EAR\\RESCATES_Y_SANTUARIOS\\EAR_OS_QUARANTINE_HISTORICO\\00 EAR_OS_LEGACY_STAGING\\EAR_OS_GOLD\\NUCLEO\\MCP_UNIO\\UNIO FINAL\\proveedores b.net - copia';
const CACHE_PATH = 'D:\\tmp\\bloque2_washed_vendors.json';
const REPORT_OUT = path.join(
  process.cwd(),
  '.antigravity',
  'reports',
  'bloque2_upsert_report.json',
);

const MAX_HTML_BYTES = 3 * 1024 * 1024;
const BATCH_SIZE = 64;
const DB_CHUNK_SIZE = 250;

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

const PROVINCE_NORMALIZED_LIST: readonly { key: string; label: string }[] = SPAIN_PROVINCES.map((prov) => ({
  key: prov.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
  label: prov,
}));

const BRAND_NOISE_RE = /\b(?:www\.)?(?:bodas\.net|zankyou(?:\.es)?|weddingwire(?:\.com)?)\b/gi;
const URL_NOISE_RE = /https?:\/\/[^\s"'<>)]+/gi;
const NON_VENDOR_CODE_RE = /--(?:v|d|t|c|u|pr|y|co|rw|ec|f|et|l)\d+/i;

const Bloque2ProviderFichaSchema = z
  .object({
    key: z.string().regex(/^cosecha:[a-f0-9]{24}$/),
    vendorId: z.string().regex(/^\d+$/),
    slug: z.string().regex(/^[a-z0-9-]+-[a-f0-9]{6}$/),
    name: z.string().min(2).max(200),
    category: z.string().min(1).max(120).nullable(),
    province: z.string().min(1).max(80).nullable(),
    municipality: z.string().max(120).nullable(),
    phone: z.null(),
    priceEur: z.number().finite().positive().max(500000).nullable(),
    rating: z.number().finite().min(0).max(5).nullable(),
    verified: z.literal(false),
    completeness: z.number().int().min(40).max(100),
    provenanceHash: z.string().regex(/^[a-f0-9]{64}$/),
    htmlSha256: z.string().regex(/^[a-f0-9]{64}$/),
    sources: z.array(z.string().min(2).max(40)).min(2).max(5),
    matchMode: z.enum(['EXTERNAL_SOURCE_ID_TIER_A', 'EXTERNAL_SOURCE_ID_TIER_B']),
  })
  .strict();

type Bloque2FichaRow = z.infer<typeof Bloque2ProviderFichaSchema>;

interface WashedVendorRecord {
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
  rating: number | null;
  reviewsCount: number;
  faqsCount: number;
  attributesCount: number;
  validPhotoCount: number;
  primaryImage: string;
  htmlSha256: string;
  tier: ListingQualityTier;
  score: number;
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

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function scrubBrandNoise(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(URL_NOISE_RE, (url) => (/(?:bodas\.net|zankyou|weddingwire)/i.test(url) ? '' : url))
    .replace(BRAND_NOISE_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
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

function normalizeNameKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildPublicSlug(name: string, externalSourceId: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56)
    .replace(/-+$/g, '');
  const safeBase = base.length >= 2 ? base : 'proveedor';
  const hashSuffix = sha256Hex(`slug:${externalSourceId}`).slice(0, 6);
  return `${safeBase}-${hashSuffix}`;
}

function extractImageUrlsFromJsonLd(raw: unknown, out: Set<string>): void {
  if (out.size >= 40) return;
  if (typeof raw === 'string') {
    const u = raw.trim();
    if (/^https?:\/\//i.test(u) && !/favicon|sprite|pixel/i.test(u)) out.add(u);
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
    if (u && /^https?:\/\//i.test(u) && !/favicon|sprite|pixel/i.test(u)) out.add(u);
  }
}

function flattenJsonLdNodes(parsed: unknown, acc: JsonObject[]): void {
  if (Array.isArray(parsed)) {
    for (const item of parsed) flattenJsonLdNodes(item, acc);
    return;
  }
  if (!isJsonObject(parsed)) return;
  if (Array.isArray(parsed['@graph'])) flattenJsonLdNodes(parsed['@graph'], acc);
  acc.push(parsed);
}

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
      // Ignore malformed JSON-LD
    }
  }
  return nodes;
}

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

function parsePriceEur(html: string, priceRangeRaw: string): number | null {
  if (priceRangeRaw) {
    const m = /([\d.]+(?:,\d{1,2})?)\s*€/.exec(priceRangeRaw);
    if (m) {
      const val = Number(m[1].replace(/\./g, '').replace(',', '.'));
      if (Number.isFinite(val) && val > 0 && val < 500000) return val;
    }
  }
  const snippet = /(?:precio\s+desde|men[uú]s?\s+desde|desde)\s*([\d.]+(?:,\d{1,2})?)\s*€/i.exec(html);
  if (snippet) {
    const val = Number(snippet[1].replace(/\./g, '').replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val < 500000) return val;
  }
  return null;
}

interface RawVendorDraft {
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
  rating: number | null;
  reviewsCount: number;
  faqsCount: number;
  attributesCount: number;
  images: Set<string>;
  htmlSha256: string;
}

function extractPrimaryVendor(filePath: string, html: string): RawVendorDraft | null {
  const fileName = path.basename(filePath);
  const hasLd = html.includes('application/ld+json');
  const hasCpd = html.includes('currentPageData:');
  const hasEFile = /--e\d+/i.test(fileName);
  if (!hasLd && !hasCpd && !hasEFile) return null;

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
      if (!localBusiness && asNonEmptyString(node.name)) localBusiness = node;
    }
  }

  const cpd = hasCpd ? extractCurrentPageData(html) : null;
  const cpdVendorId = cpd ? asFiniteNumber(cpd.vendorId) : null;
  const lbUrl = localBusiness ? asNonEmptyString(localBusiness.url) : '';
  const urlMatch = /--e(\d+)/i.exec(lbUrl);
  const fileMatch = /--e(\d+)/i.exec(fileName);
  const vendorId =
    (cpdVendorId !== null && cpdVendorId > 0 ? String(Math.round(cpdVendorId)) : '') ||
    urlMatch?.[1] ||
    fileMatch?.[1] ||
    '';

  if (!vendorId || !/^\d+$/.test(vendorId)) return null;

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
        if (/\.(?:webp|jpg|jpeg|png)$/i.test(candidate)) images.add(candidate);
        pos = end;
      } else {
        pos = idx + imgMarker.length;
      }
    }
  }

  const name = scrubBrandNoise(
    decodeHtmlEntities((localBusiness ? asNonEmptyString(localBusiness.name) : '') || extractFirstH1Text(html)),
  );
  if (!name || name.length < 2) return null;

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
  const priceEur = parsePriceEur(html, priceRangeRaw);

  const rawRating = aggRating ? asFiniteNumber(aggRating.ratingValue) : null;
  const rating = rawRating !== null && rawRating >= 0 && rawRating <= 5 ? rawRating : null;
  const reviewsCountRaw = aggRating
    ? asFiniteNumber(aggRating.reviewCount) ?? asFiniteNumber(aggRating.ratingCount)
    : null;
  const reviewsCount = reviewsCountRaw !== null ? Math.max(0, Math.round(reviewsCountRaw)) : 0;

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
    (reviewsCount > 0 ? 1 : 0);

  return {
    externalSourceId: vendorId,
    sourceKind: 'PROFILE',
    name,
    category,
    province,
    municipality,
    postalCode,
    streetAddress,
    lat: geoNode ? asFiniteNumber(geoNode.latitude) : null,
    lng: geoNode ? asFiniteNumber(geoNode.longitude) : null,
    priceEur,
    rating,
    reviewsCount,
    faqsCount: totalFaqs,
    attributesCount,
    images,
    htmlSha256: sha256Hex(html),
  };
}

function mergeDraft(target: RawVendorDraft, incoming: RawVendorDraft): void {
  if (incoming.name.length > target.name.length) target.name = incoming.name;
  if (!target.category && incoming.category) target.category = incoming.category;
  if (!target.province && incoming.province) target.province = incoming.province;
  if (!target.municipality && incoming.municipality) target.municipality = incoming.municipality;
  if (!target.postalCode && incoming.postalCode) target.postalCode = incoming.postalCode;
  if (!target.streetAddress && incoming.streetAddress) target.streetAddress = incoming.streetAddress;
  if (target.lat === null && incoming.lat !== null) target.lat = incoming.lat;
  if (target.lng === null && incoming.lng !== null) target.lng = incoming.lng;
  if (target.priceEur === null && incoming.priceEur !== null) target.priceEur = incoming.priceEur;
  if (target.rating === null && incoming.rating !== null) target.rating = incoming.rating;
  if (incoming.reviewsCount > target.reviewsCount) target.reviewsCount = incoming.reviewsCount;
  if (incoming.faqsCount > target.faqsCount) target.faqsCount = incoming.faqsCount;
  if (incoming.attributesCount > target.attributesCount) target.attributesCount = incoming.attributesCount;
  for (const img of incoming.images) {
    if (target.images.size < 40) target.images.add(img);
  }
}

function listCandidatesWithSmartPreDedup(dir: string): {
  candidates: string[];
  totalFiles: number;
  skippedNonVendorCode: number;
  skippedDupE: number;
  skippedDupBasename: number;
} {
  const candidates: string[] = [];
  const seenE = new Set<string>();
  const seenBasename = new Set<string>();
  let totalFiles = 0;
  let skippedNonVendorCode = 0;
  let skippedDupE = 0;
  let skippedDupBasename = 0;

  const stack: string[] = [dir];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
        continue;
      }
      if (!ent.isFile() || !/\.(?:htm|html)$/i.test(ent.name)) continue;
      totalFiles += 1;

      if (NON_VENDOR_CODE_RE.test(ent.name)) {
        skippedNonVendorCode += 1;
        continue;
      }
      const em = /--e(\d+)/i.exec(ent.name);
      if (em) {
        if (seenE.has(em[1])) {
          skippedDupE += 1;
          continue;
        }
        seenE.add(em[1]);
        candidates.push(full);
        continue;
      }
      const cleanName = ent.name.toLowerCase().replace(/\s*\(\d+\)(?=\.[^.]+$)/, '');
      if (seenBasename.has(cleanName)) {
        skippedDupBasename += 1;
        continue;
      }
      seenBasename.add(cleanName);
      candidates.push(full);
    }
  }
  return { candidates, totalFiles, skippedNonVendorCode, skippedDupE, skippedDupBasename };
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

async function harvestAndWashToCache(): Promise<WashedVendorRecord[]> {
  const startedAt = Date.now();
  const pre = listCandidatesWithSmartPreDedup(DIR_BUNKER);
  console.error(
    `[BLOQUE2] Pre-dedup: total=${pre.totalFiles} read=${pre.candidates.length} skippedCode=${pre.skippedNonVendorCode} skippedDupE=${pre.skippedDupE} skippedDupName=${pre.skippedDupBasename}`,
  );

  const drafts = new Map<string, RawVendorDraft>();
  let skippedTooLarge = 0;
  let unparseable = 0;

  for (let i = 0; i < pre.candidates.length; i += BATCH_SIZE) {
    const batch = pre.candidates.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (fp): Promise<{ kind: 'ok'; draft: RawVendorDraft | null } | { kind: 'large' } | { kind: 'err' }> => {
        try {
          const st = await fsp.stat(fp);
          if (st.size > MAX_HTML_BYTES) return { kind: 'large' };
          const html = await fsp.readFile(fp, 'utf8');
          return { kind: 'ok', draft: extractPrimaryVendor(fp, html) };
        } catch {
          return { kind: 'err' };
        }
      }),
    );

    for (const r of results) {
      if (r.kind === 'large') {
        skippedTooLarge += 1;
        continue;
      }
      if (r.kind === 'err') {
        unparseable += 1;
        continue;
      }
      if (!r.draft) continue;
      const existing = drafts.get(r.draft.externalSourceId);
      if (existing) mergeDraft(existing, r.draft);
      else drafts.set(r.draft.externalSourceId, r.draft);
    }

    const done = Math.min(pre.candidates.length, i + BATCH_SIZE);
    if (done % 10000 < BATCH_SIZE || done === pre.candidates.length) {
      console.error(
        `[BLOQUE2] scanned ${done}/${pre.candidates.length} | unique=${drafts.size} | elapsed=${((Date.now() - startedAt) / 1000).toFixed(1)}s`,
      );
    }
  }

  const washed: WashedVendorRecord[] = [];
  for (const d of drafts.values()) {
    const imgs = [...d.images];
    const hasGeoAndAddr = Boolean(
      d.province && d.municipality && (d.postalCode || d.streetAddress || (d.lat !== null && d.lng !== null)),
    );
    const input: ProviderRecordInput = {
      slug: buildPublicSlug(d.name, d.externalSourceId),
      name: d.name,
      category: d.category,
      province: d.province,
      municipality: d.municipality || undefined,
      price: d.priceEur ?? undefined,
      primaryImage: imgs[0] ?? undefined,
      images: imgs,
      faqsCount: d.faqsCount,
      attributesCount: d.attributesCount,
      structuredRates: d.priceEur !== null && d.priceEur > 0,
      calendarActive: false,
      identityVerified: Boolean(d.name && d.externalSourceId),
      locationVerified: hasGeoAndAddr,
    };
    const quality = computeListingQualityTier(input);

    washed.push({
      externalSourceId: d.externalSourceId,
      sourceKind: d.sourceKind,
      name: scrubBrandNoise(d.name).slice(0, 200),
      category: scrubBrandNoise(d.category).slice(0, 120),
      province: scrubBrandNoise(d.province).slice(0, 80),
      municipality: scrubBrandNoise(d.municipality).slice(0, 120),
      postalCode: d.postalCode,
      streetAddress: scrubBrandNoise(d.streetAddress),
      lat: d.lat,
      lng: d.lng,
      priceEur: d.priceEur,
      rating: d.rating,
      reviewsCount: d.reviewsCount,
      faqsCount: d.faqsCount,
      attributesCount: d.attributesCount,
      validPhotoCount: quality.validPhotoCount,
      primaryImage: imgs[0] ?? '',
      htmlSha256: d.htmlSha256,
      tier: quality.tier,
      score: quality.score,
    });
  }

  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(washed), 'utf8');
  console.error(
    `[BLOQUE2] Cached ${washed.length} washed vendors -> ${CACHE_PATH} (large=${skippedTooLarge}, err=${unparseable})`,
  );
  return washed;
}

async function topupCache(existing: WashedVendorRecord[]): Promise<WashedVendorRecord[]> {
  const startedAt = Date.now();
  const byId = new Map<string, WashedVendorRecord>();
  for (const r of existing) byId.set(r.externalSourceId, r);

  // 1. Collect skippedDupBasename files from DIR_BUNKER
  const targets: string[] = [];
  const seenE = new Set<string>();
  const seenBasename = new Set<string>();
  const stack: string[] = [DIR_BUNKER];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
        continue;
      }
      if (!ent.isFile() || !/\.(?:htm|html)$/i.test(ent.name)) continue;
      if (NON_VENDOR_CODE_RE.test(ent.name)) continue;
      const em = /--e(\d+)/i.exec(ent.name);
      if (em) {
        if (!seenE.has(em[1])) seenE.add(em[1]);
        continue;
      }
      const cleanName = ent.name.toLowerCase().replace(/\s*\(\d+\)(?=\.[^.]+$)/, '');
      if (seenBasename.has(cleanName)) {
        targets.push(full);
      } else {
        seenBasename.add(cleanName);
      }
    }
  }

  // 2. Collect missing --e(\d+) files from DIR_1_SCRAPED and DIR_2_COPIA
  for (const dir of [DIR_1_SCRAPED, DIR_2_COPIA]) {
    if (!fs.existsSync(dir)) continue;
    const seenExtra = new Set<string>();
    for (const name of fs.readdirSync(dir)) {
      const em = /--e(\d+)/i.exec(name);
      if (!em) continue;
      const id = em[1];
      if (!byId.has(id) && !seenExtra.has(id)) {
        seenExtra.add(id);
        targets.push(path.join(dir, name));
      }
    }
  }

  console.error(`[BLOQUE2_TOPUP] Existing cache=${byId.size} | targets to scan=${targets.length}`);

  let added = 0;
  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    const batch = targets.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (fp): Promise<RawVendorDraft | null> => {
        try {
          const st = await fsp.stat(fp);
          if (st.size > MAX_HTML_BYTES) return null;
          const html = await fsp.readFile(fp, 'utf8');
          return extractPrimaryVendor(fp, html);
        } catch {
          return null;
        }
      }),
    );

    for (const d of results) {
      if (!d || byId.has(d.externalSourceId)) continue;
      const imgs = [...d.images];
      const hasGeoAndAddr = Boolean(
        d.province && d.municipality && (d.postalCode || d.streetAddress || (d.lat !== null && d.lng !== null)),
      );
      const input: ProviderRecordInput = {
        slug: buildPublicSlug(d.name, d.externalSourceId),
        name: d.name,
        category: d.category,
        province: d.province,
        municipality: d.municipality || undefined,
        price: d.priceEur ?? undefined,
        primaryImage: imgs[0] ?? undefined,
        images: imgs,
        faqsCount: d.faqsCount,
        attributesCount: d.attributesCount,
        structuredRates: d.priceEur !== null && d.priceEur > 0,
        calendarActive: false,
        identityVerified: Boolean(d.name && d.externalSourceId),
        locationVerified: hasGeoAndAddr,
      };
      const quality = computeListingQualityTier(input);
      byId.set(d.externalSourceId, {
        externalSourceId: d.externalSourceId,
        sourceKind: d.sourceKind,
        name: scrubBrandNoise(d.name).slice(0, 200),
        category: scrubBrandNoise(d.category).slice(0, 120),
        province: scrubBrandNoise(d.province).slice(0, 80),
        municipality: scrubBrandNoise(d.municipality).slice(0, 120),
        postalCode: d.postalCode,
        streetAddress: scrubBrandNoise(d.streetAddress),
        lat: d.lat,
        lng: d.lng,
        priceEur: d.priceEur,
        rating: d.rating,
        reviewsCount: d.reviewsCount,
        faqsCount: d.faqsCount,
        attributesCount: d.attributesCount,
        validPhotoCount: quality.validPhotoCount,
        primaryImage: imgs[0] ?? '',
        htmlSha256: d.htmlSha256,
        tier: quality.tier,
        score: quality.score,
      });
      added += 1;
    }

    const done = Math.min(targets.length, i + BATCH_SIZE);
    if (done % 2500 < BATCH_SIZE || done === targets.length) {
      console.error(
        `[BLOQUE2_TOPUP] ${done}/${targets.length} | added=${added} | total=${byId.size} | elapsed=${((Date.now() - startedAt) / 1000).toFixed(1)}s`,
      );
    }
  }

  const merged = [...byId.values()];
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(merged), 'utf8');
  console.error(`[BLOQUE2_TOPUP] Saved merged cache (${merged.length} vendors, +${added}) -> ${CACHE_PATH}`);
  return merged;
}

async function run(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const useCache = process.argv.includes('--use-cache');
  const doTopup = process.argv.includes('--topup-cache');
  const inputCacheArg = process.argv.find((a) => a.startsWith('--input-cache='));
  const activeCachePath = inputCacheArg ? inputCacheArg.slice('--input-cache='.length).trim() : CACHE_PATH;
  const reportOutPath = inputCacheArg
    ? path.join(process.cwd(), '.antigravity', 'reports', 'bloque2_zip_upsert_report.json')
    : REPORT_OUT;
  const startedAt = Date.now();

  let washed: WashedVendorRecord[];
  if (doTopup && fs.existsSync(activeCachePath)) {
    const existing = JSON.parse(fs.readFileSync(activeCachePath, 'utf8')) as WashedVendorRecord[];
    washed = await topupCache(existing);
  } else if (useCache && fs.existsSync(activeCachePath)) {
    washed = JSON.parse(fs.readFileSync(activeCachePath, 'utf8')) as WashedVendorRecord[];
    console.error(`[BLOQUE2] Loaded ${washed.length} washed vendors from cache ${activeCachePath}`);
  } else {
    washed = await harvestAndWashToCache();
  }

  let bodasNetLeakCount = 0;
  let zodRejectedCount = 0;
  let discardedTierC = 0;
  let eligibleTierA = 0;
  let eligibleTierB = 0;

  const validatedRows: Array<{ row: Bloque2FichaRow; tier: 'A' | 'B'; nameNorm: string; provinceNorm: string }> = [];

  for (const v of washed) {
    if (v.tier === 'C') {
      discardedTierC += 1;
      continue;
    }

    const rowCandidate = {
      key: `cosecha:${sha256Hex(v.externalSourceId).slice(0, 24)}`,
      vendorId: v.externalSourceId,
      slug: buildPublicSlug(v.name, v.externalSourceId),
      name: v.name,
      category: v.category || null,
      province: v.province || null,
      municipality: v.municipality || null,
      phone: null,
      priceEur: v.priceEur,
      rating: v.rating,
      verified: false as const,
      completeness: Math.max(40, Math.min(100, v.score)),
      provenanceHash: sha256Hex(`bloque2:${v.externalSourceId}:${v.name}:${v.province}`),
      htmlSha256: v.htmlSha256,
      sources: v.tier === 'A' ? ['COSECHA_BLOQUE2', 'TIER_A', 'INDEXABLE'] : ['COSECHA_BLOQUE2', 'TIER_B', 'NOINDEX'],
      matchMode: (v.tier === 'A' ? 'EXTERNAL_SOURCE_ID_TIER_A' : 'EXTERNAL_SOURCE_ID_TIER_B') as
        | 'EXTERNAL_SOURCE_ID_TIER_A'
        | 'EXTERNAL_SOURCE_ID_TIER_B',
    };

    const textCheck = [
      rowCandidate.slug,
      rowCandidate.name,
      rowCandidate.category ?? '',
      rowCandidate.province ?? '',
      rowCandidate.municipality ?? '',
    ].join(' ');
    if (/bodas\.net|zankyou|weddingwire/i.test(textCheck)) {
      bodasNetLeakCount += 1;
      continue;
    }

    if (
      rowCandidate.slug.includes(`--e${v.externalSourceId}`) ||
      (v.externalSourceId.length >= 4 && rowCandidate.slug.includes(v.externalSourceId))
    ) {
      zodRejectedCount += 1;
      continue;
    }

    // RGPD Art. 17 · Exclusión permanente (incluye MADI Flores y Eventos / vendorId 70653)
    if (
      isProviderBlacklisted({
        id: rowCandidate.key,
        vendorId: v.externalSourceId,
        slug: rowCandidate.slug,
        name: rowCandidate.name,
      })
    ) {
      zodRejectedCount += 1;
      continue;
    }

    const parsed = Bloque2ProviderFichaSchema.safeParse(rowCandidate);
    if (!parsed.success) {
      zodRejectedCount += 1;
      continue;
    }

    if (v.tier === 'A') eligibleTierA += 1;
    else eligibleTierB += 1;

    validatedRows.push({
      row: parsed.data,
      tier: v.tier,
      nameNorm: normalizeNameKey(v.name),
      provinceNorm: normalizeNameKey(v.province),
    });
  }

  if (bodasNetLeakCount > 0) {
    throw new Error(`ABORT: detected ${bodasNetLeakCount} origin brand leaks before DB write`);
  }

  loadEnvLocal();
  const dbUrl = process.env.DIRECT_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_PRISMA_URL;
  if (!dbUrl) {
    throw new Error('Missing DIRECT_URL / POSTGRES_URL_NON_POOLING for PostgreSQL connection');
  }

  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  let dbCountBefore = 0;
  let dbCountAfter = 0;
  let protectedSkipped = 0;
  let existingSkipped = 0;
  let insertedTierA = 0;
  let insertedTierB = 0;
  let insertedTotal = 0;
  let toInsertTierA = 0;
  let toInsertTierB = 0;

  try {
    const [fichas, profiles] = await Promise.all([
      prisma.providerFicha.findMany({
        select: { key: true, vendorId: true, name: true, province: true, verified: true },
      }),
      prisma.providerProfile.findMany({
        select: { name: true, slug: true, claimStatus: true, claimedAt: true, isVerified: true },
      }),
    ]);

    dbCountBefore = fichas.length;

    const existingKeys = new Set<string>();
    const existingVendorIds = new Set<string>();
    const verifiedVendorIds = new Set<string>();
    const existingNameProv = new Set<string>();
    const verifiedNames = new Set<string>();

    for (const f of fichas) {
      existingKeys.add(f.key);
      if (f.vendorId) {
        const cleanVid = f.vendorId.trim().replace(/^e/i, '');
        existingVendorIds.add(cleanVid);
        if (f.verified) verifiedVendorIds.add(cleanVid);
      }
      if (f.name) {
        const nn = normalizeNameKey(f.name);
        const pn = normalizeNameKey(f.province ?? '');
        existingNameProv.add(`${nn}|${pn}`);
        if (f.verified) verifiedNames.add(nn);
      }
    }

    const protectedProfileNames = new Set<string>();
    for (const p of profiles) {
      const isProtected = p.claimStatus !== 'GHOST_UNCLAIMED' || p.claimedAt !== null || p.isVerified === true;
      if (isProtected && p.name) {
        protectedProfileNames.add(normalizeNameKey(p.name));
      }
    }

    const pendingToInsert: Array<{ row: Bloque2FichaRow; tier: 'A' | 'B' }> = [];
    for (const item of validatedRows) {
      const isProtected =
        protectedProfileNames.has(item.nameNorm) ||
        verifiedVendorIds.has(item.row.vendorId) ||
        verifiedNames.has(item.nameNorm);
      if (isProtected) {
        protectedSkipped += 1;
        continue;
      }

      const alreadyExists =
        existingKeys.has(item.row.key) ||
        existingVendorIds.has(item.row.vendorId) ||
        existingNameProv.has(`${item.nameNorm}|${item.provinceNorm}`);
      if (alreadyExists) {
        existingSkipped += 1;
        continue;
      }

      pendingToInsert.push({ row: item.row, tier: item.tier });
      if (item.tier === 'A') toInsertTierA += 1;
      else toInsertTierB += 1;
    }

    if (apply && pendingToInsert.length > 0) {
      for (let i = 0; i < pendingToInsert.length; i += DB_CHUNK_SIZE) {
        const chunk = pendingToInsert.slice(i, i + DB_CHUNK_SIZE);
        const chunkData = chunk.map((c) => c.row);
        const res = await prisma.providerFicha.createMany({
          data: chunkData,
          skipDuplicates: true,
        });
        insertedTotal += res.count;
        // Track exact Tier A / Tier B split proportional to chunk when full chunk inserts
        if (res.count === chunk.length) {
          for (const c of chunk) {
            if (c.tier === 'A') insertedTierA += 1;
            else insertedTierB += 1;
          }
        }
      }
      dbCountAfter = await prisma.providerFicha.count();
      if (insertedTotal > 0 && insertedTierA === 0 && insertedTierB === 0) {
        // Fallback exact count from DB for this run's tags
        const [cntA, cntB] = await Promise.all([
          prisma.providerFicha.count({ where: { matchMode: 'EXTERNAL_SOURCE_ID_TIER_A' } }),
          prisma.providerFicha.count({ where: { matchMode: 'EXTERNAL_SOURCE_ID_TIER_B' } }),
        ]);
        insertedTierA = cntA;
        insertedTierB = cntB;
      }
    } else {
      dbCountAfter = dbCountBefore;
    }

    const totalTierAInDb = apply
      ? await prisma.providerFicha.count({ where: { matchMode: 'EXTERNAL_SOURCE_ID_TIER_A' } })
      : 0;
    const totalTierBInDb = apply
      ? await prisma.providerFicha.count({ where: { matchMode: 'EXTERNAL_SOURCE_ID_TIER_B' } })
      : 0;

    const report = {
      generatedAt: new Date().toISOString(),
      elapsedSec: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
      mode: apply ? 'APPLY' : 'DRY_RUN',
      httpRequestsMade: 0,
      piiIncluded: false,
      washedUniqueVendors: washed.length,
      bodasNetLeakCount,
      zodRejectedCount,
      tiersEvaluated: {
        eligibleTierA,
        eligibleTierB,
        discardedTierC,
      },
      precedence: {
        protectedSkipped,
        existingSkipped,
      },
      db: {
        dbCountBefore,
        dbCountAfter,
        toInsertTierA,
        toInsertTierB,
        insertedTotal,
        insertedTierA,
        insertedTierB,
        totalTierAInDb,
        totalTierBInDb,
      },
    };

    fs.mkdirSync(path.dirname(reportOutPath), { recursive: true });
    fs.writeFileSync(reportOutPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('[BLOQUE2_FATAL]', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
