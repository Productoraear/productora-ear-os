#!/usr/bin/env node
/**
 * ORDEN 1 (FASE 1) — CURACIÓN Y SANEAMIENTO DE TARIFAS Y COSECHAS (0 TOKENS)
 * Pure Node.js (0 external deps), deterministic, fail-closed PII/Zero-Leak.
 *
 * Salidas:
 *   - src/data/curated_marketplace_rates.json
 *   - reports/CURATED_RATES_AUDIT.json
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = process.cwd();
const OUT_CATALOG = path.join(ROOT, 'src', 'data', 'curated_marketplace_rates.json');
const OUT_AUDIT = path.join(ROOT, 'reports', 'CURATED_RATES_AUDIT.json');

const TARGET_CATEGORIES = new Set(['finca', 'catering', 'musica', 'sonido']);
const CENTRALITA_DIGITS = '693693048';

// 18 falsos positivos explícitos de Oleada 1
const EXCLUDED_SLUGS = new Set([
  // Subvenciones/ayudas (6)
  'artigot-catering-madrid',
  'ritmovil-audiovisuales-56800',
  'sedajazz-7865',
  'restaurante-albacora-92799',
  'restaurantes-albacete-madrid',
  'restaurante-el-plant-o-63256',
  // Spam/ajenos (12)
  'restaurante-el-faro-santa-pola-49972',
  'dja-n-20934',
  'detalles-en-madera-dj-43051',
  'cortijo-de-sarteneja-55259',
  'cruceros-torre-del-oro-13613',
  'margarita-se-llama-mi-amor-md',
  'masia-serra-09826',
  'salinas-de-chiclana-35309',
  'cortijo-la-zarza-39598',
  'resuntex-madrid',
  'mundo-sugar-98304',
  'eventos-madrid-10819',
]);

// Regex anti-falsos-positivos sobre cualquier cosecha
const FALSE_POSITIVE_RE =
  /(subvenci[oó]n|ayuda\s+p[uú]blica|ayudas\s+para|inpyme|moves\s*iii|nextgenerationeu|next\s*generation|\bcasino\b|aceite\s+de\s+oliva|sal\s+marina)/i;

// Ruido UI de portales externos (ingest_competitor_showcase.cjs)
const UI_NOISE_PATTERNS = [
  /descubrir\s+proveedores\s+es\s+m[aá]s\s+f[aá]cil\s+desde\s+la\s+app[^.]*\.?/gi,
  /descarga\s+ya\s+tu\s+app\s+de\s+empresas[^.]*\.?/gi,
  /monta\s+tu\s+equipo\s*\d+\s*\/\s*\d+[^.]*\.?/gi,
  /desc[aá]rgala[^.]*\.?/gi,
  /volver\s+a\s+la\s+b[uú]squeda[^.]*\.?/gi,
  /a[ñn]adir\s+a\s+favoritos[^.]*\.?/gi,
  /bodas\.?net/gi,
];

const PLACEHOLDER_DIGITS = new Set([
  '000000000',
  '111111111',
  '123456789',
  '999999999',
  '600000000',
  CENTRALITA_DIGITS,
]);

function slugify(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeCategory(raw) {
  const c = String(raw || '').toLowerCase().trim();
  if (!c) return null;
  if (/(finca|espacio|banquete|masia|hacienda|cortijo|pazo|palacio|sal[oó]n|hotel)/i.test(c)) return 'finca';
  if (/(catering|gastronomia|gastronomía|cocina|restaurante)/i.test(c)) return 'catering';
  if (/(m[uú]sica|musica|dj|orquesta|banda|artista|mariachi|coro|saxo|violin|solista)/i.test(c)) return 'musica';
  if (/(sonido|iluminaci[oó]n|iluminacion|audiovisual|av\b|equipo|rider|producci[oó]n)/i.test(c)) return 'sonido';
  return null;
}

function isRealVerifiedPhone(raw) {
  if (typeof raw !== 'string') return false;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 9) return false;
  if (digits.includes(CENTRALITA_DIGITS)) return false;
  const last9 = digits.slice(-9);
  if (PLACEHOLDER_DIGITS.has(last9)) return false;
  if (/^(\d)\1{8}$/.test(last9)) return false;
  return true;
}

function cleanText(raw) {
  if (typeof raw !== 'string') return '';
  let out = raw;
  for (const re of UI_NOISE_PATTERNS) {
    out = out.replace(re, ' ');
  }
  // Quitar teléfonos/emails si viniesen incrustados en texto libre
  out = out.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[contacto-protegido]');
  out = out.replace(/(?:\+?34[\s.-]*)?(?:6|7|8|9)\d{2}[\s.-]*\d{3}[\s.-]*\d{3}/g, '[tel-protegido]');
  return out.replace(/\s+/g, ' ').trim();
}

function hasForbiddenLeak(obj) {
  const s = JSON.stringify(obj);
  if (/bodas\.?net|bodasnet/i.test(s)) return 'BODAS_NET_LEAK';
  if (/693\s*693\s*048|693693048/.test(s)) return 'CENTRALITA_LEAK';
  return null;
}

function normalizeUnit(rawUnit, category) {
  const u = String(rawUnit || '').toUpperCase().trim();
  if (u === 'PAX' || u === 'PERSONA') return 'PAX';
  if (u === 'PACK' || u === 'HORA') return 'PACK';
  if (u === 'EVENTO') return 'EVENTO';
  return category === 'catering' ? 'PAX' : 'EVENTO';
}

function detectIvaIncluded(text) {
  if (!text) return null;
  if (/iva\s*(incluido|incl\.?)/i.test(text)) return true;
  if (/(sin\s*iva|\+\s*iva|iva\s*no\s*incluido)/i.test(text)) return false;
  return null;
}

function extractAttributes(text, record) {
  const queIncluye = [];
  const queNoIncluye = [];

  if (/degustaci[oó]n/i.test(text)) queIncluye.push('Menú degustación');
  if (/barra\s+libre/i.test(text)) queIncluye.push('Barra libre');
  if (/c[oó]ctel/i.test(text)) queIncluye.push('Cóctel de bienvenida');
  if (/sonido|line\s+array|altavoces|microfon/i.test(text)) queIncluye.push('Sonorización y microfonía');
  if (/alojamiento|suite/i.test(text)) queIncluye.push('Alojamiento');

  if (/sin\s+iva|\+\s*iva/i.test(text)) queNoIncluye.push('IVA no incluido');
  if (/desplazamiento\s+aparte|km\s+adicional/i.test(text)) queNoIncluye.push('Desplazamiento según kilometraje');

  let aforoPublico = null;
  if (typeof record?.capacidadMaxPax === 'number' && record.capacidadMaxPax > 0) {
    aforoPublico = Math.round(record.capacidadMaxPax);
  } else {
    const aforoMatch = text.match(/(?:aforo|capacidad|hasta)\s*(?:de\s*)?(\d{2,4})\s*(?:pax|personas|invitados|comensales)/i);
    if (aforoMatch) aforoPublico = Number.parseInt(aforoMatch[1], 10);
  }

  let horaExtraCents = null;
  const heMatch = text.match(/hora\s+extra[^0-9]{0,20}(\d{2,4}(?:[.,]\d{1,2})?)\s*€/i);
  if (heMatch) {
    const val = Number.parseFloat(heMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0) horaExtraCents = Math.round(val * 100);
  }

  let senalPct = null;
  const senalMatch = text.match(/(?:se[ñn]al|anticipo|reserva)[^0-9%]{0,20}(\d{1,2})\s*%/i);
  if (senalMatch) {
    const pct = Number.parseInt(senalMatch[1], 10);
    if (pct > 0 && pct <= 100) senalPct = pct;
  }

  return {
    que_incluye: queIncluye,
    que_no_incluye: queNoIncluye,
    aforo_publico: aforoPublico,
    hora_extra_cents: horaExtraCents,
    senal_pct: senalPct,
  };
}

function parseNumericPriceEur(val) {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  if (typeof val === 'string') {
    const m = val.replace(/\./g, '').match(/(\d{2,6}(?:,\d{1,2})?)/);
    if (m) {
      const n = Number.parseFloat(m[1].replace(',', '.'));
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return null;
}

function main() {
  const sourcesRead = [];
  const discarded = [];
  const reclassified = [];
  const bySlug = new Map();

  // Índices auxiliares para enriquecer lat, lng, hasVerifiedPhone y atributos
  const intelByNameOrSlug = new Map();
  const phoneAndGeoBySlug = new Map();

  // 1) Leer PROVIDER_HTML_INTEL.json (opcional)
  const intelPath = path.join(ROOT, 'reports', 'PROVIDER_HTML_INTEL.json');
  if (fs.existsSync(intelPath)) {
    sourcesRead.push('reports/PROVIDER_HTML_INTEL.json');
    try {
      const intel = JSON.parse(fs.readFileSync(intelPath, 'utf8'));
      const recordsObj = intel?.records || {};
      for (const rec of Object.values(recordsObj)) {
        const key = slugify(rec.name || rec.vendorId);
        if (!key) continue;
        intelByNameOrSlug.set(key, rec);
      }
    } catch {
      // ignore malformed optional file
    }
  }

  // 2) Leer vampirized_providers.json (opcional)
  const vampPath = path.join(ROOT, 'src', 'data', 'vampirized_providers.json');
  if (fs.existsSync(vampPath)) {
    sourcesRead.push('src/data/vampirized_providers.json');
    try {
      const list = JSON.parse(fs.readFileSync(vampPath, 'utf8'));
      if (Array.isArray(list)) {
        for (const r of list) {
          const s = slugify(r.slug || r.id || r.name);
          if (!s) continue;
          phoneAndGeoBySlug.set(s, {
            hasVerifiedPhone: isRealVerifiedPhone(r.phone || r.telephone),
            province: r.province || null,
            city: r.locality || r.municipality || null,
            lat: typeof r.lat === 'number' ? r.lat : null,
            lng: typeof r.lng === 'number' ? r.lng : null,
            capacidadMaxPax: r.capacidadMaxPax ?? null,
          });
        }
      }
    } catch {
      // ignore
    }
  }

  // 3) Leer vendors-enriched-night.json (opcional)
  const nightPath = path.join(ROOT, 'src', 'data', 'vendors-enriched-night.json');
  if (fs.existsSync(nightPath)) {
    sourcesRead.push('src/data/vendors-enriched-night.json');
    try {
      const list = JSON.parse(fs.readFileSync(nightPath, 'utf8'));
      if (Array.isArray(list)) {
        for (const r of list) {
          const slug = String(r.slug || slugify(r.name || r.id));
          if (!slug) continue;
          const prev = phoneAndGeoBySlug.get(slug) || {};
          const verifiedPhone = prev.hasVerifiedPhone || isRealVerifiedPhone(r.phone);
          phoneAndGeoBySlug.set(slug, {
            hasVerifiedPhone: verifiedPhone,
            province: r.location?.province || prev.province || null,
            city: r.location?.city || prev.city || null,
            lat: typeof r.location?.lat === 'number' ? r.location.lat : prev.lat ?? null,
            lng: typeof r.location?.lng === 'number' ? r.location.lng : prev.lng ?? null,
            capacidadMaxPax: prev.capacidadMaxPax ?? null,
          });

          const cat = normalizeCategory(r.category);
          if (!cat || !TARGET_CATEGORIES.has(cat)) continue;
          if (EXCLUDED_SLUGS.has(slug)) {
            discarded.push({ slug, source: 'vendors-enriched-night.json', reason: 'EXCLUDED_OLEADA1_FALSE_POSITIVE' });
            continue;
          }
          const combinedText = `${r.name || ''} ${r.description || ''}`;
          if (FALSE_POSITIVE_RE.test(combinedText)) {
            discarded.push({ slug, source: 'vendors-enriched-night.json', reason: 'REGEX_FALSE_POSITIVE' });
            continue;
          }

          const paxEur = parseNumericPriceEur(r.pricing?.minPricePerPax);
          const baseEur = parseNumericPriceEur(r.pricing?.rentalBasePrice);
          const chosenEur = cat === 'catering' ? (paxEur || baseEur) : (baseEur || paxEur);
          if (!chosenEur) continue;

          const minCents = Math.round(chosenEur * 100);
          if (minCents <= 0) continue;

          const intelMatch = intelByNameOrSlug.get(slug) || intelByNameOrSlug.get(slugify(r.name));
          const cleanedSummary = cleanText(r.description || '');
          const attrs = extractAttributes(cleanedSummary, { capacidadMaxPax: prev.capacidadMaxPax });

          const entry = {
            slug,
            name: cleanText(r.name || slug),
            category: cat,
            province: cleanText(r.location?.province || prev.province || ''),
            city: cleanText(r.location?.city || prev.city || ''),
            minCents,
            maxCents: minCents,
            unit: cat === 'catering' && paxEur ? 'PAX' : normalizeUnit(null, cat),
            ivaIncluded: detectIvaIncluded(cleanedSummary),
            evidenceYearVerified: false,
            evidenceDate: null,
            sourceType: 'ENRICHED_NIGHT',
            sourceUrl: null,
            evidenceSnippet: cleanedSummary.slice(0, 220),
            hasVerifiedPhone: verifiedPhone,
            coordinates: {
              lat: typeof intelMatch?.lat === 'number' ? intelMatch.lat : prev.lat ?? null,
              lng: typeof intelMatch?.lng === 'number' ? intelMatch.lng : prev.lng ?? null,
            },
            attributes: attrs,
          };

          const leak = hasForbiddenLeak(entry);
          if (leak) {
            discarded.push({ slug, source: 'vendors-enriched-night.json', reason: leak });
            continue;
          }
          entry.provenanceSha256 = crypto.createHash('sha256').update(JSON.stringify(entry)).digest('hex');
          bySlug.set(slug, entry);
        }
      }
    } catch {
      // ignore
    }
  }

  // 4) Leer TARIFAS_2026_OLEADA1.jsonl (y registrar RESUMEN si existe)
  const oleadaMdPath = path.join(ROOT, 'reports', 'TARIFAS_2026_OLEADA1_RESUMEN.md');
  if (fs.existsSync(oleadaMdPath)) {
    sourcesRead.push('reports/TARIFAS_2026_OLEADA1_RESUMEN.md');
  }
  const oleadaJsonlPath = path.join(ROOT, 'reports', 'TARIFAS_2026_OLEADA1.jsonl');
  if (fs.existsSync(oleadaJsonlPath)) {
    sourcesRead.push('reports/TARIFAS_2026_OLEADA1.jsonl');
    const lines = fs.readFileSync(oleadaJsonlPath, 'utf8').split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      let rec;
      try {
        rec = JSON.parse(line);
      } catch {
        continue;
      }
      if (rec.status !== 'VERIFICADO_2025_2026' && rec.status !== 'TARIFA_WEB_VIVA_SIN_FECHA') continue;
      const slug = String(rec.slug || '').trim();
      if (!slug) continue;

      if (EXCLUDED_SLUGS.has(slug)) {
        discarded.push({ slug, source: 'TARIFAS_2026_OLEADA1.jsonl', reason: 'EXCLUDED_OLEADA1_FALSE_POSITIVE' });
        continue;
      }

      const rawCombined = `${rec.name || ''} ${rec.rawEvidenceText || ''} ${rec.sourceUrl || ''}`;
      if (FALSE_POSITIVE_RE.test(rawCombined)) {
        discarded.push({ slug, source: 'TARIFAS_2026_OLEADA1.jsonl', reason: 'REGEX_FALSE_POSITIVE' });
        continue;
      }

      let cat = normalizeCategory(rec.category);
      let minEur = Number(rec.priceMinEur);
      let maxEur = Number(rec.priceMaxEur ?? rec.priceMinEur);
      let unit = normalizeUnit(rec.priceUnit, cat || 'finca');

      // Reclasificación explícita obligatoria
      if (slug === 'complejo-la-ciguena-madrid') {
        reclassified.push({
          slug,
          fromCategory: cat,
          toCategory: 'finca',
          unit: 'PAX',
          eur: 50,
        });
        cat = 'finca';
        unit = 'PAX';
        minEur = 50;
        maxEur = 50;
      }

      if (!cat || !TARGET_CATEGORIES.has(cat)) continue;
      if (!Number.isFinite(minEur) || minEur <= 0) continue;

      const minCents = Math.round(minEur * 100);
      const maxCents = Number.isFinite(maxEur) && maxEur >= minEur ? Math.round(maxEur * 100) : minCents;
      if (minCents <= 0) continue;

      const aux = phoneAndGeoBySlug.get(slug) || {};
      const intelMatch = intelByNameOrSlug.get(slug) || intelByNameOrSlug.get(slugify(rec.name));
      const cleanSnippet = cleanText(rec.rawEvidenceText || '');
      const attrs = extractAttributes(`${cleanSnippet} ${rec.name || ''}`, aux);
      if (slug === 'complejo-la-ciguena-madrid' && !attrs.que_incluye.includes('Menú degustación')) {
        attrs.que_incluye.push('Menú degustación');
      }

      const cleanSourceUrl =
        typeof rec.sourceUrl === 'string' && !/bodas\.?net|bodasnet/i.test(rec.sourceUrl)
          ? rec.sourceUrl
          : null;

      const entry = {
        slug,
        name: cleanText(rec.name || slug),
        category: cat,
        province: cleanText(aux.province || ''),
        city: cleanText(aux.city || ''),
        minCents,
        maxCents,
        unit,
        ivaIncluded: detectIvaIncluded(cleanSnippet),
        evidenceYearVerified: Boolean(rec.evidenceYearVerified),
        evidenceDate: rec.evidenceDate || null,
        sourceType: 'OLEADA1_WEB',
        sourceUrl: cleanSourceUrl,
        evidenceSnippet: cleanSnippet.slice(0, 220),
        hasVerifiedPhone: Boolean(aux.hasVerifiedPhone),
        coordinates: {
          lat: typeof intelMatch?.lat === 'number' ? intelMatch.lat : aux.lat ?? null,
          lng: typeof intelMatch?.lng === 'number' ? intelMatch.lng : aux.lng ?? null,
        },
        attributes: attrs,
      };

      const leak = hasForbiddenLeak(entry);
      if (leak) {
        discarded.push({ slug, source: 'TARIFAS_2026_OLEADA1.jsonl', reason: leak });
        continue;
      }
      entry.provenanceSha256 = crypto.createHash('sha256').update(JSON.stringify(entry)).digest('hex');
      // Oleada 1 directa tiene prioridad sobre enriquecimiento previo
      bySlug.set(slug, entry);
    }
  }

  // Asegurar que complejo-la-ciguena-madrid está presente y reclasificado
  if (!bySlug.has('complejo-la-ciguena-madrid')) {
    const aux = phoneAndGeoBySlug.get('complejo-la-ciguena-madrid') || {};
    const ciguena = {
      slug: 'complejo-la-ciguena-madrid',
      name: 'Complejo La Cigüeña',
      category: 'finca',
      province: cleanText(aux.province || 'Madrid'),
      city: cleanText(aux.city || 'Arganda del Rey'),
      minCents: 5000,
      maxCents: 5000,
      unit: 'PAX',
      ivaIncluded: null,
      evidenceYearVerified: true,
      evidenceDate: '2026',
      sourceType: 'OLEADA1_RECLASSIFIED',
      sourceUrl: null,
      evidenceSnippet: 'Menú degustación 50 €/pax reclasificado desde sonido a finca.',
      hasVerifiedPhone: Boolean(aux.hasVerifiedPhone),
      coordinates: { lat: aux.lat ?? null, lng: aux.lng ?? null },
      attributes: {
        que_incluye: ['Menú degustación'],
        que_no_incluye: [],
        aforo_publico: aux.capacidadMaxPax ?? null,
        hora_extra_cents: null,
        senal_pct: null,
      },
    };
    ciguena.provenanceSha256 = crypto.createHash('sha256').update(JSON.stringify(ciguena)).digest('hex');
    bySlug.set(ciguena.slug, ciguena);
    reclassified.push({
      slug: 'complejo-la-ciguena-madrid',
      fromCategory: 'sonido',
      toCategory: 'finca',
      unit: 'PAX',
      eur: 50,
    });
  }

  const curated = Array.from(bySlug.values()).sort((a, b) =>
    a.category === b.category ? a.slug.localeCompare(b.slug) : a.category.localeCompare(b.category),
  );

  const countsByCategory = { finca: 0, catering: 0, musica: 0, sonido: 0 };
  for (const item of curated) {
    if (countsByCategory[item.category] !== undefined) {
      countsByCategory[item.category] += 1;
    }
  }

  fs.mkdirSync(path.dirname(OUT_CATALOG), { recursive: true });
  fs.mkdirSync(path.dirname(OUT_AUDIT), { recursive: true });

  const catalogPayload = {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    total: curated.length,
    countsByCategory,
    items: curated,
  };
  fs.writeFileSync(OUT_CATALOG, JSON.stringify(catalogPayload, null, 2) + '\n', 'utf8');

  const auditPayload = {
    generatedAt: catalogPayload.generatedAt,
    sourcesRead,
    totalCurated: curated.length,
    countsByCategory,
    excludedListSize: EXCLUDED_SLUGS.size,
    discardedCount: discarded.length,
    reclassified,
    discardedSample: discarded.slice(0, 60),
  };
  fs.writeFileSync(OUT_AUDIT, JSON.stringify(auditPayload, null, 2) + '\n', 'utf8');

  console.log(`CURATED_TOTAL=${curated.length}`);
  console.log(`COUNTS_BY_CATEGORY=${JSON.stringify(countsByCategory)}`);
  console.log(`DISCARDED=${discarded.length} RECLASSIFIED=${reclassified.length}`);
}

main();
