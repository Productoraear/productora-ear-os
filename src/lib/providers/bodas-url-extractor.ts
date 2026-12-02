/**
 * ════════════════════════════════════════════════════════════════════════════
 * EXTRACTOR SOBERANO BODAS.NET POR URL — CABALLO DE TROYA (EAR OS S-CLASS)
 * ════════════════════════════════════════════════════════════════════════════
 * Extrae fichas de escaparates públicos (JSON-LD + OpenGraph + DOM Cheerio)
 * aplicando:
 *   1. Guardia Anti-SSRF estricta (solo HTTPS públicos, bloqueo RFC1918/loopback/
 *      link-local/IPv6 privados + validación DNS y saltos de redirección).
 *   2. Cero evasión de CAPTCHA / WAF: si el origen devuelve reto anti-bot
 *      (403/429/503/Cloudflare/CAPTCHA), falla limpiamente con código estructurado.
 *   3. Filtro Anti-Bypass obligatorio: TODOS los textos pasan por
 *      `maskContactInfo()` y `sanitizeCommercialIdentity()`, y el teléfono
 *      público queda canalizado a `CENTRALITA_EAR_OS` (+34 693 693 048).
 *   4. Hidratación directa del Catálogo SSOT de 380 campos y validación estricta
 *      con `ProviderTrojanOnboardingSchema`.
 * ════════════════════════════════════════════════════════════════════════════
 */

import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  maskContactInfo,
  sanitizeCommercialIdentity,
} from '@/lib/security/contact-gate-sanitizer';
import {
  getCategoryFields,
  ProviderTrojanOnboardingSchema,
  type ProviderProfileCategory,
  type ProviderProfileField,
  type ProviderTrojanOnboarding,
} from './trojan-horse-schema';
import type { ProviderFieldDef } from './provider-field-catalog';

export const BODAS_FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECT_HOPS = 3;
const MAX_HTML_BYTES = 5 * 1024 * 1024; // 5 MB max response size
const MAX_GALLERY_URLS = 24;

export const DESKTOP_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** Placeholders estructurales válidos en Zod pendientes de verificación del proveedor en el cockpit. */
export const PENDING_CIF_PLACEHOLDER = 'PENDIENTE-CIF';
export const PENDING_IBAN_PLACEHOLDER = 'ES00PENDIENTEVERIFICACION';

export const CANONICAL_CENTRALITA_E164 = CENTRALITA_EAR_OS.replace(/\s+/g, '');

export type BodasExtractorErrorCode =
  | 'INVALID_URL'
  | 'SSRF_BLOCKED'
  | 'ANTI_BOT_BLOCKED'
  | 'FETCH_TIMEOUT'
  | 'UPSTREAM_ERROR'
  | 'INVALID_HTML';

export class BodasExtractorError extends Error {
  readonly code: BodasExtractorErrorCode;
  readonly httpStatus: number;
  readonly upstreamStatus?: number;

  constructor(
    code: BodasExtractorErrorCode,
    httpStatus: number,
    message: string,
    upstreamStatus?: number,
  ) {
    super(message);
    this.name = 'BodasExtractorError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.upstreamStatus = upstreamStatus;
  }
}

export interface BodasStorefrontMetadata {
  readonly sourceUrl: string;
  readonly address: string | null;
  readonly city: string | null;
  readonly priceRange: string | null;
  readonly ratingValue: number | null;
  readonly reviewCount: number | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly maskedPhone: string;
}

export interface BodasStorefrontExtraction {
  readonly providerSlug: string;
  readonly businessName: string;
  readonly category: ProviderProfileCategory;
  readonly description: string;
  readonly capacityMax: number | null;
  readonly galleryUrls: string[];
  readonly metadata: BodasStorefrontMetadata;
  /** Mapa plano key->string con claves válidas del catálogo SSOT de 380 campos. */
  readonly fieldValues: Record<string, string>;
  /** Payload validado estrictamente con ProviderTrojanOnboardingSchema. */
  readonly onboardingPayload: ProviderTrojanOnboarding;
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 1. GUARDIA ANTI-SSRF ESTRICTA (SOLO HTTPS PÚBLICOS)
 * ───────────────────────────────────────────────────────────────────────────── */

const BLOCKED_HOSTNAMES: ReadonlySet<string> = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

const BLOCKED_HOSTNAME_SUFFIXES: readonly string[] = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
  '.home.arpa',
  '.lan',
  '.corp',
];

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return true;

  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return true;
    const num = Number.parseInt(part, 10);
    if (num < 0 || num > 255) return true;
    octets.push(num);
  }

  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 (RFC 1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC 1918)
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return true; // 6to4 relay
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC 1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast, reserved, broadcast

  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0] ?? '';
  if (normalized.length === 0) return true;

  // Unspecified & loopback
  if (
    normalized === '::' ||
    normalized === '::1' ||
    normalized === '0:0:0:0:0:0:0:0' ||
    normalized === '0:0:0:0:0:0:0:1'
  ) {
    return true;
  }

  // IPv4-mapped IPv6 ::ffff:a.b.c.d or ::ffff:xxxx:xxxx
  const mappedDotted = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(normalized);
  if (mappedDotted?.[1]) {
    return isPrivateIpv4(mappedDotted[1]);
  }
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(normalized);
  if (mappedHex?.[1] && mappedHex[2]) {
    const hi = Number.parseInt(mappedHex[1], 16);
    const lo = Number.parseInt(mappedHex[2], 16);
    const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    return isPrivateIpv4(ipv4);
  }

  // IPv4-compatible IPv6 ::a.b.c.d
  const compatDotted = /^::(\d{1,3}(?:\.\d{1,3}){3})$/.exec(normalized);
  if (compatDotted?.[1]) {
    return isPrivateIpv4(compatDotted[1]);
  }

  // Unique local (fc00::/7), link-local (fe80::/10), site-local (fec0::/10), multicast (ff00::/8)
  if (/^(?:fc|fd|fe[89ab]|fe[cdef]|ff)/i.test(normalized)) {
    return true;
  }

  // Documentation prefix 2001:db8::/32
  if (/^2001:0?db8:/i.test(normalized)) {
    return true;
  }

  return false;
}

export function isPrivateIpAddress(address: string): boolean {
  const clean = address.trim().replace(/^\[|\]$/g, '').split('%')[0] ?? '';
  const family = net.isIP(clean);
  if (family === 4) return isPrivateIpv4(clean);
  if (family === 6) return isPrivateIpv6(clean);
  return false;
}

/**
 * Valida que la URL sea estrictamente `https://` y apunte a un host público válido.
 * Bloquea `http://`, `localhost`, IPs loopback, RFC1918, link-local (`169.254.*`),
 * CGNAT, `::1` y rangos privados IPv6.
 */
