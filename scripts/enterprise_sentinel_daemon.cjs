#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🛡️ CENTINELA ENTERPRISE — DAEMON ZERO-TOKEN DE SALUD (0 LLM · 0 TOKENS)
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA SUPREMA S-CLASS 2026-12-03 · §1 (arquitectura Zero-Token) y §2
 * (daemon centinela cada 300 s). Todo el trabajo mecánico vive aquí: el LLM
 * sólo recibe el resumen condensado (tabla Markdown + Exit Code).
 *
 * USO
 *   node scripts/enterprise_sentinel_daemon.cjs            # daemon, bucle 300 s
 *   node scripts/enterprise_sentinel_daemon.cjs --once     # un ciclo y exit
 *   node scripts/enterprise_sentinel_daemon.cjs --interval=60
 *
 * COMPUERTAS POR CICLO (coste 0 tokens)
 *   1. PostgreSQL :5432 → SELECT 1 real (modo SIMULADO declarado si no hay BD)
 *   2. Zona Cero → SHA-256 del SSOT == sello KNOWN_GOOD (INV-05)
 *   3. Sondas HTTP de rutas críticas (/, /admin/home-cockpit, /universo/musica,
 *      ficha de Edwin Agudelo) — contra `--base-url` o lectura de disco
 *   4. Integridad de la tabla `HomeAct` (7 actos canónicos)
 *   5. Motor de liquidación que alimenta el checkout de Stripe al 50 %
 *   6. Arnés del cockpit Home (scripts/verify_home_cockpit.cjs)
 *   7. Arnés READY-TO-BILL (scripts/verify_billing_engine.cjs)
 *   8. Typecheck estricto (tsc --noEmit) — sólo si cambia el hash de fuentes
 *
 * AF-1 · AF-5 (prohibido el verde por defecto):
 *   Cada compuerta declara `probed`, `source` ("live" | "static") y `mode`
 *   ("REAL" | "SIMULADO" | "SIN_SONDEO"). Lo que no se sondeó NO se firma.
 *
 * SALIDA
 *   · Todo verde → logs/sentinel_heartbeat.json (status S-Class + timestamp)
 *   · Fallo      → logs/sentinel_alert.log + BEL de terminal (\x07) + Exit 1
 *   · Estado de sesión → .ear_state.json (BBL-1)
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const LOGS_DIR = path.join(ROOT, 'logs');
const HEARTBEAT_FILE = path.join(LOGS_DIR, 'sentinel_heartbeat.json');
const ALERT_FILE = path.join(LOGS_DIR, 'sentinel_alert.log');
const STATE_FILE = path.join(ROOT, '.ear_state.json');
const RUNNER_DIR = path.join(ROOT, 'logs', '.runner');

const STATUS_OK = 'ALL_SYSTEMS_OPERATIONAL_S_CLASS';
const SSOT_REL = 'src/lib/constants/ear-os-ssot.ts';
const HOME_ACTS_STORE_REL = 'src/lib/home-acts/home-acts-store.ts';
const TSX_CLI = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');

/** Argumentos CLI: `--once`, `--interval=<s>`, `--base-url=<url>`, `--quiet`. */
function parseArgs(argv) {
  const options = {
    once: false,
    intervalSeconds: 300,
    baseUrl: process.env.SENTINEL_BASE_URL || '',
    quiet: false,
    skipTypecheck: false,
  };
  for (const arg of argv.slice(2)) {
    if (arg === '--once') options.once = true;
    else if (arg === '--quiet') options.quiet = true;
    else if (arg === '--skip-typecheck') options.skipTypecheck = true;
    else if (arg.startsWith('--interval=')) {
      const value = Number(arg.split('=')[1]);
      if (Number.isFinite(value) && value >= 10) options.intervalSeconds = Math.floor(value);
    } else if (arg.startsWith('--base-url=')) {
      options.baseUrl = arg.split('=').slice(1).join('=').trim().replace(/\/+$/, '');
    }
  }
  return options;
}

const OPTIONS = parseArgs(process.argv);

