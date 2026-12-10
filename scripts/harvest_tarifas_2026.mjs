#!/usr/bin/env node
/**
 * BLOQUE C — EXTRACTOR DE TARIFAS OFICIALES 2025-2026 v2.0 (HTML + PDF + JSON-LD)
 * Uso: node scripts/harvest_tarifas_2026.mjs --limit=40 --categories=finca,catering
 *
 * Mejoras v2.0:
 * - Soporte PDF interno (máx. 5 MB, máx. 2 PDFs/web, descompresión FlateDecode nativa con node:zlib).
 * - Soporte JSON-LD (Offer, PriceSpecification, priceRange) y patrones reales ES.
 * - Clasificación estricta de priceUnit: PAX | EVENTO | HORA | PACK.
 * - Filtro anti-parking (DOMINIO_APARCADO) y exclusión automática de TAXONOMY_INTRUDERS_REPORT.json.
 * - Cero modificación de PostgreSQL, public/data/providers/ ni ear-os-ssot.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PROVIDERS_DIR = path.join(ROOT, 'public', 'data', 'providers');
const MANIFEST_PATH = path.join(PROVIDERS_DIR, 'manifest.json');
const REPORTS_DIR = path.join(ROOT, 'reports');
const INTRUDERS_JSON = path.join(REPORTS_DIR, 'TAXONOMY_INTRUDERS_REPORT.json');

const ARGV = process.argv.slice(2);
const limitArg = ARGV.find((a) => a.startsWith('--limit='));
const catArg = ARGV.find((a) => a.startsWith('--categories='));
const outPrefixArg = ARGV.find((a) => a.startsWith('--out-prefix='));
const concArg = ARGV.find((a) => a.startsWith('--concurrency='));
const IS_ALL = limitArg?.split('=')[1]?.toLowerCase() === 'all';
const TOTAL_LIMIT = IS_ALL
  ? Number.POSITIVE_INFINITY
  : limitArg
    ? Math.max(2, Number.parseInt(limitArg.split('=')[1], 10) || 40)
    : 40;
const CONCURRENCY = concArg ? Math.max(1, Math.min(16, Number.parseInt(concArg.split('=')[1], 10) || 4)) : 4;
const CATEGORIES = catArg
  ? catArg
      .split('=')[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  : ['finca', 'catering'];

const OUT_PREFIX = outPrefixArg ? outPrefixArg.split('=')[1].trim() : `TARIFAS_2026_V2_PILOTO_${TOTAL_LIMIT}`;
const JSONL_PATH = path.join(REPORTS_DIR, `${OUT_PREFIX}.jsonl`);
const SUMMARY_MD_PATH = path.join(
  REPORTS_DIR,
  outPrefixArg ? `${OUT_PREFIX}_RESUMEN.md` : 'TARIFAS_2026_V2_PILOTO_RESUMEN.md',
);

const SOCIAL_HOSTS = [
  'instagram.com',
  'facebook.com',
  'fb.com',
  'tiktok.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'youtu.be',
];

const PARKING_RE =
  /(domain\s+is\s+for\s+sale|buy\s+this\s+domain|sedoparking|hugedomains|dan\.com|dominio\s+en\s+venta|este\s+dominio\s+est[aá]\s+aparcado|parkingcrew|afternic|bodis\.com|apache2?\s+ubuntu\s+default\s+page|plesk\s+default\s+page|web\s+en\s+construcci[oó]n|site\s+not\s+found|account\s+suspended)/i;

const MAX_PDF_BYTES = 5 * 1024 * 1024;
const USER_AGENT =
  'EAR-OS-TarifasAuditor/2.0 (+https://www.productoraear.com; contacto@productoraear.com)';

function normalizeUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^www\./i.test(trimmed)) return `https://${trimmed}`;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

function isSocialUrl(urlStr) {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return SOCIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function getWebUrl(rec) {
  const candidates = [rec.website, rec.web, rec.url, rec.contact?.website, rec.contact?.web];
  for (const c of candidates) {
    const u = normalizeUrl(c);
    if (u && !isSocialUrl(u)) return u;
  }
  return null;
}

function getInheritedPrice(rec) {
  const candidates = [rec.basePrice, rec.price, rec.tarifa, rec.precio, rec.priceEur];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
    if (typeof val === 'string' && /\d/.test(val)) {
      const n = Number.parseFloat(val.replace(/[^\d.,]/g, '').replace(',', '.'));
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return null;
}

function loadIntruderSlugs() {
  if (!fs.existsSync(INTRUDERS_JSON)) return new Set();
  try {
    const data = JSON.parse(fs.readFileSync(INTRUDERS_JSON, 'utf8'));
    return new Set(data.intruderSlugs ?? []);
  } catch {
    return new Set();
  }
}

function pickPilotRecords() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const intruderSet = loadIntruderSlugs();
  const perCategory = Number.isFinite(TOTAL_LIMIT)
    ? Math.max(1, Math.floor(TOTAL_LIMIT / CATEGORIES.length))
    : Number.POSITIVE_INFINITY;
  const picked = [];

  for (const cat of CATEGORIES) {
    const chunks = manifest[cat]?.chunks ?? [];
    const selected = [];
    const seenDomains = new Set();

    for (const chunkName of chunks) {
      if (selected.length >= perCategory) break;
      const chunkPath = path.join(PROVIDERS_DIR, chunkName);
      if (!fs.existsSync(chunkPath)) continue;
      const raw = JSON.parse(fs.readFileSync(chunkPath, 'utf8'));
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(raw.providers)
          ? raw.providers
          : Array.isArray(raw.items)
            ? raw.items
            : [];

      for (const rec of list) {
        if (selected.length >= perCategory) break;
        const slug = String(rec.slug ?? rec.id ?? '');
        if (!slug || intruderSet.has(slug)) continue;
        if (/edwin|agudelo|e78903|otzarreta|ezkertza/i.test(slug)) continue;
        const webUrl = getWebUrl(rec);
        if (!webUrl) continue;
        // Evitar repetir exactamente el mismo dominio en la muestra piloto
        let host = '';
        try {
          host = new URL(webUrl).hostname.toLowerCase().replace(/^www\./, '');
        } catch {
          continue;
        }
        if (seenDomains.has(host)) continue;
        seenDomains.add(host);

        selected.push({
          providerId: String(rec.id ?? slug),
          slug,
          name: String(rec.name ?? rec.title ?? slug),
          category: cat,
          inheritedPriceEur: getInheritedPrice(rec),
          webUrl,
        });
      }
    }
    picked.push(...selected);
  }
  return picked;
}

async function fetchPageWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9',
      },
    });
    if (!res.ok) {
      return { ok: false, status: res.status, finalUrl: res.url || url, html: '' };
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('html') && !ct.includes('text') && !ct.includes('xml')) {
      return { ok: false, status: res.status, finalUrl: res.url || url, html: '' };
    }
    const html = (await res.text()).slice(0, 450000);
    const lastModified = res.headers.get('last-modified') || null;
    return { ok: true, status: res.status, finalUrl: res.url || url, html, lastModified };
  } catch (err) {
    return { ok: false, status: 0, finalUrl: url, html: '', lastModified: null, error: String(err?.message ?? err) };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPdfTextWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/pdf,*/*;q=0.8' },
    });
    if (!res.ok) return null;
    const cl = Number.parseInt(res.headers.get('content-length') || '0', 10);
    if (Number.isFinite(cl) && cl > MAX_PDF_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_PDF_BYTES) return null;
    if (!buf.subarray(0, 5).toString('ascii').startsWith('%PDF-')) return null;
    const lastModified = res.headers.get('last-modified') || null;
    return { text: extractTextFromPdfBuffer(buf), lastModified };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Extractor ligero de texto PDF sin dependencias externas:
 * descomprime streams FlateDecode con node:zlib y extrae literales (...) de operadores Tj/TJ.
 */