export function validatePublicHttpsUrl(rawUrl: string): URL {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    throw new BodasExtractorError('INVALID_URL', 400, 'La URL proporcionada está vacía.');
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > 2048) {
    throw new BodasExtractorError(
      'INVALID_URL',
      400,
      'La URL excede el límite máximo permitido de 2048 caracteres.',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BodasExtractorError('INVALID_URL', 400, 'Formato de URL inválido.');
  }

  if (parsed.protocol !== 'https:') {
    throw new BodasExtractorError(
      'SSRF_BLOCKED',
      400,
      'Solo se permiten URLs públicas con protocolo HTTPS.',
    );
  }

  if (parsed.username.length > 0 || parsed.password.length > 0) {
    throw new BodasExtractorError(
      'SSRF_BLOCKED',
      400,
      'No se permiten credenciales incrustadas en la URL.',
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host.length === 0) {
    throw new BodasExtractorError('INVALID_URL', 400, 'La URL no contiene un dominio válido.');
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    throw new BodasExtractorError(
      'SSRF_BLOCKED',
      400,
      'Dominio interno o local bloqueado por política anti-SSRF.',
    );
  }

  const ipFamily = net.isIP(host);
  if (ipFamily === 4 || ipFamily === 6) {
    if (isPrivateIpAddress(host)) {
      throw new BodasExtractorError(
        'SSRF_BLOCKED',
        400,
        'Dirección IP privada o reservada bloqueada por política anti-SSRF.',
      );
    }
    return parsed;
  }

  // Bloquea hostnames de una sola etiqueta sin TLD público (ej. http://intranet/)
  if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) {
    throw new BodasExtractorError(
      'SSRF_BLOCKED',
      400,
      'El host debe ser un dominio público completamente cualificado (FQDN).',
    );
  }

  return parsed;
}

async function assertPublicDnsResolution(hostname: string): Promise<void> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (net.isIP(cleanHost) !== 0) {
    if (isPrivateIpAddress(cleanHost)) {
      throw new BodasExtractorError(
        'SSRF_BLOCKED',
        400,
        'Dirección IP privada o reservada bloqueada por política anti-SSRF.',
      );
    }
    return;
  }

  let records: { address: string; family: number }[];
  try {
    records = await dns.lookup(cleanHost, { all: true, verbatim: true });
  } catch {
    throw new BodasExtractorError(
      'UPSTREAM_ERROR',
      502,
      `No se pudo resolver el dominio público "${cleanHost}".`,
    );
  }

  if (records.length === 0) {
    throw new BodasExtractorError(
      'UPSTREAM_ERROR',
      502,
      `El dominio "${cleanHost}" no devolvió direcciones IP resolubles.`,
    );
  }

  for (const record of records) {
    if (isPrivateIpAddress(record.address)) {
      throw new BodasExtractorError(
        'SSRF_BLOCKED',
        400,
        'La resolución DNS apunta a una dirección IP privada bloqueada por política anti-SSRF.',
      );
    }
  }
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 2. UTILIDADES DE SANITIZACIÓN ANTI-BYPASS Y NORMALIZACIÓN
 * ───────────────────────────────────────────────────────────────────────────── */

function sanitizeText(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) return '';
  return maskContactInfo(sanitizeCommercialIdentity(collapsed))
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const slice = text.slice(0, Math.max(0, maxLength - 1)).trimEnd();
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > maxLength * 0.65 ? slice.slice(0, lastSpace) : slice;
  return `${cut}…`;
}