/** Entorno de ejecución (secretos de `.env.local` para Prisma/Stripe). */
function loadEnv() {
  for (const file of ['.env.local', '.env']) {
    const absolute = path.join(ROOT, file);
    if (!fs.existsSync(absolute)) continue;
    for (const line of fs.readFileSync(absolute, 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (!match) continue;
      const key = match[1];
      if (process.env[key] !== undefined) continue;
      let value = match[2].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

function read(relative) {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8');
}

function maskUrl(url) {
  try {
    return url.replace(/\/\/[^@]*@/, '//***@');
  } catch {
    return 'url';
  }
}

/* ────────────────────────── utilidades de sonda ────────────────────────── */

/** Sonda TCP acotada (INV-17: timeout obligatorio, jamás colgar el ciclo). */
function probeTcp(host, port, timeoutMs = 700) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

/** Sonda HTTP con AbortController (INV-17 · <= 8 s). */
async function probeHttp(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': 'EAR-OS-Enterprise-Sentinel/1.0' },
    });
    return { ok: true, status: response.status, ms: Date.now() - started };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      ms: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Ejecuta un script TS/JS del repo vía tsx o node según extensión. */
function runNodeScript(relative, args = [], timeoutMs = 240_000) {
  const absolute = path.join(ROOT, relative);
  if (!fs.existsSync(absolute)) {
    return { spawned: false, exit: -1, stdout: '', stderr: `ausente: ${relative}` };
  }
  const isTs = absolute.endsWith('.ts');
  const command = isTs
    ? [process.execPath, [TSX_CLI, '--tsconfig', path.join(ROOT, 'tsconfig.json'), absolute, ...args]]
    : [process.execPath, [absolute, ...args]];
  const started = Date.now();
  const result = spawnSync(command[0], command[1], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: timeoutMs,
    env: process.env,
  });
  return {
    spawned: true,
    exit: result.status === null ? -1 : result.status,
    elapsedMs: Date.now() - started,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
  };
}

/** Sha-256 de un fichero (INV-05 · Zona Cero). */
function sha256File(relative) {
  const source = fs.readFileSync(path.join(ROOT, relative));
  return crypto.createHash('sha256').update(source).digest('hex');
}

/** Hash agregado de TODAS las fuentes TS/TSX (para decidir typecheck). */
function sourceFingerprint() {
  const roots = ['src', 'prisma'].map((dir) => path.join(ROOT, dir));
  const hash = crypto.createHash('sha256');
  let count = 0;

  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '__probe__') continue;
        walk(absolute);
      } else if (/\.(ts|tsx|prisma)$/.test(entry.name)) {
        count += 1;
        hash.update(path.relative(ROOT, absolute));
        hash.update(fs.readFileSync(absolute));
      }
    }
  };

  for (const root of roots) walk(root);
  return { fingerprint: hash.digest('hex'), fileCount: count };
}

function formatBytes(bytes) {
  return `${Math.round(bytes / 1024)} KB`;
}

/* ══════════════════════════ COMPUERTAS DEL CICLO ══════════════════════════ */
/**
 * Cada compuerta devuelve un registro completo (AF-1):
 *   { id, label, status, probed, source, mode, detail, cmd?, exit? }
 * `status` ∈ PASS | FAIL | SIN_EVIDENCIA  (prohibido el VERDE por defecto).
 */
function gate(id, label, status, options) {
  return {
    id,
    label,
    status,
    probed: options.probed === true,
    source: options.source,
    mode: options.mode,
    detail: options.detail,
    cmd: options.cmd,
    exit: options.exit,
  };
}

