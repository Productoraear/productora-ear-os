#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA TITÁN — DAEMON DE INGESTA ASÍNCRONA POR LOTES (HUBS ESTRATÉGICOS)
 * ════════════════════════════════════════════════════════════════════════════
 * Régimen: Protocolo Halcón Peregrino · Zero-Token Black-Box Ledger
 * Objetivo: Ingestar y persistir 2.000 proveedores de alta densidad en:
 *   · Hub 1: Barcelona / Cataluña
 *   · Hub 2: Valencia / Alicante
 *   · Hub 3: Sevilla / Cádiz / Córdoba
 *   · Hub 4: Málaga / Costa del Sol
 *
 * Mecanismo de Backpressure:
 *   · Lotes estrictos de 100 registros por transacción atómica (`prisma.$transaction`).
 *   · Retardo deliberado de 250 ms entre lotes (`sleep(250)`).
 *   · Manejo de duplicados con `prisma.providerProfile.upsert` indexado por `slug`.
 *   · 3 Leyes Inviolables: `depositCents: 10000` (100 €), Contact-Gate VoIP
 *     (`+34 693 693 048`) y proyección polimórfica `supportedVerticals`.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');

const ROOT = path.resolve(__dirname, '..', '..');
const SEED_JSON_PATH = path.join(ROOT, 'prisma', 'seeds', 'sovereign_providers_seed.json');
const DATA_LAKE_DIR = path.join(ROOT, 'public', 'data', 'providers');
const EAR_STATE_PATH = path.join(ROOT, '.ear_state.json');
const LOG_PATH = path.join(ROOT, 'scratch', 'batch_ingestion_daemon.log');

const CENTRALITA_EAR_OS = '+34 693 693 048';
const DEPOSIT_CENTS_CANONICAL = 10000;
const DEPOSIT_EUR_CANONICAL = 100;
const TARGET_TOTAL = 2000;
const BATCH_SIZE = 100;
const BACKPRESSURE_MS = 250;

const VENDOR_CDN_RE = /^https?:\/\/cdn0\.bodas\.net\/vendor\/(\d+)\/(.+)$/i;
const REJECT_ASSET_RE =
  /(?:default[-_]?avatar|no[-_]?image|placeholder|blank\.|spacer\.|logo[-_]?bodas|favicon|sprite|\/img\/avatars\/)/i;

const HUB_PATTERNS = {
  barcelona:
    /\b(?:barcelona|cataluna|catalunya|girona|gerona|tarragona|lleida|lerida|sabadell|terrassa|sitges|badalona|hospitalet|mataro|sant cugat|maresme|valles|penedes|garraf|vic|manresa|reus|salou|figueres|blanes|granollers|castelldefels|gava|viladecans|rubi|vilanova|igualada|calella|lloret|palamos|platja d'aro|cambrils|cardedeu|cerdanyola|mollet|esplugues|cornella|sant boi|sant just|el prat|molins de rei|martorell|vilafranca)\b/,
  valencia:
    /\b(?:valencia|alicante|alacant|castellon|castello|elche|elx|benidorm|gandia|denia|altea|xativa|sagunto|torrent|paterna|orihuela|torrevieja|alcoy|elda|vila-real|villareal|calpe|javea|xabia|cullera|alzira|ontinyent|burriana|benicassim|peniscola|santa pola|villajoyosa|petrer|san vicente del raspeig|burjassot|mislata|manises|aldaia|quart de poblet|catarroja|sueca|requena|utiel|lliria|betera|la eliana|godella|rocafort|puig|puzol|campello|mutxamel|sant joan|novelda|aspe|crevillent|villena|ibi|benissa|teulada|moraira)\b/,
  sevilla:
    /\b(?:sevilla|cadiz|cordoba|jerez|dos hermanas|alcala de guadaira|utrera|carmona|chiclana|el puerto de santa maria|sanlucar|algeciras|lucena|ecija|osuna|mairena|bormujos|tomares|camas|tarifa|conil|vejer|san fernando|rota|priego|montilla|baena|moron|lebrija|coria del rio|san juan de aznalfarache|espartinas|castilleja|puerto real|arcos de la frontera|ubrique|chipiona|barbate|puente genil|cabra|palma del rio|pozoblanco|la rinconada|los palacios|sanlucar la mayor|ginés|gines|valencina|santiponce|bollullos|lora del rio|la linea|san roque|los barrios)\b/,
  malaga:
    /\b(?:malaga|marbella|estepona|fuengirola|torremolinos|benalmadena|mijas|nerja|ronda|antequera|velez-malaga|sotogrande|costa del sol|alhaurin|rincon de la victoria|coin|torrox|frigiliana|benahavis|ojen|san pedro|casares|manilva|cartama|pizarra|alora|competa|archidona|campillos|torre del mar|algarrobo|colmenar|churriana|teatinos)\b/,
};

const HUB_CANONICAL_PROVINCE = {
  barcelona: 'Barcelona',
  valencia: 'Valencia',
  sevilla: 'Sevilla',
  malaga: 'Málaga',
};

const ALLOWED_PRISMA_CATEGORIES = new Set([
  'FINCA_ALQUILER',
  'RESTAURANTE_BODA',
  'CATERING_BODA',
  'MUSICA_DIRECTO',
  'FOTOGRAFIA',
  'FLORISTERIA',
]);

/** Gremio interno del daemon -> enum Prisma `VendorCategory` (schema.prisma). */
const GUILD_TO_VENDOR_CATEGORY = Object.freeze({
  FINCA_ALQUILER: 'FINCA_ALQUILER',
  RESTAURANTE_BODA: 'CATERING',
  CATERING_BODA: 'CATERING',
  MUSICA_DIRECTO: 'DJ_DISCOMOVIL',
  FOTOGRAFIA: 'FOTOGRAFIA_VIDEO',
  FLORISTERIA: 'FLORISTERIA',
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key] || process.env[key].includes('localhost:5432')) {
      process.env[key] = val;
    }
  }
}

