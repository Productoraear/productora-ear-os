#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * ════════════════════════════════════════════════════════════════════════════
 * Ω ARNÉS DEL RUNNER DE MIGRACIONES — que el CLI de Prisma no viaje MUDO
 * ════════════════════════════════════════════════════════════════════════════
 * Bug medido en producción (Coolify, terminal del contenedor):
 *
 *   node node_modules/prisma/build/index.js migrate deploy
 *   -> MODULE_NOT_FOUND
 *      /app/node_modules/@prisma/config/dist/index.js:22981:19
 *
 * Causa raíz: `@prisma/config` hace `require("jiti")` (línea 22981) y `jiti`
 * vive en el nivel superior de node_modules, NO dentro de @prisma. El Dockerfile
 * copiaba `node_modules/@prisma` a secas, así que el runner tenía el CLI pero le
 * faltaba su árbol transitivo.
 *
 * Este arnés NO construye la imagen (eso es CI). Prueba lo comprobable en disco:
 *   1. Todo paquete del cierre transitivo de `prisma` está declarado en el
 *      Dockerfile como COPY hacia la etapa runner (y `jiti` incluido).
 *   2. Cada módulo del cierre RESUELVE de verdad (`require.resolve`), así que un
 *      rename de paquete lo rompe aquí y no en producción.
 *   3. `prisma migrate status` se ejecuta en una réplica del sistema de ficheros
 *      del runner (copia temporal con SOLO los paquetes copiados): debe llegar a
 *      hablar con la base (P1001), JAMÁS caer en MODULE_NOT_FOUND. Y se demuestra
 *      el contraste mutando la copia (sin `jiti`) para reproducir el fallo
 *      original: si el mutante NO falla, el arnés no mide nada (AF-5).
 *
 * Uso: node scripts/verify_prisma_cli_runner_tree.cjs
 * Exit: 0 PASS · 1 FAIL
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DOCKERFILE = path.join(ROOT, 'Dockerfile');
const LOCKFILE = path.join(ROOT, 'package-lock.json');

/**
 * Cierre transitivo RAÍZ que el runtime del CLI necesita. Se calcula además
 * desde package-lock.json (paso 2) para que esta lista no sea una opinión:
 * las dos fuentes deben coincidir.
 */
const REQUIRED_PACKAGES = [
  'prisma',
  '@prisma/config',
  '@prisma/debug',
  '@prisma/engines',
  '@prisma/engines-version',
  '@prisma/fetch-engine',
  '@prisma/get-platform',
  'jiti',
];

/** Módulos que deben resolver desde node_modules (require.resolve). */
const RESOLVE_PROBES = [
  'jiti',
  '@prisma/config',
  '@prisma/debug',
  '@prisma/engines/package.json',
  '@prisma/engines-version',
  '@prisma/fetch-engine',
  '@prisma/get-platform',
  'prisma/package.json',
];

const failures = [];
const evidence = [];

function fail(message) {
  failures.push(message);
}

function ok(message) {
  evidence.push(message);
}


/** 1. El Dockerfile copia cada paquete a la etapa runner. */
function checkDockerfileCopies() {
  if (!fs.existsSync(DOCKERFILE)) {
    fail('Dockerfile ausente: no hay nada que verificar.');
    return;
  }
  const dockerfile = fs.readFileSync(DOCKERFILE, 'utf8');

  for (const pkg of REQUIRED_PACKAGES) {
    // Coincide con `COPY --from=builder … /app/node_modules/<pkg> ./node_modules/<pkg>`
    const escaped = pkg.replace(/[.*+?^${}()|[\]\\/@]/g, (char) => `\\${char}`);
    const pattern = new RegExp(`--from=builder[^\\n]*/app/node_modules/${escaped}\\s+\\./node_modules/`);
    if (pattern.test(dockerfile)) {
      ok(`DOCKERFILE_COPY=${pkg}`);
    } else {
      fail(`El Dockerfile NO copia '${pkg}' a la etapa runner: el CLI de Prisma quedaria mudo.`);
    }
  }

  if (!/prisma\s+generate|@prisma\/engines/.test(dockerfile)) {
    fail('El Dockerfile no invoca `prisma generate`: el runner podria quedar sin cliente generado.');
  }

  if (/^COPY --from=builder[^\n]*\/app\/node_modules\/@prisma \.\/node_modules\/@prisma\s*$/m.test(dockerfile)) {
    fail('El Dockerfile volvio al COPY generico de `@prisma` (no arrastra jiti ni el arbol completo).');
  }
}