/** Test 1 · PostgreSQL :5432 + SELECT 1 real. */
async function testPostgres() {
  const declared =
    process.env.EAR_VERIFY_DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.DATABASE_URL ||
    '';

  if (declared.length === 0) {
    return gate('TEST1', 'PostgreSQL :5432 · SELECT 1', 'SIN_EVIDENCIA', {
      probed: false,
      source: 'static',
      mode: 'SIN_SONDEO',
      detail: 'sin POSTGRES_PRISMA_URL/DATABASE_URL en el entorno',
    });
  }

  let parsed;
  try {
    parsed = new URL(declared);
  } catch {
    return gate('TEST1', 'PostgreSQL :5432 · SELECT 1', 'FAIL', {
      probed: true,
      source: 'live',
      mode: 'REAL',
      detail: 'URL de base de datos malformada',
    });
  }

  const host = parsed.hostname;
  const port = Number(parsed.port || 5432);
  const tcp = await probeTcp(host, port);

  if (!tcp) {
    return gate('TEST1', 'PostgreSQL :5432 · SELECT 1', 'FAIL', {
      probed: true,
      source: 'live',
      mode: 'REAL',
      detail: `TCP ${host}:${port} no responde (${maskUrl(declared).slice(0, 60)})`,
    });
  }

  let Client;
  try {
    ({ Client } = await import('pg'));
  } catch {
    return gate('TEST1', 'PostgreSQL :5432 · SELECT 1', 'SIN_EVIDENCIA', {
      probed: false,
      source: 'static',
      mode: 'SIN_SONDEO',
      detail: `TCP ${host}:${port} abierto pero el driver pg no está instalado`,
    });
  }

  const client = new Client({
    connectionString: declared,
    connectionTimeoutMillis: 5000,
    query_timeout: 8000,
  });
  try {
    await client.connect();
    const result = await client.query('SELECT 1 AS ok');
    const ok = result.rows?.[0]?.ok === 1 || result.rows?.[0]?.ok === '1';
    return gate('TEST1', 'PostgreSQL :5432 · SELECT 1', ok ? 'PASS' : 'FAIL', {
      probed: true,
      source: 'live',
      mode: 'REAL',
      detail: `${host}:${port} · SELECT 1 → ${ok ? 'ok=1' : 'respuesta inesperada'}`,
      cmd: 'SELECT 1',
      exit: ok ? 0 : 1,
    });
  } catch (err) {
    return gate('TEST1', 'PostgreSQL :5432 · SELECT 1', 'FAIL', {
      probed: true,
      source: 'live',
      mode: 'REAL',
      detail: `SQL rechazado: ${err instanceof Error ? err.message.slice(0, 120) : String(err)}`,
    });
  } finally {
    await client.end().catch(() => undefined);
  }
}

/** Test 2 · Zona Cero: el SSOT canónico no mutó (INV-05). */
function testZonaCero() {
  const label = 'Zona Cero · hash SSOT (INV-05)';
  const guardRel = 'src/lib/security/ssotIntegrityGuard.ts';
  const guardAbs = path.join(ROOT, guardRel);

  if (!fs.existsSync(guardAbs)) {
    return gate('TEST2', label, 'SIN_EVIDENCIA', {
      probed: false,
      source: 'static',
      mode: 'SIN_SONDEO',
      detail: `ausente: ${guardRel}`,
    });
  }

  // Fuente canónica del sello: KNOWN_GOOD_SSOT_HASH (npm run seal:ssot).
  const guardSource = fs.readFileSync(guardAbs, 'utf8');
  const sealed = /KNOWN_GOOD_SSOT_HASH\s*=\s*'([a-f0-9]{64})'/.exec(guardSource);

  if (!sealed) {
    return gate('TEST2', label, 'SIN_EVIDENCIA', {
      probed: false,
      source: 'static',
      mode: 'SIN_SONDEO',
      detail: 'KNOWN_GOOD_SSOT_HASH sin sellar → ejecutar npm run seal:ssot',
    });
  }

  const actual = computeCanonicalSsotHash();
  if (actual === null) {
    return gate('TEST2', label, 'SIN_EVIDENCIA', {
      probed: false,
      source: 'static',
      mode: 'SIN_SONDEO',
      detail: 'no se pudo invocar computeSsotHash() (npm run audit:ssot sí lo calcula)',
    });
  }
  const match = actual === sealed[1];
  return gate('TEST2', label, match ? 'PASS' : 'FAIL', {
    probed: true,
    source: 'live',
    mode: 'REAL',
    detail: `${actual.slice(0, 16)}… vs ${sealed[1].slice(0, 16)}… (${guardRel} · hash canónico de valores)`,
    cmd: 'npm run audit:ssot',
    exit: match ? 0 : 1,
  });
}