function stripDiacritics(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function toProviderSlug(businessName: string, sourceUrl: string): string {
  const fromName = stripDiacritics(businessName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);

  if (fromName.length >= 2 && /^[a-z0-9-]+$/.test(fromName)) {
    return fromName;
  }

  try {
    const parsed = new URL(sourceUrl);
    const segments = parsed.pathname.split('/').filter((s) => s.length > 0);
    const lastSeg = segments[segments.length - 1] ?? 'proveedor-bodas';
    const fromUrl = stripDiacritics(lastSeg.replace(/--e\d+$/i, ''))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 72);
    if (fromUrl.length >= 2 && /^[a-z0-9-]+$/.test(fromUrl)) {
      return fromUrl;
    }
  } catch {
    // Fallback below
  }

  return 'proveedor-escaparate';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(',', '.');
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readStringList(value: unknown): string[] {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? [trimmed] : [];
  }
  if (Array.isArray(value)) {
    const out: string[] = [];
    for (const item of value) {
      const s = readString(item);
      if (s !== null) out.push(s);
    }
    return out;
  }
  return [];
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 3. PARSEO JSON-LD (SOPORTA ARRAYS, @graph Y SUBTIPOS SCHEMA.ORG)
 * ───────────────────────────────────────────────────────────────────────────── */

const TARGET_JSONLD_TYPES: ReadonlySet<string> = new Set([
  'LocalBusiness',
  'Restaurant',
  'EventVenue',
  'FoodEstablishment',
  'MusicGroup',
  'Organization',
]);

const AUXILIARY_JSONLD_TYPES: ReadonlySet<string> = new Set([
  'WeddingVenue',
  'Hotel',
  'LodgingBusiness',
  'Resort',
  'Bakery',
  'BarOrPub',
  'CafeOrCoffeeShop',
  'Caterer',
  'PerformingGroup',
  'EntertainmentBusiness',
  'Florist',
  'Photographer',
  'ProfessionalService',
  'Place',
]);

function normalizeSchemaTypeToken(rawType: string): string {
  const trimmed = rawType.trim();
  const slashIdx = trimmed.lastIndexOf('/');
  const afterSlash = slashIdx >= 0 ? trimmed.slice(slashIdx + 1) : trimmed;
  const colonIdx = afterSlash.lastIndexOf(':');
  return colonIdx >= 0 ? afterSlash.slice(colonIdx + 1) : afterSlash;
}

function extractNodeTypes(node: Record<string, unknown>): string[] {
  const raw = node['@type'];
  return readStringList(raw).map(normalizeSchemaTypeToken);
}

function collectJsonLdNodes(root: unknown, acc: Record<string, unknown>[], depth = 0): void {
  if (depth > 8 || root === null || root === undefined) return;
  if (Array.isArray(root)) {
    for (const item of root) {
      collectJsonLdNodes(item, acc, depth + 1);
    }
    return;
  }
  if (!isRecord(root)) return;

  if (root['@type'] !== undefined) {
    acc.push(root);
  }
  if (root['@graph'] !== undefined) {
    collectJsonLdNodes(root['@graph'], acc, depth + 1);
  }
  if (isRecord(root.mainEntity)) {
    collectJsonLdNodes(root.mainEntity, acc, depth + 1);
  }
  if (isRecord(root.about)) {
    collectJsonLdNodes(root.about, acc, depth + 1);
  }
}

function scoreJsonLdEntity(node: Record<string, unknown>): number {
  const types = extractNodeTypes(node);
  const hasPrimary = types.some((t) => TARGET_JSONLD_TYPES.has(t));
  const hasAuxiliary = types.some((t) => AUXILIARY_JSONLD_TYPES.has(t));
  if (!hasPrimary && !hasAuxiliary) return -1;

  let score = hasPrimary ? 100 : 40;
  // Prefer specific business/venue types over bare Organization
  if (
    types.some((t) =>
      ['Restaurant', 'EventVenue', 'FoodEstablishment', 'MusicGroup', 'LocalBusiness'].includes(t),
    )
  ) {
    score += 30;
  }
  if (readString(node.name)) score += 20;
  if (readString(node.description)) score += 15;
  if (node.address !== undefined) score += 15;
  if (node.aggregateRating !== undefined) score += 12;
  if (node.image !== undefined || node.photo !== undefined) score += 10;
  if (readString(node.priceRange)) score += 8;
  if (node.maximumAttendeeCapacity !== undefined) score += 8;
  return score;
}

interface ParsedJsonLdEntities {
  readonly primary: Record<string, unknown> | null;
  readonly matchedNodes: readonly Record<string, unknown>[];
}

function extractJsonLdEntities($: cheerio.CheerioAPI): ParsedJsonLdEntities {
  const allNodes: Record<string, unknown>[] = [];

  $('script[type="application/ld+json"]').each((_idx, el) => {
    const rawContent = $(el).html();
    if (!rawContent) return;
    const trimmed = rawContent
      .trim()
      .replace(/^<!--/, '')
      .replace(/-->$/, '')
      .trim();
    if (trimmed.length === 0) return;

    try {
      const parsed: unknown = JSON.parse(trimmed);
      collectJsonLdNodes(parsed, allNodes);
    } catch {
      // Ignora bloques JSON-LD malformados en páginas de terceros
    }
  });

  const scored = allNodes
    .map((node) => ({ node, score: scoreJsonLdEntity(node) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score);

  return {
    primary: scored[0]?.node ?? null,
    matchedNodes: scored.map((entry) => entry.node),
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 4. EXTRACCIÓN DE IMÁGENES EN RESOLUCIÓN COMPLETA
 * ───────────────────────────────────────────────────────────────────────────── */

const HARD_EXCLUDED_IMAGE_RE =
  /^(?:data:|blob:|javascript:)|(?:1x1|pixel|spacer|blank\.(?:gif|png)|tracking|favicon|sprite|badge|avatar|\/icons?\/|logo-bodas|\.svg(?:$|\?))/i;

const THUMBNAIL_IMAGE_RE =
  /(?:[/_-]thumb(?:nail)?s?(?:[/_.-]|$)|_t\.(?:jpe?g|png|webp|avif)(?:$|\?)|[?&](?:w|width|h|height|size)=(?:[1-9]\d?|1\d\d|2[0-4]\d)(?:&|$)|\/(?:[1-9]\d|1\d\d|2[0-4]\d)x(?:[1-9]\d|1\d\d|2[0-4]\d)\/|\/s\d{2,3}x\d{2,3}\/)/i;

const CONTACT_BYPASS_URL_RE = /(?:^tel:|wa\.me\/|whatsapp\.com\/send)/i;

function normalizeCandidateImageUrl(raw: string, baseUrl: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (HARD_EXCLUDED_IMAGE_RE.test(trimmed) || CONTACT_BYPASS_URL_RE.test(trimmed)) {
    return null;
  }

  let resolved: URL;
  try {
    resolved = new URL(trimmed, baseUrl);
  } catch {
    return null;
  }

  if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') {
    return null;
  }
  if (resolved.protocol === 'http:') {
    resolved.protocol = 'https:';
  }

  const host = resolved.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTNAMES.has(host) || isPrivateIpAddress(host)) {
    return null;
  }

  const href = resolved.toString();
  if (HARD_EXCLUDED_IMAGE_RE.test(href)) {
    return null;
  }

  return href;
}

function pickBestFromSrcset(srcset: string): string | null {
  const entries = srcset
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  let bestUrl: string | null = null;
  let bestWeight = -1;

  for (const entry of entries) {
    const tokens = entry.split(/\s+/);
    const url = tokens[0];
    if (!url) continue;
    const descriptor = tokens[1] ?? '';
    let weight = 1;
    const widthMatch = /^(\d+)w$/i.exec(descriptor);
    const densityMatch = /^(\d+(?:\.\d+)?)x$/i.exec(descriptor);
    if (widthMatch?.[1]) {
      weight = Number.parseInt(widthMatch[1], 10);
    } else if (densityMatch?.[1]) {
      weight = Math.round(Number.parseFloat(densityMatch[1]) * 1000);
    }

    if (weight > bestWeight) {
      bestWeight = weight;
      bestUrl = url;
    }
  }

  return bestUrl;
}

function collectJsonLdImages(value: unknown, acc: string[]): void {
  if (typeof value === 'string') {
    acc.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectJsonLdImages(item, acc);
    }
    return;
  }
  if (isRecord(value)) {
    const url = readString(value.contentUrl) ?? readString(value.url);
    if (url) acc.push(url);
  }
}

function extractGalleryUrls(
  $: cheerio.CheerioAPI,
  matchedNodes: readonly Record<string, unknown>[],
  sourceUrl: string,
): string[] {
  const rawCandidates: string[] = [];

  // 1. JSON-LD image / photo / photos
  for (const node of matchedNodes) {
    collectJsonLdImages(node.image, rawCandidates);
    collectJsonLdImages(node.photo, rawCandidates);
    collectJsonLdImages(node.photos, rawCandidates);
  }

  // 2. OpenGraph & Twitter cards
  const metaSelectors = [
    'meta[property="og:image:secure_url"]',
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
  ];
  for (const selector of metaSelectors) {
    $(selector).each((_idx, el) => {
      const content = $(el).attr('content');
      if (content) rawCandidates.push(content);
    });
  }

  // 3. DOM <img> & <source> (prioritizing full-res data attributes & highest srcset)
  $('source[srcset]').each((_idx, el) => {
    const srcset = $(el).attr('srcset');
    if (srcset) {
      const best = pickBestFromSrcset(srcset);
      if (best) rawCandidates.push(best);
    }
  });

  $('img').each((_idx, el) => {
    const $el = $(el);
    const widthAttr = Number.parseInt($el.attr('width') ?? '', 10);
    const heightAttr = Number.parseInt($el.attr('height') ?? '', 10);
    if (
      (Number.isFinite(widthAttr) && widthAttr <= 16) ||
      (Number.isFinite(heightAttr) && heightAttr <= 16)
    ) {
      return;
    }

    const fullSrc =
      $el.attr('data-full-src') ??
      $el.attr('data-original') ??
      $el.attr('data-lazy-src') ??
      $el.attr('data-src');
    if (fullSrc) rawCandidates.push(fullSrc);

    const srcset = $el.attr('srcset') ?? $el.attr('data-srcset');
    if (srcset) {
      const best = pickBestFromSrcset(srcset);
      if (best) rawCandidates.push(best);
    }

    const src = $el.attr('src');
    if (src) rawCandidates.push(src);
  });

  const fullResSet = new Set<string>();
  const thumbFallbackSet = new Set<string>();

  for (const candidate of rawCandidates) {
    const normalized = normalizeCandidateImageUrl(candidate, sourceUrl);
    if (!normalized) continue;

    if (THUMBNAIL_IMAGE_RE.test(normalized)) {
      thumbFallbackSet.add(normalized);
    } else {
      fullResSet.add(normalized);
    }
  }

  const chosen = fullResSet.size > 0 ? Array.from(fullResSet) : Array.from(thumbFallbackSet);
  return chosen.slice(0, MAX_GALLERY_URLS);
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 5. EXTRACCIÓN DE DIRECCIÓN, PRECIO, CAPACIDAD, RATING Y CATEGORÍA
 * ───────────────────────────────────────────────────────────────────────────── */

interface ExtractedAddress {
  readonly fullAddress: string | null;
  readonly city: string | null;
  readonly province: string | null;
  readonly postalCode: string | null;
  readonly country: string | null;
  readonly lat: number | null;
  readonly lng: number | null;
}

function extractAddress(
  $: cheerio.CheerioAPI,
  matchedNodes: readonly Record<string, unknown>[],
): ExtractedAddress {
  let street: string | null = null;
  let city: string | null = null;
  let province: string | null = null;
  let postalCode: string | null = null;
  let country: string | null = null;
  let plainAddress: string | null = null;
  let lat: number | null = null;
  let lng: number | null = null;

  for (const node of matchedNodes) {
    const addr = node.address;
    if (typeof addr === 'string' && plainAddress === null) {
      plainAddress = addr.trim();
    } else if (isRecord(addr)) {
      street = street ?? readString(addr.streetAddress);
      city = city ?? readString(addr.addressLocality);
      province = province ?? readString(addr.addressRegion);
      postalCode = postalCode ?? readString(addr.postalCode);
      if (country === null) {
        if (typeof addr.addressCountry === 'string') {
          country = addr.addressCountry.trim();
        } else if (isRecord(addr.addressCountry)) {
          country = readString(addr.addressCountry.name);
        }
      }
    }

    if (lat === null && lng === null && isRecord(node.geo)) {
      const parsedLat = readNumber(node.geo.latitude);
      const parsedLng = readNumber(node.geo.longitude);
      if (
        parsedLat !== null &&
        parsedLng !== null &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLng >= -180 &&
        parsedLng <= 180
      ) {
        lat = parsedLat;
        lng = parsedLng;
      }
    }
  }

  // HTML fallbacks
  if (street === null) {
    street = readString($('[itemprop="streetAddress"]').first().text());
  }
  if (city === null) {
    city = readString($('[itemprop="addressLocality"]').first().text());
  }
  if (province === null) {
    province = readString($('[itemprop="addressRegion"]').first().text());
  }
  if (postalCode === null) {
    postalCode = readString($('[itemprop="postalCode"]').first().text());
  }
  if (plainAddress === null && street === null && city === null) {
    const headingLocation = readString(
      $('[data-testid*="location"], .storefrontHeading__location, .address').first().text(),
    );
    if (headingLocation) {
      plainAddress = headingLocation;
    }
  }

  const sanitizedStreet = street ? sanitizeText(street) : null;
  const sanitizedCity = city ? sanitizeText(city) : null;
  const sanitizedProvince = province ? sanitizeText(province) : null;
  const sanitizedCountry = country ? sanitizeText(country) : null;

  const parts = [
    sanitizedStreet,
    [postalCode?.trim(), sanitizedCity].filter(Boolean).join(' ').trim() || null,
    sanitizedProvince && sanitizedProvince !== sanitizedCity ? sanitizedProvince : null,
  ].filter((p): p is string => Boolean(p && p.length > 0));

  const fullAddress =
    parts.length > 0
      ? sanitizeText(parts.join(', '))
      : plainAddress
        ? sanitizeText(plainAddress)
        : null;

  return {
    fullAddress: fullAddress && fullAddress.length > 0 ? fullAddress : null,
    city: sanitizedCity && sanitizedCity.length > 0 ? sanitizedCity : null,
    province: sanitizedProvince && sanitizedProvince.length > 0 ? sanitizedProvince : null,
    postalCode: postalCode && /^\d{4,10}$/.test(postalCode.trim()) ? postalCode.trim() : null,
    country: sanitizedCountry && sanitizedCountry.length > 0 ? sanitizedCountry : null,
    lat,
    lng,
  };
}

interface ExtractedRating {
  readonly ratingValue: number | null;
  readonly reviewCount: number | null;
}

function extractRating(
  $: cheerio.CheerioAPI,
  matchedNodes: readonly Record<string, unknown>[],
): ExtractedRating {
  let ratingValue: number | null = null;
  let reviewCount: number | null = null;

  for (const node of matchedNodes) {
    if (isRecord(node.aggregateRating)) {
      if (ratingValue === null) {
        const rv = readNumber(node.aggregateRating.ratingValue);
        if (rv !== null && rv >= 0 && rv <= 5) {
          ratingValue = Math.round(rv * 100) / 100;
        }
      }
      if (reviewCount === null) {
        const rc =
          readNumber(node.aggregateRating.reviewCount) ??
          readNumber(node.aggregateRating.ratingCount);
        if (rc !== null && rc >= 0) {
          reviewCount = Math.round(rc);
        }
      }
    }
  }

  if (ratingValue === null) {
    const htmlRating = readNumber($('[itemprop="ratingValue"]').first().text());
    if (htmlRating !== null && htmlRating >= 0 && htmlRating <= 5) {
      ratingValue = Math.round(htmlRating * 100) / 100;
    }
  }
  if (reviewCount === null) {
    const htmlReviews = readNumber($('[itemprop="reviewCount"]').first().text());
    if (htmlReviews !== null && htmlReviews >= 0) {
      reviewCount = Math.round(htmlReviews);
    }
  }

  return { ratingValue, reviewCount };
}

interface ExtractedPriceInfo {
  readonly priceRange: string | null;
  readonly priceFromEur: number | null;
  readonly priceToEur: number | null;
}

function parseNumericEuroPrices(text: string): { from: number | null; to: number | null } {
  const matches = Array.from(
    text.matchAll(/(?:desde\s+)?(\d{1,3}(?:[.\s]\d{3})+|\d{2,6})(?:,\d{1,2})?\s*€/gi),
  );
  const values: number[] = [];
  for (const match of matches) {
    const rawNum = match[1]?.replace(/[.\s]/g, '');
    if (!rawNum) continue;
    const parsed = Number.parseInt(rawNum, 10);
    if (Number.isFinite(parsed) && parsed >= 10 && parsed <= 250_000) {
      values.push(parsed);
    }
  }

  if (values.length === 0) return { from: null, to: null };
  if (values.length === 1) return { from: values[0] ?? null, to: null };
  const sorted = [...values].sort((a, b) => a - b);
  return {
    from: sorted[0] ?? null,
    to: sorted[sorted.length - 1] ?? null,
  };
}

function extractPriceInfo(
  $: cheerio.CheerioAPI,
  matchedNodes: readonly Record<string, unknown>[],
  bodyText: string,
): ExtractedPriceInfo {
  let rawPriceRange: string | null = null;

  for (const node of matchedNodes) {
    const pr = readString(node.priceRange);
    if (pr) {
      rawPriceRange = pr;
      break;
    }
  }

  if (rawPriceRange === null) {
    rawPriceRange = readString(
      $('[data-testid*="price"], .storefrontHeading__price, [itemprop="priceRange"]')
        .first()
        .text(),
    );
  }

  const sanitizedRange = rawPriceRange ? sanitizeText(rawPriceRange) : null;
  const fromRange = sanitizedRange ? parseNumericEuroPrices(sanitizedRange) : { from: null, to: null };
  const fromBody =
    fromRange.from === null ? parseNumericEuroPrices(bodyText) : { from: null, to: null };

  const priceFromEur = fromRange.from ?? fromBody.from;
  const priceToEur = fromRange.to ?? fromBody.to;

  return {
    priceRange:
      sanitizedRange && sanitizedRange.length > 0
        ? sanitizedRange
        : priceFromEur !== null
          ? priceToEur !== null && priceToEur !== priceFromEur
            ? `${priceFromEur}€ - ${priceToEur}€`
            : `Desde ${priceFromEur}€`
          : null,
    priceFromEur,
    priceToEur,
  };
}

interface ExtractedCapacity {
  readonly capacityMin: number | null;
  readonly capacityMax: number | null;
}

function extractCapacity(
  matchedNodes: readonly Record<string, unknown>[],
  bodyText: string,
): ExtractedCapacity {
  let capacityMin: number | null = null;
  let capacityMax: number | null = null;

  for (const node of matchedNodes) {
    const maxCap = readNumber(node.maximumAttendeeCapacity);
    if (maxCap !== null && maxCap >= 10 && maxCap <= 50_000) {
      capacityMax = Math.round(maxCap);
      break;
    }
  }

  // Rango en texto: "de 50 a 350 invitados", "50 - 350 comensales", "entre 40 y 250 personas"
  const rangeRe =
    /(?:de|entre)?\s*(\d{2,4})\s*(?:a|-|–|y|hasta)\s*(\d{2,5})\s*(?:invitados|comensales|personas|pax|asistentes)/i;
  const rangeMatch = rangeRe.exec(bodyText);
  if (rangeMatch?.[1] && rangeMatch[2]) {
    const low = Number.parseInt(rangeMatch[1], 10);
    const high = Number.parseInt(rangeMatch[2], 10);
    if (low >= 10 && high >= low && high <= 50_000) {
      capacityMin = capacityMin ?? low;
      capacityMax = capacityMax ?? high;
    }
  }

  if (capacityMax === null) {
    const singlePatterns: readonly RegExp[] = [
      /(?:aforo\s*(?:m[aá]ximo|total)?|capacidad(?:\s*m[aá]xima)?)\s*(?::|de|para|hasta)?\s*(?:hasta\s*)?(\d{2,5})\s*(?:invitados|comensales|personas|pax)?/i,
      /hasta\s+(\d{2,5})\s*(?:invitados|comensales|personas|pax|asistentes)/i,
      /(\d{2,5})\s*(?:invitados|comensales|pax)\b/i,
    ];
    for (const pattern of singlePatterns) {
      const m = pattern.exec(bodyText);
      if (m?.[1]) {
        const cap = Number.parseInt(m[1], 10);
        if (cap >= 10 && cap <= 50_000) {
          capacityMax = cap;
          break;
        }
      }
    }
  }

  return { capacityMin, capacityMax };
}

function inferProviderCategory(
  sourceUrl: string,
  matchedNodes: readonly Record<string, unknown>[],
  businessName: string,
  description: string,
): ProviderProfileCategory {
  const urlLower = stripDiacritics(sourceUrl).toLowerCase();
  const textCorpus = stripDiacritics(`${businessName} ${description}`).toLowerCase();
  const schemaTypes = matchedNodes.flatMap(extractNodeTypes);

  const scores: Record<ProviderProfileCategory, number> = {
    FINCA_ALQUILER: 0,
    RESTAURANTE_BODA: 0,
    CATERING_BODA: 0,
    MUSICA_DIRECTO: 0,
    FOTOGRAFIA_VIDEO: 0,
    FLORISTERIA_DECORACION: 0,
    WEDDING_PLANNER: 0,
    SERVICIOS_COMPLEMENTARIOS: 1,
  };

  // Señales fuertes por URL (patrones bodas.net y directorios)
  if (/\/(?:fincas|haciendas|cortijos|masias|castillos|palacios|hoteles|espacios)\b/.test(urlLower)) {
    scores.FINCA_ALQUILER += 45;
  }
  if (/\/(?:restaurantes|banquetes|salones-de-boda|asadores)\b/.test(urlLower)) {
    scores.RESTAURANTE_BODA += 45;
  }
  if (/\/catering\b/.test(urlLower)) {
    scores.CATERING_BODA += 45;
  }
  if (/\/(?:musica|djs|orquestas|grupos-musicales|mariachis)\b/.test(urlLower)) {
    scores.MUSICA_DIRECTO += 45;
  }
  if (/\/(?:fotografos|fotografia|video|videografos)\b/.test(urlLower)) {
    scores.FOTOGRAFIA_VIDEO += 45;
  }
  if (/\/(?:floristerias|flores|decoracion)\b/.test(urlLower)) {
    scores.FLORISTERIA_DECORACION += 45;
  }
  if (/\/(?:wedding-planner|organizadores-de-bodas|organizacion)\b/.test(urlLower)) {
    scores.WEDDING_PLANNER += 45;
  }

  // Señales fuertes por @type JSON-LD
  for (const t of schemaTypes) {
    if (t === 'Restaurant' || t === 'FoodEstablishment') scores.RESTAURANTE_BODA += 35;
    if (t === 'Caterer') scores.CATERING_BODA += 40;
    if (t === 'EventVenue' || t === 'WeddingVenue' || t === 'Hotel' || t === 'Resort') {
      scores.FINCA_ALQUILER += 35;
    }
    if (t === 'MusicGroup' || t === 'PerformingGroup') scores.MUSICA_DIRECTO += 45;
    if (t === 'Photographer') scores.FOTOGRAFIA_VIDEO += 45;
    if (t === 'Florist') scores.FLORISTERIA_DECORACION += 45;
  }

  // Señales léxicas ponderadas sobre nombre + descripción
  const keywordSignals: ReadonlyArray<{
    readonly cat: ProviderProfileCategory;
    readonly re: RegExp;
    readonly weight: number;
  }> = [
    { cat: 'RESTAURANTE_BODA', re: /\b(?:restaurante|asador|gastronomia|parrilla|salon de banquetes|menu de boda|comensales|cocina vasca|chef)\b/g, weight: 10 },
    { cat: 'FINCA_ALQUILER', re: /\b(?:finca|cortijo|hacienda|masia|pazo|caserio|castillo|palacio|jardines privados|exclusividad de finca|espacio para bodas)\b/g, weight: 10 },
    { cat: 'CATERING_BODA', re: /\b(?:catering|servicio de catering|cocina a domicilio|showcooking|banquete en finca externa)\b/g, weight: 12 },
    { cat: 'MUSICA_DIRECTO', re: /\b(?:musica en directo|musicos|dj|discomovil|orquesta|banda|mariachi|solista|cuarteto|saxofonista|violinista)\b/g, weight: 12 },
    { cat: 'FOTOGRAFIA_VIDEO', re: /\b(?:fotografo|fotografia|videografo|video de boda|reportaje fotografico|album nupcial|dron)\b/g, weight: 12 },
    { cat: 'FLORISTERIA_DECORACION', re: /\b(?:floristeria|ramo de novia|decoracion floral|centros de mesa|arco floral|ambientacion)\b/g, weight: 12 },
    { cat: 'WEDDING_PLANNER', re: /\b(?:wedding planner|organizacion integral|coordinacion del dia b|protocolo nupcial|diseno de bodas)\b/g, weight: 14 },
  ];

  for (const signal of keywordSignals) {
    const matches = textCorpus.match(signal.re);
    if (matches && matches.length > 0) {
      scores[signal.cat] += Math.min(matches.length, 4) * signal.weight;
    }
  }

  let bestCategory: ProviderProfileCategory = 'SERVICIOS_COMPLEMENTARIOS';
  let bestScore = -1;
  for (const [cat, score] of Object.entries(scores) as [ProviderProfileCategory, number][]) {
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  }

  return bestCategory;
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 6. MAPEO AL CATÁLOGO SSOT DE 380 CAMPOS Y ONBOARDING SCHEMA
 * ───────────────────────────────────────────────────────────────────────────── */

function convertFieldValueForSchema(
  def: ProviderFieldDef,
  rawString: string,
): ProviderProfileField['value'] {
  if (def.type === 'number' || def.type === 'currency' || def.type === 'percent') {
    const num = Number.parseFloat(rawString);
    if (Number.isFinite(num)) return num;
  }
  if (def.type === 'boolean') {
    return rawString === 'true';
  }
  if (def.type === 'list') {
    return rawString
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }
  return rawString;
}

function resolveTipoEspacioOption(
  category: ProviderProfileCategory,
  corpusLower: string,
): string {
  if (/\bhotel\b/.test(corpusLower)) return 'Hotel';
  if (/\bcortijo\b/.test(corpusLower)) return 'Cortijo';
  if (/\bfinca|hacienda|masia|pazo|caserio\b/.test(corpusLower)) return 'Finca';
  if (/\bsalon\b/.test(corpusLower)) return 'Salón';
  if (/\bjardin\b/.test(corpusLower)) return 'Jardín';
  if (category === 'RESTAURANTE_BODA') return 'Restaurante';
  if (category === 'FINCA_ALQUILER') return 'Finca';
  return 'Otro';
}

/**
 * Función pura de extracción desde HTML de un escaparate (estilo bodas.net).
 * No realiza llamadas de red; ideal para pruebas deterministas y pipelines batch.
 */
export function extractBodasStorefrontFromHtml(
  html: string,
  sourceUrl: string,
): BodasStorefrontExtraction {
  if (typeof html !== 'string' || html.trim().length === 0) {
    throw new BodasExtractorError('INVALID_HTML', 422, 'El documento HTML recibido está vacío.');
  }

  const $ = cheerio.load(html);
  const { primary, matchedNodes } = extractJsonLdEntities($);

  // 1. Nombre comercial (sanitizado)
  const rawOgTitle = $('meta[property="og:title"]').attr('content') ?? '';
  const rawTitleTag = $('title').first().text();
  const rawH1 = $('h1').first().text();
  const rawNameCandidate =
    readString(primary?.name) ??
    readString(rawH1) ??
    readString(rawOgTitle.replace(/\s*[-|–—]\s*bodas\.net.*$/i, '')) ??
    readString(rawTitleTag.replace(/\s*[-|–—]\s*bodas\.net.*$/i, '')) ??
    'Proveedor de Eventos';

  const sanitizedBusinessName = truncateText(
    sanitizeText(rawNameCandidate) || 'Proveedor de Eventos',
    160,
  );
  const businessName =
    sanitizedBusinessName.length >= 2 ? sanitizedBusinessName : 'Proveedor de Eventos';

  // 2. Descripción (combinando JSON-LD + meta + bloque descriptivo HTML, todo sanitizado)
  const descriptionParts: string[] = [];
  const pushUniqueDesc = (raw: string | null | undefined): void => {
    const cleaned = sanitizeText(raw);
    if (cleaned.length < 15) return;
    if (descriptionParts.some((existing) => existing.includes(cleaned) || cleaned.includes(existing))) {
      // Si el nuevo fragmento es más completo, sustituimos el más corto
      const shorterIdx = descriptionParts.findIndex((existing) => cleaned.includes(existing));
      if (shorterIdx >= 0 && cleaned.length > (descriptionParts[shorterIdx]?.length ?? 0)) {
        descriptionParts[shorterIdx] = cleaned;
      }
      return;
    }
    descriptionParts.push(cleaned);
  };

  pushUniqueDesc(readString(primary?.description));
  for (const node of matchedNodes) {
    if (node !== primary) {
      pushUniqueDesc(readString(node.description));
    }
  }
  pushUniqueDesc($('meta[property="og:description"]').attr('content'));
  pushUniqueDesc($('meta[name="description"]').attr('content'));
  $(
    '[data-testid*="description"], .storefrontDescription, .storefront-description, .description, article p',
  ).each((_idx, el) => {
    if (descriptionParts.length < 4) {
      pushUniqueDesc($(el).text());
    }
  });

  const description = sanitizeText(descriptionParts.join(' ')) || businessName;
  const shortDescription = truncateText(description, 220);

  // Texto plano del cuerpo (sin scripts/styles) para heurísticas de aforo, precio y amenities
  const $bodyClone = cheerio.load(html);
  $bodyClone('script, style, noscript').remove();
  const visibleBodyText = $bodyClone('body').text().replace(/\s+/g, ' ').trim();
  const sanitizedBodyForSignals = sanitizeText(`${description} ${visibleBodyText}`);

  // 3. Ubicación, Rating, Precio, Aforo y Galería Full-Res
  const addressInfo = extractAddress($, matchedNodes);
  const ratingInfo = extractRating($, matchedNodes);
  const priceInfo = extractPriceInfo($, matchedNodes, sanitizedBodyForSignals);
  const capacityInfo = extractCapacity(matchedNodes, sanitizedBodyForSignals);
  const galleryUrls = extractGalleryUrls($, matchedNodes, sourceUrl);

  // 4. Categoría y Slug
  const category = inferProviderCategory(sourceUrl, matchedNodes, businessName, description);
  const providerSlug = toProviderSlug(businessName, sourceUrl);

  // 5. Hidratación del catálogo SSOT real de ~380 campos para la categoría inferida
  const categoryDefs = getCategoryFields(category);
  const defByKey = new Map<string, ProviderFieldDef>();
  for (const def of categoryDefs) {
    defByKey.set(def.key, def);
  }

  const fieldValues: Record<string, string> = {};
  const setCatalogField = (key: string, value: string | null | undefined, isRawUrl = false): void => {
    if (value === null || value === undefined) return;
    const def = defByKey.get(key);
    if (!def || def.sensitive === true) return;
    const finalValue = isRawUrl ? value.trim() : sanitizeText(value);
    if (finalValue.length === 0) return;
    const bounded =
      typeof def.maxLength === 'number' && def.maxLength > 0
        ? truncateText(finalValue, def.maxLength)
        : finalValue;
    fieldValues[key] = bounded;
  };

  const corpusLower = stripDiacritics(`${businessName} ${description} ${visibleBodyText}`).toLowerCase();
  const syncDateIso = new Date().toISOString().slice(0, 10);

  // Identidad & Contacto (siempre canalizado a Centralita EAR OS)
  setCatalogField('ident.nombre_comercial', businessName);
  setCatalogField('ident.descripcion_corta', shortDescription);
  setCatalogField('ident.descripcion_larga', description);
  setCatalogField('cont.telefono_principal', CENTRALITA_EAR_OS);
  setCatalogField('cont.telefono_whatsapp', CENTRALITA_EAR_OS);
  setCatalogField('cont.acepta_whatsapp', 'true');

  // Ubicación
  setCatalogField('ubic.direccion', addressInfo.fullAddress);
  setCatalogField('ubic.municipio', addressInfo.city);
  setCatalogField('ubic.provincia', addressInfo.province);
  setCatalogField('ubic.cp', addressInfo.postalCode);
  setCatalogField('ubic.pais', addressInfo.country ?? 'España');
  if (addressInfo.lat !== null) setCatalogField('ubic.lat', String(addressInfo.lat));
  if (addressInfo.lng !== null) setCatalogField('ubic.lng', String(addressInfo.lng));
  if (/\bparking|aparcamiento\b/.test(corpusLower)) {
    setCatalogField('ubic.parking_clientes', 'true');
  }

  // Tarifas
  setCatalogField('tar.moneda', 'EUR');
  if (priceInfo.priceFromEur !== null) {
    setCatalogField('tar.tarifa_base_eur', String(priceInfo.priceFromEur));
    setCatalogField('tar.precio_desde_eur', String(priceInfo.priceFromEur));
  }
  if (priceInfo.priceToEur !== null) {
    setCatalogField('tar.precio_hasta_eur', String(priceInfo.priceToEur));
  }
  if (capacityInfo.capacityMin !== null) {
    setCatalogField('tar.pax_minimo', String(capacityInfo.capacityMin));
  }
  if (capacityInfo.capacityMax !== null) {
    setCatalogField('tar.pax_maximo', String(capacityInfo.capacityMax));
  }
  setCatalogField('tar.notas_tarifa', priceInfo.priceRange);

  // Media
  if (galleryUrls.length > 0) {
    setCatalogField('media.galeria_urls', galleryUrls.join('\n'), true);
    setCatalogField('media.fotos_count', String(galleryUrls.length));
  }

  // Escaparate Bodas.net
  setCatalogField('esc.url', sourceUrl, true);
  setCatalogField('esc.ultima_sync', syncDateIso);
  if (ratingInfo.ratingValue !== null) {
    setCatalogField('esc.rating', String(ratingInfo.ratingValue));
  }
  if (ratingInfo.reviewCount !== null) {
    setCatalogField('esc.reviews_count', String(ratingInfo.reviewCount));
  }
  if (capacityInfo.capacityMax !== null) {
    const aforoLabel =
      capacityInfo.capacityMin !== null
        ? `${capacityInfo.capacityMin} - ${capacityInfo.capacityMax} invitados`
        : `Hasta ${capacityInfo.capacityMax} invitados`;
    setCatalogField('esc.aforo_publico', aforoLabel);
  }
  if (/\bceremonia\b/.test(corpusLower)) setCatalogField('esc.ceremonia', 'true');
  if (/\bbanquete|menu\b/.test(corpusLower)) setCatalogField('esc.banquete', 'true');
  if (/\bbarra libre\b/.test(corpusLower)) setCatalogField('esc.barra_libre', 'true');
  if (/\bparking|aparcamiento\b/.test(corpusLower)) setCatalogField('esc.parking', 'true');

  // SEO / Digital
  setCatalogField('dig.seo_title', truncateText(businessName, 120));
  setCatalogField('dig.seo_description', shortDescription);
  if (galleryUrls[0]) {
    setCatalogField('dig.og_image', galleryUrls[0], true);
  }

  // Bloques de categoría (solo se rellenan si existen en el blueprint de la categoría)
  if (defByKey.has('esp.tipo_espacio')) {
    setCatalogField('esp.tipo_espacio', resolveTipoEspacioOption(category, corpusLower));
  }
  if (capacityInfo.capacityMax !== null) {
    setCatalogField('esp.aforo_maximo', String(capacityInfo.capacityMax));
    setCatalogField('esp.aforo_sentados', String(capacityInfo.capacityMax));
  }
  if (/\bparking gratuito|aparcamiento gratuito|parking privado\b/.test(corpusLower)) {
    setCatalogField('esp.parking_gratis', 'true');
  }
  if (/\bceremonia\b/.test(corpusLower) && /\bjardin|exterior\b/.test(corpusLower)) {
    setCatalogField('esp.ceremonia_exterior', 'true');
  }
  if (/\bbanquete\b/.test(corpusLower)) {
    setCatalogField('esp.banquete_sentado', 'true');
  }
  if (/\bplan b|carpa\b/.test(corpusLower)) {
    setCatalogField('esp.plan_b_lluvia', 'true');
  }

  // Gastronomía (en categorías finca / catering / restaurante)
  const servesCuisine = matchedNodes
    .flatMap((n) => readStringList(n.servesCuisine))
    .map((c) => sanitizeText(c))
    .filter((c) => c.length > 0);
  if (servesCuisine.length > 0) {
    setCatalogField('gastro.cocina_tipo', Array.from(new Set(servesCuisine)).join('\n'));
  }
  if (priceInfo.priceFromEur !== null) {
    setCatalogField('gastro.precio_menu_desde_eur', String(priceInfo.priceFromEur));
  }
  if (priceInfo.priceToEur !== null) {
    setCatalogField('gastro.precio_menu_hasta_eur', String(priceInfo.priceToEur));
  }
  if (capacityInfo.capacityMin !== null) {
    setCatalogField('gastro.pax_minimo', String(capacityInfo.capacityMin));
  }
  if (/\bceliac|sin gluten\b/.test(corpusLower)) setCatalogField('gastro.opciones_sin_gluten', 'true');
  if (/\bvegan/.test(corpusLower)) setCatalogField('gastro.opciones_veganas', 'true');
  if (/\bvegetarian/.test(corpusLower)) setCatalogField('gastro.opciones_vegetarianas', 'true');
  if (/\bbarra libre\b/.test(corpusLower)) setCatalogField('gastro.barra_libre', 'true');

  // 6. Ensamblaje y validación estricta con ProviderTrojanOnboardingSchema
  const nowIso = new Date().toISOString();
  const fields: ProviderProfileField[] = [];
  for (const [key, stringValue] of Object.entries(fieldValues)) {
    const def = defByKey.get(key);
    if (!def) continue;
    fields.push({
      key: def.key,
      category,
      publicVisible: def.sensitive === true ? false : (def.publicVisible ?? false),
      sensitive: def.sensitive ?? false,
      label: def.label,
      value: convertFieldValueForSchema(def, stringValue),
      verifiedByAdmin: false,
      updatedAt: nowIso,
    });
  }

  const onboardingPayload = ProviderTrojanOnboardingSchema.parse({
    providerSlug,
    businessName,
    cifNif: PENDING_CIF_PLACEHOLDER,
    contactPhone: CANONICAL_CENTRALITA_E164,
    billingIban: PENDING_IBAN_PLACEHOLDER,
    membershipTier: 'DIRECTORY_UNCLAIMED',
    acceptsAntiFraudPolicy: true,
    fields,
  });

  return {
    providerSlug: onboardingPayload.providerSlug,
    businessName: onboardingPayload.businessName,
    category,
    description,
    capacityMax: capacityInfo.capacityMax,
    galleryUrls,
    metadata: {
      sourceUrl,
      address: addressInfo.fullAddress,
      city: addressInfo.city,
      priceRange: priceInfo.priceRange,
      ratingValue: ratingInfo.ratingValue,
      reviewCount: ratingInfo.reviewCount,
      latitude: addressInfo.lat,
      longitude: addressInfo.lng,
      maskedPhone: CENTRALITA_EAR_OS,
    },
    fieldValues,
    onboardingPayload,
  };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 7. DETECCIÓN LIMPIA DE RETOS ANTI-BOT (SIN EVASIÓN NI BYPASS) + FETCH SEGURO
 * ───────────────────────────────────────────────────────────────────────────── */

const CHALLENGE_TITLE_RE =
  /<title[^>]*>[^<]*(?:just a moment|attention required|access denied|verify you are human|are you a robot|security check|ddos-guard|bot protection|pardon our interruption)[^<]*<\/title>/i;

const CHALLENGE_BODY_RE =
  /cf-browser-verification|__cf_chl_opt|\/cdn-cgi\/challenge-platform|px-captcha|geo\.captcha-delivery\.com|cf-turnstile-response/i;

export function detectAntiBotChallenge(
  status: number,
  headers: Headers,
  htmlSample: string,
): string | null {
  const cfMitigated = headers.get('cf-mitigated')?.toLowerCase() ?? '';
  if (cfMitigated.includes('challenge')) {
    return 'El sitio de destino devolvió un reto anti-bot Cloudflare (cf-mitigated).';
  }

  if (status === 403 || status === 429 || status === 503 || (status >= 520 && status <= 526)) {
    return `El servidor de destino bloqueó la descarga automática (HTTP ${status} / protección anti-bot).`;
  }

  if (CHALLENGE_TITLE_RE.test(htmlSample)) {
    return 'La página devolvió una pantalla de verificación anti-bot / CAPTCHA.';
  }

  // Solo si hay marcador WAF fuerte Y NO existe JSON-LD de negocio estructurado
  if (CHALLENGE_BODY_RE.test(htmlSample) && !htmlSample.includes('application/ld+json')) {
    return 'La página devolvió un reto de verificación anti-bot (WAF/CAPTCHA).';
  }

  return null;
}

async function readResponseTextBounded(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return await response.text();
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw new BodasExtractorError(
        'INVALID_HTML',
        422,
        'La respuesta HTML del escaparate supera el límite seguro de 5 MB.',
      );
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

/**
 * Descarga con seguridad (anti-SSRF + validación DNS + timeout 10s + sin bypass anti-bot)
 * y extrae la ficha completa del escaparate.
 */
export async function fetchAndExtractBodasStorefront(
  rawUrl: string,
): Promise<BodasStorefrontExtraction> {
  let currentUrl = validatePublicHttpsUrl(rawUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BODAS_FETCH_TIMEOUT_MS);

  try {
    let response: Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
      await assertPublicDnsResolution(currentUrl.hostname);

      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': DESKTOP_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
          'Cache-Control': 'no-cache',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new BodasExtractorError(
            'UPSTREAM_ERROR',
            502,
            `Redirección HTTP ${response.status} sin cabecera Location.`,
            response.status,
          );
        }
        if (hop === MAX_REDIRECT_HOPS) {
          throw new BodasExtractorError(
            'UPSTREAM_ERROR',
            502,
            'El destino excedió el máximo de redirecciones permitidas.',
            response.status,
          );
        }
        const resolvedNext = new URL(location, currentUrl).toString();
        currentUrl = validatePublicHttpsUrl(resolvedNext);
        continue;
      }

      break;
    }

    if (!response) {
      throw new BodasExtractorError('UPSTREAM_ERROR', 502, 'No se recibió respuesta del destino.');
    }

    const html = await readResponseTextBounded(response, MAX_HTML_BYTES);

    const antiBotReason = detectAntiBotChallenge(response.status, response.headers, html.slice(0, 16_384));
    if (antiBotReason !== null) {
      throw new BodasExtractorError(
        'ANTI_BOT_BLOCKED',
        422,
        `${antiBotReason} EAR OS no elude CAPTCHAs ni retos de seguridad; rellene la ficha manualmente o pegue otro escaparate público.`,
        response.status,
      );
    }

    if (!response.ok) {
      throw new BodasExtractorError(
        'UPSTREAM_ERROR',
        502,
        `El escaparate devolvió un error HTTP ${response.status}.`,
        response.status,
      );
    }

    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    if (
      contentType.length > 0 &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml') &&
      !contentType.includes('text/plain')
    ) {
      throw new BodasExtractorError(
        'INVALID_HTML',
        422,
        `El recurso no es un documento HTML válido (Content-Type: ${contentType}).`,
      );
    }

    return extractBodasStorefrontFromHtml(html, currentUrl.toString());
  } catch (error: unknown) {
    if (error instanceof BodasExtractorError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new BodasExtractorError(
        'FETCH_TIMEOUT',
        502,
        `Tiempo de espera agotado (${BODAS_FETCH_TIMEOUT_MS} ms) al consultar el escaparate.`,
      );
    }
    throw new BodasExtractorError(
      'UPSTREAM_ERROR',
      502,
      'Error de red al conectar con el escaparate externo.',
    );
  } finally {
    clearTimeout(timer);
  }
}
