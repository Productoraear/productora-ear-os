#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * COMPUERTA P-10 · CERO ALEATORIEDAD DÉBIL EN RUTAS DE DINERO (INV · T4)
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: `Math.random()` en un identificador de afiliado, de reserva o
 * de token es un generador PREDECIBLE (xorshift con estado de 128 bits
 * reconstruible desde unas pocas salidas). Un atacante que adivina el código de
 * referido de otro cobra su comisión del Split 80/10/10.
 *
 * Qué escanea (rutas de dinero y de identidad):
 *   · `src/app/api/**`            (endpoints: cobro, alta, reserva)
 *   · `src/lib/security/**`       (guardianes y centinelas)
 *   · `src/lib/finance/**`        (aritmética de dinero)
 *   · `src/lib/observability/**`  (trazas y auditoría)
 *
 * Qué prohíbe en esos árboles:
 *   · `Math.random()`
 *   · `Date.now()` como fuente de unicidad dentro de un identificador
 *     (colisión bajo concurrencia: dos altas en el mismo ms)
 *
 * Qué NO prohíbe: `Math.random()` en UI (animaciones, partículas) o en mocks de
 * test — fuera del perímetro. La compuerta no es un linter global.
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_no_weak_random.ts
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_no_weak_random.ts --json
 *
 * Exit: 0 = perímetro limpio · 1 = azar débil detectado · 2 = fatal.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_ONLY = process.argv.includes('--json');

/** Perímetro: donde un número predecible cuesta dinero o suplanta identidad. */
const GUARDED_TREES = [
  'src/app/api',
  'src/lib/security',
  'src/lib/finance',
  'src/lib/observability',
];

/** Ficheros exentos (mocks de test): nunca se ejecutan en producción. */
const EXEMPT_PATTERN = /(__tests__|\.test\.|\.spec\.|__mocks__)/;

/** Patrones prohibidos. `id` da el nombre estable del hallazgo. */
const FORBIDDEN: { id: string; regex: RegExp; why: string }[] = [
  {
    id: 'WEAK_RANDOM_MATH',
    regex: /Math\s*\.\s*random\s*\(/,
    why: 'Math.random() es predecible: usa crypto.randomInt/randomBytes/randomUUID.',
  },
  {
    id: 'TIMESTAMP_UNIQUENESS',
    regex: /id\s*:\s*`[a-z_]*\$\{\s*Date\s*\.\s*now\s*\(\s*\)\s*\}`/i,
    why: 'Un id construido solo con Date.now() colisiona bajo concurrencia.',
  },
];

interface Finding {
  readonly file: string;
  readonly line: number;
  readonly rule: string;
  readonly why: string;
  readonly snippet: string;
}

function walk(dir: string, acc: string[]): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry);
    let isDir = false;
    try {
      isDir = statSync(full).isDirectory();
    } catch {
      continue;
    }
    if (isDir) {
      walk(full, acc);
    } else if (/\.(ts|tsx|mts|cts)$/.test(entry) && !EXEMPT_PATTERN.test(full)) {
      acc.push(full);
    }
  }
}

function scan(): { findings: Finding[]; scanned: number } {
  const files: string[] = [];
  for (const tree of GUARDED_TREES) walk(path.join(ROOT, tree), files);

  const findings: Finding[] = [];
  for (const file of files) {
    let content: string;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const lines = content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      // Un comentario que MENCIONA la regla no es una violación.
      const code = line.trim();
      if (code.startsWith('*') || code.startsWith('//') || code.startsWith('/*')) continue;
      for (const rule of FORBIDDEN) {
        if (rule.regex.test(line)) {
          findings.push({
            file: path.relative(ROOT, file).replace(/\\/g, '/'),
            line: index + 1,
            rule: rule.id,
            why: rule.why,
            snippet: code.slice(0, 140),
          });
        }
      }
    }
  }
  return { findings, scanned: files.length };
}

function main(): void {
  const { findings, scanned } = scan();

  if (JSON_ONLY) {
    console.log(
      JSON.stringify(
        { gate: 'P-10', scannedFiles: scanned, violations: findings.length, findings },
        null,
        2,
      ),
    );
  } else {
    console.log('═'.repeat(78));
    console.log('P-10 · CERO ALEATORIEDAD DÉBIL EN RUTAS DE DINERO · ZERO-TRUST T4');
    console.log('═'.repeat(78));
    console.log(`Perímetro: ${GUARDED_TREES.join(' · ')}`);
    console.log(`Ficheros escaneados: ${scanned}`);
    console.log(`Violaciones: ${findings.length}`);
    for (const finding of findings) {
      console.log(`  FAIL ${finding.file}:${finding.line} [${finding.rule}]`);
      console.log(`       ${finding.why}`);
      console.log(`       ${finding.snippet}`);
    }
    console.log('-'.repeat(78));
    console.log(`NO_WEAK_RANDOM=${findings.length === 0 ? 'PASS' : 'FAIL'}`);
    console.log('═'.repeat(78));
  }

  process.exit(findings.length === 0 ? 0 : 1);
}

try {
  main();
} catch (error: unknown) {
  console.error('FATAL:', error instanceof Error ? error.message : String(error));
  process.exit(2);
}