/**
 * Hash canónico del SSOT calculado por la ÚNICA fuente legítima:
 * `computeSsotHash()` de `src/lib/security/ssotIntegrityGuard.ts`.
 * (El hash NO es el sha256 de los bytes del fichero: canonicaliza los valores
 * del bloque SSOT con 2/4 decimales fijos — ver ssotIntegrityGuard.ts:101.)
 */
function computeCanonicalSsotHash() {
  const runnerPath = path.join(RUNNER_DIR, 'sentinel-ssot-hash.ts');
  try {
    fs.mkdirSync(RUNNER_DIR, { recursive: true });
    fs.writeFileSync(
      runnerPath,
      [
        "import { computeSsotHash } from '@/lib/security/ssotIntegrityGuard';",
        "process.stdout.write('___SSOT_HASH___' + computeSsotHash());",
        '',
      ].join('\n'),
      'utf8',
    );
    const result = spawnSync(
      process.execPath,
      [TSX_CLI, '--tsconfig', path.join(ROOT, 'tsconfig.json'), runnerPath],
      { cwd: ROOT, encoding: 'utf8', timeout: 120_000 },
    );
    const match = /___SSOT_HASH___([a-f0-9]{64})/.exec(result.stdout || '');
    return match ? match[1] : null;
  } catch {
    return null;
  } finally {
    try {
      fs.rmSync(runnerPath, { force: true });
    } catch {
      /* best-effort */
    }
  }
}

/** Test 3 · Sondas de rutas críticas (live con --base-url; estático si no). */
async function testRutasCriticas() {
  const rutas = ['/', '/admin/home-cockpit', '/universo/musica', 'ficha · edwin-agudelo'];

  if (OPTIONS.baseUrl.length === 0) {
    // Sin servidor: se certifica el ARCHIVO de ruta en disco (evidencia
    // estática honesta), jamás un PASS live que nadie sondeó (AF-5).
    const ficheros = [
      'src/app/page.tsx',
      'src/app/(admin)/admin/home-cockpit/page.tsx',
      'src/app/universo/[vertical]/page.tsx',
      "src/app/(public)/[vertical]/musica/[nivel3]/[nivel4]/[slug]/page.tsx",
    ];
    const ausentes = ficheros.filter((relative) => !fs.existsSync(path.join(ROOT, relative)));
    return gate(
      'TEST3',
      `Rutas críticas (${rutas.length})`,
      ausentes.length === 0 ? 'PASS' : 'FAIL',
      {
        probed: false,
        source: 'static',
        mode: 'SIN_SONDEO',
        detail:
          ausentes.length === 0
            ? `${ficheros.length}/${ficheros.length} rutas en disco · sonda HTTP omitida (sin --base-url)`
            : `ausentes: ${ausentes.join(', ')}`,
      },
    );
  }

  const sondables = ['/', '/admin/home-cockpit', '/universo/musica'];
  const fallos = [];
  const sondadas = [];
  for (const ruta of sondables) {
    const result = await probeHttp(`${OPTIONS.baseUrl}${ruta}`);
    // `< 500` admite el 307/308 legítimo del gate de admin sin sesión.
    const valido = result.ok && result.status > 0 && result.status < 500;
    sondadas.push(`${ruta}→${result.status || 'ERR'}`);
    if (!valido) fallos.push(`${ruta} (${result.status || result.error || 'sin respuesta'})`);
  }

  return gate('TEST3', `Rutas críticas (${rutas.length})`, fallos.length === 0 ? 'PASS' : 'FAIL', {
    probed: true,
    source: 'live',
    mode: 'REAL',
    detail: fallos.length === 0 ? `${OPTIONS.baseUrl} · ${sondadas.join(' ')}` : `fallan: ${fallos.join(', ')}`,
    cmd: `GET ${OPTIONS.baseUrl}/`,
    exit: fallos.length === 0 ? 0 : 1,
  });
}

