#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * DEMONIO AUTÓNOMO DE FLOTA 24/7 — SUPERVISION, TELEMETRÍA Y PURGA ZTM
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva Suprema 10X · Nivel 5 (Constitutional SDD · FinOps Black-Box Ledger)
 *
 * Responsabilidades del demonio:
 *   1. Sonda HTTP real de salud en producción (`https://www.productoraear.com/api/health`)
 *      y entorno local opcional (`http://127.0.0.1:3007/api/health`) con timeout
 *      estricto de 8 s (`INV-17`) y esquema Anti-Fachada (`AF-1`).
 *   2. Verificación estructural de `.antigravity/CIRCUIT_BREAKER_MATRIX.json` y
 *      `.antigravity/CONSTITUTION.md`.
 *   3. Purga segura de memoria ZTM residual (`.log`, `.tmp` caducados en `scratch/`
 *      y `.antigravity/tmp/` mayores al TTL) sin tocar jamás archivos rastreados.
 *   4. Consolidación silenciosa en `.ear_state.json` y ledger append-only
 *      `.antigravity/reports/autonomous_fleet_daemon.jsonl`.
 *
 * Uso:
 *   node scripts/run_autonomous_fleet_daemon.cjs --once
 *   node scripts/run_autonomous_fleet_daemon.cjs --interval-ms=60000
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const EAR_STATE_PATH = path.join(ROOT, '.ear_state.json');
const CONSTITUTION_PATH = path.join(ROOT, '.antigravity', 'CONSTITUTION.md');
const CB_MATRIX_PATH = path.join(ROOT, '.antigravity', 'CIRCUIT_BREAKER_MATRIX.json');
const DAEMON_LEDGER_PATH = path.join(
  ROOT,
  '.antigravity',
  'reports',
  'autonomous_fleet_daemon.jsonl',
);

const PROD_HEALTH_URL =
  process.env.EAR_PROD_HEALTH_URL || 'https://www.productoraear.com/api/health';
const LOCAL_HEALTH_URL = process.env.EAR_LOCAL_HEALTH_URL || 'http://127.0.0.1:3007/api/health';
const PROBE_TIMEOUT_MS = 8000;
const RESIDUAL_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

function parseIntervalArg() {
  const arg = process.argv.find((a) => a.startsWith('--interval-ms='));
  if (!arg) return 60_000;
  const parsed = Number.parseInt(arg.split('=')[1], 10);
  return Number.isFinite(parsed) && parsed >= 5_000 ? parsed : 60_000;
}

function getLocalHeadSha() {
  try {
    return execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

async function probeEndpoint(url) {
  const started = performance.now();
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    const latencyMs = Math.round(performance.now() - started);
    const body = await res.json().catch(() => null);
    return {
      probed: true,
      source: 'live',
      mode: 'REAL',
      url,
      httpStatus: res.status,
      ok: res.ok && Boolean(body?.ok !== false),
      latencyMs,
      buildSha: typeof body?.buildSha === 'string' ? body.buildSha : null,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      probed: true,
      source: 'live',
      mode: 'REAL',
      url,
      httpStatus: 0,
      ok: false,
      latencyMs: Math.round(performance.now() - started),
      buildSha: null,
      error: err instanceof Error ? err.message : String(err),
      checkedAt: new Date().toISOString(),
    };
  }
}

function verifyConstitutionalMatrix() {
  const constitutionExists = fs.existsSync(CONSTITUTION_PATH);
  let matrixValid = false;
  let breakerCount = 0;

  if (fs.existsSync(CB_MATRIX_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(CB_MATRIX_PATH, 'utf8'));
      const keys = Object.keys(parsed?.circuit_breakers || {});
      breakerCount = keys.length;
      matrixValid =
        parsed?.worker_may_self_approve === false &&
        Boolean(parsed?.circuit_breakers?.payment_gateway_down) &&
        Boolean(parsed?.circuit_breakers?.acoustic_violation) &&
        Boolean(parsed?.circuit_breakers?.compilation_error);
    } catch {
      matrixValid = false;
    }
  }

  return { constitutionExists, matrixValid, breakerCount };
}

