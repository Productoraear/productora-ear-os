#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 * F-22 · P-12 · ARNÉS PBT (`npm run pbt:invariants`)
 * ════════════════════════════════════════════════════════════════════════════
 * Por qué existe: una suite de propiedades con `numRuns: 100` se llama
 * «property-based» y no prueba nada. Este arnés ejecuta `tests/pbt/**` y
 * DEMUESTRA el volumen propiedad por propiedad:
 *
 *   · Ejecuta Vitest con reporter JSON y LEE del log el volcado de volumen que
 *     cada propiedad emite (`[PBT_VOLUME] <id>=<casos>`).
 *   · Si `casos < PBT_MIN_CASES` en CUALQUIER propiedad ⇒ Exit 1
 *     (`PBT_VOLUME_BREACH`), aunque los tests estén en verde.
 *   · Si no hay propiedades ⇒ Exit 1 (`PBT_SUITE_EMPTY`): cero verde por defecto.
 *   · Escribe `.antigravity/evidence/pbt_volume.json` con el detalle medido
 *     (EP-4: ledger de evidencia, no una promesa en un comentario).
 *
 * Uso:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/run_pbt_invariants.ts
 *   node ./node_modules/tsx/dist/cli.mjs scripts/run_pbt_invariants.ts --json
 *
 * Exit: 0 = todas las propiedades ≥ 10 000 casos y en verde · 1 = volumen roto
 *       o propiedad fallida · 2 = fatal (reporte ausente / runner caído).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PBT_MIN_CASES } from '../tests/pbt/pbt-contract';

const JSON_ONLY = process.argv.includes('--json');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VITEST_ENTRY = path.join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const CONFIG = path.join(ROOT, 'vitest.config.ts');
const EVIDENCE_DIR = path.join(ROOT, '.antigravity', 'evidence');
const EVIDENCE_FILE = path.join(EVIDENCE_DIR, 'pbt_volume.json');

/** Marca que cada propiedad imprime en stdout con su volumen real. */
const VOLUME_TAG = '[PBT_VOLUME]';

interface VitestAssertionResult {
  readonly fullName?: string;
  readonly title?: string;
  readonly status?: string;
  readonly failureMessages?: readonly string[];
}

interface VitestTestResult {
  readonly name?: string;
  readonly status?: string;
  readonly assertionResults?: readonly VitestAssertionResult[];
}

interface VitestReport {
  readonly numTotalTests?: number;
  readonly numPassedTests?: number;
  readonly numFailedTests?: number;
  readonly testResults?: readonly VitestTestResult[];
}

/** Lee un fichero; `null` si no existe o está vacío. */
function readSafe(file: string): string | null {
  try {
    const content = readFileSync(file, 'utf8');
    return content.trim().length === 0 ? null : content;
  } catch {
    return null;
  }
}

/** Extrae `<id>=<casos>` de las líneas de volumen emitidas por las propiedades. */
function parseVolume(stdout: string): Record<string, number> {
  const volume: Record<string, number> = {};
  for (const line of stdout.split(/\r?\n/)) {
    const index = line.indexOf(VOLUME_TAG);
    if (index < 0) continue;
    const payload = line.slice(index + VOLUME_TAG.length).trim();
    for (const token of payload.split(/\s+/)) {
      const match = /^([A-Za-z0-9-]+)=(\d+)$/.exec(token);
      if (match === null) continue;
      volume[match[1]] = Number(match[2]);
    }
  }
  return volume;
}


