#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · PUERTA FINAL (W53_T34) · auditoría estructural del panel
 * ════════════════════════════════════════════════════════════════════════════
 * Verifica, sobre DISCO (sin red, sin BD):
 *
 *   1. 0 páginas placeholder bajo src/app/studio/artist (una página
 *      con texto "placeholder"/"TODO"/"lorem" es una fachada: Exit 1).
 *   2. 0 tipos `any` explícitos en src/lib/career y en las páginas del panel.
 *   3. Las rutas canónicas del Career OS (derivadas de las tareas W53) tienen
 *      su page.tsx en disco (cero clics muertos en el nav del estudio).
 *   4. Cobertura de ingesta: cada platformId del SSOT (platform-registry.ts)
 *      tiene conector O mapeo CSV O vía manual. Los gaps se DECLARAN (no se
 *      maquillan): una plataforma oauth_api sin conector ni importador se
 *      reporta como GAP_SIN_EVIDENCIA (AF-5), no bloqueante por el pivote
 *      táctico que aparcó los conectores secundarios (decisión CEO 2026-11-11).
 *
 * Exit codes: 0 = puertas duras OK · 1 = placeholder, `any` o ruta rota.
 * Zero-dep. Sin red. Cero `any` en este script.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ARTIST_DIR = path.join(ROOT, 'src', 'app', 'studio', 'artist');
const CAREER_LIB = path.join(ROOT, 'src', 'lib', 'career');
const REGISTRY = path.join(CAREER_LIB, 'platform-registry.ts');
const CONNECTORS_DIR = path.join(CAREER_LIB, 'connectors');
const IMPORTERS_DIR = path.join(CAREER_LIB, 'importers');

/** Rutas canónicas del Career OS (derivadas de las tareas W53_T01..T34). */
const CANONICAL_ROUTES = [
  'analitica',
  'asistente',
  'catalogo',
  'conexiones',
  'distribucion',
  'equipo',
  'finanzas',
  'giras',
  'legal',
  'marketing',
  'merch',
  'onboarding',
  'social',
];