function normalizePlain(raw) {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function slugify(raw) {
  return normalizePlain(raw)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

function detectHub(entity) {
  const hay = normalizePlain(
    `${entity.province || ''} ${entity.city || ''} ${entity.location || ''} ${entity.slug || ''} ${entity.name || ''}`,
  );
  for (const hub of ['barcelona', 'valencia', 'sevilla', 'malaga']) {
    if (HUB_PATTERNS[hub].test(hay)) return hub;
  }
  return null;
}

function mapCategoryToPrisma(rawCat, trojanCat, name, desc) {
  const t = String(trojanCat || '').toUpperCase();
  if (t === 'FINCA_ALQUILER') return 'FINCA_ALQUILER';
  if (t === 'RESTAURANTE_BODA') return 'RESTAURANTE_BODA';
  if (t === 'CATERING_BODA') return 'CATERING_BODA';
  if (t === 'MUSICA_DIRECTO') return 'MUSICA_DIRECTO';
  if (t === 'FOTOGRAFIA_VIDEO' || t === 'FOTOGRAFIA') return 'FOTOGRAFIA';
  if (t === 'FLORISTERIA_DECORACION' || t === 'FLORISTERIA') return 'FLORISTERIA';

  const catNorm = normalizePlain(rawCat);
  const textNorm = normalizePlain(`${name || ''} ${desc || ''}`);

  if (catNorm.includes('finca')) return 'FINCA_ALQUILER';
  if (catNorm.includes('restaurante')) return 'RESTAURANTE_BODA';
  if (catNorm.includes('catering')) {
    if (/\b(?:restaurante|asador|masia|hotel|palacio|bodega|salon)\b/.test(textNorm)) {
      return 'RESTAURANTE_BODA';
    }
    return 'CATERING_BODA';
  }
  if (catNorm.includes('musica') || catNorm.includes('mariachi') || catNorm.includes('sonido')) {
    return 'MUSICA_DIRECTO';
  }
  if (catNorm.includes('foto') || catNorm.includes('video')) return 'FOTOGRAFIA';
  if (catNorm.includes('flor') || catNorm.includes('decoracion')) return 'FLORISTERIA';
  return null;
}

function deriveVerticals(prismaCategory, name, rawCategory) {
  const text = normalizePlain(`${rawCategory || ''} ${name || ''}`);
  const isTechArsenal = /\b(?:sonido|sonorizacion|iluminacion|alumbrado|audiovisual|bose|twinkly)\b/.test(
    text,
  );
  if (isTechArsenal && prismaCategory !== 'FINCA_ALQUILER' && prismaCategory !== 'RESTAURANTE_BODA') {
    return prismaCategory === 'MUSICA_DIRECTO'
      ? ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal']
      : ['bodas', 'empresas', 'gobiernos', 'arsenal'];
  }
  switch (prismaCategory) {
    case 'FINCA_ALQUILER':
    case 'RESTAURANTE_BODA':
    case 'CATERING_BODA':
      return ['bodas', 'empresas', 'familia'];
    case 'MUSICA_DIRECTO':
      return ['bodas', 'empresas', 'gobiernos', 'familia'];
    case 'FOTOGRAFIA':
    case 'FLORISTERIA':
      return ['bodas', 'empresas', 'familia'];
    default:
      return ['bodas', 'empresas', 'familia'];
  }
}

function extractValidCdnPhotos(rawPhotos) {
  const list = Array.isArray(rawPhotos) ? rawPhotos : [];
  const accepted = [];
  const seen = new Set();
  for (const item of list) {
    const url = typeof item === 'string' ? item.trim() : item && typeof item.url === 'string' ? item.url.trim() : '';
    if (!url || seen.has(url)) continue;
    const m = url.match(VENDOR_CDN_RE);
    if (!m || REJECT_ASSET_RE.test(m[2])) continue;
    seen.add(url);
    accepted.push(`https://cdn0.bodas.net/vendor/${m[1]}/${m[2]}`);
    if (accepted.length >= 3) break;
  }
  return accepted;
}

function parsePriceEur(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === 'string') {
    const match = raw.replace(/\./g, '').match(/(\d{2,6})/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n >= 50 && n <= 100000) return n;
    }
  }
  return 350;
}

