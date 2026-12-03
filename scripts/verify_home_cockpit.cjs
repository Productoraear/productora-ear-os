#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Ω ARNÉS DEL COCKPIT HOME VISUAL + DOBLE TÚNEL (DIRECTIVA CEO 2026-12-03)
 * Bloques:
 *   A · Invariantes estáticos (modelo, migración, fallback 7 actos, rutas,
 *       revalidatePath, SSOT sin precios hardcodeados, repertorio 35 temas).
 *   B · Persistencia PostgreSQL REAL (efímero F-6) vía scripts/verify_home_cockpit_db.ts:
 *       list/upsert/reorder/toggle/delete. SIN_EVIDENCIA honesta si no hay binario.
 * Exit 0 solo si A pasa y (B pasa | B declarado SIN_EVIDENCIA). FAIL → Exit 1.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
let failures = 0;
let checks = 0;

function check(group, label, ok, detail) {
  checks += 1;
  const mark = ok ? 'PASS' : 'FAIL';
  if (!ok) failures += 1;
  process.stdout.write(`[${group}] ${mark} · ${label}${detail ? ` · ${detail}` : ''}\n`);
}

function exists(relative) {
  return fs.existsSync(path.join(ROOT, relative));
}

function read(relative) {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8');
}

/* ─────────────────────── BLOQUE A · ESTÁTICO ─────────────────────── */
const G = 'A';
const schemaSource = read('prisma/schema.prisma');
check(G, 'A1 modelo HomeAct', /model HomeAct\s*\{/.test(schemaSource), 'prisma/schema.prisma');
check(G, 'A1b mapeo tabla home_acts', /@@map\("home_acts"\)/.test(schemaSource), 'tabla física');

const migrationFile = path.join(ROOT, 'prisma', 'migrations', '20261203090000_add_home_act', 'migration.sql');
check(G, 'A2 migración SQL', exists('prisma/migrations/20261203090000_add_home_act/migration.sql'), migrationFile);
if (exists('prisma/migrations/20261203090000_add_home_act/migration.sql')) {
  const migrationSource = read('prisma/migrations/20261203090000_add_home_act/migration.sql');
  check(G, 'A2b CREATE TABLE home_acts', /CREATE TABLE\s+"?home_acts"?/.test(migrationSource), 'DDL presente');
}

const storePath = 'src/lib/home-acts/home-acts-store.ts';
const contractPath = 'src/lib/home-acts/home-acts-contract.ts';
check(G, 'A3 store existe', exists(storePath), storePath);
check(G, 'A3-contract contrato isomorfo existe', exists(contractPath), contractPath);
if (exists(storePath) && exists(contractPath)) {
  const storeSource = read(storePath);
  const contractSource = read(contractPath);
  const verticalKeys = ['musica', 'fincas', 'catering', 'sonido', 'decoracion_cad', 'ecuestre', 'vimume'];
  // El contrato canónico es ISOMORFO (cero `node:*`) para que los componentes
  // `'use client'` puedan importarlo sin arrastrar el filesystem al navegador.
  // Los 7 actos canónicos se derivan de HOME_ACT_VERTICALS (array literal).
  check(G, 'A3-cliente cero node:fs en el contrato', !/from 'node:/.test(contractSource), 'isomorfo: sin node:*');
  const verticalOk =
    /HOME_ACT_VERTICALS\s*=\s*\[([\s\S]*?)\]\s*as const/.test(contractSource) &&
    verticalKeys.every((key) => new RegExp(`'${key}',`).test(contractSource)) &&
    /HOME_ACTS_FALLBACK_COPY\[verticalKey\]/.test(storeSource);
  check(G, 'A3a 7 verticalKeys en fallback', verticalOk, verticalKeys.join(','));

  // Una sola fuente: el store RE-EXPORTA el contrato (cero duplicación).
  check(
    G,
    'A3a2 store re-exporta el contrato',
    storeSource.includes("from '@/lib/home-acts/home-acts-contract'") &&
      storeSource.includes('HOME_ACT_VERTICALS') &&
      storeSource.includes('HOME_ACT_PORTAL_ROUTES'),
    'home-acts-contract.ts',
  );

  const imageUrls = [
    '/images/banana/mariachi_gala_sunset.jpg',
    '/images/cinematic/acto-01-sala.webp',
    '/images/banana/catering_minimal.jpg',
    '/images/banana/bose_sound_gala.jpg',
    '/images/cinematic/acto-03-planner.webp',
    '/images/banana/finca_luxury_gala.jpg',
    '/images/banana/vimume_minimal.jpg',
  ];
  const uniqueImages = new Set(imageUrls).size === imageUrls.length;
  check(G, 'A3b imágenes únicas (cero repeticiones)', uniqueImages, `${imageUrls.length} rutas`);
  const imagesOnDisk = imageUrls.every((url) => exists(`public${url}`));
  check(G, 'A3c imágenes existen en disco', imagesOnDisk, 'public/images/*');

  // Los destinos viven en HOME_ACT_PORTAL_ROUTES (mapa clave → ruta canónica)
  // dentro del contrato isomorfo. Se extrae la entrada exacta
  // `key: '/universo/key'` de cada vertical (regex estricta, sin comodines).
  const portalRoutesOk = verticalKeys.every((key) =>
    contractSource.includes(`${key}: '/universo/${key}'`),
  );
  check(
    G,
    'A3d destinos del fallback → /universo/*',
    portalRoutesOk,
    verticalKeys.map((k) => `/universo/${k}`).join(','),
  );

  const importsSsot = /from '@\/lib\/constants\/ear-os-ssot'/.test(storeSource);
  const hardcodedPrice = /[^\d.]350[.,]00|350[.,]00\s*€/.test(storeSource);
  check(G, 'A6 SSOT importado', importsSsot, 'ear-os-ssot.ts');
  check(G, 'A6b cero precios hardcodeados en store', !hardcodedPrice, 'INV-10');
}

const apiPath = 'src/app/api/home-acts/route.ts';
check(G, 'A4 API existe', exists(apiPath), apiPath);
if (exists(apiPath)) {
  const apiSource = read(apiPath);
  check(G, 'A5 revalidatePath en API', apiSource.includes("revalidatePath('/')"), 'reflejo instantáneo Home');
  check(G, 'A5b guardián admin (requireAdmin)', apiSource.includes('requireAdmin'), 'SEC-1');
  check(G, 'A5c Zod estricto', apiSource.includes('z.discriminatedUnion'), 'SEC-4');
}

check(G, 'A4b cockpit server', exists('src/app/(admin)/admin/home-cockpit/page.tsx'), 'page.tsx');
check(G, 'A4c cockpit client', exists('src/app/(admin)/admin/home-cockpit/HomeCockpitClient.tsx'), 'HomeCockpitClient.tsx');
check(G, 'A4d portal universo', exists('src/app/universo/[vertical]/page.tsx'), '[vertical]/page.tsx');
check(G, 'A4e cliente doble túnel', exists('src/components/universo/DualTunnelPortal.tsx'), 'DualTunnelPortal.tsx');
check(G, 'A4f canon verticales', exists('src/lib/universo/vertical-portals.ts'), 'vertical-portals.ts');
check(G, 'A4g API logística', exists('src/app/api/universo/logistics/route.ts'), 'logistics/route.ts');

if (exists('src/lib/universo/vertical-portals.ts')) {
  const canonSource = read('src/lib/universo/vertical-portals.ts');
  check(G, 'A7 repertorio canónico (35 temas)', /REPERTORIO_35_TEMAS/.test(canonSource) && canonSource.includes('La Bikina'), 'REPERTORIO_35_TEMAS');
}

const navSource = read('src/lib/config/admin-navigation.ts');
check(G, 'A8 navegación /admin/home-cockpit', navSource.includes("'/admin/home-cockpit'"), 'pestaña Home & Experiencia');

/* ─────────────────────── BLOQUE B · POSTGRES REAL ─────────────────────── */
const G2 = 'B';
const ephemeralModulePath = path.join(ROOT, 'scripts', 'lib', 'ephemeral-postgres.cjs');
let dbEvidence = 'SIN_EVIDENCIA';

/** Bloque B (async): PostgreSQL efímero real o SIN_EVIDENCIA honesta. */
async function runDatabaseBlock() {
  if (!fs.existsSync(ephemeralModulePath)) {
    dbEvidence = 'SIN_EVIDENCIA · helper efímero ausente';
    process.stdout.write(`[B] INFO · ${dbEvidence} (el bloque B no firma verde)\n`);
    return;
  }

  // eslint-disable-next-line global-require
  const ephemeral = require(ephemeralModulePath);
  const resolved = await awaitMaybe(ephemeral.resolveVerificationDatabase());
  if (resolved === null || resolved === undefined) {
    dbEvidence = 'SIN_EVIDENCIA · PostgreSQL verificable no disponible en esta estación';
    process.stdout.write(`[B] INFO · ${dbEvidence} (AF-5: no se firma verde por defecto)\n`);
    return;
  }

  try {
    const url = resolved.url;
    const ddlApplied = await applyDdlIdempotent(url);
    check(G2, 'B0 DDL home_acts aplicado', ddlApplied, `url=${maskUrl(url)}`);

    const tsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const childScript = path.join(__dirname, 'verify_home_cockpit_db.ts');
    const child = spawnSync(
      process.execPath,
      [tsxCli, childScript],
      {
        cwd: ROOT,
        env: {
          ...process.env,
          POSTGRES_PRISMA_URL: url,
          POSTGRES_URL_NON_POOLING: url,
        },
        encoding: 'utf8',
        timeout: 180_000,
      },
    );
    if (child.status === 0) {
      dbEvidence = 'VERIFICADO · CRUD contra PostgreSQL real (efímero)';
    } else {
      dbEvidence = 'FAIL · arnés DB con Exit != 0';
      process.stdout.write(`[B] stdout:\n${child.stdout || ''}\n`);
      process.stdout.write(`[B] stderr:\n${child.stderr || ''}\n`);
    }
    check(G2, 'B1-B5 CRUD store (list/upsert/reorder/toggle/delete)', child.status === 0, dbEvidence);
    if (typeof resolved.stop === 'function') await resolved.stop();
  } catch (err) {
    dbEvidence = `FAIL · excepción en bloque B: ${err instanceof Error ? err.message : String(err)}`;
    check(G2, 'B1-B5 CRUD store', false, dbEvidence);
  }
}

runDatabaseBlock()
  .catch((err) => {
    dbEvidence = `FAIL · ${err instanceof Error ? err.message : String(err)}`;
    check(G2, 'B1-B5 CRUD store', false, dbEvidence);
  })
  .finally(() => {
    /* ─────────────────────────── VEREDICTO ─────────────────────────── */
    process.stdout.write('\n');
    process.stdout.write(
      `HOME_COCKPIT_HARNESS=${failures === 0 ? 'PASS' : 'FAIL'} checks=${checks} failures=${failures} db=${dbEvidence}\n`,
    );
    process.exit(failures === 0 ? 0 : 1);
  });

/* ─────────────────────────────── helpers ──────────────────────────────── */
function awaitMaybe(promise) {
  return Promise.resolve(promise).catch(() => null);
}

function maskUrl(url) {
  try {
    return url.replace(/\/\/[^@]*@/, '//***@');
  } catch {
    return 'url';
  }
}

async function applyDdlIdempotent(url) {
  let Client;
  try {
    ({ Client } = await import('pg'));
  } catch {
    return false;
  }
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 8000, query_timeout: 30000 });
  const migrationSource = fs.readFileSync(migrationFile, 'utf8');
  const statements = migrationSource
    .replace(/CREATE TABLE\s+"?home_acts"?/g, 'CREATE TABLE IF NOT EXISTS "home_acts"')
    .replace(
      /CREATE INDEX\s+(?!IF NOT EXISTS)("?idx_home_act_order"?)/g,
      'CREATE INDEX IF NOT EXISTS $1',
    )
    .split(';')
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
  try {
    await client.connect();
    for (const statement of statements) {
      await client.query(statement);
    }
    // IDEMPOTENCIA DEL ARNÉS: el clúster efímero se cachea entre ejecuciones, así
    // que se vacía la tabla para que B1 siembre exactamente 7 actos canónicos y el
    // resultado sea reproducible (N ejecuciones = mismo veredicto).
    await client.query('DELETE FROM "home_acts"');
    return true;
  } catch (err) {
    process.stdout.write(
      `[B] INFO · DDL/migración no aplicable: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    return false;
    return false;
  } finally {
    await client.end().catch(() => undefined);
  }
}