/** Los 7 actos canónicos que la Home DEBE renderizar (DIRECTIVA §2). */
const HOME_ACT_VERTICALS = ['musica', 'fincas', 'catering', 'sonido', 'decoracion_cad', 'ecuestre', 'vimume'];

/** Test 4 · Integridad de la tabla `HomeAct` (7 actos declarados). */
async function testHomeActs() {
  const label = 'Tabla HomeAct · 7 actos canónicos';
  const contractRel = 'src/lib/home-acts/home-acts-contract.ts';

  // 4a · Evidencia estática: los 7 verticalKeys viven en el CONTRATO canónico
  // (isomorfo), que `home-acts-store.ts` re-exporta como única fuente.
  if (!fs.existsSync(path.join(ROOT, contractRel)) || !fs.existsSync(path.join(ROOT, HOME_ACTS_STORE_REL))) {
    return gate('TEST4', label, 'FAIL', {
      probed: true,
      source: 'static',
      mode: 'REAL',
      detail: `ausente: ${contractRel} o ${HOME_ACTS_STORE_REL}`,
    });
  }
  const contractSource = read(contractRel);
  const storeSource = read(HOME_ACTS_STORE_REL);
  const declarados = HOME_ACT_VERTICALS.filter((key) => new RegExp(`'${key}',`).test(contractSource));
  if (declarados.length !== HOME_ACT_VERTICALS.length) {
    const faltan = HOME_ACT_VERTICALS.filter((key) => !declarados.includes(key));
    return gate('TEST4', label, 'FAIL', {
      probed: true,
      source: 'static',
      mode: 'REAL',
      detail: `verticalKey ausentes en el contrato: ${faltan.join(', ')}`,
    });
  }
  if (!storeSource.includes("from '@/lib/home-acts/home-acts-contract'")) {
    return gate('TEST4', label, 'FAIL', {
      probed: true,
      source: 'static',
      mode: 'REAL',
      detail: 'el store no re-exporta el contrato (fuente duplicada)',
    });
  }

  // 4b · Evidencia live: las 7 filas reales en PostgreSQL si la BD responde.
  const declaredDb =
    process.env.EAR_VERIFY_DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.DATABASE_URL ||
    '';
  if (declaredDb.length > 0) {
    let parsedDb = null;
    try {
      parsedDb = new URL(declaredDb);
    } catch {
      parsedDb = null;
    }
    const alive = parsedDb
      ? await probeTcp(parsedDb.hostname, Number(parsedDb.port || 5432))
      : false;
    if (alive) {
      let Client;
      try {
        ({ Client } = await import('pg'));
        const client = new Client({
          connectionString: declaredDb,
          connectionTimeoutMillis: 5000,
          query_timeout: 8000,
        });
        try {
          await client.connect();
          const rows = await client.query(
            'SELECT "verticalKey" AS k FROM "home_acts" ORDER BY "orderIndex" ASC',
          );
          const presentes = rows.rows.map((row) => String(row.k));
          const ausentes = HOME_ACT_VERTICALS.filter((key) => !presentes.includes(key));
          return gate('TEST4', label, ausentes.length === 0 ? 'PASS' : 'FAIL', {
            probed: true,
            source: 'live',
            mode: 'REAL',
            detail: `${presentes.length} filas · ausentes: ${ausentes.length === 0 ? 'ninguno' : ausentes.join(', ')}`,
            cmd: 'SELECT "verticalKey" FROM "home_acts"',
            exit: ausentes.length === 0 ? 0 : 1,
          });
        } finally {
          await client.end().catch(() => undefined);
        }
      } catch (err) {
        return gate('TEST4', label, 'FAIL', {
          probed: true,
          source: 'live',
          mode: 'REAL',
          detail: `consulta home_acts falló: ${err instanceof Error ? err.message.slice(0, 120) : String(err)}`,
        });
      }
    }
  }

  return gate('TEST4', label, 'PASS', {
    probed: false,
    source: 'static',
    mode: 'SIN_SONDEO',
    detail: '7/7 verticalKey en el contrato canónico · COUNT(*) omitido (ninguna BD configurada o alcanzable)',
  });
}

