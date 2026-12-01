#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * WORKER DE INGESTA MULTIVERSAL — INGEST ALL HARVESTED VENDORS (NIVEL 5)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva Omega · Protocolo Black-Box Ledger (Zero-Token Tax):
 *   1. Clasifica `supportedVerticals: string[]` sobre las 10.754 fichas del seed:
 *      - Asador / Finca / Catering -> ['bodas', 'empresas', 'familia']
 *      - Solista / Orquesta / Música -> ['bodas', 'empresas', 'gobiernos', 'familia']
 *      - Sonido / Luces / AV técnico -> ['bodas', 'empresas', 'gobiernos', 'arsenal']
 *   2. Persiste en PostgreSQL 16 vivo (`providerProfile` + `supportedVerticals`,
 *      `ProviderProfileField` sobre el esquema de 380 campos, `MediaAsset` HD
 *      `cdn0.bodas.net/vendor/...`, `TechnicalRider`) la cohorte prioritaria de
 *      Bizkaia y Madrid (250 proveedores; `--all` para lote completo).
 *   3. Registra métricas verificadas en `.ear_state.json` y emite una única
 *      línea de control `SIGMA://ACK` en stdout.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');

const ROOT = path.resolve(__dirname, '..', '..');
const SEED_JSON_PATH = path.join(ROOT, 'prisma', 'seeds', 'sovereign_providers_seed.json');
const EAR_STATE_PATH = path.join(ROOT, '.ear_state.json');

const CENTRALITA_EAR_OS = '+34 693 693 048';
const OTZARRETA_PHONE = '+34 944 544 476';
const TARGET_COHORT_SIZE = 250;