function extractTextFromPdfBuffer(buf) {
  const latin = buf.toString('latin1');
  const chunks = [];

  // 1) Extraer streams descomprimidos
  let pos = 0;
  let streamCount = 0;
  while (pos < latin.length && streamCount < 60) {
    const start = latin.indexOf('stream', pos);
    if (start === -1) break;
    const end = latin.indexOf('endstream', start + 6);
    if (end === -1) break;
    streamCount++;
    let dataStart = start + 6;
    if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2;
    else if (latin[dataStart] === '\n') dataStart += 1;

    const rawSlice = buf.subarray(dataStart, end);
    let textChunk = '';
    try {
      const inflated = zlib.inflateSync(rawSlice);
      textChunk = inflated.toString('latin1');
    } catch {
      textChunk = rawSlice.toString('latin1');
    }

    // Extraer literales entre paréntesis (...) típicos de PDF
    const litMatches = textChunk.match(/\(([^()\\]{2,180})\)/g);
    if (litMatches) {
      for (const m of litMatches) {
        const inner = m.slice(1, -1).replace(/[^\x20-\x7E\xA0-\xFF€]/g, ' ');
        if (/[A-Za-z0-9€]/.test(inner)) chunks.push(inner);
      }
    }
    pos = end + 9;
  }

  return chunks.join(' ').replace(/\s+/g, ' ').slice(0, 200000);
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&euro;/gi, '€')
    .replace(/&#8364;/gi, '€')
    .replace(/\s+/g, ' ')
    .trim();
}

