/**
 * Simulación de `.dockerignore` (semántica Docker: GANA EL ÚLTIMO PATRÓN QUE
 * COINCIDE; un directorio excluido se poda entero salvo que una negación lo
 * reabra). Sirve para probar, SIN construir la imagen, que los tres artefactos
 * que el contenedor necesita sobreviven al empaquetado.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.cwd();
const IGNORE_FILE = path.join(ROOT, '.dockerignore');

function globToRegExp(pattern) {
  let out = '^';
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        out += '.*';
        i += 1;
      } else {
        out += '[^/]*';
      }
    } else if (ch === '?') {
      out += '[^/]';
    } else if ('\\^$.|+()[]{}'.includes(ch)) {
      out += `\\${ch}`;
    } else {
      out += ch;
    }
  }
  return new RegExp(`${out}$`);
}

const rules = fs
  .readFileSync(IGNORE_FILE, 'utf8')
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line.length > 0 && !line.startsWith('#'))
  .map((line) => {
    const negated = line.startsWith('!');
    let pattern = negated ? line.slice(1) : line;
    pattern = pattern.replace(/^\.\//, '').replace(/\/$/, '');
    return { negated, regex: globToRegExp(pattern), raw: line };
  });

function isIgnored(relPath) {
  const normalized = relPath.split(path.sep).join('/');
  let ignored = false;
  for (const rule of rules) {
    if (rule.regex.test(normalized)) ignored = !rule.negated;
  }
  // Un directorio excluido arrastra a sus hijos salvo negación explícita.
  if (!ignored) {
    const parts = normalized.split('/');
    for (let i = 1; i < parts.length; i += 1) {
      const ancestor = parts.slice(0, i).join('/');
      let ancestorIgnored = false;
      for (const rule of rules) {
        if (rule.regex.test(ancestor)) ancestorIgnored = !rule.negated;
      }
      if (ancestorIgnored) {
        let reopened = false;
        for (const rule of rules) {
          if (rule.negated && rule.regex.test(normalized)) reopened = true;
        }
        if (!reopened) return true;
      }
    }
  }
  return ignored;
}

const MUST_SHIP = [
  'src/data/b2g/placsp_harvested_tenders.json',
  'src/data/b2g/b2g_active_tenders.json',
  'scripts/deploy_production_migrations.cjs',
  'scripts/lib/migration-signatures.cjs',
  'prisma/schema.prisma',
  'prisma/migrations/migration_lock.toml',
  'docker-entrypoint.cjs',
];

const MUST_NOT_SHIP = [
  'scripts/run_sv_protocol_15_gates.cjs',
  'scripts/lib/ephemeral-postgres.cjs',
  'src/data/all_providers_database.json',
  'src/data/staging/whatever.json',
  'vault/huge.json',
  '.agents/skills/unslop/SKILL.md',
  'docs/CONSTITUCION_SUPREMA_TIER1.md',
];

let failures = 0;

console.log('--- SIMULACION .dockerignore (que entra y que no en la imagen) ---');
for (const rel of MUST_SHIP) {
  const ignored = isIgnored(rel);
  if (ignored) failures += 1;
  console.log(`  ${ignored ? 'FAIL' : 'PASS'}  DEBE viajar: ${rel} (ignorado=${ignored})`);
}
for (const rel of MUST_NOT_SHIP) {
  const ignored = isIgnored(rel);
  if (!ignored) failures += 1;
  console.log(`  ${ignored ? 'PASS' : 'FAIL'}  NO debe viajar: ${rel} (ignorado=${ignored})`);
}

if (failures > 0) {
  console.error(`DOCKERIGNORE_SIM=FAIL fallos=${failures}`);
  process.exit(1);
}
console.log(`DOCKERIGNORE_SIM=PASS reglas=${rules.length}`);