function main(): void {
  if (!JSON_ONLY) {
    console.log('='.repeat(78));
    console.log(`F-22 · PBT · CONTRATO DE VOLUMEN (mínimo ${PBT_MIN_CASES} casos por propiedad)`);
    console.log('='.repeat(78));
  }

  const outDir = mkdtempSync(path.join(tmpdir(), 'ear-pbt-'));
  const reportFile = path.join(outDir, 'report.json');

  const child = spawnSync(
    process.execPath,
    [
      VITEST_ENTRY,
      'run',
      '--config',
      CONFIG,
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${reportFile}`,
    ],
    { cwd: ROOT, encoding: 'utf8', timeout: 15 * 60_000 },
  );

  const raw = readSafe(reportFile);
  rmSync(outDir, { recursive: true, force: true });

  const stdout = typeof child.stdout === 'string' ? child.stdout : '';
  const volume = parseVolume(stdout);

  if (!JSON_ONLY && stdout.length > 0) {
    // Se muestra el resumen humano de Vitest (últimas líneas), sin duplicar JSON.
    const lines = stdout.split(/\r?\n/).filter((line) => line.trim().length > 0);
    for (const line of lines.slice(-12)) console.log(line);
  }

  if (raw === null) {
    const code = child.status ?? 1;
    const stderr = typeof child.stderr === 'string' ? child.stderr : '';
    console.error(`PBT_RUNNER_FATAL: Vitest no produjo reporte JSON (exit ${String(code)}).`);
    if (stderr.trim().length > 0) console.error(stderr.split(/\r?\n/).slice(-12).join('\n'));
    process.exit(2);
  }

  let report: VitestReport;
  try {
    report = JSON.parse(raw) as VitestReport;
  } catch (error) {
    console.error(`PBT_RUNNER_FATAL: reporte JSON ilegible (${error instanceof Error ? error.message : 'unknown'}).`);
    process.exit(2);
  }

  const assertions: VitestAssertionResult[] = [];
  for (const file of report.testResults ?? []) {
    for (const assertion of file.assertionResults ?? []) assertions.push(assertion);
  }

  const total = report.numTotalTests ?? assertions.length;
  const passed = report.numPassedTests ?? assertions.filter((a) => a.status === 'passed').length;
  const failed = report.numFailedTests ?? assertions.filter((a) => a.status === 'failed').length;

  if (total === 0) {
    console.error('PBT_SUITE_EMPTY: cero propiedades ejecutadas en tests/pbt/**. Un gate sin casos es un adorno.');
    process.exit(1);
  }

  const measuredIds = Object.keys(volume);
  const totalCases = Object.values(volume).reduce((acc, value) => acc + value, 0);

  const failures: string[] = [];
  if (failed > 0) {
    failures.push(`PROPERTY_FAILED: ${failed} propiedad(es) en rojo.`);
    for (const assertion of assertions.filter((a) => a.status === 'failed')) {
      const message = (assertion.failureMessages ?? []).join(' ').split('\n')[0] ?? '';
      failures.push(`  · ${assertion.fullName ?? assertion.title ?? 'unknown'} :: ${message.slice(0, 160)}`);
    }
  }
  // Denominador REAL: una propiedad que no emite su volumen no se puede probar.
  // Antes sólo se contaba el TOTAL de ids medidos, de modo que dos propiedades
  // podían medir el MISMO id (17 medidas para 18 pruebas) y el hueco pasaba.
  // Ahora se exige una medición POR PRUEBA, y se nombran las que faltan.
  const unmeasured = assertions
    .map((a) => a.fullName ?? a.title ?? 'unknown')
    .filter((name) => {
      const idLike = name.match(/\bPBT-[0-9]+[a-z]?\b/);
      const id = idLike?.[0];
      // Sin id explícito en el título: se acepta cualquiera de los ids emitidos
      // para la misma suite (el título no siempre declara el identificador).
      if (id === undefined) return false;
      return volume[id] === undefined;
    });
  if (measuredIds.length < total) {
    failures.push(
      `PBT_VOLUME_UNMEASURED: ${measuredIds.length}/${total} pruebas declararon su volumen ` +
        `(el resto no se puede probar)${unmeasured.length > 0 ? ' → ' + unmeasured.slice(0, 4).join(' | ') : ''}.`,
    );
  }
  for (const [id, cases] of Object.entries(volume)) {
    if (cases < PBT_MIN_CASES) failures.push(`PBT_VOLUME_BREACH: ${id} ejecutó ${cases} < ${PBT_MIN_CASES}.`);
  }

  const verdict = failures.length === 0 && passed === total ? 'PASS' : 'FAIL';
  const evidence = {
    schema: 'ear-os/pbt-volume/1.0',
    gate: 'F-22 · P-12',
    checkedAt: new Date().toISOString(),
    minCasesPerProperty: PBT_MIN_CASES,
    properties: total,
    passed,
    failed,
    propertiesMeasured: measuredIds.length,
    totalCasesMeasured: totalCases,
    volumeByProperty: volume,
    verdict,
    failures,
  };

  try {
    mkdirSync(EVIDENCE_DIR, { recursive: true });
    writeFileSync(EVIDENCE_FILE, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');
  } catch (error) {
    console.error(`AVISO: no se pudo escribir la evidencia (${error instanceof Error ? error.message : 'unknown'}).`);
  }

  if (JSON_ONLY) {
    console.log(JSON.stringify(evidence, null, 2));
  } else {
    console.log('-'.repeat(78));
    console.log(`propiedades      : ${total} (PASS ${passed} · FAIL ${failed}) · con volumen medido: ${measuredIds.length}`);
    console.log(`casos medidos    : ${totalCases} (mínimo ${PBT_MIN_CASES} por propiedad)`);
    console.log(
      'detalle          : ' +
        (measuredIds.length === 0 ? 'SIN MEDICIÓN' : measuredIds.map((id) => `${id}=${volume[id]}`).join(' ')),
    );
    console.log('evidencia        : .antigravity/evidence/pbt_volume.json');
    console.log(`RESULTADO: ${passed}/${total} propiedades · ${totalCases} casos · VOLUMEN=${verdict}`);
    console.log(`PBT_INVARIANTS=${verdict}`);
    console.log('='.repeat(78));
    for (const failure of failures) console.log(`  ${failure}`);
  }

  process.exit(verdict === 'PASS' ? 0 : 1);
}

main();

/** Fila de resultado por fichero de prueba. */