function purgeStaleZtmResiduals(nowMs) {
  const dirs = [path.join(ROOT, 'scratch'), path.join(ROOT, '.antigravity', 'tmp')];
  let purgedFiles = 0;
  let freedBytes = 0;

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (!/\.(?:tmp|log\.bak|ztm\.tmp)$/i.test(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        if (nowMs - stat.mtimeMs > RESIDUAL_TTL_MS) {
          freedBytes += stat.size;
          fs.unlinkSync(fullPath);
          purgedFiles += 1;
        }
      } catch {
        // Ignorar archivos bloqueados por otro proceso
      }
    }
  }

  return { purgedFiles, freedBytes };
}

async function runSupervisionCycle() {
  const nowMs = Date.now();
  const checkedAt = new Date(nowMs).toISOString();
  const localHeadSha = getLocalHeadSha();

  const [prodProbe, localProbe] = await Promise.all([
    probeEndpoint(PROD_HEALTH_URL),
    probeEndpoint(LOCAL_HEALTH_URL),
  ]);

  const constitution = verifyConstitutionalMatrix();
  const purge = purgeStaleZtmResiduals(nowMs);

  const freshness =
    prodProbe.buildSha && localHeadSha !== 'unknown'
      ? prodProbe.buildSha.startsWith(localHeadSha.slice(0, 8))
        ? 'FRESH'
        : 'STALE_OR_DEPLOYING'
      : 'UNAVAILABLE';

  const healthy = constitution.constitutionExists && constitution.matrixValid && prodProbe.ok;

  const snapshot = {
    probed: true,
    source: 'live',
    mode: 'REAL',
    checkedAt,
    status: healthy ? 'OK' : 'DEGRADED',
    localHeadSha: localHeadSha.slice(0, 12),
    prodFreshness: freshness,
    prodProbe,
    localProbe: {
      ok: localProbe.ok,
      httpStatus: localProbe.httpStatus,
      latencyMs: localProbe.latencyMs,
    },
    constitution,
    ztmPurge: purge,
  };

  // Persistir en `.ear_state.json` (Black-Box Ledger)
  let currentState = {};
  if (fs.existsSync(EAR_STATE_PATH)) {
    try {
      currentState = JSON.parse(fs.readFileSync(EAR_STATE_PATH, 'utf8'));
    } catch {
      currentState = {};
    }
  }
  const nextState = {
    ...currentState,
    autonomousFleetDaemon: snapshot,
  };
  fs.writeFileSync(EAR_STATE_PATH, `${JSON.stringify(nextState, null, 2)}\n`, 'utf8');

  fs.mkdirSync(path.dirname(DAEMON_LEDGER_PATH), { recursive: true });
  fs.appendFileSync(DAEMON_LEDGER_PATH, `${JSON.stringify(snapshot)}\n`, 'utf8');

  const prodShaShort = prodProbe.buildSha ? prodProbe.buildSha.slice(0, 8) : 'none';
  process.stdout.write(
    `SIGMA://FLEET_DAEMON | STATUS:${snapshot.status} | PROD:${prodShaShort} | BREAKERS:${constitution.breakerCount} | PURGED:${purge.purgedFiles} | NEXT:READY\n`,
  );

  return snapshot;
}

async function main() {
  const once = process.argv.includes('--once');
  const first = await runSupervisionCycle();
  if (once) {
    process.exit(first.constitution.constitutionExists && first.constitution.matrixValid ? 0 : 1);
  }

  const intervalMs = parseIntervalArg();
  setInterval(() => {
    void runSupervisionCycle();
  }, intervalMs);
}

if (require.main === module) {
  main().catch((err) => {
    process.stderr.write(`[FATAL] run_autonomous_fleet_daemon: ${err?.message || String(err)}\n`);
    process.exit(1);
  });
}

module.exports = { runSupervisionCycle, verifyConstitutionalMatrix, purgeStaleZtmResiduals };