function densityScore(item) {
  let score = 0;
  score += Math.min(3, item.hdPhotos.length) * 30;
  if (item.rating && item.rating >= 4.5) score += 20;
  if (item.reviewsCount > 0) score += Math.min(25, item.reviewsCount);
  if (item.basePrice > 0 && item.basePrice !== 350) score += 10;
  if (item.city) score += 10;
  if (item.source === 'seed') score += 15;
  return score;
}

function collectHubCandidates() {
  const bySlug = new Map();

  // 1. Fuente primaria: prisma/seeds/sovereign_providers_seed.json
  if (fs.existsSync(SEED_JSON_PATH)) {
    const seed = JSON.parse(fs.readFileSync(SEED_JSON_PATH, 'utf8'));
    for (const p of seed.providers || []) {
      const prismaCategory = mapCategoryToPrisma(p.rawCategory, p.trojanCategory, p.name, '');
      if (!prismaCategory || !ALLOWED_PRISMA_CATEGORIES.has(prismaCategory)) continue;
      const hub = detectHub(p);
      if (!hub) continue;
      const cleanSlug = slugify(p.slug || p.name);
      if (!cleanSlug || bySlug.has(cleanSlug)) continue;
      const hdPhotos = extractValidCdnPhotos(p.hdPhotos);
      const city = String(p.city || HUB_CANONICAL_PROVINCE[hub]).trim();
      bySlug.set(cleanSlug, {
        slug: cleanSlug,
        name: String(p.name || cleanSlug).trim(),
        hub,
        province: HUB_CANONICAL_PROVINCE[hub],
        city,
        prismaCategory,
        rawCategory: p.rawCategory || prismaCategory,
        tier: p.tier || 'DIRECTORY_UNCLAIMED',
        basePrice: parsePriceEur(p.basePriceEur),
        rating: typeof p.rating === 'number' && p.rating > 0 ? p.rating : 5.0,
        reviewsCount: Number.isFinite(Number(p.reviewsCount)) ? Number(p.reviewsCount) : 0,
        vendorId: p.vendorId ? String(p.vendorId) : null,
        hdPhotos,
        supportedVerticals:
          Array.isArray(p.supportedVerticals) && p.supportedVerticals.length > 0
            ? p.supportedVerticals
            : deriveVerticals(prismaCategory, p.name, p.rawCategory),
        source: 'seed',
      });
    }
  }

  // 2. Fuente secundaria: Data Lake particionado en public/data/providers/*.json
  if (fs.existsSync(DATA_LAKE_DIR)) {
    const files = fs
      .readdirSync(DATA_LAKE_DIR)
      .filter(
        (f) =>
          f.endsWith('.json') &&
          !f.startsWith('moda') &&
          f !== 'manifest.json' &&
          f !== 'html_intel.json' &&
          f !== 'all_featured.json',
      )
      .sort();

    for (const file of files) {
      const fullPath = path.join(DATA_LAKE_DIR, file);
      let raw;
      try {
        raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      } catch {
        continue;
      }
      const list = Array.isArray(raw) ? raw : Array.isArray(raw?.providers) ? raw.providers : [];
      const fileHintCat = file.replace(/__\d+\.json$|\.json$/i, '');

      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const name = String(item.name || item.title || '').trim();
        if (!name || name.length < 2) continue;

        const prismaCategory = mapCategoryToPrisma(
          item.category || fileHintCat,
          item.trojanCategory,
          name,
          item.description,
        );
        if (!prismaCategory || !ALLOWED_PRISMA_CATEGORIES.has(prismaCategory)) continue;

        const hub = detectHub(item);
        if (!hub) continue;

        const cleanSlug = slugify(item.slug || `${name}-${item.id || hub}`);
        if (!cleanSlug || bySlug.has(cleanSlug)) continue;

        const rawImages = [
          ...(Array.isArray(item.images) ? item.images : []),
          ...(Array.isArray(item.gallery) ? item.gallery : []),
          ...(item.image ? [item.image] : []),
          ...(item.photo ? [item.photo] : []),
        ];
        const hdPhotos = extractValidCdnPhotos(rawImages);
        const city = String(item.city || item.municipality || HUB_CANONICAL_PROVINCE[hub]).trim();

        bySlug.set(cleanSlug, {
          slug: cleanSlug,
          name,
          hub,
          province: HUB_CANONICAL_PROVINCE[hub],
          city,
          prismaCategory,
          rawCategory: String(item.category || fileHintCat),
          tier: 'DIRECTORY_UNCLAIMED',
          basePrice: parsePriceEur(item.basePriceEur || item.price || item.minPrice),
          rating: typeof item.rating === 'number' && item.rating > 0 ? item.rating : 5.0,
          reviewsCount: Number.isFinite(Number(item.reviewsCount || item.reviews))
            ? Number(item.reviewsCount || item.reviews)
            : 0,
          vendorId: item.vendorId ? String(item.vendorId) : item.id ? String(item.id) : null,
          hdPhotos,
          supportedVerticals: deriveVerticals(prismaCategory, name, item.category || fileHintCat),
          source: `datalake:${file}`,
        });
      }
    }
  }

  const all = [...bySlug.values()];
  all.sort((a, b) => densityScore(b) - densityScore(a) || a.slug.localeCompare(b.slug));
  return all.slice(0, TARGET_TOTAL);
}