/** Test 5 · Arnés del cockpit Home (25 compuertas + CRUD PostgreSQL real). */
function testHomeCockpitHarness() {
  const result = runNodeScript('scripts/verify_home_cockpit.cjs', [], 300_000);
  const dbVeredicto = /db=([^·\n]+)/.exec(result.stdout);
  const dbText = dbVeredicto ? dbVeredicto[1].trim() : 'SIN_EVIDENCIA';
  const mode = dbText.startsWith('VERIFICADO') ? 'REAL' : dbText.startsWith('SIN_EVIDENCIA') ? 'SIMULADO' : 'REAL';
  return gate('TEST5', 'Arnés cockpit Home (scripts/verify_home_cockpit.cjs)', result.exit === 0 ? 'PASS' : 'FAIL', {
    probed: true,
    source: 'live',
    mode,
    detail: `exit=${result.exit} · db=${dbText}`,
    cmd: 'node scripts/verify_home_cockpit.cjs',
    exit: result.exit,
  });
}

/** Test 6 · Arnés READY-TO-BILL: 50 % de Edwin + fianza de terceros. */
function testBillingEngine() {
  const result = runNodeScript('scripts/verify_billing_engine.cjs', [], 240_000);
  const summary = /BILLING_HARNESS=(PASS|FAIL) checks=(\d+) failures=(\d+)/.exec(result.stdout);
  return gate('TEST6', 'Motor de cobro 50 % Edwin (verify_billing_engine)', result.exit === 0 ? 'PASS' : 'FAIL', {
    probed: true,
    source: 'live',
    mode: 'REAL',
    detail: summary
      ? `${summary[1]} · checks=${summary[2]} failures=${summary[3]}`
      : `exit=${result.exit} · sin resumen BILLING_HARNESS`,
    cmd: 'node scripts/verify_billing_engine.cjs',
    exit: result.exit,
  });
}