const ECOMMERCE_OR_TRAVEL_RE =
  /(carrito|a[ñn]adir\s+al\s+carrito|botella|estuche|env[ií]o|vuelo|circuito|crucero|noche\s+de\s+hotel|alojamiento|habitaci[oó]n|estancia|escapada)/i;
const EVENT_PRICE_CONTEXT_RE =
  /(men[uú]|banquete|boda|catering|cubierto|evento|c[oó]ctel|pack)/i;

function parseLastModifiedIso(lastMod) {
  if (!lastMod) return null;
  const d = new Date(lastMod);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function extractEvidenceMeta(rawSource, plainText, snippet, sourceType, lastModifiedHeader) {
  // 1) Fecha explícita en el propio bloque de precio
  const snippetYear = snippet.match(/\b(2026|2025)\b/);
  if (snippetYear) {
    return {
      evidenceDate: snippetYear[1],
      vigenciaSource: sourceType === 'PDF' ? 'PDF_METADATA' : 'TEXTO_PRECIO',
    };
  }

  // 2) PDF metadata / texto del PDF
  if (sourceType === 'PDF') {
    const pdfYear = plainText.match(/\b(2026|2025)\b/);
    if (pdfYear) return { evidenceDate: pdfYear[1], vigenciaSource: 'PDF_METADATA' };
    const lmIso = parseLastModifiedIso(lastModifiedHeader);
    if (lmIso && Number.parseInt(lmIso.slice(0, 4), 10) >= 2025) {
      return { evidenceDate: lmIso, vigenciaSource: 'PDF_METADATA' };
    }
  }

  // 3) Meta / JSON-LD / Copyright footer / HTTP Last-Modified >= 2025
  const hasEventContext = EVENT_PRICE_CONTEXT_RE.test(snippet);
  const metaMatch = rawSource.match(
    /(?:article:modified_time|dateModified|datePublished|og:updated_time)[^>]*content=["'](\d{4}-\d{2}-\d{2})/i,
  );
  if (metaMatch) {
    const y = Number.parseInt(metaMatch[1].slice(0, 4), 10);
    return {
      evidenceDate: metaMatch[1],
      vigenciaSource: y >= 2025 && hasEventContext ? 'FOOTER_O_HEADER_2025_2026' : null,
    };
  }

  const ldDate = rawSource.match(/"(?:dateModified|datePublished|priceValidUntil)"\s*:\s*"(\d{4}-\d{2}-\d{2})"/i);
  if (ldDate) {
    const y = Number.parseInt(ldDate[1].slice(0, 4), 10);
    return {
      evidenceDate: ldDate[1],
      vigenciaSource: y >= 2025 ? 'TEXTO_PRECIO' : null,
    };
  }

  const copyrightMatch = plainText.match(/(?:copyright|©)\s*(?:20\d{2}\s*[-–]\s*)?(202[56])\b/i);
  if (copyrightMatch && hasEventContext) {
    return { evidenceDate: copyrightMatch[1], vigenciaSource: 'FOOTER_O_HEADER_2025_2026' };
  }

  const lmIso = parseLastModifiedIso(lastModifiedHeader);
  if (lmIso && Number.parseInt(lmIso.slice(0, 4), 10) >= 2025 && hasEventContext) {
    return { evidenceDate: lmIso, vigenciaSource: 'FOOTER_O_HEADER_2025_2026' };
  }

  const olderYear = plainText.match(/\b(202[0-4]|201[5-9])\b/);
  if (olderYear) return { evidenceDate: olderYear[1], vigenciaSource: null };
  return { evidenceDate: null, vigenciaSource: null };
}

function detectUnit(snippet, category) {
  const s = snippet.toLowerCase();
  if (/(\/\s*(pax|persona|pers\.?|comensal|invitado)|por\s+(persona|pax|comensal|invitado)|men[uú]\s+desde|cubierto)/i.test(s)) {
    return 'PAX';
  }
  if (/(\/\s*h(?:ora)?\b|por\s+hora)/i.test(s)) return 'HORA';
  if (/\b(pack|paquete|tarifa\s+pack)\b/i.test(s)) return 'PACK';
  if (category === 'catering') return 'PAX';
  return 'EVENTO';
}

function extractPricesFromContent(rawHtml, plainText, category) {
  const found = [];

  // 1) JSON-LD Offer / PriceSpecification / priceRange numérico
  if (rawHtml) {
    const ldMatches = rawHtml.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) || [];
    for (const block of ldMatches) {
      const inner = block.replace(/<[^>]+>/g, '').trim();
      const numMatches = [
        ...inner.matchAll(/"(?:price|lowPrice|highPrice|priceRange)"\s*:\s*"?(\d{2,5}(?:[.,]\d{1,2})?)"?/g),
      ];
      for (const m of numMatches) {
        const val = Number.parseFloat(m[1].replace(',', '.'));
        if (Number.isFinite(val) && val >= 20 && val <= 50000) {
          const snippet = inner
            .slice(Math.max(0, (m.index ?? 0) - 60), (m.index ?? 0) + 120)
            .replace(/\s+/g, ' ');
          found.push({ value: val, snippet, unit: detectUnit(snippet, category) });
        }
      }
    }
  }

  // 2) Patrones explícitos ES (menú desde X €, desde X €/persona, pack X €, tarifa X €, X €)
  const euroRegex =
    /(?:(?:men[uú]|tarifa|pack|desde|precio|cubierto)\s+(?:desde\s+)?)?(\d{1,2}(?:\.\d{3})|\d{2,5})(?:[.,](\d{1,2}))?\s*(?:€|eur\b)(?:\s*\/\s*(?:persona|pax|comensal|invitado|hora|h))?/gi;
  for (const m of plainText.matchAll(euroRegex)) {
    const intPart = m[1].replace(/\./g, '');
    const decPart = m[2] ? `.${m[2]}` : '';
    const val = Number.parseFloat(`${intPart}${decPart}`);
    if (!Number.isFinite(val) || val < 20 || val > 50000) continue;
    const idx = m.index ?? 0;
    const snippet = plainText.slice(Math.max(0, idx - 80), idx + 110).trim();
    if (/c\.?p\.?|tel[eé]fono|m[²2]\b|c[oó]digo\s+postal/i.test(snippet)) continue;
    // Filtro anti-ecommerce y anti-viajes (salvo mención explícita a evento/boda/catering/menú)
    if (ECOMMERCE_OR_TRAVEL_RE.test(snippet) && !EVENT_PRICE_CONTEXT_RE.test(snippet)) continue;
    found.push({ value: val, snippet, unit: detectUnit(snippet, category) });
    if (found.length >= 15) break;
  }

  if (found.length === 0) return null;
  const values = found.map((f) => f.value);
  return {
    priceMinEur: Math.min(...values),
    priceMaxEur: Math.max(...values),
    priceUnit: found[0].unit,
    rawEvidenceText: found[0].snippet.slice(0, 200),
  };
}

function findLinks(baseUrl, html) {
  const subpages = [];
  const pdfs = [];
  const externalDocs = [];
  const origin = new URL(baseUrl).origin;
  const hrefRegex = /href=["']([^"'#]+)["']/gi;

  for (const m of html.matchAll(hrefRegex)) {
    const href = m[1].trim();
    if (!href || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) continue;
    let abs = '';
    try {
      abs = new URL(href, baseUrl).href;
    } catch {
      continue;
    }
    if (/(drive\.google\.com|dropbox\.com|issuu\.com)/i.test(abs)) {
      if (!externalDocs.includes(abs)) externalDocs.push(abs);
      continue;
    }
    if (/\.pdf(\?.*)?$/i.test(abs)) {
      if (abs.startsWith(origin)) {
        if (/(menu|menú|boda|tarifa|precio|dossier|evento|pack|banquete|celebracion)/i.test(abs) && !pdfs.includes(abs)) {
          pdfs.push(abs);
        }
      } else if (!externalDocs.includes(abs)) {
        externalDocs.push(abs);
      }
      continue;
    }
    if (!abs.startsWith(origin) || abs === baseUrl) continue;
    if (/(bodas?|banquetes?|eventos?|celebraciones?|men[uú]s?|tarifas?|precios?|dossier|pack|catering)/i.test(abs)) {
      if (!subpages.includes(abs)) subpages.push(abs);
    }
  }
  return { subpages: subpages.slice(0, 3), pdfs: pdfs.slice(0, 2), externalDocs: externalDocs.slice(0, 5) };
}

async function auditOne(item) {
  const retrievedAt = new Date().toISOString();
  if (isSocialUrl(item.webUrl)) {
    return {
      providerId: item.providerId,
      slug: item.slug,
      name: item.name,
      category: item.category,
      inheritedPriceEur: item.inheritedPriceEur,
      status: 'RED_SOCIAL_BLOQUEADA',
      sourceType: 'SOCIAL',
      priceMinEur: null,
      priceMaxEur: null,
      priceUnit: null,
      rawEvidenceText: 'URL de red social bloqueada por login.',
      sourceUrl: item.webUrl,
      evidenceDate: null,
      retrievedAt,
      evidenceYearVerified: false,
    };
  }

  const home = await fetchPageWithTimeout(item.webUrl, 10000);
  if (!home.ok) {
    return {
      providerId: item.providerId,
      slug: item.slug,
      name: item.name,
      category: item.category,
      inheritedPriceEur: item.inheritedPriceEur,
      status: 'INACCESIBLE',
      sourceType: 'HTML',
      priceMinEur: null,
      priceMaxEur: null,
      priceUnit: null,
      rawEvidenceText: home.error ? `Error: ${home.error.slice(0, 120)}` : `HTTP ${home.status}`,
      sourceUrl: item.webUrl,
      evidenceDate: null,
      retrievedAt,
      evidenceYearVerified: false,
    };
  }

  const homePlain = stripHtml(home.html);
  if (PARKING_RE.test(homePlain) && homePlain.length < 3500) {
    return {
      providerId: item.providerId,
      slug: item.slug,
      name: item.name,
      category: item.category,
      inheritedPriceEur: item.inheritedPriceEur,
      status: 'DOMINIO_APARCADO',
      sourceType: 'HTML',
      priceMinEur: null,
      priceMaxEur: null,
      priceUnit: null,
      rawEvidenceText: 'Dominio aparcado, en venta o página por defecto.',
      sourceUrl: home.finalUrl,
      evidenceDate: null,
      retrievedAt,
      evidenceYearVerified: false,
    };
  }

  const { subpages, pdfs, externalDocs } = findLinks(home.finalUrl, home.html);
  const sourcesToCheck = [
    { type: 'HTML', url: home.finalUrl, html: home.html, plain: homePlain, lastModified: home.lastModified },
  ];

  for (const subUrl of subpages) {
    const sub = await fetchPageWithTimeout(subUrl, 10000);
    if (sub.ok) {
      sourcesToCheck.push({
        type: 'HTML',
        url: sub.finalUrl,
        html: sub.html,
        plain: stripHtml(sub.html),
        lastModified: sub.lastModified,
      });
      const nested = findLinks(sub.finalUrl, sub.html);
      for (const p of nested.pdfs) {
        if (pdfs.length < 2 && !pdfs.includes(p)) pdfs.push(p);
      }
      for (const d of nested.externalDocs) {
        if (externalDocs.length < 5 && !externalDocs.includes(d)) externalDocs.push(d);
      }
    }
  }

  for (const pdfUrl of pdfs.slice(0, 2)) {
    const pdfRes = await fetchPdfTextWithTimeout(pdfUrl, 10000);
    if (pdfRes && pdfRes.text && pdfRes.text.length > 30) {
      sourcesToCheck.push({
        type: 'PDF',
        url: pdfUrl,
        html: '',
        plain: pdfRes.text,
        lastModified: pdfRes.lastModified,
      });
    }
  }

  for (const src of sourcesToCheck) {
    const extracted = extractPricesFromContent(src.html, src.plain, item.category);
    if (extracted) {
      const { evidenceDate, vigenciaSource } = extractEvidenceMeta(
        src.html,
        src.plain,
        extracted.rawEvidenceText,
        src.type,
        src.lastModified,
      );
      const yearNum = evidenceDate ? Number.parseInt(evidenceDate.slice(0, 4), 10) : 0;
      const evidenceYearVerified = Boolean(vigenciaSource) && Number.isFinite(yearNum) && yearNum >= 2025;
      const status = evidenceYearVerified
        ? 'VERIFICADO_2025_2026'
        : yearNum > 0 && yearNum < 2025
          ? 'DESACTUALIZADO_PRE_2025'
          : 'TARIFA_WEB_VIVA_SIN_FECHA';
      return {
        providerId: item.providerId,
        slug: item.slug,
        name: item.name,
        category: item.category,
        inheritedPriceEur: item.inheritedPriceEur,
        status,
        sourceType: src.type,
        vigenciaSource,
        pdfsFoundCount: pdfs.length,
        externalDocsCount: externalDocs.length,
        priceMinEur: extracted.priceMinEur,
        priceMaxEur: extracted.priceMaxEur,
        priceUnit: extracted.priceUnit,
        rawEvidenceText: extracted.rawEvidenceText,
        sourceUrl: src.url,
        evidenceDate,
        retrievedAt,
        evidenceYearVerified,
      };
    }
  }

  const fallbackMeta = extractEvidenceMeta(home.html, homePlain, '', 'HTML', home.lastModified);
  return {
    providerId: item.providerId,
    slug: item.slug,
    name: item.name,
    category: item.category,
    inheritedPriceEur: item.inheritedPriceEur,
    status: 'SOLO_CONSULTA',
    sourceType: pdfs.length > 0 ? 'HTML+PDF' : 'HTML',
    vigenciaSource: null,
    pdfsFoundCount: pdfs.length,
    externalDocsCount: externalDocs.length,
    priceMinEur: null,
    priceMaxEur: null,
    priceUnit: null,
    rawEvidenceText: 'Web accesible sin tarifas numéricas públicas de eventos en HTML ni PDFs internos.',
    sourceUrl: home.finalUrl,
    evidenceDate: fallbackMeta.evidenceDate,
    retrievedAt,
    evidenceYearVerified: false,
  };
}

async function runPool(items, concurrency = 4) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await auditOne(items[idx]);
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

async function main() {
  const items = pickPilotRecords();
  console.log(`HARVEST_START totalTargets=${items.length} categories=${CATEGORIES.join(',')} concurrency=${CONCURRENCY}`);
  const results = await runPool(items, CONCURRENCY);

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(JSONL_PATH, results.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

  const counts = {};
  const byCategory = {};
  let pdfHits = 0;
  let sitesWithInternalPdfs = 0;
  let sitesWithExternalDocs = 0;
  for (const r of results) {
    counts[r.status] = (counts[r.status] ?? 0) + 1;
    if (!byCategory[r.category]) byCategory[r.category] = { total: 0 };
    byCategory[r.category].total += 1;
    byCategory[r.category][r.status] = (byCategory[r.category][r.status] ?? 0) + 1;
    if (r.sourceType === 'PDF' && r.priceMinEur !== null) pdfHits++;
    if ((r.pdfsFoundCount ?? 0) > 0) sitesWithInternalPdfs++;
    if ((r.externalDocsCount ?? 0) > 0) sitesWithExternalDocs++;
  }

  const lines = [
    `# Resumen Extracción de Tarifas 2025-2026 (${OUT_PREFIX} · ${results.length} webs: ${CATEGORIES.join(', ')})`,
    `- **Fecha UTC:** ${new Date().toISOString()}`,
    `- **Muestra procesada:** ${results.length} (${CATEGORIES.join(', ')}) — intrusos excluidos automáticamente`,
    `- **Distribución global:** ${Object.entries(counts)
      .map(([k, v]) => `\`${k}\`: ${v}`)
      .join(' · ')}`,
    `- **Webs con PDF interno detectado:** ${sitesWithInternalPdfs} · **Hallazgos con precio vía PDF:** ${pdfHits} · **Webs con Drive/Dropbox/Issuu/PDF externo:** ${sitesWithExternalDocs}`,
    '',
    '## Conteo por Categoría y Estado',
    '| Categoría | Total | VERIFICADO_2025_2026 | TARIFA_WEB_VIVA_SIN_FECHA | DESACTUALIZADO_PRE_2025 | SOLO_CONSULTA | INACCESIBLE | DOMINIO_APARCADO |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const cat of CATEGORIES) {
    const c = byCategory[cat] ?? { total: 0 };
    lines.push(
      `| \`${cat}\` | ${c.total ?? 0} | **${c.VERIFICADO_2025_2026 ?? 0}** | **${c.TARIFA_WEB_VIVA_SIN_FECHA ?? 0}** | ${c.DESACTUALIZADO_PRE_2025 ?? 0} | ${c.SOLO_CONSULTA ?? 0} | ${c.INACCESIBLE ?? 0} | ${c.DOMINIO_APARCADO ?? 0} |`,
    );
  }

  const verified = results.filter((r) => r.status === 'VERIFICADO_2025_2026');
  lines.push('', `## Listado Completo — VERIFICADO_2025_2026 (${verified.length})`);
  if (verified.length === 0) {
    lines.push('- Ninguna web de esta oleada publicó tarifa numérica verificable >= 2025.');
  } else {
    lines.push('| # | Gremio | Slug | Min € | Max € | Unidad | Fecha | Vigencia | Fuente | Evidencia literal |');
    lines.push('| ---: | --- | --- | ---: | ---: | --- | --- | --- | --- | --- |');
    verified.forEach((v, idx) => {
      const ev = String(v.rawEvidenceText ?? '').replace(/\|/g, '/').replace(/\r?\n/g, ' ').slice(0, 140);
      lines.push(
        `| ${idx + 1} | ${v.category} | \`${v.slug}\` | ${v.priceMinEur} | ${v.priceMaxEur ?? v.priceMinEur} | ${v.priceUnit} | ${v.evidenceDate ?? '—'} | ${v.vigenciaSource ?? '—'} | ${v.sourceUrl} | ${ev} |`,
      );
    });
  }

  const vivaSinFecha = results.filter((r) => r.status === 'TARIFA_WEB_VIVA_SIN_FECHA');
  lines.push('', `## Listado Completo — TARIFA_WEB_VIVA_SIN_FECHA (${vivaSinFecha.length})`);
  if (vivaSinFecha.length === 0) {
    lines.push('- Ninguna web de esta oleada cayó en `TARIFA_WEB_VIVA_SIN_FECHA`.');
  } else {
    lines.push('| # | Gremio | Slug | Min € | Max € | Unidad | Fuente | Evidencia literal |');
    lines.push('| ---: | --- | --- | ---: | ---: | --- | --- | --- |');
    vivaSinFecha.forEach((v, idx) => {
      const ev = String(v.rawEvidenceText ?? '').replace(/\|/g, '/').replace(/\r?\n/g, ' ').slice(0, 140);
      lines.push(
        `| ${idx + 1} | ${v.category} | \`${v.slug}\` | ${v.priceMinEur} | ${v.priceMaxEur ?? v.priceMinEur} | ${v.priceUnit} | ${v.sourceUrl} | ${ev} |`,
      );
    });
  }

  fs.writeFileSync(SUMMARY_MD_PATH, lines.join('\n') + '\n', 'utf8');
  console.log(
    `HARVEST_DONE count=${results.length} PDF_SITES=${sitesWithInternalPdfs} PDF_HITS=${pdfHits} EXT_DOCS=${sitesWithExternalDocs}`,
  );
  console.log(`HARVEST_COUNTS=${JSON.stringify(counts)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
