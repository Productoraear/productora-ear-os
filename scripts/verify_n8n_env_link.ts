/**
 * ════════════════════════════════════════════════════════════════════════════
 * ARNÉS DE ENLACE n8n ↔ EAR OS · VARIABLES DE ENTORNO Y EVIDENCIA DE SECRETO
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: la directiva §2 ordena «un puente firmado con
 * `EAR_OS_API_URL` y `N8N_DISPATCH_SECRET`». Un `.env` a medias produce un
 * puente que responde 503 en producción y nadie lo sabe hasta que un cobro no
 * se despacha. Este arnés mide, en el entorno real:
 *
 *   E1 · EAR_OS_API_URL presente y con esquema https:// válido.
 *   E2 · N8N_DISPATCH_SECRET presente y con entropía mínima (≥ 32 caracteres).
 *   E3 · secreto no es un marcador de plantilla (`changeme`, `xxx…`, `REPLACE`).
 *   E4 · huella SHA-256 del secreto publicada (prueba de presencia SIN filtrarlo).
 *   E5 · `N8N_SIGNATURE_TOLERANCE_SECONDS`, si existe, es 300 (ventana anti-replay).
 *
 * JAMÁS imprime el secreto: sólo prefijo de ubicación y huella (INV-07/INV-14).
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_n8n_env_link.ts
 *   node ./node_modules/tsx/dist/cli.mjs scripts/verify_n8n_env_link.ts --env=.env.production
 *
 * Exit: 0 = enlace completo · 1 = falta alguna variable · 2 = fatal.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT: string = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Entropía mínima exigible: 32 caracteres (≈ 128 bits en base64url). */
const MIN_SECRET_LENGTH = 32 as const;

/** Marcadores de plantilla que NO son un secreto real. */
const PLACEHOLDER_PATTERNS: readonly RegExp[] = [
  /changeme/i,
  /replace/i,
  /^x+$/i,
  /your[-_]?secret/i,
  /<.*>/,
  /^\$\{.*\}$/,
];

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(condition: boolean, message: string): void {
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${message}`);
  } else {
    failed += 1;
    failures.push(message);
    console.error(`  [FAIL] ${message}`);
  }
}

/** Lee un `.env` sin dependencias: `KEY=VALUE`, ignora comentarios y comillas. */
function readEnvFile(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) return {};
  const out: Record<string, string> = {};
  for (const rawLine of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line: string = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) continue;
    const eq: number = line.indexOf('=');
    if (eq < 1) continue;
    const key: string = line.slice(0, eq).trim();
    let value: string = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

/** Huella estable: nunca expone el secreto, sólo prueba su presencia (EP-1). */
function fingerprint(secret: string): string {
  return `sha256:${createHash('sha256').update(secret, 'utf8').digest('hex').slice(0, 12)}`;
}

function main(): void {
  const envArg: string | undefined = process.argv.find((arg) => arg.startsWith('--env='));
  const target: string = envArg ? path.resolve(ROOT, envArg.slice('--env='.length)) : path.join(ROOT, '.env.local');
  const fileEnv: Record<string, string> = readEnvFile(target);

  const merged: Record<string, string | undefined> = { ...fileEnv, ...process.env };
  const rel: string = path.relative(ROOT, target);

  console.log('── E1-E5 · ENLACE n8n ↔ EAR OS ──');
  console.log(`  entorno analizado: ${rel} (${Object.keys(fileEnv).length} claves)`);

  const apiUrl: string = (merged.EAR_OS_API_URL ?? '').trim();
  const isLocalUrl: boolean = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(apiUrl);
  check(apiUrl.length > 0, 'E1 · EAR_OS_API_URL presente');
  // La directiva §2 admite `http://localhost` en local y exige https en producción.
  check(
    isLocalUrl || /^https:\/\/[a-z0-9.-]+(:\d+)?(\/.*)?$/i.test(apiUrl),
    `E1 · EAR_OS_API_URL con esquema válido (${isLocalUrl ? 'http local admitido' : 'https exigido'}): ${apiUrl || 'SIN_VALOR'}`,
  );
  check(!/localhost|127\.0\.0\.1/i.test(apiUrl) || rel.includes('.local'), 'E1 · sólo el entorno local admite localhost');

  const secret: string = (merged.N8N_DISPATCH_SECRET ?? '').trim();
  check(secret.length > 0, 'E2 · N8N_DISPATCH_SECRET presente');
  check(secret.length >= MIN_SECRET_LENGTH, `E2 · secreto con entropía mínima (${secret.length} ≥ ${MIN_SECRET_LENGTH} caracteres)`);

  const placeholder: RegExp | undefined = PLACEHOLDER_PATTERNS.find((pattern) => pattern.test(secret));
  check(placeholder === undefined, `E3 · el secreto no es un marcador de plantilla${placeholder ? ` (${String(placeholder)})` : ''}`);

  check(secret.length > 0, `E4 · huella publicada: ${secret.length > 0 ? fingerprint(secret) : 'SIN_SECRETO'}`);
  check(!secret.includes(apiUrl) && apiUrl.length > 0, 'E4 · el secreto no reutiliza la URL como material (cero correlación)');

  const tolerance: string = (merged.N8N_SIGNATURE_TOLERANCE_SECONDS ?? '').trim();
  check(tolerance.length === 0 || tolerance === '300', `E5 · ventana anti-replay = 300 s (${tolerance || 'por defecto'})`);

  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log(` CHECKS=${failed === 0 ? 'PASS' : 'FAIL'} failures=${failed} · aserciones=${passed}`);
  console.log('═══════════════════════════════════════════════════════════════');
  if (failed > 0) {
    for (const item of failures) console.error(`   · ${item}`);
  }
  process.exit(failed === 0 ? 0 : 1);
}

try {
  main();
} catch (error) {
  console.error(`FATAL: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}
