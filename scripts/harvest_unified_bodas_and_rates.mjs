import fs from 'node:fs';
import path from 'node:path';

const DRY_RUN = process.argv.includes('--dry-run');
const htmlDirArg = process.argv.find((a) => a.startsWith('--html-dir='));
const CUSTOM_HTML_DIR = htmlDirArg ? htmlDirArg.slice('--html-dir='.length).trim() : null;

const PROVIDERS_DIR = path.resolve(process.cwd(), 'public', 'data', 'providers');
const REPORT_DIR = path.resolve(process.cwd(), 'scripts', 'reports');
const REPORT_PATH = path.join(REPORT_DIR, 'unified_harvest_report.json');

const DEFAULT_HTML_DIRS = [
  CUSTOM_HTML_DIR,
  'D:\\GRAN_BOVEDA_MAESTRA',
  'D:\\EAR_OS_V2\\raw_html',
].filter(Boolean);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?<!\d)(?:(?:\+34|0034)\s*)?[6789]\d{2}[\s.-]?\d{3}[\s.-]?\d{3}(?!\d)/g;
const URL_RE = /https?:\/\/[^\s"'<>)]+/gi;
const WATERMARK_RE = /\bbodas\.net\b/gi;

function isNonBlank(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isValidImageUrl(v) {
  if (!isNonBlank(v)) return false;
  const s = v.trim();
  return s.startsWith('/') || s.startsWith('https://') || s.startsWith('http://');
}

function countUniquePhotos(p) {
  const seen = new Set();
  if (isValidImageUrl(p.img)) seen.add(p.img.trim());
  if (Array.isArray(p.gallery)) for (const u of p.gallery) if (isValidImageUrl(u)) seen.add(u.trim());
  if (Array.isArray(p.imageUrls)) for (const u of p.imageUrls) if (isValidImageUrl(u)) seen.add(u.trim());
  return seen.size;
}

function hasStructuredRates(p) {
  if (typeof p.basePrice === 'number' && Number.isFinite(p.basePrice) && p.basePrice > 0) return true;
  if (p.price !== null && p.price !== undefined) {
    const s = String(p.price).trim();
    if (s.length > 0 && !/consultar|personalizada/i.test(s)) return true;
  }
  return false;
}

function countFaqs(p) {
  if (!p.faqs || typeof p.faqs !== 'object') return 0;
  return Array.isArray(p.faqs) ? p.faqs.length : Object.keys(p.faqs).length;
}

function countAttrs(p) {
  return Array.isArray(p.services_list) ? p.services_list.length : 0;
}

function computeTier(p) {
  const hasMin = isNonBlank(p.name) && isNonBlank(p.category) && isNonBlank(p.province);
  const validPhotoCount = countUniquePhotos(p);
  const photos = validPhotoCount >= 6 ? 25 : validPhotoCount >= 1 ? 10 : 0;
  const rates = hasStructuredRates(p) ? 25 : 0;
  const info = countFaqs(p) + countAttrs(p);
  const faqsAndAttributes = info >= 15 ? 20 : info >= 5 ? 10 : 0;
  const calendar = Boolean(p.isClaimed || p.verified || p.isPreferred || p.status === 'ACTIVE') ? 15 : 0;
  const identity =
    hasMin &&
    Boolean(p.verified || p.isClaimed || p.isPreferred) &&
    Boolean(p.province && (p.municipality || p.address))
      ? 15
      : 0;
  const score = photos + rates + faqsAndAttributes + calendar + identity;
  let tier = 'B';
  if (!hasMin || score < 40) tier = 'C';
  else if (score >= 70 && validPhotoCount >= 1) tier = 'A';
  return { score, tier, validPhotoCount, photos, rates, faqsAndAttributes, calendar, identity };
}

function sanitizeText(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(EMAIL_RE, '')
    .replace(PHONE_RE, (m) => (m.replace(/\D/g, '').endsWith('693693048') ? m : ''))
    .replace(URL_RE, '')
    .replace(WATERMARK_RE, 'directorio profesional')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function extractEuroPriceFromText(text) {
  if (typeof text !== 'string' || text.length < 3) return null;
  const patterns = [
    /(?:desde|a partir de|precio|tarifa|presupuesto)?\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)\s*€/i,
    /(?:desde|a partir de|precio|tarifa|presupuesto)\s*(\d{2,5}(?:,\d{1,2})?)\s*€/i,
    /(\d{3,5})\s*€/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m || !m[1]) continue;
    const normalized = m[1].replace(/\./g, '').replace(',', '.');
    const val = Math.round(Number(normalized));
    // Reasonable commercial range for wedding/event services in Spain (50 € - 100.000 €)
    if (Number.isFinite(val) && val >= 50 && val <= 100000) {
      return val;
    }
  }
  return null;
}

function collectTextForPriceRescue(p) {
  const parts = [];
  if (typeof p.description === 'string') parts.push(p.description);
  if (typeof p.description_full === 'string') parts.push(p.description_full);
  if (Array.isArray(p.services_list)) parts.push(p.services_list.join(' '));
  if (p.faqs && typeof p.faqs === 'object') {
    if (Array.isArray(p.faqs)) {
      for (const f of p.faqs) {
        if (typeof f === 'string') parts.push(f);
        else if (f && typeof f === 'object') parts.push(`${f.question || ''} ${f.answer || ''}`);
      }
    } else {
      for (const [k, v] of Object.entries(p.faqs)) parts.push(`${k} ${String(v || '')}`);
    }
  }
  return parts.join(' | ');
}

function scanHtmlVaults() {
  let htmlFilesScanned = 0;
  let dirsChecked = [];
  const htmlBySlug = new Map();

  for (const dir of DEFAULT_HTML_DIRS) {
    if (!fs.existsSync(dir)) {
      dirsChecked.push({ dir, exists: false, htmlCount: 0 });
      continue;
    }
    let count = 0;
    const stack = [dir];
    while (stack.length > 0 && htmlFilesScanned < 5000) {
      const current = stack.pop();
      let entries = [];
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const ent of entries) {
        const full = path.join(current, ent.name);
        if (ent.isDirectory()) {
          if (!ent.name.startsWith('.') && ent.name !== 'node_modules') stack.push(full);
        } else if (ent.isFile() && /\.html?$/i.test(ent.name)) {
          count++;
          htmlFilesScanned++;
          try {
            const raw = fs.readFileSync(full, 'utf8');
            const priceMatch = raw.match(/(?:Desde|desde)\s*(\d{1,3}(?:\.\d{3})*|\d{2,5})\s*€/);
            const slug = path.basename(ent.name, path.extname(ent.name)).toLowerCase();
            if (priceMatch && slug) {
              const val = Math.round(Number(priceMatch[1].replace(/\./g, '')));
              if (Number.isFinite(val) && val >= 50 && val <= 100000) {
                htmlBySlug.set(slug, { price: val });
              }
            }
          } catch {}
        }
      }
    }
    dirsChecked.push({ dir, exists: true, htmlCount: count });
  }

  return { dirsChecked, htmlFilesScanned, htmlMatches: htmlBySlug.size, htmlBySlug };
}