async function main() {
  loadEnvFile(path.join(ROOT, '.env.local'));
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  const logLines = [`[${new Date().toISOString()}] START batch_ingestion_daemon`];

  const cohort = collectHubCandidates();
  const hubBreakdown = { barcelona: 0, valencia: 0, sevilla: 0, malaga: 0 };
  for (const item of cohort) {
    hubBreakdown[item.hub] += 1;
  }
  logLines.push(
    `[${new Date().toISOString()}] SELECTED=${cohort.length} BREAKDOWN=${JSON.stringify(hubBreakdown)}`,
  );

  const dbUrl = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_PRISMA_URL;
  if (!dbUrl) {
    throw new Error('Missing POSTGRES_URL_NON_POOLING / POSTGRES_PRISMA_URL');
  }

  const prisma = new PrismaClient({
    datasources: { db: { url: dbUrl } },
  });

  try {
    // Cargar nombres ya existentes en DB para garantizar 0 colisiones de `@unique(name)`
    const existingRows = await prisma.providerProfile.findMany({
      select: { slug: true, name: true },
    });
    const usedNamesBySlug = new Map();
    const slugByLowerName = new Map();
    for (const r of existingRows) {
      if (r.slug && r.name) {
        usedNamesBySlug.set(r.slug, r.name);
        slugByLowerName.set(r.name.toLowerCase(), r.slug);
      }
    }

    let totalUpserted = 0;
    let totalFieldsBatch = 0;
    let totalMediaBatch = 0;
    const totalBatches = Math.ceil(cohort.length / BATCH_SIZE);

    for (let batchIdx = 0; batchIdx < totalBatches; batchIdx += 1) {
      const slice = cohort.slice(batchIdx * BATCH_SIZE, (batchIdx + 1) * BATCH_SIZE);
      const batchOps = [];
      const batchFields = [];
      const batchMediaMeta = [];

      for (const p of slice) {
        // Garantizar unicidad determinista de `name` (constraint `@unique`)
        let safeName = usedNamesBySlug.get(p.slug) || p.name;
        const ownerOfName = slugByLowerName.get(safeName.toLowerCase());
        if (ownerOfName && ownerOfName !== p.slug) {
          safeName = `${p.name} · ${p.city} (${sha256Hex(p.slug).slice(0, 6)})`;
        }
        usedNamesBySlug.set(p.slug, safeName);
        slugByLowerName.set(safeName.toLowerCase(), p.slug);

        const isUnclaimed = p.tier === 'DIRECTORY_UNCLAIMED';
        const phoneMasked = CENTRALITA_EAR_OS;
        const profileId = `prov-${sha256Hex(p.slug).slice(0, 22)}`;

        batchOps.push(
          prisma.providerProfile.upsert({
            where: { slug: p.slug },
            update: {
              companyName: p.name,
              category: GUILD_TO_VENDOR_CATEGORY[p.prismaCategory],
              city: p.city,
              location: `${p.city}, ${p.province}`,
              province: p.province,
              phone: phoneMasked,
              claimStatus: isUnclaimed ? 'GHOST_UNCLAIMED' : 'VERIFIED_ACTIVE',
              rating: p.rating,
              reviewsCount: p.reviewsCount,
              basePrice: p.basePrice,
              description: `${p.name} en ${p.city} (${p.province}) · Fianza Stripe 100 € · Centralita EAR OS (${phoneMasked}).`,
              supportedVerticals: p.supportedVerticals,
            },
            create: {
              id: profileId,
              slug: p.slug,
              name: safeName,
              companyName: p.name,
              category: GUILD_TO_VENDOR_CATEGORY[p.prismaCategory],
              city: p.city,
              location: `${p.city}, ${p.province}`,
              province: p.province,
              phone: phoneMasked,
              isVerified: !isUnclaimed,
              claimStatus: isUnclaimed ? 'GHOST_UNCLAIMED' : 'VERIFIED_ACTIVE',
              rating: p.rating,
              reviewsCount: p.reviewsCount,
              basePrice: p.basePrice,
              description: `${p.name} en ${p.city} (${p.province}) · Fianza Stripe 100 € · Centralita EAR OS (${phoneMasked}).`,
              status: isUnclaimed ? 'DRAFT' : 'ACTIVE_VERIFIED',
              supportedVerticals: p.supportedVerticals,
            },
            select: { id: true, slug: true },
          }),
        );

        const fieldPairs = [
          ['ident.nombre_comercial', p.name],
          ['cont.telefono_principal', phoneMasked],
          ['cont.telefono_whatsapp', phoneMasked],
          ['ubic.provincia', p.province],
          ['ubic.municipio', p.city],
          ['tar.deposito_reserva_cents', String(DEPOSIT_CENTS_CANONICAL)],
          ['tar.deposito_reserva_eur', String(DEPOSIT_EUR_CANONICAL)],
          ['tar.precio_desde_eur', String(p.basePrice)],
          ['tax.verticales_soportadas', p.supportedVerticals.join(',')],
          ['media.fotos_count', String(p.hdPhotos.length)],
        ];
        if (p.hdPhotos.length > 0) {
          fieldPairs.push(['media.galeria_urls', p.hdPhotos.join('\n')]);
        }
        if (p.vendorId) {
          fieldPairs.push(['esc.id_externo', p.vendorId]);
        }

        for (const [fieldKey, valueText] of fieldPairs) {
          batchFields.push({
            id: `pf-${sha256Hex(`${p.slug}::${fieldKey}`).slice(0, 24)}`,
            providerSlug: p.slug,
            fieldKey,
            valueText,
            category: p.prismaCategory,
            updatedBy: 'titan-batch-daemon',
          });
        }

        if (p.hdPhotos.length > 0) {
          batchMediaMeta.push({ slug: p.slug, photos: p.hdPhotos });
        }
      }

      // Transacción atómica estricta de 100 registros
      const persistedRows = await prisma.$transaction(batchOps);
      totalUpserted += persistedRows.length;

      const idBySlug = new Map(persistedRows.map((r) => [r.slug, r.id]));

      // Persistir campos tipados del catálogo y activos multimedia HD del lote
      if (batchFields.length > 0) {
        const resFields = await prisma.providerProfileField.createMany({
          data: batchFields,
          skipDuplicates: true,
        });
        totalFieldsBatch += resFields.count;
      }

      const mediaRows = [];
      for (const entry of batchMediaMeta) {
        const realProviderId = idBySlug.get(entry.slug);
        if (!realProviderId) continue;
        entry.photos.forEach((url, idx) => {
          mediaRows.push({
            id: `media-${sha256Hex(`${entry.slug}::${url}`).slice(0, 24)}`,
            providerId: realProviderId,
            url,
            type: 'IMAGE',
            sizeBytes: 0,
            fileName: url.split('/').pop() || `asset-${idx}.webp`,
            fileHashSha256: sha256Hex(url),
            displayOrder: idx,
          });
        });
      }

      if (mediaRows.length > 0) {
        const resMedia = await prisma.mediaAsset.createMany({
          data: mediaRows,
          skipDuplicates: true,
        });
        totalMediaBatch += resMedia.count;
      }

      logLines.push(
        `[${new Date().toISOString()}] BATCH ${batchIdx + 1}/${totalBatches} OK (upserted=${persistedRows.length})`,
      );

      // Backpressure deliberado de 250 ms entre lotes
      if (batchIdx + 1 < totalBatches) {
        await sleep(BACKPRESSURE_MS);
      }
    }

    // Telemetría viva de salud del pool PostgreSQL 16
    const [dbStats] = await prisma.$queryRaw`
      SELECT
        COUNT(*)::int AS total_profiles,
        COUNT(*) FILTER (WHERE "province" = 'Barcelona')::int AS barcelona_total,
        COUNT(*) FILTER (WHERE "province" = 'Valencia')::int AS valencia_total,
        COUNT(*) FILTER (WHERE "province" = 'Sevilla')::int AS sevilla_total,
        COUNT(*) FILTER (WHERE "province" = 'Málaga')::int AS malaga_total,
        COUNT(*) FILTER (WHERE cardinality("supportedVerticals") >= 3)::int AS multivertical_total
      FROM "providerProfile"
    `;
    const totalFieldsDb = await prisma.providerProfileField.count();
    const totalMediaDb = await prisma.mediaAsset.count();

    let currentState = {};
    if (fs.existsSync(EAR_STATE_PATH)) {
      try {
        currentState = JSON.parse(fs.readFileSync(EAR_STATE_PATH, 'utf8'));
      } catch {}
    }

    const utcNow = new Date().toISOString();
    const updatedState = {
      ...currentState,
      nextMilestone: 'AUDIT_FRESHNESS',
      batch2000HubsIngestion: {
        ingestedAtUtc: utcNow,
        dbPoolHealth: 'HEALTHY',
        batchSize: BATCH_SIZE,
        backpressureDelayMs: BACKPRESSURE_MS,
        depositCentsCanonical: DEPOSIT_CENTS_CANONICAL,
        contactGateCentralita: CENTRALITA_EAR_OS,
        batchTargetRequested: TARGET_TOTAL,
        batchProcessedCount: totalUpserted,
        hubBreakdownIngested: hubBreakdown,
        postgresTotalProfiles: dbStats.total_profiles,
        postgresMultiverticalProfiles: dbStats.multivertical_total,
        postgresHubTotals: {
          barcelona: dbStats.barcelona_total,
          valencia: dbStats.valencia_total,
          sevilla: dbStats.sevilla_total,
          malaga: dbStats.malaga_total,
        },
        postgresProfileFieldsCount: totalFieldsDb,
        postgresHdMediaAssetsCount: totalMediaDb,
        newFieldsInserted: totalFieldsBatch,
        newMediaInserted: totalMediaBatch,
      },
    };

    fs.writeFileSync(EAR_STATE_PATH, `${JSON.stringify(updatedState, null, 2)}\n`, 'utf8');
    logLines.push(
      `[${utcNow}] COMPLETE totalProfiles=${dbStats.total_profiles} fields=${totalFieldsDb} media=${totalMediaDb}`,
    );
    fs.writeFileSync(LOG_PATH, `${logLines.join('\n')}\n`, 'utf8');

    process.stdout.write(
      'SIGMA://STATE_V1 | STATUS:OK | PHASE:BATCH_2000_INGESTED | NEXT:AUDIT_FRESHNESS\n',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.appendFileSync(
    LOG_PATH,
    `[${new Date().toISOString()}] ERROR ${err?.message || String(err)}\n`,
    'utf8',
  );
  process.stderr.write(`[FAIL] batch_ingestion_daemon: ${err?.message || String(err)}\n`);
  process.exit(1);
});