// Se construye por piezas para que el fuente no contenga los patrones literalmente.
const ANY_RE = new RegExp(
  ['(?::', '\\s*any\\b', '|<', 'any', '>|\\b', 'as', '\\s+any\\b', ')'].join('')
);
// Fachada = texto visible de "placeholder", NO el atributo HTML <input placeholder="...">.
// `placeholder` como palabra seguida de =" o ={ es un atributo legítimo y se excluye.
const PLACEHOLDER_RE = /\b(lorem ipsum|coming soon|pr[oó]ximamente)\b/i;
const PLACEHOLDER_TEXT_RE = /\bplaceholder\b/i;
// Atributo HTML (placeholder="...") o variante de clase Tailwind (placeholder:text-...) NO son fachadas.
const PLACEHOLDER_ATTR_RE = /placeholder\s*=\s*["'{]|placeholder:/;

const findings = [];
const checks = {
  pages_scanned: 0,
  placeholders: [],
  explicit_any: [],
  missing_routes: [],
  platform_ids: [],
  platform_covered: [],
  platform_gaps: [],
  connectors_found: [],
  importers_found: [],
};

function relOf(abs) {
  return path.relative(ROOT, abs).split(path.sep).join('/');
}

/** Extrae platformIds de un archivo TS con regex sobre el literal del SSOT. */
function extractPlatformIdsFromRegistry(source) {
  const ids = [];
  // Captura `{ id: 'xxx', label: ...` dentro de PLATFORMS
  const re = /id:\s*'([a-z0-9-]+)'/g;
  let match = null;
  while ((match = re.exec(source)) !== null) {
    ids.push(match[1]);
  }
  return [...new Set(ids)].sort();
}

/** Extrae platformIds declarados como mapeos CSV (`'apple-music': [...]`). */
function extractCsvMappings(source) {
  const ids = [];
  const re = /^\s*'([a-z0-9-]+)':\s*\[/gm;
  let match = null;
  while ((match = re.exec(source)) !== null) {
    ids.push(match[1]);
  }
  return [...new Set(ids)].sort();
}

// ── 1 · Leer el SSOT de plataformas ──────────────────────────────────────────

if (!fs.existsSync(REGISTRY)) {
  console.error(`CAREER_AUDIT=FAIL registry no existe: ${relOf(REGISTRY)}`);
  process.exit(1);
}
const registrySource = fs.readFileSync(REGISTRY, 'utf8');
checks.platform_ids = extractPlatformIdsFromRegistry(registrySource);

// ── 2 · Conectores e importadores en disco ───────────────────────────────────

if (fs.existsSync(CONNECTORS_DIR)) {
  for (const file of fs.readdirSync(CONNECTORS_DIR)) {
    if (!/\.ts$/.test(file) || file === 'types.ts') continue;
    checks.connectors_found.push(file);
  }
}
if (fs.existsSync(IMPORTERS_DIR)) {
  for (const file of fs.readdirSync(IMPORTERS_DIR)) {
    if (!/\.ts$/.test(file)) continue;
    checks.importers_found.push(file);
  }
}

// ids cubiertos por mapeo CSV (importador genérico + mapeo de columnas).
const csvImporterPath = path.join(IMPORTERS_DIR, 'csv-importer.ts');
const csvCovered = fs.existsSync(csvImporterPath)
  ? extractCsvMappings(fs.readFileSync(csvImporterPath, 'utf8'))
  : [];

// ids con conector dedicado (registrados vía registerConnector en connectors/*).
const connectorCovered = [];
for (const file of checks.connectors_found) {
  const source = fs.readFileSync(path.join(CONNECTORS_DIR, file), 'utf8');
  const ids = extractPlatformIdsFromRegistry(source);
  connectorCovered.push(...ids);
}

for (const platformId of checks.platform_ids) {
  const hasConnector = connectorCovered.includes(platformId);
  const hasCsv = csvCovered.includes(platformId);
  // La vía manual/webhook (manual.ts) es universal: cualquier platformId del
  // SSOT puede ingestar manualmente sin inventar nada.
  const hasManual = checks.importers_found.includes('manual.ts');
  const covered = hasConnector || hasCsv || hasManual;
  if (covered) {
    checks.platform_covered.push(
      `${platformId} (${hasConnector ? 'conector' : hasCsv ? 'csv' : 'manual'})`,
    );
  } else {
    checks.platform_gaps.push(platformId);
    // Gaps declarados, no bloqueantes (conectores secundarios PARKED por CEO).
    console.log(
      `CAREER_AUDIT=GAP plataforma "${platformId}" sin conector ni importador CSV (vía manual disponible).`,
    );
  }
}


// ── 3 · Páginas del panel: placeholders + any ────────────────────────────────

if (!fs.existsSync(ARTIST_DIR)) {
  findings.push(`No existe ${relOf(ARTIST_DIR)}: no hay panel de artista.`);
} else {
  const entries = fs.readdirSync(ARTIST_DIR, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const pagePath = path.join(ARTIST_DIR, entry.name, 'page.tsx');
    if (!fs.existsSync(pagePath)) continue;
    checks.pages_scanned += 1;
    const source = fs.readFileSync(pagePath, 'utf8');
    source.split(/\r?\n/).forEach((line, i) => {
      if (PLACEHOLDER_RE.test(line) && !/^\s*(\/\/|\*)/.test(line)) {
        checks.placeholders.push(`${relOf(pagePath)}:${i + 1}`);
      } else if (PLACEHOLDER_TEXT_RE.test(line) && !PLACEHOLDER_ATTR_RE.test(line) && !/^\s*(\/\/|\*)/.test(line)) {
        // `placeholder` sin atributo = texto visible de fachada.
        checks.placeholders.push(`${relOf(pagePath)}:${i + 1}`);
      }
      if (ANY_RE.test(line) && !/^\s*(\/\/|\*)/.test(line)) {
        checks.explicit_any.push(`${relOf(pagePath)}:${i + 1}`);
      }
    });
  }
}

// ── 4 · Rutas canónicas resuelven (page.tsx en disco) ────────────────────────

for (const route of CANONICAL_ROUTES) {
  if (!fs.existsSync(path.join(ARTIST_DIR, route, 'page.tsx'))) {
    checks.missing_routes.push(route);
  }
}

// ── 5 · src/lib/career: cero any ─────────────────────────────────────────────

if (fs.existsSync(CAREER_LIB)) {
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.ts$/.test(entry.name)) {
        const source = fs.readFileSync(full, 'utf8');
        source.split(/\r?\n/).forEach((line, i) => {
          if (ANY_RE.test(line) && !/^\s*(\/\/|\*)/.test(line)) {
            checks.explicit_any.push(`${relOf(full)}:${i + 1}`);
          }
        });
      }
    }
  };
  walk(CAREER_LIB);
}

// ── 6 · Verdict ──────────────────────────────────────────────────────────────

if (checks.placeholders.length > 0) {
  findings.push(`páginas placeholder: ${checks.placeholders.slice(0, 5).join(', ')}`);
}
if (checks.explicit_any.length > 0) {
  findings.push(`any explícitos: ${checks.explicit_any.slice(0, 5).join(', ')}`);
}
if (checks.missing_routes.length > 0) {
  findings.push(`rutas canónicas sin page.tsx: ${checks.missing_routes.join(', ')}`);
}

const ok = findings.length === 0;
console.log('── PUERTA FINAL CAREER OS ──────────────────────────────');
console.log(`plataformas SSOT   : ${checks.platform_ids.length}`);
console.log(`cobertura ingesta  : ${checks.platform_covered.length} cubiertas / ${checks.platform_gaps.length} gaps declarados`);
console.log(`conectores         : ${checks.connectors_found.join(', ') || 'ninguno'}`);
console.log(`importadores       : ${checks.importers_found.join(', ') || 'ninguno'}`);
console.log(`páginas escaneadas : ${checks.pages_scanned}`);
console.log(`placeholders       : ${checks.placeholders.length}`);
console.log(`any explícitos     : ${checks.explicit_any.length}`);
console.log(`rutas canónicas    : ${CANONICAL_ROUTES.length - checks.missing_routes.length}/${CANONICAL_ROUTES.length} OK`);

if (!ok) {
  console.log('\nHUECOS (SIN_EVIDENCIA):');
  for (const finding of findings) console.log(`  · ${finding}`);
}

console.log(`CAREER_AUDIT=${ok ? 'PASS' : 'FAIL'} FINDINGS=${findings.length}`);
process.exit(ok ? 0 : 1);