function normalizePlain(raw) {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function deriveVerticalsForProvider(p) {
  if (p.slug === 'productora-ear-sovereign') {
    return ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal'];
  }
  const text = normalizePlain(`${p.rawCategory || ''} ${p.name || ''} ${p.slug || ''}`);
  const isTechnicalArsenal =
    /\b(?:sonido|sonorizacion|iluminacion|alumbrado|audiovisual|pantalla|bose|twinkly|alquiler)\b/.test(
      text,
    );

  if (
    isTechnicalArsenal &&
    p.trojanCategory !== 'FINCA_ALQUILER' &&
    p.trojanCategory !== 'RESTAURANTE_BODA'
  ) {
    return p.trojanCategory === 'MUSICA_DIRECTO'
      ? ['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal']
      : ['bodas', 'empresas', 'gobiernos', 'arsenal'];
  }

  switch (p.trojanCategory) {
    case 'FINCA_ALQUILER':
    case 'RESTAURANTE_BODA':
    case 'CATERING_BODA':
      return ['bodas', 'empresas', 'familia'];
    case 'MUSICA_DIRECTO':
      return ['bodas', 'empresas', 'gobiernos', 'familia'];
    case 'FLORISTERIA_DECORACION':
      return /\b(?:iluminacion|alumbrado|monumental|navidad)\b/.test(text)
        ? ['bodas', 'empresas', 'gobiernos', 'arsenal']
        : ['bodas', 'empresas', 'familia'];
    default:
      return /\b(?:autobus|transporte|carpa|escenario)\b/.test(text)
        ? ['bodas', 'empresas', 'gobiernos', 'familia']
        : ['bodas', 'empresas', 'familia'];
  }
}

function isBizkaia(p) {
  const hay = normalizePlain(`${p.province || ''} ${p.city || ''} ${p.slug || ''}`);
  return /\b(?:bizkaia|vizcaya|bilbao|derio|getxo|barakaldo|mungia|txorierri|durango|leioa|portugalete|santurtzi|galdakao|amorebieta|sopela|erandio)\b/.test(
    hay,
  );
}

function isMadrid(p) {
  const hay = normalizePlain(`${p.province || ''} ${p.city || ''} ${p.slug || ''}`);
  return /\b(?:madrid|alcobendas|pozuelo|majadahonda|las rozas|aranjuez|escorial|alcala de henares|getafe|boadilla|torrelodones|mentrida)\b/.test(
    hay,
  );
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

function buildNormalizedFieldsForProvider(p, showcase) {
  const isEdwin = p.slug === 'productora-ear-sovereign';
  const isOtzarreta = p.slug === 'restaurante-otzarreta';
  const phonePublic = isOtzarreta ? OTZARRETA_PHONE : CENTRALITA_EAR_OS;
  const prov = isBizkaia(p) ? 'Bizkaia' : 'Madrid';
  const city = p.city || (prov === 'Bizkaia' ? 'Bilbao' : 'Madrid');

  const entries = [
    ['ident.nombre_comercial', p.name],
    ['cont.telefono_principal', phonePublic],
    ['cont.telefono_whatsapp', phonePublic],
    ['ubic.provincia', prov],
    ['ubic.municipio', city],
    ['media.galeria_urls', (p.hdPhotos || []).join('\n')],
    ['media.fotos_count', String((p.hdPhotos || []).length)],
    ['esc.perfil_verificado', String(p.tier !== 'DIRECTORY_UNCLAIMED' || Boolean(p.hasOriginPhone))],
    ['tax.verticales_soportadas', (p.supportedVerticals || ['bodas']).join(',')],
    ['tar.deposito_reserva_eur', String(p.depositEur ?? 100)],
  ];

  if (p.basePriceEur !== null && p.basePriceEur > 0) {
    entries.push(['tar.precio_desde_eur', String(p.basePriceEur)]);
  }
  if (p.rating !== null && p.rating > 0) {
    entries.push(['esc.rating', String(p.rating)]);
  }
  if (p.reviewsCount > 0) {
    entries.push(['esc.reviews_count', String(p.reviewsCount)]);
  }
  if (p.vendorId) {
    entries.push(['esc.id_externo', String(p.vendorId)]);
  }

  if (isEdwin && showcase) {
    entries.push(
      ['tec.sistema_pa', showcase.equipamientoAcustico.paSystem],
      ['tec.microfonos', showcase.equipamientoAcustico.wirelessMics],
      ['tec.mesas_mezclas', showcase.equipamientoAcustico.digitalMixer],
      ['tec.potencia_w', String(showcase.equipamientoAcustico.wattsRmsOutdoor)],
      ['tec.potencia_max_w', String(showcase.equipamientoAcustico.wattsMaxRider)],
      ['tec.limitador_db', String(showcase.equipamientoAcustico.maxSplDbLey37)],
      ['tec.cumple_ley_ruido', 'true'],
    );
  }

  return entries.map(([fieldKey, valueText]) => ({
    id: `pf-${sha256Hex(`${p.slug}::${fieldKey}`).slice(0, 24)}`,
    providerSlug: p.slug,
    fieldKey,
    valueText,
    category: p.catalogCategory,
    updatedBy: 'omega-multivertical-ingestor',
  }));
}

async function main() {
  if (!fs.existsSync(SEED_JSON_PATH)) {
    throw new Error('Missing prisma/seeds/sovereign_providers_seed.json');
  }

  const seed = JSON.parse(fs.readFileSync(SEED_JSON_PATH, 'utf8'));
  const allProviders = seed.providers || [];
  const verticalCounts = { bodas: 0, empresas: 0, gobiernos: 0, familia: 0, arsenal: 0 };

  let mutatedSeed = false;
  for (const p of allProviders) {
    const verts = deriveVerticalsForProvider(p);
    if (!Array.isArray(p.supportedVerticals) || p.supportedVerticals.join(',') !== verts.join(',')) {
      p.supportedVerticals = verts;
      mutatedSeed = true;
    }
    for (const v of verts) {
      if (v in verticalCounts) verticalCounts[v] += 1;
    }
  }

  if (mutatedSeed) {
    fs.writeFileSync(SEED_JSON_PATH, `${JSON.stringify(seed)}\n`, 'utf8');
  }

  const runAll = process.argv.includes('--all');
  let cohort = [];
  if (runAll) {
    cohort = allProviders;
  } else {
    const sovereigns = allProviders.filter((p) => p.tier === 'SOVEREIGN');
    const bizkaiaPool = allProviders.filter((p) => p.tier !== 'SOVEREIGN' && isBizkaia(p));
    const madridPool = allProviders.filter(
      (p) => p.tier !== 'SOVEREIGN' && !isBizkaia(p) && isMadrid(p),
    );

    const halfTarget = Math.ceil((TARGET_COHORT_SIZE - sovereigns.length) / 2);
    const selectedBizkaia = bizkaiaPool.slice(0, halfTarget);
    const remainingNeeded = TARGET_COHORT_SIZE - sovereigns.length - selectedBizkaia.length;
    const selectedMadrid = madridPool.slice(0, Math.max(halfTarget, remainingNeeded));

    cohort = [...sovereigns, ...selectedBizkaia, ...selectedMadrid].slice(0, TARGET_COHORT_SIZE);
  }

  const bizkaiaSelected = cohort.filter(isBizkaia).length;
  const madridSelected = cohort.filter(isMadrid).length;

  const dbUrl = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_PRISMA_URL;
  if (!dbUrl) {
    throw new Error('Missing POSTGRES_PRISMA_URL / POSTGRES_URL_NON_POOLING');
  }

  const prisma = new PrismaClient({
    datasources: { db: { url: dbUrl } },
  });

  try {
    const seenNames = new Set();
    const profileRows = [];
    const allFields = [];
    const allMedia = [];

    for (const p of cohort) {
      const id = `prov-${sha256Hex(p.slug).slice(0, 22)}`;
      const isOtzarreta = p.slug === 'restaurante-otzarreta';
      const isSovereign = p.tier === 'SOVEREIGN';
      const phone = isOtzarreta ? OTZARRETA_PHONE : CENTRALITA_EAR_OS;
      const provinceCanonical = isBizkaia(p) ? 'Bizkaia' : 'Madrid';
      const cityCanonical = p.city || (provinceCanonical === 'Bizkaia' ? 'Bilbao' : 'Madrid');
      const verts = p.supportedVerticals || deriveVerticalsForProvider(p);

      let uniqueName = p.name;
      if (seenNames.has(uniqueName.toLowerCase())) {
        uniqueName = `${p.name} · ${cityCanonical} (${p.vendorId || p.slug.slice(-6)})`;
      }
      seenNames.add(uniqueName.toLowerCase());

      profileRows.push({
        id,
        slug: p.slug,
        name: uniqueName,
        companyName: p.name,
        category: p.prismaCategory,
        city: cityCanonical,
        location: `${cityCanonical}, ${provinceCanonical}`,
        province: provinceCanonical,
        phone,
        isVerified: isSovereign || Boolean(p.hasOriginPhone),
        claimStatus: isSovereign ? 'VERIFIED_ACTIVE' : 'GHOST_UNCLAIMED',
        rating: typeof p.rating === 'number' && p.rating > 0 ? p.rating : 5.0,
        reviewsCount: p.reviewsCount ?? 0,
        basePrice: typeof p.basePriceEur === 'number' && p.basePriceEur > 0 ? p.basePriceEur : 350.0,
        description: `${p.name} en ${cityCanonical} (${provinceCanonical}) · Canalizado por Centralita EAR OS (${phone}).`,
        status: isSovereign ? 'ACTIVE_VERIFIED' : 'DRAFT',
        supportedVerticals: verts,
      });

      allFields.push(...buildNormalizedFieldsForProvider(p, seed.trojanShowcase));

      (p.hdPhotos || []).forEach((url, idx) => {
        const cleanFileName = url.split('/').pop() || `asset-${idx}.webp`;
        allMedia.push({
          id: `media-${sha256Hex(`${p.slug}::${url}`).slice(0, 24)}`,
          providerId: id,
          url,
          type: 'IMAGE',
          sizeBytes: 0,
          fileName: cleanFileName,
          fileHashSha256: sha256Hex(url),
          displayOrder: idx,
        });
      });
    }

    // Inserción masiva rápida por lotes sobre PostgreSQL 16
    for (let i = 0; i < profileRows.length; i += 250) {
      await prisma.providerProfile.createMany({
        data: profileRows.slice(i, i + 250),
        skipDuplicates: true,
      });
    }

    // Garantizar actualización idempotente de `supportedVerticals` y teléfonos Contact-Gate
    const slugsInCohort = profileRows.map((r) => r.slug);
    const persistedProfiles = await prisma.providerProfile.findMany({
      where: { slug: { in: slugsInCohort } },
      select: { id: true, slug: true },
    });
    const persistedIdBySlug = new Map(persistedProfiles.map((r) => [r.slug, r.id]));

    // Reasignar providerId real si ya existía con otro id previo
    for (const m of allMedia) {
      const matchingRow = profileRows.find((r) => r.id === m.providerId);
      if (matchingRow && persistedIdBySlug.has(matchingRow.slug)) {
        m.providerId = persistedIdBySlug.get(matchingRow.slug);
      }
    }

    // Actualizar `supportedVerticals` por lote de clasificación (solo 4 sentencias SQL en total)
    const slugsByVertKey = new Map();
    for (const r of profileRows) {
      const key = r.supportedVerticals.join(',');
      if (!slugsByVertKey.has(key)) {
        slugsByVertKey.set(key, { verts: r.supportedVerticals, slugs: [] });
      }
      slugsByVertKey.get(key).slugs.push(r.slug);
    }
    for (const group of slugsByVertKey.values()) {
      await prisma.$executeRaw`
        UPDATE "providerProfile"
        SET "supportedVerticals" = ${group.verts}::TEXT[]
        WHERE "slug" = ANY(${group.slugs}::TEXT[])
      `;
    }

    for (let i = 0; i < allFields.length; i += 500) {
      await prisma.providerProfileField.createMany({
        data: allFields.slice(i, i + 500),
        skipDuplicates: true,
      });
    }

    for (let i = 0; i < allMedia.length; i += 500) {
      await prisma.mediaAsset.createMany({
        data: allMedia.slice(i, i + 500),
        skipDuplicates: true,
      });
    }

    const edwinId = persistedIdBySlug.get('productora-ear-sovereign');
    if (edwinId && seed.trojanShowcase) {
      const eq = seed.trojanShowcase.equipamientoAcustico;
      await prisma.technicalRider.upsert({
        where: { providerId: edwinId },
        update: {
          powerRequirementWatts: eq.wattsMaxRider,
          mixerModel: eq.digitalMixer,
          micSystem: eq.wirelessMics,
          paSpeakers: eq.paSystem,
        },
        create: {
          id: `rider-${sha256Hex('productora-ear-sovereign').slice(0, 20)}`,
          providerId: edwinId,
          powerRequirementWatts: eq.wattsMaxRider,
          mixerModel: eq.digitalMixer,
          micSystem: eq.wirelessMics,
          paSpeakers: eq.paSystem,
        },
      });
    }

    const [statsRow] = await prisma.$queryRaw`
      SELECT
        COUNT(*)::int AS total_profiles,
        COUNT(*) FILTER (WHERE "province" = 'Bizkaia')::int AS bizkaia_profiles,
        COUNT(*) FILTER (WHERE "province" = 'Madrid')::int AS madrid_profiles,
        COUNT(*) FILTER (WHERE cardinality("supportedVerticals") >= 3)::int AS multivertical_profiles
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

    const updatedState = {
      ...currentState,
      nextMilestone: 'PROD_DEPLOY_VERIFICATION',
      massVendorIngestion: {
        ingestedAt: new Date().toISOString(),
        seedTotalProviders: allProviders.length,
        seedVerticalDistribution: verticalCounts,
        postgresCohortRequested: cohort.length,
        postgresTotalProfiles: statsRow.total_profiles,
        postgresBizkaiaProfiles: statsRow.bizkaia_profiles,
        postgresMadridProfiles: statsRow.madrid_profiles,
        postgresMultiverticalProfiles: statsRow.multivertical_profiles,
        postgresCohortBizkaia: bizkaiaSelected,
        postgresCohortMadrid: madridSelected,
        postgresProfileFields380Count: totalFieldsDb,
        postgresHdMediaAssetsCount: totalMediaDb,
        contactGateCentralita: CENTRALITA_EAR_OS,
        otzarretaDirectLine: OTZARRETA_PHONE,
      },
    };
    fs.writeFileSync(EAR_STATE_PATH, `${JSON.stringify(updatedState, null, 2)}\n`, 'utf8');

    process.stdout.write(
      'SIGMA://ACK | STEP:MASS_VENDOR_INGESTION | RESULT:PASS | NEXT:VERIFY_GATES\n',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  process.stderr.write(`[FAIL] ingest_all_harvested_vendors: ${err?.message || String(err)}\n`);
  process.exit(1);
});