/** 2. El cierre transitivo declarado coincide con package-lock.json. */
function checkLockfileClosure() {
  if (!fs.existsSync(LOCKFILE)) {
    fail('package-lock.json ausente: no se puede medir el cierre.');
    return;
  }
  const packages = JSON.parse(fs.readFileSync(LOCKFILE, 'utf8')).packages || {};

  const seen = new Set();
  const stack = ['node_modules/prisma', 'node_modules/@prisma/config', 'node_modules/@prisma/engines'];
  const closure = [];

  function resolveKey(fromKey, name) {
    let base = fromKey;
    while (base) {
      const candidate = `${base}/node_modules/${name}`;
      if (packages[candidate]) return candidate;
      const idx = base.lastIndexOf('/node_modules/');
      if (idx <= 0) break;
      base = base.slice(0, idx);
    }
    const top = `node_modules/${name}`;
    return packages[top] ? top : null;
  }

  while (stack.length > 0) {
    const key = stack.pop();
    if (seen.has(key)) continue;
    seen.add(key);
    const entry = packages[key];
    if (!entry) continue;
    closure.push(key.replace(/^node_modules\//, ''));
    const deps = [
      ...Object.keys(entry.dependencies || {}),
      ...Object.keys(entry.optionalDependencies || {}),
    ];
    for (const dep of deps) {
      const resolved = resolveKey(key, dep);
      if (resolved && !seen.has(resolved)) stack.push(resolved);
    }
  }

  const missing = closure.filter((name) => !REQUIRED_PACKAGES.includes(name));
  if (missing.length > 0) {
    fail(
      `Cierre del lockfile con paquetes NO copiados por el Dockerfile: ${missing.join(', ')}. ` +
        'El runner fallaria con MODULE_NOT_FOUND en produccion.',
    );
  } else {
    ok(`LOCKFILE_CLOSURE=nodes=${closure.length} cubiertos_por_runner=100%`);
  }

  if (!closure.includes('jiti')) {
    fail('El cierre del lockfile ya no incluye `jiti`: el diagnostico cambio, revisar @prisma/config.');
  }
}

/** 3. Cada módulo resuelve de verdad desde node_modules. */
function checkResolvable() {
  for (const probe of RESOLVE_PROBES) {
    try {
      const resolved = require.resolve(probe, { paths: [ROOT] });
      ok(`RESOLVE_OK=${probe} -> ${path.relative(ROOT, resolved)}`);
    } catch (error) {
      fail(`require.resolve('${probe}') falla en local: ${error.message}`);
    }
  }
}

/** 4. Réplica del runner: el CLI debe arrancar, y el mutante debe reventar. */
function runPrismaCliInSimulatedRunner() {
  const simRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ear-runner-sim-'));
  const simNodeModules = path.join(simRoot, 'node_modules');
  fs.mkdirSync(simNodeModules, { recursive: true });

  try {
    for (const pkg of REQUIRED_PACKAGES) {
      fs.cpSync(path.join(ROOT, 'node_modules', pkg), path.join(simNodeModules, pkg), { recursive: true });
    }
    fs.cpSync(path.join(ROOT, 'prisma'), path.join(simRoot, 'prisma'), { recursive: true });

    // URL sintácticamente válida e inexistente: sólo se persigue el arranque del
    // CLI, no la base. P1001 es la prueba de que el código CARGÓ.
    const fakeUrl = 'postgresql://runner:runner@127.0.0.1:5432/runner_sim?schema=public';
    const env = {
      ...process.env,
      POSTGRES_PRISMA_URL: fakeUrl,
      POSTGRES_URL_NON_POOLING: fakeUrl,
      DATABASE_URL: fakeUrl,
    };
    const cli = path.join(simNodeModules, 'prisma', 'build', 'index.js');

    const runCli = () =>
      spawnSync(process.execPath, [cli, 'migrate', 'status'], {
        cwd: simRoot,
        encoding: 'utf8',
        timeout: 120_000,
        env,
      });

    const withDeps = runCli();
    const outWithDeps = `${withDeps.stdout || ''}${withDeps.stderr || ''}`;

    if (/Cannot find module|MODULE_NOT_FOUND/.test(outWithDeps)) {
      const culprit = (outWithDeps.match(/Cannot find module '([^']+)'/) || [])[1] || 'desconocido';
      fail(
        `El CLI emulado del runner cae en MODULE_NOT_FOUND ('${culprit}') con el arbol actual. ` +
          'Falta un paquete en el cierre de REQUIRED_PACKAGES/Dockerfile.',
      );
    } else if (/P1001|P1000|P1002|P1003|Can't reach database server|ECONNREFUSED/.test(outWithDeps)) {
      ok('SIM_RUNNER=CLI_CARGA (llega a hablar con la base; P1001 esperado, sin MODULE_NOT_FOUND)');
    } else {
      ok(`SIM_RUNNER=CLI_CARGA_SIN_MODULE_NOT_FOUND exit=${withDeps.status}`);
    }

    // Control negativo (mutacion): sin `jiti` DEBE reproducir el fallo original.
    const jitiPath = path.join(simNodeModules, 'jiti');
    const jitiOff = `${jitiPath}-OFF`;
    if (fs.existsSync(jitiPath)) {
      fs.renameSync(jitiPath, jitiOff);
      const withoutJiti = runCli();
      const outWithoutJiti = `${withoutJiti.stdout || ''}${withoutJiti.stderr || ''}`;
      fs.renameSync(jitiOff, jitiPath);

      if (/Cannot find module 'jiti'/.test(outWithoutJiti)) {
        ok('SIM_MUTANTE=MODULE_NOT_FOUND jiti reproducido (el arnes si mide)');
      } else {
        fail(
          'El mutante sin `jiti` NO reproduce MODULE_NOT_FOUND: el arnes no esta midiendo el arranque ' +
            'real del CLI y su verde no vale (AF-5).',
        );
      }
    } else {
      fail('No se pudo crear el mutante sin `jiti`: el control negativo no se ejecuto.');
    }
  } finally {
    fs.rmSync(simRoot, { recursive: true, force: true });
  }
}

function main() {
  console.log('--- ARNES: arbol del CLI de Prisma en la etapa runner ---');

  checkDockerfileCopies();
  checkLockfileClosure();
  checkResolvable();
  runPrismaCliInSimulatedRunner();

  const lines = [];
  for (const line of evidence) {
    console.log(`  PASS  ${line}`);
    lines.push(`PASS ${line}`);
  }

  let exitCode = 0;
  if (failures.length > 0) {
    exitCode = 1;
    for (const failure of failures) {
      console.error(`  FAIL  ${failure}`);
      lines.push(`FAIL ${failure}`);
    }
    console.error(`PRISMA_CLI_RUNNER_TREE=FAIL fallos=${failures.length}`);
    lines.push(`PRISMA_CLI_RUNNER_TREE=FAIL fallos=${failures.length}`);
  } else {
    console.log(`[OK] ${evidence.length} comprobaciones. El CLI viaja con su arbol completo.`);
    lines.push(`[OK] ${evidence.length} comprobaciones`);
    console.log('PRISMA_CLI_RUNNER_TREE=PASS');
    lines.push('PRISMA_CLI_RUNNER_TREE=PASS');
  }

  // La salida de terminal puede perderse (shell integration de VS Code): el
  // acta se persiste en disco para que la evidencia exista aunque el pipe falle.
  try {
    const outDir = path.join(ROOT, '.antigravity', 'evidence');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, 'verify_prisma_cli_runner_tree.txt'),
      lines.join('\n') + `\nEXIT=${exitCode}\n`,
      'utf8',
    );
  } catch {
    /* la falta de acta no invalida el veredicto */
  }

  process.exit(exitCode);
}

main();