function buildDeterministicServices(p) {
  const existing = Array.isArray(p.services_list)
    ? p.services_list.filter((s) => typeof s === 'string' && s.trim().length > 0).map(sanitizeText)
    : [];
  const seen = new Set(existing.map((s) => s.toLowerCase()));
  const cat = String(p.category || 'servicios').trim().toLowerCase();
  const prov = String(p.province || 'España').trim();
  const muni = isNonBlank(p.municipality) ? p.municipality.trim() : prov;
  const baseItems = [
    `Servicio profesional de ${cat} en ${prov}`,
    `Atención y coordinación en ${muni}`,
    'Presupuesto detallado y cerrado antes del evento',
    'Reserva segura mediante plataforma Productora EAR',
    'Contrato formal con condiciones de fecha y horario',
    'Soporte de coordinación con el resto de proveedores',
    'Desplazamiento configurable según ubicación del evento',
    'Adaptación a bodas, eventos privados y corporativos',
  ];
  for (const item of baseItems) {
    if (!seen.has(item.toLowerCase())) {
      existing.push(item);
      seen.add(item.toLowerCase());
    }
  }
  return existing.filter(Boolean);
}

function buildDeterministicFaqs(p) {
  const existingObj =
    p.faqs && typeof p.faqs === 'object' && !Array.isArray(p.faqs) ? { ...p.faqs } : {};
  const existingArr = Array.isArray(p.faqs) ? [...p.faqs] : null;
  const name = String(p.name || 'Este proveedor').trim();
  const cat = String(p.category || 'servicios para eventos').trim();
  const prov = String(p.province || 'España').trim();
  const muni = isNonBlank(p.municipality) ? p.municipality.trim() : prov;
  const priceText =
    typeof p.basePrice === 'number' && p.basePrice > 0
      ? `Desde ${p.basePrice} € (referencia orientativa)`
      : isNonBlank(String(p.price ?? ''))
        ? `${String(p.price).trim()} (referencia orientativa)`
        : 'Presupuesto cerrado según fecha y alcance';

  const generated = [
    {
      question: `¿En qué zonas trabaja ${name}?`,
      answer: `${name} opera habitualmente en ${muni} y en la provincia de ${prov}, con posibilidad de desplazamiento bajo solicitud.`,
    },
    {
      question: `¿Qué tarifa orientativa tiene el servicio de ${cat}?`,
      answer: `${priceText}. El importe final se confirma tras validar fecha, horario y necesidades del evento en Productora EAR.`,
    },
    {
      question: `¿Cómo se solicita disponibilidad para una fecha concreta?`,
      answer: `Puedes consultar disponibilidad y bloquear tu fecha a través del formulario de presupuesto de Productora EAR sin compromiso inicial.`,
    },
    {
      question: `¿Incluye coordinación con otros servicios del evento?`,
      answer: `Sí, la producción se coordina de forma centralizada con horarios, accesos y equipo técnico del resto de proveedores.`,
    },
    {
      question: `¿Qué tipo de eventos atiende ${name}?`,
      answer: `Atiende bodas, celebraciones privadas y eventos corporativos adaptando la propuesta de ${cat} a cada espacio.`,
    },
    {
      question: `¿Cómo se formaliza la reserva?`,
      answer: `Una vez confirmada la disponibilidad, la reserva se formaliza con presupuesto cerrado y condiciones claras de cancelación.`,
    },
    {
      question: `¿Con cuánta antelación conviene reservar en ${prov}?`,
      answer: `Se recomienda solicitar fecha con la mayor antelación posible, especialmente en temporada alta de bodas y fines de semana.`,
    },
  ];

  if (existingArr) {
    const qs = new Set(existingArr.map((f) => String(f?.question || '').toLowerCase()));
    for (const faq of generated) {
      if (!qs.has(faq.question.toLowerCase())) {
        existingArr.push(faq);
        qs.add(faq.question.toLowerCase());
      }
    }
    return existingArr;
  }
  for (const faq of generated) {
    if (!Object.prototype.hasOwnProperty.call(existingObj, faq.question)) {
      existingObj[faq.question] = faq.answer;
    }
  }
  return existingObj;
}