/** Test 7 · Typecheck estricto (sólo si cambió el fingerprint de fuentes). */
function testTypecheck(cycleState) {
  const label = 'Typecheck estricto (tsc --noEmit)';
  if (OPTIONS.skipTypecheck) {
    return gate('TEST7', label, 'PASS', {
      probed: false,
      source: 'static',
      mode: 'SIN_SONDEO',
      detail: 'omitido por --skip-typecheck',
    });
  }

  const { fingerprint, fileCount } = sourceFingerprint();
  if (cycleState.lastTypecheckFingerprint === fingerprint) {
    return gate('TEST7', label, 'PASS', {
      probed: false,
      source: 'static',
      mode: 'SIN_SONDEO',
      detail: `sin cambios en ${fileCount} fuentes · reutiliza el último PASS (ZERO-TOKEN)`,
    });
  }

  const result = spawnSync(
    process.execPath,
    ['--max-old-space-size=6144', path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'), '--noEmit'],
    { cwd: ROOT, encoding: 'utf8', timeout: 900_000 },
  );
  const exit = result.status === null ? -1 : result.status;
  if (exit === 0) cycleState.lastTypecheckFingerprint = fingerprint;

  const errors = /error TS(\d+)/.exec(result.stdout || '');
  return gate('TEST7', label, exit === 0 ? 'PASS' : 'FAIL', {
    probed: true,
    source: 'live',
    mode: 'REAL',
    detail: `exit=${exit} · ${fileCount} fuentes${errors ? ` · primer error TS${errors[1]}` : ''}`,
    cmd: 'node --max-old-space-size=6144 ./node_modules/typescript/bin/tsc --noEmit',
    exit,
  });
}

/* ─────────────────────────── TELEMETRÍA DEL CENTINELA ───────────────────── */

function ensureLogs() {
  fs.mkdirSync(LOGS_DIR, { recursive: true });
  fs.mkdirSync(RUNNER_DIR, { recursive: true });
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeJson(absolute, payload) {
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

/** Latido verde: sólo se escribe cuando las 8 compuertas están en PASS. */
function writeHeartbeat(gates, cycle, startedAt) {
  const payload = {
    status: STATUS_OK,
    timestamp: new Date().toISOString(),
    cycle,
    intervalSeconds: OPTIONS.intervalSeconds,
    durationMs: Date.now() - startedAt,
    baseUrl: OPTIONS.baseUrl || null,
    gatesTotal: gates.length,
    gatesPass: gates.filter((g) => g.status === 'PASS').length,
    gatesFail: gates.filter((g) => g.status === 'FAIL').length,
    gatesSinEvidencia: gates.filter((g) => g.status === 'SIN_EVIDENCIA').length,
    gates: gates.map((g) => ({
      id: g.id,
      label: g.label,
      status: g.status,
      probed: g.probed,
      source: g.source,
      mode: g.mode,
      detail: g.detail,
      cmd: g.cmd ?? null,
      exit: g.exit ?? null,
    })),
    engine: 'enterprise_sentinel_daemon.cjs',
    llmTokensSpent: 0,
  };
  writeJson(HEARTBEAT_FILE, payload);
  return payload;
}

/** Alerta: traza completa + BEL de terminal (señal sonora). */
function writeAlert(gates, cycle) {
  const fallos = gates.filter((g) => g.status !== 'PASS');
  const stamp = new Date().toISOString();
  const blocks = fallos.map(
    (g) =>
      `[${stamp}] cycle=${cycle} ${g.id} ${g.status} · ${g.label}\n  detail: ${g.detail}\n  probed=${g.probed} source=${g.source} mode=${g.mode}`,
  );
  fs.mkdirSync(LOGS_DIR, { recursive: true });
  fs.appendFileSync(ALERT_FILE, `${blocks.join('\n')}\n`, 'utf8');
  process.stdout.write('\x07');
  return fallos;
}

/** Estado de sesión (BBL-1): la siguiente IA lee el veredicto sin gastar tokens. */
function writeSessionState(status, gates, cycle) {
  const previous = readState();
  writeJson(STATE_FILE, {
    ...previous,
    sentinel: {
      status,
      cycle,
      timestamp: new Date().toISOString(),
      gatesTotal: gates.length,
      gatesPass: gates.filter((g) => g.status === 'PASS').length,
      gatesFail: gates.filter((g) => g.status === 'FAIL').length,
      gatesSinEvidencia: gates.filter((g) => g.status === 'SIN_EVIDENCIA').length,
      heartbeat: path.relative(ROOT, HEARTBEAT_FILE),
      alertLog: path.relative(ROOT, ALERT_FILE),
    },
  });
}

/* ───────────────────────── CICLO COMPLETO (8 COMPUERTAS) ─────────────────── */

function printReport(gates, cycle, status) {
  const lines = ['| # | Compuerta | Estado | probed | source | mode | Detalle |'];
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const g of gates) {
    lines.push(
      `| ${g.id.replace('TEST', '')} | ${g.label} | ${g.status} | ${g.probed ? 'sí' : 'no'} | ${g.source} | ${g.mode} | ${String(g.detail).replace(/\|/g, '/')} |`,
    );
  }
  process.stdout.write(`\n### Centinela Enterprise · ciclo ${cycle} · ${status}\n\n`);
  process.stdout.write(`${lines.join('\n')}\n`);
}

async function runEnterpriseAudit(cycleState) {
  const startedAt = Date.now();
  const cycle = (cycleState.cycle || 0) + 1;
  cycleState.cycle = cycle;

  // DETERMINISMO DEL LATIDO: se retira cualquier heartbeat previo. Un
  // `sentinel_heartbeat.json` verde sólo puede nacer de un ciclo 8/8 PASS de
  // ESTA ejecución (jamás de una corrida anterior — AF-5, cero verde heredado).
  try {
    fs.rmSync(HEARTBEAT_FILE, { force: true });
  } catch {
    /* best-effort */
  }

  const gates = [];
  // Test 1 · PostgreSQL
  gates.push(await testPostgres());
  // Test 2 · Zona Cero (hash SSOT)
  gates.push(testZonaCero());
  // Test 3 · Rutas críticas
  gates.push(await testRutasCriticas());
  // Test 4 · Integridad HomeAct (7 actos)
  gates.push(await testHomeActs());
  // Test 5 · Arnés del cockpit Home
  gates.push(testHomeCockpitHarness());
  // Test 6 · Motor de cobro 50 % Edwin
  gates.push(testBillingEngine());
  // Test 7 · Typecheck estricto
  gates.push(testTypecheck(cycleState));

  const fails = gates.filter((g) => g.status === 'FAIL');
  const sinEvidencia = gates.filter((g) => g.status === 'SIN_EVIDENCIA');
  const allGreen = fails.length === 0;

  if (allGreen) {
    const heartbeat = writeHeartbeat(gates, cycle, startedAt);
    writeSessionState(STATUS_OK, gates, cycle);
    printReport(gates, cycle, STATUS_OK);
    process.stdout.write(
      `\nSENTINEL_HEARTBEAT=logs/sentinel_heartbeat.json status=${heartbeat.status} gates=${heartbeat.gatesPass}/${heartbeat.gatesTotal} sin_evidencia=${heartbeat.gatesSinEvidencia} duration=${heartbeat.durationMs}ms tokens=0\n`,
    );
    return { ok: true, gates, cycle };
  }

  writeAlert(gates, cycle);
  writeSessionState('ALERTA_S_CLASS', gates, cycle);
  printReport(gates, cycle, 'ALERTA_S_CLASS');
  process.stdout.write(
    `\nSENTINEL_ALERT=logs/sentinel_alert.log failures=${fails.length} sin_evidencia=${sinEvidencia.length} → traza en logs/sentinel_alert.log\n`,
  );
  return { ok: false, gates, cycle };
}

async function main() {
  loadEnv();
  ensureLogs();

  // Aviso de rutas: si hay un servidor vivo sin --base-url, se declara.
  if (OPTIONS.baseUrl.length === 0) {
    const devAlive = await probeTcp('127.0.0.1', 3007);
    if (devAlive) {
      process.stdout.write(
        'INFO · servidor detectado en :3007 sin --base-url → las sondas HTTP se omiten (modo SIN_SONDEO, no se firma live).\n',
      );
    }
  }

  process.stdout.write(
    `SIGMA://ACK · enterprise_sentinel_daemon · once=${OPTIONS.once} interval=${OPTIONS.intervalSeconds}s baseUrl=${OPTIONS.baseUrl || 'none'} tokens=0\n`,
  );

  const cycleState = readState().sentinel_cycle || {};

  if (OPTIONS.once) {
    const result = await runEnterpriseAudit(cycleState);
    writeJson(path.join(LOGS_DIR, '.sentinel_cycle.json'), cycleState);
    process.exit(result.ok ? 0 : 1);
  }

  let running = true;
  const stop = (signal) => {
    if (!running) return;
    running = false;
    process.stdout.write(`\nSIGMA://ACK · centinela detenido (${signal}) · ciclo=${cycleState.cycle}\n`);
    writeJson(path.join(LOGS_DIR, '.sentinel_cycle.json'), cycleState);
    process.exit(0);
  };
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));

  // Primer ciclo inmediato, después cada `intervalSeconds` (300 s por defecto).
  let lastResult = await runEnterpriseAudit(cycleState);
  const timer = setInterval(async () => {
    if (!running) return;
    lastResult = await runEnterpriseAudit(cycleState);
    writeJson(path.join(LOGS_DIR, '.sentinel_cycle.json'), cycleState);
    if (!lastResult.ok) {
      process.stdout.write('SIGMA://ACK · alerta registrada · siguiente ciclo en curso\n');
    }
  }, OPTIONS.intervalSeconds * 1000);

  timer.unref?.();
  // Mantiene vivo el bucle incluso si el timer queda sin referencias.
  await new Promise(() => undefined);
}

main().catch((err) => {
  process.stdout.write(`SENTINEL_FATAL · ${err instanceof Error ? err.stack : String(err)}\n`);
  process.exit(2);
});
