#!/usr/bin/env node
/**
 * FASE 1 — CENSO DE FUENTES DE TARIFAS EN DISCO Y BD (SOLO LECTURA)
 * ──────────────────────────────────────────────────────────────────
 * Inspecciona:
 *   1. Particiones del Data Lake (`public/data/providers/manifest.json` y sus chunks).
 *   2. Tablas activas en PostgreSQL (`artistProfile`, `providerProfile`, `vendorProfile`, `providerProfileField`).
 *   3. Banco de precios actual (`src/lib/constants/pricing-catalog.ts`) y motores que consumen
 *      `basePriceEur` / `pricePerPaxCents`.
 *
 * Salida: `reports/CENSO_TARIFAS_FUENTES.json`
 * Regla: Cero modificaciones a `ear-os-ssot.ts`, cero invención de tarifas.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PROVIDERS_DIR = path.join(ROOT, 'public', 'data', 'providers');
const MANIFEST_PATH = path.join(PROVIDERS_DIR, 'manifest.json');
const OUTPUT_PATH = path.join(ROOT, 'reports', 'CENSO_TARIFAS_FUENTES.json');

const GUILD_CATEGORIES = [
  'finca',
  'catering',
  'decoracion',
  'musica',
  'sonido',
  'foto',
  'wedding',
  'moda',
  'transporte',
  'servicios',
  'senior_care',
];

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasValidHttpUrl(value) {
  if (!isNonEmptyString(value)) return false;
  const v = value.trim().toLowerCase();
  return v.startsWith('http://') || v.startsWith('https://') || v.startsWith('www.');
}

function detectWeb(rec) {
  const candidates = [
    rec.web,
    rec.website,
    rec.websiteUrl,
    rec.officialWeb,
    rec.url,
    rec.contact?.web,
    rec.contact?.website,
    rec.links?.web,
  ];
  return candidates.some((c) => hasValidHttpUrl(c));
}

function detectSocial(rec) {
  const direct = [
    rec.instagram,
    rec.facebook,
    rec.tiktok,
    rec.youtube,
    rec.linkedin,
    rec.x,
    rec.twitter,
    rec.contact?.instagram,
    rec.contact?.facebook,
    rec.contact?.tiktok,
    rec.contact?.youtube,
  ];
  if (direct.some((v) => isNonEmptyString(v))) return true;

  const containers = [rec.social, rec.socials, rec.socialLinks, rec.redes, rec.links];
  for (const box of containers) {
    if (!box) continue;
    if (Array.isArray(box) && box.some((item) => isNonEmptyString(item) || (item && isNonEmptyString(item.url)))) {
      return true;
    }
    if (typeof box === 'object') {
      for (const [k, v] of Object.entries(box)) {
        if (k === 'web' || k === 'website') continue;
        if (isNonEmptyString(v)) return true;
      }
    }
  }
  return false;
}

function detectNumericPrice(rec) {
  const candidates = [
    rec.price,
    rec.basePrice,
    rec.basePriceEur,
    rec.priceMin,
    rec.priceMax,
    rec.priceFrom,
    rec.priceEur,
    rec.pricePerPax,
    rec.pricePerPaxCents,
    rec.tarifa,
    rec.tarifaBase,
    rec.minPrice,
    rec.startingPrice,
    rec.pricing?.basePriceEur,
    rec.pricing?.priceMinEur,
    rec.pricing?.pricePerPaxCents,
  ];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) return true;
    if (typeof val === 'string' && /\d/.test(val)) {
      const cleaned = val.replace(/[^\d.,]/g, '').replace(',', '.');
      const num = Number.parseFloat(cleaned);
      if (Number.isFinite(num) && num > 0) return true;
    }
  }
  return false;
}

function extractRecordDate(rec) {
  const candidates = [
    rec.retrievedAt,
    rec.provenanceDate,
    rec.priceVerifiedAt,
    rec.verifiedAt,
    rec.lastVerifiedAt,
    rec.scrapedAt,
    rec.updatedAt,
    rec.createdAt,
    rec.provenance?.retrievedAt,
    rec.provenance?.date,
    rec._meta?.retrievedAt,
  ];
  for (const val of candidates) {
    if (isNonEmptyString(val)) {
      const m = val.trim().match(/^(\d{4}-\d{2}-\d{2})/);
      if (m) return m[1];
      const y = val.trim().match(/^(\d{4})/);
      if (y) return y[1];
    }
  }
  return null;
}

function auditDataLake() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    return { error: 'manifest.json not found', categories: {}, totals: {} };
  }
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const manifestDate = extractRecordDate({ retrievedAt: manifest._meta?.generatedAt }) || null;

  const categories = {};
  const totals = {
    total: 0,
    withWeb: 0,
    withSocial: 0,
    withWebOrSocial: 0,
    withNumericPrice: 0,
    withoutPrice: 0,
    withRecordDate: 0,
    dateYears: {},
  };

  for (const guild of GUILD_CATEGORIES) {
    const entry = manifest[guild];
    const chunks = Array.isArray(entry?.chunks) ? entry.chunks : [];
    const stats = {
      chunksCount: chunks.length,
      total: 0,
      withWeb: 0,
      withSocial: 0,
      withWebOrSocial: 0,
      withNumericPrice: 0,
      withoutPrice: 0,
      withRecordDate: 0,
      minDate: null,
      maxDate: null,
      dateYears: {},
    };

    for (const chunkName of chunks) {
      const chunkPath = path.join(PROVIDERS_DIR, chunkName);
      if (!fs.existsSync(chunkPath)) continue;
      const raw = JSON.parse(fs.readFileSync(chunkPath, 'utf8'));
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(raw.providers)
          ? raw.providers
          : Array.isArray(raw.items)
            ? raw.items
            : Array.isArray(raw.data)
              ? raw.data
              : [];

      for (const rec of list) {
        if (!rec || typeof rec !== 'object') continue;
        stats.total += 1;
        const hasWeb = detectWeb(rec);
        const hasSocial = detectSocial(rec);
        const hasPrice = detectNumericPrice(rec);
        const recDate = extractRecordDate(rec);

        if (hasWeb) stats.withWeb += 1;
        if (hasSocial) stats.withSocial += 1;
        if (hasWeb || hasSocial) stats.withWebOrSocial += 1;
        if (hasPrice) stats.withNumericPrice += 1;
        else stats.withoutPrice += 1;

        if (recDate) {
          stats.withRecordDate += 1;
          const yr = recDate.slice(0, 4);
          stats.dateYears[yr] = (stats.dateYears[yr] || 0) + 1;
          totals.dateYears[yr] = (totals.dateYears[yr] || 0) + 1;
          if (!stats.minDate || recDate < stats.minDate) stats.minDate = recDate;
          if (!stats.maxDate || recDate > stats.maxDate) stats.maxDate = recDate;
        }
      }
    }

    categories[guild] = stats;
    totals.total += stats.total;
    totals.withWeb += stats.withWeb;
    totals.withSocial += stats.withSocial;
    totals.withWebOrSocial += stats.withWebOrSocial;
    totals.withNumericPrice += stats.withNumericPrice;
    totals.withoutPrice += stats.withoutPrice;
    totals.withRecordDate += stats.withRecordDate;
  }

  return {
    manifestVersion: manifest._meta?.version ?? null,
    manifestGeneratedAt: manifest._meta?.generatedAt ?? null,
    manifestDate,
    categories,
    totals,
  };
}

async function auditPostgres() {
  try {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    try {
      const [
        artistTotal,
        providerTotal,
        vendorTotal,
        profileFieldTotal,
        profileFieldPriceCount,
        serviceOfferTotal,
      ] = await Promise.all([
        prisma.artistProfile.count().catch(() => null),
        prisma.providerProfile.count().catch(() => null),
        prisma.vendorProfile.count().catch(() => null),
        prisma.providerProfileField.count().catch(() => null),
        prisma.providerProfileField
          .count({
            where: {
              OR: [
                { fieldKey: { startsWith: 'tarifas.' } },
                { fieldKey: { contains: 'precio' } },
                { fieldKey: { contains: 'menu' } },
              ],
            },
          })
          .catch(() => null),
        prisma.serviceOffer.count().catch(() => null),
      ]);

      const providerWithWeb = await prisma.providerProfile
        .count({ where: { NOT: { website: null } } })
        .catch(() => null);
      const artistWithBasePrice = await prisma.artistProfile
        .count({ where: { basePrice: { gt: 0 } } })
        .catch(() => null);

      return {
        status: 'CONNECTED',
        tables: {
          artistProfile: { total: artistTotal, withNumericPrice: artistWithBasePrice },
          providerProfile: { total: providerTotal, withWeb: providerWithWeb },
          vendorProfile: { total: vendorTotal },
          providerProfileField: {
            total: profileFieldTotal,
            tariffOrMenuFields: profileFieldPriceCount,
          },
          serviceOffer: { total: serviceOfferTotal },
        },
      };
    } finally {
      await prisma.$disconnect();
    }
  } catch (err) {
    return {
      status: 'UNAVAILABLE',
      error: err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180),
    };
  }
}

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
      walkTsFiles(full, out);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function auditPricingEngines() {
  const catalogPath = path.join(ROOT, 'src', 'lib', 'constants', 'pricing-catalog.ts');
  const catalogContent = fs.existsSync(catalogPath) ? fs.readFileSync(catalogPath, 'utf8') : '';
  const basePriceMatches = catalogContent.match(/basePrice:\s*\d+/g) || [];

  const scanDirs = [path.join(ROOT, 'src', 'lib'), path.join(ROOT, 'src', 'features')];
  const consumersBasePriceEur = [];
  const consumersPricePerPaxCents = [];

  for (const dir of scanDirs) {
    for (const file of walkTsFiles(dir)) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      if (content.includes('basePriceEur')) consumersBasePriceEur.push(rel);
      if (content.includes('pricePerPaxCents')) consumersPricePerPaxCents.push(rel);
    }
  }

  return {
    pricingCatalogPath: 'src/lib/constants/pricing-catalog.ts',
    pricingCatalogNumericBasePrices: basePriceMatches.length,
    consumersBasePriceEurCount: consumersBasePriceEur.length,
    consumersBasePriceEur: consumersBasePriceEur.slice(0, 30),
    consumersPricePerPaxCentsCount: consumersPricePerPaxCents.length,
    consumersPricePerPaxCents: consumersPricePerPaxCents.slice(0, 30),
  };
}

async function main() {
  const dataLake = auditDataLake();
  const postgres = await auditPostgres();
  const pricingEngines = auditPricingEngines();

  const report = {
    schema: 'ear-os/censo-tarifas-fuentes@1',
    generatedAt: new Date().toISOString(),
    dataLake,
    postgres,
    pricingEngines,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(report, null, 2), 'utf8');

  console.log(`CENSO_WRITTEN=${path.relative(ROOT, OUTPUT_PATH)}`);
  console.log(
    `DATALAKE_TOTAL=${dataLake.totals.total} WEB=${dataLake.totals.withWeb} SOCIAL=${dataLake.totals.withSocial} WEB_OR_SOCIAL=${dataLake.totals.withWebOrSocial} NUMERIC_PRICE=${dataLake.totals.withNumericPrice} WITHOUT_PRICE=${dataLake.totals.withoutPrice}`,
  );
  console.log(`POSTGRES_STATUS=${postgres.status}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