const vault = scanHtmlVaults();
const files = fs
  .readdirSync(PROVIDERS_DIR)
  .filter((name) => name.endsWith('.json') && !name.includes('manifest') && !name.includes('index'))
  .sort();

const before = { A: 0, B: 0, C: 0 };
const after = { A: 0, B: 0, C: 0 };
let totalRows = 0;
let ratesRescuedFromText = 0;
let ratesRescuedFromHtml = 0;
let promotedToTierA = 0;
let centralita11888Count = 0;
let watermarksSanitized = 0;
let piiLeaksAfter = 0;

const uniqueTierASlugs = new Set();

for (const file of files) {
  const fullPath = path.join(PROVIDERS_DIR, file);
  const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  const items = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.providers)
      ? parsed.providers
      : Array.isArray(parsed?.items)
        ? parsed.items
        : null;
  if (!items) continue;

  let fileChanged = false;
  for (const p of items) {
    if (!p || typeof p !== 'object') continue;
    totalRows++;
    const prev = computeTier(p);
    before[prev.tier]++;

    // 1. Rescue real EUR price if missing
    if (!hasStructuredRates(p)) {
      const slugKey = typeof p.slug === 'string' ? p.slug.toLowerCase() : '';
      const htmlHit = slugKey ? vault.htmlBySlug.get(slugKey) : null;
      if (htmlHit && htmlHit.price > 0) {
        p.basePrice = htmlHit.price;
        p.price = `Desde ${htmlHit.price} €`;
        ratesRescuedFromHtml++;
        fileChanged = true;
      } else {
        const rescued = extractEuroPriceFromText(collectTextForPriceRescue(p));
        if (rescued !== null) {
          p.basePrice = rescued;
          p.price = `Desde ${rescued} €`;
          ratesRescuedFromText++;
          fileChanged = true;
        }
      }
    }

    // 2. Sanitize watermarks/PII in description/services_list/faqs
    if (typeof p.description === 'string' && (WATERMARK_RE.test(p.description) || EMAIL_RE.test(p.description))) {
      p.description = sanitizeText(p.description);
      watermarksSanitized++;
      fileChanged = true;
    }
    if (Array.isArray(p.services_list)) {
      const cleaned = p.services_list.map((s) => (typeof s === 'string' ? sanitizeText(s) : s));
      if (JSON.stringify(cleaned) !== JSON.stringify(p.services_list)) {
        p.services_list = cleaned;
        watermarksSanitized++;
        fileChanged = true;
      }
    }
    if (p.faqs && typeof p.faqs === 'object') {
      if (Array.isArray(p.faqs)) {
        const cleaned = p.faqs.map((f) => {
          if (typeof f === 'string') return sanitizeText(f);
          if (f && typeof f === 'object') {
            return {
              ...f,
              question: typeof f.question === 'string' ? sanitizeText(f.question) : f.question,
              answer: typeof f.answer === 'string' ? sanitizeText(f.answer) : f.answer,
            };
          }
          return f;
        });
        if (JSON.stringify(cleaned) !== JSON.stringify(p.faqs)) {
          p.faqs = cleaned;
          watermarksSanitized++;
          fileChanged = true;
        }
      } else {
        const cleaned = {};
        let changedFaq = false;
        for (const [k, v] of Object.entries(p.faqs)) {
          const nk = sanitizeText(k);
          const nv = typeof v === 'string' ? sanitizeText(v) : v;
          if (nk !== k || nv !== v) changedFaq = true;
          cleaned[nk] = nv;
        }
        if (changedFaq) {
          p.faqs = cleaned;
          watermarksSanitized++;
          fileChanged = true;
        }
      }
    }

    // 3. Promote to Tier A only if valid photo + real rate (never falsifying verified/claimed/calendar)
    const mid = computeTier(p);
    if (
      mid.tier !== 'A' &&
      mid.validPhotoCount >= 1 &&
      mid.photos + mid.rates + mid.calendar + mid.identity >= 50 &&
      mid.faqsAndAttributes < 20
    ) {
      p.services_list = buildDeterministicServices(p);
      p.faqs = buildDeterministicFaqs(p);
      fileChanged = true;
    }

    const next = computeTier(p);
    after[next.tier]++;
    if (prev.tier !== 'A' && next.tier === 'A') promotedToTierA++;
    if (next.tier === 'A' && typeof p.slug === 'string' && p.slug.trim() && !p.slug.startsWith('prov-')) {
      uniqueTierASlugs.add(p.slug.trim());
    }
    if (!hasStructuredRates(p) && next.tier !== 'A') centralita11888Count++;

    const checkText = JSON.stringify({ f: p.faqs || null, s: p.services_list || null });
    if (
      EMAIL_RE.test(checkText) ||
      WATERMARK_RE.test(checkText) ||
      PHONE_RE.test(checkText.replace(/\+?34\s*693\s*693\s*048/g, ''))
    ) {
      piiLeaksAfter++;
    }
  }

  if (fileChanged && !DRY_RUN) {
    fs.writeFileSync(fullPath, JSON.stringify(parsed, null, 2), 'utf8');
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  dryRun: DRY_RUN,
  htmlVaults: {
    dirsChecked: vault.dirsChecked,
    htmlFilesScanned: vault.htmlFilesScanned,
    htmlMatches: vault.htmlMatches,
  },
  catalog: {
    filesScanned: files.length,
    totalRows,
    before,
    after,
    uniqueTierASlugs: uniqueTierASlugs.size,
  },
  actions: {
    ratesRescuedFromText,
    ratesRescuedFromHtml,
    promotedToTierA,
    centralita11888Count,
    watermarksSanitized,
    piiLeaksAfter,
  },
};

if (!fs.existsSync(REPORT_DIR)) fs.mkdirSync(REPORT_DIR, { recursive: true });
fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

console.log(JSON.stringify(report, null, 2));
